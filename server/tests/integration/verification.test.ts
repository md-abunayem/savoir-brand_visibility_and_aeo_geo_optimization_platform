// Simulated provider; real PostgreSQL transactions, RLS, Meter receipts and worker state transitions.
import { randomUUID } from "node:crypto";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { zipSync, strToU8 } from "fflate";
import { startVerificationQueue } from "../../src/jobs/verification-queue.js";
import { KaneProvider } from "../../src/services/verification/kane.js";
import { createLogger } from "../../src/config/logger.js";
import { Pool } from "pg";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { createDatabaseFixture } from "./database-fixture.js";
import { verificationConfig } from "../../src/services/verification/config.js";
import { VerificationService } from "../../src/services/verification/service.js";
import { VerificationProcessor } from "../../src/services/verification/processor.js";
import {
  emptyResult,
  fixtureTarget,
  type VerificationProvider,
} from "../../src/services/verification/contract.js";

let f: Awaited<ReturnType<typeof createDatabaseFixture>>, dispatch: Pool;
const role = "verification_test_" + randomUUID().replaceAll("-", "");
const config = verificationConfig({
  VERIFICATION_ENABLED: "true",
  VERIFICATION_DEV_FIXTURE: "true",
  VERIFICATION_CREDIT_BUDGET: "10",
  VERIFICATION_CREDIT_RESERVATION: "6",
  VERIFICATION_CONCURRENCY: "3",
});
const a = { tenantId: randomUUID(), userId: randomUUID() },
  b = { tenantId: randomUUID(), userId: randomUUID() };
const project = randomUUID(),
  other = randomUUID(),
  signal = new AbortController().signal;
const request = () => ({
  target: fixtureTarget as typeof fixtureTarget,
  approveProviderCredits: true as const,
  idempotencyKey: randomUUID(),
});
beforeAll(async () => {
  f = await createDatabaseFixture();
  for (const [ctx, p] of [
    [a, project],
    [b, other],
  ] as const) {
    await f.database.query(
      "INSERT INTO users(id,email,name,password_hash) VALUES($1,$2,'Owner','fixture')",
      [ctx.userId, ctx.userId + "@example.test"],
    );
    await f.database.query("INSERT INTO tenants(id,name,region) VALUES($1,'Fixture','us')", [
      ctx.tenantId,
    ]);
    await f.database.query(
      "INSERT INTO memberships(tenant_id,user_id,role) VALUES($1,$2,'owner')",
      [ctx.tenantId, ctx.userId],
    );
    await f.database.query(
      "INSERT INTO projects(id,tenant_id,brand_name,domain,aliases,status) VALUES($1,$2,'Fixture','example.test','[]','active')",
      [p, ctx.tenantId],
    );
  }
  await f.database.query(
    "CREATE ROLE " + role + " NOLOGIN IN ROLE savoir_runtime,savoir_verification_worker",
  );
  dispatch = new Pool({
    connectionString: f.database.options.connectionString,
    options: "-c role=" + role,
  });
}, 120000);
afterAll(async () => {
  await dispatch?.end();
  if (f) {
    await f.database.query("DROP ROLE IF EXISTS " + role);
    await f.close();
  }
});
it("serializes submissions, recovers the outbox, enforces owner boundaries and reconciles Meter once", async () => {
  const store = { put: vi.fn().mockResolvedValue("a".repeat(64)), get: vi.fn(), remove: vi.fn() };
  const service = new VerificationService(f.runtime, config, store);
  const execute = vi.fn<VerificationProvider["execute"]>(async ({ onProgress }) => {
    onProgress(1);
    return { ...emptyResult("provider_error", "infra_error.screenshot_failed"), credits: 1.25 };
  });
  const worker = new VerificationProcessor(
    dispatch,
    config,
    { name: "kane", readiness: vi.fn(), execute },
    store,
  );
  const req = { ...request(), issueId: randomUUID() };
  const ids = await Promise.all([service.submit(a, project, req), service.submit(a, project, req)]);
  expect(ids[0]).toBe(ids[1]);
  const id = ids[0];
  await expect(service.submit(a, project, { ...req, issueId: randomUUID() })).rejects.toMatchObject(
    { statusCode: 409 },
  );
  await expect(service.submit(a, project, request())).rejects.toMatchObject({
    code: "VERIFICATION_BUDGET",
  });
  await expect(service.get(b, other, id)).rejects.toMatchObject({ statusCode: 404 });
  await expect(service.cancel(b, project, id)).rejects.toMatchObject({ statusCode: 404 });
  await expect(service.readEvidence(b, other, id)).rejects.toMatchObject({ statusCode: 404 });
  await expect(service.submit(b, project, request())).rejects.toMatchObject({ statusCode: 404 });
  expect(await worker.pending()).toContainEqual({ id });
  await Promise.all([worker.process(id, signal), worker.process(id, signal)]);
  expect(execute).toHaveBeenCalledTimes(1);
  expect(await service.get(a, project, id)).toMatchObject({
    status: "provider_error",
    credits: "1.25",
    result: { reason: "infra_error.screenshot_failed" },
  });
  const receipts = await f.database.query(
    "SELECT phase,evidence FROM meter_provider_outbox WHERE attempt_id=$1 ORDER BY phase",
    [id],
  );
  expect(receipts.rows).toHaveLength(2);
  expect(receipts.rows[1].evidence.units.kane_credits).toBe(1.25);
  const second = await service.submit(a, project, {
    ...request(),
    issueId: req.issueId,
    previousAttemptId: id,
  });
  await service.cancel(a, project, second);
  await worker.process(second, signal);
  expect(await service.get(a, project, second)).toMatchObject({
    status: "cancelled",
    previous_id: id,
    credits: "0",
  });
  expect(execute).toHaveBeenCalledTimes(1);
  const lost = await service.submit(a, project, request());
  await f.database.query(
    "UPDATE verification_runs SET status='running',started_at=now(),lease_until=now()-interval '1 second' WHERE id=$1",
    [lost],
  );
  await worker.pending();
  expect(await service.get(a, project, lost)).toMatchObject({
    status: "provider_error",
    credits: null,
    result: { reason: "worker_lost" },
  });
  await expect(service.submit(a, project, request())).rejects.toMatchObject({
    code: "VERIFICATION_BUDGET",
  });
  const disabled = new VerificationService(f.runtime, verificationConfig({}));
  await expect(disabled.submit(b, other, request())).rejects.toMatchObject({
    code: "VERIFICATION_DISABLED",
  });
});

