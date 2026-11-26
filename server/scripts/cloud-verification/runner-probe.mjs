import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { constants } from "node:fs";
import { access, mkdtemp, readFile, rm, unlink } from "node:fs/promises";
import { connect } from "node:tls";
import { join } from "node:path";
import { promisify, stripVTControlCharacters } from "node:util";
import { Pool } from "pg";
import { Redis } from "ioredis";
import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
} from "@aws-sdk/client-s3";
import { startFixture } from "../dist/services/verification/fixture.js";
import { KaneProvider } from "../dist/services/verification/kane.js";
import { verificationConfig } from "../dist/services/verification/config.js";

// Installed in /opt/savoir-cloud/probes next to the read-only dist directory.
const env = process.env;
const exec = promisify(execFile);
const home = "/var/lib/savoir-cloud";
const operation = process.argv[2];
const cliEnv = {
  HOME: home,
  PATH: env.PATH,
  TMPDIR: "/tmp",
  CI: "1",
  KANE_CLI_USER_AGENT: "savoir",
  NO_COLOR: "1",
};
async function cli(command, ...args) {
  try {
    const result = await exec(process.execPath, [env.VERIFICATION_KANE_ENTRY, command, ...args], {
      env: cliEnv,
      cwd: home,
      timeout: 30000,
      maxBuffer: 1024 * 1024,
    });
    return stripVTControlCharacters(result.stdout);
  } catch {
    // execFile errors include the full command line. Credentials must stay private.
    throw Error(`Kane ${command} failed`);
  }
}

function tlsProbe(host, servername) {
  return new Promise((resolve, reject) => {
    const socket = connect({ host, port: 443, servername, rejectUnauthorized: true });
    socket.setTimeout(8000, () => socket.destroy(Error("TLS probe timed out")));
    socket.once("error", reject);
    socket.once("secureConnect", () => {
      socket.destroy();
      resolve();
    });
  });
}

async function isolation() {
  assert.equal((await exec("/usr/bin/id", ["-un"])).stdout.trim(), "savoirworker");
  assert.equal(env.HOME, home);
  for (const key of ["DATABASE_URL", "LT_ACCESS_KEY", "GITHUB_TOKEN", "GEMINI_API_KEY"])
    assert.equal(env[key], undefined);
  for (const file of ["/home/runner", "/run/docker.sock", "/run/savoir-cloud/worker.env"])
    await assert.rejects(access(file, constants.R_OK), { code: /^(EACCES|ENOENT)$/ });
  await assert.rejects(access(env.VERIFICATION_KANE_ENTRY, constants.W_OK), {
    code: /^(EROFS|EACCES)$/,
  });
  const group = (await readFile("/proc/self/cgroup", "utf8")).match(/^0::(.+)$/m)[1];
  const limit = async (name) =>
    (await readFile(join("/sys/fs/cgroup", group, name), "utf8")).trim();
  const [quota, period] = (await limit("cpu.max")).split(" ").map(Number);
  assert.ok(quota > 0 && quota / period <= 1.5);
  assert.ok(Number(await limit("memory.max")) <= 2 * 1024 ** 3);
  assert.ok(Number(await limit("pids.max")) <= 256);
  const hosts = [...(await readFile("/etc/hosts", "utf8")).matchAll(/^(127\.77\.0\.\d+) (\S+)$/gm)];
  assert.ok(hosts.length >= 3);
  for (const [, address, host] of hosts) {
    await tlsProbe(host, host);
    await assert.rejects(tlsProbe(address, "unrelated.invalid"), { code: "ECONNRESET" });
  }
  await assert.rejects(tlsProbe("1.1.1.1", "one.one.one.one"), {
    code: /^(ENETUNREACH|EHOSTUNREACH)$/,
  });
  console.log("Restricted Linux identity, cgroup limits, allowed TLS and denied egress passed.");
}

