import "dotenv/config";
import { setTimeout as delay } from "node:timers/promises";
import { z } from "zod";
import { createDatabase } from "../db/index.js";
import { fixtureEnabled, verificationConfig } from "../services/verification/config.js";
import { fixtureTarget } from "../services/verification/contract.js";
import { VerificationService } from "../services/verification/service.js";

// Trusted operator tool. A request key is mandatory so re-running the command cannot double spend.
async function main() {
  const [consent, tenantId, userId, projectId, key, ...extra] = process.argv.slice(2);
  if (
    consent !== "--approve-provider-credits" ||
    extra.length ||
    ![tenantId, userId, projectId, key].every((v) => z.uuid().safeParse(v).success)
  )
    throw new Error(
      "Use --approve-provider-credits TENANT_UUID OWNER_UUID PROJECT_UUID REQUEST_UUID",
    );
  const config = verificationConfig(process.env);
  if (!fixtureEnabled(config) || !process.env.DATABASE_APP_URL)
    throw new Error("Configure a development fixture and restricted application connection first");
  const { pool } = createDatabase(process.env.DATABASE_APP_URL);
  const service = new VerificationService(pool, config),
    context = { tenantId, userId };
  try {
    const id = await service.submit(context, projectId, {
      target: fixtureTarget,
      idempotencyKey: key,
      approveProviderCredits: true,
    });
    console.info("Verification request", id);
    const deadline = Date.now() + (config.VERIFICATION_TIMEOUT_SECONDS + 120) * 1000;
    while (Date.now() < deadline) {
      const run = await service.get(context, projectId, id);
      if (run.completed_at) {
        console.info(
          JSON.stringify({
            id,
            status: run.status,
            credits: run.credits,
            reason: run.result?.reason,
            evidence: run.evidenceRef,
          }),
        );
        return run.status === "verified" ? 0 : 1;
      }
      await delay(1000);
    }
    await service.cancel(context, projectId, id);
    return 1;
  } finally {
    await pool.end();
  }
}
main()
  .then((code) => {
    process.exitCode = code;
  })
  .catch(() => {
    console.error(
      "Fixture smoke did not complete. Check the documented arguments, worker and development budget.",
    );
    process.exitCode = 1;
  });