it("runs a simulated CLI through the real Redis queue, isolated process and private evidence interface", async () => {
  const redis = process.env.REDIS_URL;
  if (!redis || !["127.0.0.1", "localhost", "redis"].includes(new URL(redis).hostname))
    throw new Error("Use local test Redis");
  const dir = await mkdtemp(join(tmpdir(), "savoir-simulated-cli-"));
  let close: (() => Promise<void>) | undefined;
  try {
    const bin = join(dir, "bin"),
      auth = join(dir, "auth"),
      profile = join(auth, "profiles", "fixture", "prod");
    await mkdir(bin);
    await mkdir(profile, { recursive: true });
    await writeFile(join(profile, "credentials"), "synthetic credential");
    await writeFile(
      join(auth, "config.json"),
      JSON.stringify({ active_profile: "fixture", default_env: "prod" }),
    );
    await writeFile(
      join(dir, "package.json"),
      JSON.stringify({ name: "@testmuai/kane-cli", version: "0.10.9" }),
    );
    const pack = Buffer.from(
      zipSync({
        "run.yaml": strToU8("simulated: true"),
        "tests/a/result.yaml": strToU8("status: passed"),
        "tests/a/steps/1-view/screenshot.png": Buffer.from(
          "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGNgYGAAAAAEAAH2FzhVAAAAAElFTkSuQmCC",
          "base64",
        ),
      }),
    );
    const entry = join(bin, "kane-cli.cjs");
    await writeFile(
      entry,
      [
        "// Simulated provider process used only by this integration test.",
        "const fs=require('node:fs'), path=require('node:path');",
        "if(process.argv[2]==='whoami'){console.log('basic');process.exit(0);}",
        "if(process.env.DATABASE_URL || process.env.S3_SECRET_ACCESS_KEY || !process.argv.includes('--agent'))process.exit(2);",
        "const out=path.join(process.env.USERPROFILE,'.testmuai','kaneai','sessions','fixture','evidence');",
        "fs.mkdirSync(out,{recursive:true});",
        "fs.writeFileSync(path.join(out,'simulated.evidence'),Buffer.from('" +
          pack.toString("base64") +
          "','base64'));",
        "console.log(JSON.stringify({type:'stream_start',cli_version:'0.10.9',surface:'run',v:1}));",
        "console.log(JSON.stringify({step:1,status:'done'}));",
        "console.log(JSON.stringify({type:'run_end',status:'passed',result_code:100,credits_consumed:1.5,final_state:{page_title:'Savoir verification fixture'}}));",
      ].join("\n"),
    );
    const settings = {
      ...config,
      VERIFICATION_KANE_ENTRY: entry,
      VERIFICATION_KANE_AUTH_DIR: auth,
    };
    const store = { put: vi.fn().mockResolvedValue("f".repeat(64)), get: vi.fn(), remove: vi.fn() };
    const service = new VerificationService(f.runtime, settings, store);
    const processor = new VerificationProcessor(
      dispatch,
      settings,
      new KaneProvider(settings),
      store,
    );
    const id = await service.submit(b, other, request());
    close = await startVerificationQueue(
      redis,
      1,
      processor,
      createLogger("silent"),
      "verification-test-" + randomUUID(),
    );
    await vi.waitFor(
      async () =>
        expect(await service.get(b, other, id)).toMatchObject({
          status: "verified",
          evidenceRef: id,
          credits: "1.5",
        }),
      { timeout: 25000, interval: 200 },
    );
    expect(store.put).toHaveBeenCalledTimes(1);
    await service.readEvidence(b, other, id);
    expect(store.get).toHaveBeenCalledWith(b.tenantId, other, id, "f".repeat(64));
    await f.database.query(
      "UPDATE verification_runs SET evidence_until=now()-interval '1 second' WHERE id=$1",
      [id],
    );
    await expect(service.readEvidence(b, other, id)).rejects.toMatchObject({ statusCode: 404 });
    await processor.expireEvidence();
    expect(store.remove).toHaveBeenCalledWith(b.tenantId, other, id);
  } finally {
    await close?.();
    await rm(dir, { recursive: true, force: true });
  }
}, 45000);