async function services() {
  const db = new Pool({ connectionString: env.DATABASE_APP_URL, connectionTimeoutMillis: 3000 });
  try {
    const row = (
      await db.query(
        "SELECT current_database() AS db,current_user AS login, NOT (rolsuper OR rolbypassrls OR rolcreatedb OR rolcreaterole) AND pg_has_role(current_user,'savoir_verification_worker','member') AND pg_has_role(current_user,'savoir_runtime','member') AS safe FROM pg_roles WHERE rolname=current_user",
      )
    ).rows[0];
    assert.deepEqual(row, { db: "savoir_cloud_0067", login: "qual_worker", safe: true });
  } finally {
    await db.end();
  }
  const redis = new Redis(env.REDIS_URL, { lazyConnect: true, retryStrategy: () => null });
  try {
    await redis.connect();
    assert.equal(await redis.ping(), "PONG");
  } finally {
    redis.disconnect();
  }
  const s3 = new S3Client({
    region: env.S3_REGION,
    endpoint: env.S3_ENDPOINT,
    forcePathStyle: true,
    maxAttempts: 1,
    credentials: { accessKeyId: env.S3_ACCESS_KEY_ID, secretAccessKey: env.S3_SECRET_ACCESS_KEY },
  });
  const input = { Bucket: env.S3_BUCKET, Key: "verification/probe/" + randomUUID() };
  try {
    await s3.send(new PutObjectCommand({ ...input, Body: "probe" }));
    const saved = await s3.send(new GetObjectCommand(input));
    assert.equal(await saved.Body.transformToString(), "probe");
    const anonymous = await fetch(`${env.S3_ENDPOINT}/${input.Bucket}/${input.Key}`);
    assert.equal(anonymous.status, 403);
    await s3.send(new DeleteObjectCommand(input));
  } finally {
    s3.destroy();
  }
}

async function chrome() {
  const dir = await mkdtemp("/tmp/savoir-browser-");
  const fixture = await startFixture();
  try {
    assert.equal(
      await readFile("/usr/bin/google-chrome", "utf8"),
      await readFile("/opt/savoir-cloud/chrome-guard", "utf8"),
    );
    const launch = (args) =>
      exec(
        "/usr/bin/google-chrome",
        [
          "--headless",
          "--no-sandbox",
          "--disable-background-networking",
          "--user-data-dir=" + join(dir, "profile"),
          ...args,
        ],
        { env: cliEnv, timeout: 30000, maxBuffer: 1024 * 1024 },
      );
    const page = (await launch(["--dump-dom", "chrome://sandbox"])).stdout
      .replace(/<[^>]*>/g, " ")
      .replace(/\s+/g, " ");
    assert.match(page, /Seccomp-BPF sandbox Yes/i);
    assert.match(page, /(PID namespaces|SUID sandbox) Yes/i);
    assert.match(
      (await launch(["--dump-dom", fixture.url])).stdout,
      /<title>Savoir verification fixture<\/title>/,
    );
    const file = join(dir, "fixture.png");
    await launch(["--screenshot=" + file, fixture.url]);
    const png = await readFile(file);
    assert.equal(png.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
    assert.ok(png.readUInt32BE(16) > 0 && png.readUInt32BE(20) > 0);
    console.log("Chrome sandbox status, controlled title and local screenshot passed.");
  } finally {
    await fixture.close();
    await rm(dir, { recursive: true, force: true });
  }
}

async function balance() {
  const output = await cli("balance");
  const value = /^Available credits:\s*(-?\d+(?:\.\d+)?)\s*$/im.exec(output)?.[1];
  assert.ok(value && Number.isFinite(Number(value)), "Unrecognized account balance");
  return value;
}

async function auth() {
  const file = join(home, "auth-input");
  const [user, key] = JSON.parse(await readFile(file, "utf8"));
  await unlink(file);
  const config = verificationConfig(env);
  assert.match(await cli("--version"), /\b0\.10\.9\b/);
  if (!user && !key && operation === "qualify") {
    console.log(
      "Cloud credentials absent. Identity, balance and authenticated adapter remain unqualified.",
    );
    return;
  }
  assert.ok(user && key, "Set both dedicated account secrets");
  await cli("login", "--username", user, "--access-key", key, "--profile", "Savoir");
  const identity = await cli("whoami");
  assert.ok(
    identity.includes(user) &&
      /\bbasic\b/i.test(identity) &&
      /\bprod\b/i.test(identity) &&
      /\bSavoir\b/.test(identity),
    "Cloud basic profile mismatch",
  );
  const available = await balance();
  assert.ok(
    available && Number(available) >= config.VERIFICATION_CREDIT_RESERVATION,
    "Unconfirmed or insufficient available credits",
  );
  const readiness = await new KaneProvider(config).readiness();
  assert.ok(
    readiness.authenticated && readiness.available,
    "Isolated adapter authentication failed",
  );
  console.log(
    "Dedicated Savoir basic profile and adapter ready. Available Kane credits:",
    available,
  );
}

try {
  if (operation === "balance-after") {
    console.log("Post-run available Kane credits:", await balance());
  } else {
    assert.ok(["qualify", "title"].includes(operation));
    await isolation();
    await services();
    await chrome();
    await auth();
  }
} catch (err) {
  // Keep connection strings, CLI argument vectors, and subprocess stderr out of Actions logs.
  const frame = err.stack?.split("\n").find((line) => line.includes("runner-probe.mjs:"));
  console.error(
    "Restricted qualification failed",
    err.code || err.name,
    frame?.match(/runner-probe\.mjs:\d+:\d+/)?.[0] || "",
  );
  process.exitCode = 1;
}
