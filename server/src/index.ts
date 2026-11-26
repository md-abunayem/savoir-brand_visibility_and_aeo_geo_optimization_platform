import "./config/load-env.js";
import { parseEnvironment } from "./config/env.js";
import { createLogger } from "./config/logger.js";
import { createInfrastructure } from "./services/infrastructure.service.js";
import { registerShutdown } from "./utils/shutdown.js";
import { createMonitoringControlQueue } from "./jobs/monitoring-queue.js";
import { createApplication } from "./application.js";
import { createTechnicalAuditQueue } from "./jobs/technical-audit-queue.js";
function startupErrorDetails(error: unknown) {
  if (!(error instanceof Error)) return { message: "Unknown startup error" };
  let message = error.message.replace(/([a-z][a-z\d+.-]*:\/\/)[^/@\s]+@/gi, "$1[REDACTED]@");
  for (const [key, value] of Object.entries(process.env)) {
    if (/(?:KEY|SECRET|PASSWORD|TOKEN|CREDENTIAL)/i.test(key) && value && value.length >= 4)
      message = message.replaceAll(value, "[REDACTED]");
  }
  const code = "code" in error && typeof error.code === "string" ? error.code : undefined;
  return { name: error.name, code, message };
}

async function main() {
  const env = parseEnvironment(process.env);
  const logger = createLogger(env.LOG_LEVEL);
  const infrastructure = createInfrastructure(env, logger);

  const monitoringQueue = env.MONITORING_ENABLED
    ? createMonitoringControlQueue(env.REDIS_URL)
    : undefined;
  monitoringQueue?.on("error", () =>
    logger.warn("monitoring queue connection error; database outbox retained"),
  );
  const technicalQueue = createTechnicalAuditQueue(env.REDIS_URL);
  technicalQueue.on("error", () =>
    logger.warn({ component: "redis", role: "queue" }, "technical audit queue connection error"),
  );
  const close = async () => {
    await Promise.all([technicalQueue.close(), monitoringQueue?.close()]);
    await infrastructure.close();
  };
  let draining = false;
  try {
    await infrastructure.redis.connect();
    const { app } = await createApplication(
      env,
      infrastructure,
      logger,
      monitoringQueue,
      () => draining,
      technicalQueue,
    );
    const server = app.listen(env.PORT, env.HOST);
    server.once("listening", () => {
      const address = server.address();
      logger.info(
        { port: typeof address === "object" && address ? address.port : env.PORT, host: env.HOST },
        "API started",
      );
    });
    server.once("error", () => {
      logger.error("HTTP server failed to start");
      void close().finally(() => {
        process.exitCode = 1;
      });
    });
    registerShutdown(server, close, logger, env.SHUTDOWN_TIMEOUT_MS, () => {
      draining = true;
    });
  } catch (error) {
    logger.error({ error: startupErrorDetails(error) }, "API startup failed");
    await close();
    process.exitCode = 1;
  }
}

main().catch((error: unknown) => {
  // Validation errors contain field names only; do not print SDK errors or credentials.
  console.error(
    error instanceof Error && error.message.startsWith("Invalid environment fields:")
      ? error.message
      : "Backend startup failed",
  );
  process.exitCode = 1;
});