it.skipIf(!process.env.S3_TEST_BUCKET)(
  "round-trips a redacted manifest and an authenticated encrypted pack in private S3",
  async () => {
    const { S3Client, GetObjectCommand } = await import("@aws-sdk/client-s3");
    const { inspectPack, verificationEvidenceStore } =
      await import("../../src/services/verification/evidence.js");
    const { randomBytes, createDecipheriv } = await import("node:crypto");
    const key = randomBytes(32),
      bucket = process.env.S3_TEST_BUCKET!;
    const storage = new S3Client({
      endpoint: process.env.S3_ENDPOINT,
      region: process.env.S3_REGION,
      forcePathStyle: true,
      credentials: {
        accessKeyId: process.env.S3_ACCESS_KEY_ID!,
        secretAccessKey: process.env.S3_SECRET_ACCESS_KEY!,
      },
    });
    const id = randomUUID(),
      path = "verification/" + a.tenantId + "/" + project + "/" + id + ".json";
    const pack = Buffer.from(
      zipSync({
        "run.yaml": strToU8("simulated: true"),
        "tests/a/result.yaml": strToU8("status: failed"),
        "tests/a/logs/0-network.har": strToU8("sensitive fixture marker"),
      }),
    );
    const store = verificationEvidenceStore(storage, bucket, key.toString("base64"));
    try {
      const manifest = await inspectPack(pack),
        hash = await store.put(a.tenantId, project, id, manifest, pack);
      expect(await store.get(a.tenantId, project, id, hash)).toEqual(manifest);
      const sealed = await storage.send(
        new GetObjectCommand({ Bucket: bucket, Key: path + ".sealed" }),
      );
      const body = Buffer.from(await sealed.Body!.transformToByteArray());
      const open = createDecipheriv("aes-256-gcm", key, body.subarray(0, 12));
      open.setAAD(Buffer.from(path));
      open.setAuthTag(body.subarray(12, 28));
      expect(Buffer.concat([open.update(body.subarray(28)), open.final()])).toEqual(pack);
      expect(JSON.stringify(manifest)).not.toContain("sensitive fixture marker");
    } finally {
      await store.remove(a.tenantId, project, id);
      storage.destroy();
    }
  },
);
