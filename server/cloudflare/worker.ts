import { AsyncLocalStorage } from "node:async_hooks";
import { createServer } from "node:http";
import { handleAsNodeRequest } from "cloudflare:node";
import { createApplication } from "../src/application.js";
import { createLogger } from "../src/config/logger.js";
import {
  configuration,
  infrastructure,
  failureDetails,
  type Bindings,
  type Job,
} from "./runtime.js";
import { processJob, queueAdapter } from "./jobs.js";
import { runJobTrace } from "../src/observability/trace.js";
export { SecurityState } from "./state.js";

const apps = new AsyncLocalStorage<Awaited<ReturnType<typeof createApplication>>>();
createServer((req, res) => {
  const runtime = apps.getStore();
  if (!runtime) {
    res.writeHead(503);
    res.end();
    return;
  }
  runtime.app(req, res);
}).listen(8080);

export default {
  async fetch(request: Request, bindings: Bindings, ctx: ExecutionContext) {
    const infra = infrastructure(bindings);
    try {
      const env = configuration(bindings);
      const app = await createApplication(
        env,
        infra,
        createLogger(env.LOG_LEVEL),
        queueAdapter(bindings.PLATFORM_JOBS),
        undefined,
        queueAdapter(bindings.PLATFORM_JOBS),
      );
      return await apps.run(app, () => handleAsNodeRequest(8080, request));
    } catch (error) {
      console.error("API request failed during initialization", failureDetails(error));
      return Response.json(
        { success: false, message: "Service temporarily unavailable" },
        { status: 503 },
      );
    } finally {
      ctx.waitUntil(infra.close());
    }
  },
  async scheduled(_event: ScheduledController, bindings: Bindings) {
    const env = configuration(bindings);
    const jobs: Job[] = [];
    if (env.MONITORING_ENABLED) jobs.push({ name: "monitoring-tick", data: {} });
    if (env.MAIL_ENABLED) jobs.push({ name: "email-tick", data: {} });
    if (env.PUBLISHING_ENABLED) jobs.push({ name: "publishing-tick", data: {} });
    jobs.push({ name: "technical-tick", data: {} });
    if (jobs.length) await bindings.PLATFORM_JOBS.sendBatch(jobs.map((body) => ({ body })));
  },
  async queue(batch: MessageBatch<Job>, bindings: Bindings) {
    const env = configuration(bindings);
    const logger = createLogger(env.LOG_LEVEL);
    for (const message of batch.messages) {
      try {
        await runJobTrace(`cloudflare:${message.body?.name ?? "unknown"}`, message.id, logger, () =>
          processJob(message.body, bindings),
        );
        message.ack();
      } catch (error) {
        console.error("Platform job failed", {
          jobName: message.body?.name,
          ...failureDetails(error),
        });
        message.retry({ delaySeconds: 60 });
      }
    }
  },
} satisfies ExportedHandler<Bindings, Job>;
