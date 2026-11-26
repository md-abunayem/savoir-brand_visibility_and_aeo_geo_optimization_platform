import { createCitationReviewer } from "../services/verification/citation-analysis.js";
import { configureShadow } from "../services/meter/observation.js";
import "dotenv/config";
import { startVerificationQueue } from "../jobs/verification-queue.js";
import { S3Client } from "@aws-sdk/client-s3";
import { parseEnvironment } from "../config/env.js";
import { createDatabase } from "../db/index.js";
import { createLogger } from "../config/logger.js";
import { fixtureEnabled, verificationConfig } from "../services/verification/config.js";
import { verificationEvidenceStore } from "../services/verification/evidence.js";
import { VerificationProcessor } from "../services/verification/processor.js";
import { KaneProvider } from "../services/verification/kane.js";

async function main() {
  const config = verificationConfig(process.env);
  if (!fixtureEnabled(config)) {
    console.info("Verification worker disabled");
    return;
  }
  const env = parseEnvironment(process.env),
    logger = createLogger(env.LOG_LEVEL);
  const { pool } = createDatabase(env.DATABASE_APP_URL ?? "");
  configureShadow(pool, env.METER_ACCOUNT_SCOPE, "node");
  const storage = new S3Client({
    maxAttempts: 2,
    requestHandler: { connectionTimeout: 3000, requestTimeout: 10000 },
    endpoint: env.S3_ENDPOINT,
    region: env.S3_REGION,
    forcePathStyle: true,
    credentials: { accessKeyId: env.S3_ACCESS_KEY_ID, secretAccessKey: env.S3_SECRET_ACCESS_KEY },
  });
  const processor = new VerificationProcessor(
    pool,
    config,
    new KaneProvider(config),
    verificationEvidenceStore(storage, env.S3_BUCKET, config.VERIFICATION_EVIDENCE_KEY),
    env.GEMINI_API_KEY
      ? {
          reviewer: createCitationReviewer({ apiKey: env.GEMINI_API_KEY, model: env.GEMINI_MODEL }),
          model: env.GEMINI_MODEL,
        }
      : undefined,
  );
  const role = (
    await pool.query(
      "SELECT NOT (rolsuper OR rolbypassrls OR rolcreatedb OR rolcreaterole) AND pg_has_role(current_user,'savoir_verification_worker','member') AND pg_has_role(current_user,'savoir_runtime','member') AS safe FROM pg_roles WHERE rolname=current_user",
    )
  ).rows[0];
  if (!role?.safe) {
    await pool.end();
    throw new Error("worker_role_required");
  }
  const closeQueue = await startVerificationQueue(
    env.REDIS_URL,
    config.VERIFICATION_CONCURRENCY,
    processor,
    logger,
  );
  let stopping = false;
  async function close() {
    if (stopping) return;
    stopping = true;
    await closeQueue();
    await pool.end();
    storage.destroy();
  }
  process.once("SIGTERM", () => void close());
  process.once("SIGINT", () => void close());
}
main().catch(() => {
  console.error("Verification worker startup failed");
  process.exitCode = 1;
});
