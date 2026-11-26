import { createHash, createCipheriv, randomBytes } from "node:crypto";
import { crc32 } from "node:zlib";
import { fromBufferPromise } from "yauzl";
import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  type S3Client,
} from "@aws-sdk/client-s3";
import { z } from "zod";
import type { Evidence } from "./contract.js";

export const maxPackBytes = 16 * 1024 * 1024;
export const digest = (data: Buffer | string) => createHash("sha256").update(data).digest("hex");
function completePng(data: Buffer) {
  if (data.length < 45 || data.subarray(0, 8).toString("hex") !== "89504e470d0a1a0a") return false;
  let pixels = false;
  for (let offset = 8; offset + 12 <= data.length;) {
    const length = data.readUInt32BE(offset),
      end = offset + 8 + length;
    if (end + 4 > data.length || crc32(data.subarray(offset + 4, end)) !== data.readUInt32BE(end))
      return false;
    const type = data.toString("ascii", offset + 4, offset + 8);
    if (
      offset === 8 &&
      (type !== "IHDR" ||
        length !== 13 ||
        !data.readUInt32BE(offset + 8) ||
        !data.readUInt32BE(offset + 12))
    )
      return false;
    if (type === "IDAT" && length > 0) pixels = true;
    if (type === "IEND") return pixels && length === 0 && end + 4 === data.length;
    offset = end + 4;
  }
  return false;
}
export async function inspectPack(pack: Buffer): Promise<Evidence> {
  if (pack.length > maxPackBytes) throw new Error("pack_limit");
  const zip = await fromBufferPromise(pack, { strictFileNames: true, validateEntrySizes: true });
  const seen = new Set<string>(),
    failures = new Set<string>(),
    screenshots = new Set<string>();
  const result: Evidence = {
    packHash: digest(pack),
    screenshots: 0,
    networkLogs: 0,
    consoleLogs: 0,
    failedStepScreenshot: false,
    artifacts: [],
  };
  let bytes = 0,
    manifest = false,
    testResult = false;
  try {
    if (zip.entryCount > 512) throw new Error("entry_limit");
    for await (const entry of zip.eachEntry()) {
      const name = entry.fileName,
        mode = (entry.externalFileAttributes >>> 16) & 0xf000;
      if (
        seen.has(name) ||
        name.length > 512 ||
        /[:\\]/.test(name) ||
        Array.from(name).some((c) => c.charCodeAt(0) < 32) ||
        name.split("/").some((p) => p === "." || p === "..") ||
        ![0, 0x4000, 0x8000].includes(mode) ||
        entry.isEncrypted()
      )
        throw new Error("unsafe_entry");
      seen.add(name);
      if (
        entry.uncompressedSize > 8 * 1024 * 1024 ||
        bytes + entry.uncompressedSize > 32 * 1024 * 1024
      )
        throw new Error("entry_limit");
      if (name.endsWith("/")) {
        if (entry.uncompressedSize) throw new Error("invalid_directory");
        continue;
      }
      const hash = createHash("sha256");
      let crc = 0,
        size = 0;
      const png: Buffer[] = [];
      const stream = await zip.openReadStreamPromise(entry);
      for await (const chunk of stream) {
        bytes += chunk.length;
        size += chunk.length;
        if (size > entry.uncompressedSize || bytes > 32 * 1024 * 1024)
          throw new Error("entry_limit");
        if (name.endsWith("/screenshot.png")) png.push(chunk);
        crc = crc32(chunk, crc);
        hash.update(chunk);
      }
      if (size !== entry.uncompressedSize || crc !== entry.crc32) throw new Error("corrupt_entry");
      if (!size) continue;
      manifest ||= name === "run.yaml";
      testResult ||= /^tests\/[^/]+\/result\.yaml$/.test(name);
      const step = /^(tests\/[^/]+\/steps\/[^/]+)\/(screenshot\.png|failure\.yaml)$/.exec(name);
      let kind = "";
      if (step?.[2] === "screenshot.png" && completePng(Buffer.concat(png))) {
        screenshots.add(step[1]);
        result.screenshots++;
        kind = "screenshot";
      } else if (step?.[2] === "failure.yaml") {
        failures.add(step[1]);
        kind = "step_failure";
      } else if (/\/logs\/[^/]+-network\.har$/.test(name)) {
        result.networkLogs++;
        kind = "network";
      } else if (/\/logs\/[^/]+-console\.ndjson$/.test(name)) {
        result.consoleLogs++;
        kind = "console";
      }
      if (kind) result.artifacts.push({ kind, sha256: hash.digest("hex"), bytes: size });
    }
    if (!manifest || !testResult) throw new Error("missing_manifest");
    result.failedStepScreenshot = [...failures].some((path) => screenshots.has(path));
    return result;
  } finally {
    zip.close();
  }
}

export function verificationEvidenceStore(storage: S3Client, bucket: string, archiveKey?: string) {
  function key(tenant: string, project: string, run: string) {
    return (
      "verification/" + [tenant, project, run].map((id) => z.uuid().parse(id)).join("/") + ".json"
    );
  }
  return {
    async remove(tenant: string, project: string, run: string) {
      const path = key(tenant, project, run);
      for (const object of [path, path + ".sealed"])
        await storage.send(new DeleteObjectCommand({ Bucket: bucket, Key: object }));
    },
    async put(tenant: string, project: string, run: string, manifest: Evidence, pack: Buffer) {
      const path = key(tenant, project, run);
      if (archiveKey) {
        if (pack.length > maxPackBytes || digest(pack) !== manifest.packHash)
          throw new Error("evidence_integrity");
        const iv = randomBytes(12);
        const cipher = createCipheriv("aes-256-gcm", Buffer.from(archiveKey, "base64"), iv);
        cipher.setAAD(Buffer.from(path));
        const ciphertext = Buffer.concat([cipher.update(pack), cipher.final()]);
        const body = Buffer.concat([iv, cipher.getAuthTag(), ciphertext]);
        await storage.send(
          new PutObjectCommand({
            Bucket: bucket,
            Key: path + ".sealed",
            Body: body,
            ContentType: "application/octet-stream",
            IfNoneMatch: "*",
          }),
        );
      }
      const body = JSON.stringify(manifest);
      await storage.send(
        new PutObjectCommand({
          Bucket: bucket,
          Key: key(tenant, project, run),
          Body: body,
          ContentType: "application/json",
          IfNoneMatch: "*",
        }),
      );
      return digest(body);
    },
    async get(tenant: string, project: string, run: string, expectedHash: string) {
      const response = await storage.send(
        new GetObjectCommand({ Bucket: bucket, Key: key(tenant, project, run) }),
      );
      if (!response.ContentLength || response.ContentLength > 128 * 1024)
        throw new Error("invalid_evidence");
      const body = await response.Body?.transformToString();
      if (!body || digest(body) !== expectedHash) throw new Error("evidence_integrity");
      return JSON.parse(body) as Evidence;
    },
  };
}
