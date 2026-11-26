import assert from "node:assert/strict";
import { createDecipheriv, createHash, randomUUID } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { Pool } from "pg";
import { Queue } from "bullmq";
import { GetObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { queueConnection } from "../../dist/jobs/connection.js";
import { verificationConfig } from "../../dist/services/verification/config.js";
import { VerificationService } from "../../dist/services/verification/service.js";
import {
  inspectPack,
  verificationEvidenceStore,
} from "../../dist/services/verification/evidence.js";
import { TechnicalVerificationService } from "../../dist/services/technical/browser-verification.service.js";

const env = process.env,
  mode = process.argv[2];
assert.ok(env.DATABASE_URL, "An explicit disposable migration connection is required");
if (mode !== "empty") assert.ok(env.DATABASE_APP_URL, "Missing restricted application connection");
for (const value of [env.DATABASE_URL, env.DATABASE_APP_URL].filter(Boolean)) {
  const url = new URL(value);
  assert.equal(url.host, "127.0.0.1:63271");
  assert.equal(url.pathname, "/savoir_cloud_0067");
}
assert.equal(env.GITHUB_ACTIONS, "true");
const admin = new Pool({ connectionString: env.DATABASE_URL });
const app = new Pool({ connectionString: env.DATABASE_APP_URL });
const config = verificationConfig(env);
try {
  assert.equal(
    (await admin.query("select current_database() as db")).rows[0].db,
    "savoir_cloud_0067",
  );
  if (mode === "empty") {
    assert.equal(
      (
        await admin.query(
          "select count(*) as n from pg_tables where schemaname in ('public','drizzle')",
        )
      ).rows[0].n,
      "0",
    );
  } else if (mode === "seed") {
    const journal = JSON.parse(await readFile("drizzle/meta/_journal.json", "utf8")).entries;
    const actual = (
      await admin.query(
        "select hash, created_at from drizzle.__drizzle_migrations order by created_at",
      )
    ).rows;
    assert.equal(journal.at(-1).tag, "0067_action_remediation");
    assert.equal(actual.length, journal.length);
    for (const [i, m] of journal.entries()) {
      assert.equal(Number(actual[i].created_at), m.when);
      assert.equal(
        actual[i].hash,
        createHash("sha256")
          .update(await readFile("drizzle/" + m.tag + ".sql"))
          .digest("hex"),
      );
    }
    const ids = {
      tenant: randomUUID(),
      owner: randomUUID(),
      project: randomUUID(),
      request: "611b22fa-6b42-4227-a78b-22db58d028de",
    };
    const db = await admin.connect();
    try {
      await db.query("begin");
      await db.query("grant savoir_verification_worker to qual_worker");
      await db.query(
        "insert into users(id,email,name,email_verified_at) values ($1,'cloud-owner@example.test','CI Owner',now())",
        [ids.owner],
      );
      await db.query("insert into tenants(id,name,region) values ($1,'Cloud qualification','us')", [
        ids.tenant,
      ]);
      await db.query("insert into memberships(tenant_id,user_id,role) values ($1,$2,'owner')", [
        ids.tenant,
        ids.owner,
      ]);
      await db.query(
        "insert into projects(id,tenant_id,brand_name,domain,aliases,status) values ($1,$2,'Title qualification','example.test','[]','active')",
        [ids.project, ids.tenant],
      );
      await db.query("commit");
    } catch (e) {
      await db.query("rollback");
      throw e;
    } finally {
      db.release();
    }
    const ctx = { tenantId: ids.tenant, userId: ids.owner };
    const technical = new TechnicalVerificationService(
      app,
      config,
      new VerificationService(app, config),
    );
    await technical.createDemos(ctx, ids.project);
    assert.ok(
      (await technical.demos(ctx, ids.project)).some(
        (row) => row.code === "SCHEMA_FAQPAGE_INCOMPLETE",
      ),
    );
    await writeFile(env.CLOUD_IDS, JSON.stringify(ids), { flag: "wx", mode: 0o600 });
  } else if (mode === "ready") {
    const queue = new Queue("agentic-verification", { connection: queueConnection(env.REDIS_URL) });
    try {
      for (let i = 0; i < 30 && (await queue.getWorkersCount()) !== 1; i++) await delay(500);
      assert.equal(await queue.getWorkersCount(), 1);
      assert.equal(await queue.getGlobalConcurrency(), 1);
      assert.equal(await queue.count(), 0);
      assert.equal(
        (await admin.query("select count(*) as n from verification_runs")).rows[0].n,
        "0",
      );
    } finally {
      await queue.close();
    }
    console.log("One worker ready; no submitted attempts.");
  } else if (mode === "evidence") {
    const ids = JSON.parse(await readFile(env.CLOUD_IDS, "utf8"));
    const row = (
      await admin.query(
        "select id,status,expected,credits,result,completed_at,evidence_hash from verification_runs where tenant_id=$1 and project_id=$2 and user_id=$3 and request_key=$4",
        [ids.tenant, ids.project, ids.owner, ids.request],
      )
    ).rows[0];
    assert.ok(row, "No persisted attempt for the approved UUID");
    const meter = (
      await admin.query(
        "select id,root_id,parent_id,purpose,endpoint,transport,started_at from meter_provider_attempts where id=$1 and tenant_id=$2",
        [row.id, ids.tenant],
      )
    ).rows[0];
    const receipts = (
      await admin.query(
        "select phase,outcome,evidence from meter_provider_outbox where attempt_id=$1 and scope_id=$2 order by phase",
        [row.id, ids.tenant],
      )
    ).rows;
    const record = {
      ids,
      attempt: row.id,
      status: row.status,
      expected: row.expected,
      observation: row.result?.observed,
      reason: row.result?.reason,
      resultCode: row.result?.resultCode,
      exitCode: row.result?.exitCode,
      screenshotTimeoutMs: row.result?.screenshotTimeoutMs,
      providerVersion: row.result?.providerVersion,
      creditsReported: row.result?.creditsReported,
      credits: row.credits,
      completed: row.completed_at,
      manifestHash: row.evidence_hash,
      meterAttempt: meter,
      receipts,
    };
    await writeFile(join(env.CLOUD_PROOF, "settlement.json"), JSON.stringify(record, null, 2));
    const s3 = new S3Client({
      endpoint: env.S3_ENDPOINT,
      region: env.S3_REGION,
      forcePathStyle: true,
      credentials: { accessKeyId: env.S3_ACCESS_KEY_ID, secretAccessKey: env.S3_SECRET_ACCESS_KEY },
    });
    try {
      const key = "verification/" + [ids.tenant, ids.project, row.id].join("/") + ".json";
      const store = verificationEvidenceStore(s3, env.S3_BUCKET);
      const svc = new VerificationService(app, config, store);
      const manifest = await svc.readEvidence(
        { tenantId: ids.tenant, userId: ids.owner },
        ids.project,
        row.id,
      );
      await writeFile(join(env.CLOUD_PROOF, "manifest.json"), JSON.stringify(manifest));
      const response = await s3.send(
        new GetObjectCommand({ Bucket: env.S3_BUCKET, Key: key + ".sealed" }),
      );
      const sealed = Buffer.from(await response.Body.transformToByteArray());
      await writeFile(join(env.CLOUD_PROOF, "pack.sealed"), sealed);
      const decipher = createDecipheriv(
        "aes-256-gcm",
        Buffer.from(env.VERIFICATION_EVIDENCE_KEY, "base64"),
        sealed.subarray(0, 12),
      );
      decipher.setAAD(Buffer.from(key));
      decipher.setAuthTag(sealed.subarray(12, 28));
      const pack = Buffer.concat([decipher.update(sealed.subarray(28)), decipher.final()]);
      assert.deepEqual(await inspectPack(pack), manifest);
      assert.ok(manifest.screenshots > 0);
    } finally {
      s3.destroy();
    }
    assert.equal(row.status, "verified");
    assert.equal(meter?.endpoint, "kane.run");
    assert.equal(receipts.length, 2);
    assert.ok(row.completed_at);
    assert.equal(row.expected, "Savoir verification fixture");
    assert.equal(row.result.observed, "matches");
    assert.equal(row.result.creditsReported, true);
    assert.equal(row.result.exitCode, 0);
    assert.ok([null, 100].includes(row.result.resultCode));
    const receipt = receipts.find((x) => x.phase === "receipt");
    assert.equal(receipt?.outcome, "verified");
    assert.ok(row.credits !== null && receipt?.evidence?.units?.kane_credits != null);
    assert.equal(Number(receipt.evidence.units.kane_credits), Number(row.credits));
    assert.ok(receipts.some((x) => x.phase === "completion" && x.outcome === "verified"));
    console.log("Validated title, sealed screenshot evidence and Meter settlement for", row.id);
  } else throw Error("Unknown qualification phase");
} finally {
  await Promise.all([app.end(), admin.end()]);
}
