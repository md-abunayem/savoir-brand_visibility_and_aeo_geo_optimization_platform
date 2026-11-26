import { z } from "zod";
import { createApplication } from "../src/application.js";
import { createLogger } from "../src/config/logger.js";

import {
  dispatchMonitoringRequests,
  executeMonitoringRequest,
} from "../src/jobs/monitoring-dispatch.js";
import { dispatchPublishing, publishingJob } from "../src/jobs/publishing-dispatch.js";
import { createMonitoringProcessor } from "../src/services/monitoring/processor.js";
import { createMonitoringEvidence } from "../src/services/monitoring/evidence.js";
import { createMonitoringNotifier } from "../src/services/monitoring/notifications.js";
import { createCredentialPreflight } from "../src/services/monitoring/credential-preflight.js";
import { createBrevoProvider } from "../src/services/email/brevo.adapter.js";
import { createEmailOutbox } from "../src/services/email/outbox.service.js";
import { PublishingProcessor } from "../src/services/publishing/publishing.processor.js";
import { configuration, infrastructure, type Bindings, type Job } from "./runtime.js";

export { cloudflareQueue as queueAdapter } from "../src/jobs/cloudflare-queue.js";
import { cloudflareQueue as queueAdapter } from "../src/jobs/cloudflare-queue.js";
export async function processJob(job: Job, bindings: Bindings) {
  const env = configuration(bindings);
  const infra = infrastructure(bindings);
  try {
    const role = await infra.pool.query(
      "SELECT rolsuper,rolbypassrls,rolcreaterole,rolcreatedb FROM pg_roles WHERE rolname=current_user",
    );
    if (!role.rows[0] || Object.values(role.rows[0]).some(Boolean))
      throw new Error("Restricted runtime role required");
    if (job.name === "email-tick") {
      if (!env.MAIL_ENABLED) return;
      const provider = createBrevoProvider({
        apiKey: env.BREVO_API_KEY!,
        senderEmail: env.BREVO_SENDER_EMAIL!,
        senderName: env.BREVO_SENDER_NAME,
      });
      const outbox = createEmailOutbox(infra.pool, env.EMAIL_PAYLOAD_KEY!);
      for (let count = 0; count < 10; count++) if (!(await outbox.processNext(provider))) break;
      return;
    }
    const runtime = await createApplication(
      env,
      infra,
      createLogger(env.LOG_LEVEL),
      queueAdapter(bindings.PLATFORM_JOBS),
      undefined,
      queueAdapter(bindings.PLATFORM_JOBS),
    );
    if (job.name === "grader-report") {
      const { reportId } = z.object({ reportId: z.string().uuid() }).parse(job.data);
      await runtime.options.grader.executeGraderPipeline(reportId);
    } else if (job.name === "technical-audit") {
      const data = z
        .object({
          auditId: z.string().uuid(),
          tenantId: z.string().uuid(),
          projectId: z.string().uuid(),
          userId: z.string().uuid(),
        })
        .parse(job.data);
      if (!runtime.options.technical) throw new Error("Technical audit service unavailable");
      await runtime.options.technical
        .forOwner({ tenantId: data.tenantId, userId: data.userId })
        .runQueuedAudit(data.auditId, data.tenantId, data.projectId);
    } else if (job.name === "monitoring-tick" || job.name === "monitoring-request") {
      if (!env.MONITORING_ENABLED) return;
      const processor = createMonitoringProcessor(
        infra.pool,
        runtime.provider,
        createMonitoringEvidence(infra.storage, env.S3_BUCKET),
        {
          dailyLimit: env.MONITORING_DAILY_CALL_LIMIT,
          spacingSeconds: env.MONITORING_CALL_SPACING_SECONDS,
        },
      );
      const check = createCredentialPreflight({
        gemini: env.GEMINI_API_KEY
          ? { apiKey: env.GEMINI_API_KEY, model: env.GEMINI_MODEL }
          : undefined,
        openrouter: env.OPENROUTER_API_KEY
          ? { apiKey: env.OPENROUTER_API_KEY, model: env.OPENROUTER_MODEL }
          : undefined,
        openai: env.OPENAI_API_KEY
          ? { apiKey: env.OPENAI_API_KEY, model: env.OPENAI_MODEL }
          : undefined,
        serpApiKey: env.SERP_PROVIDER_API_KEY,
        dataforseo:
          env.DATAFORSEO_API_LOGIN && env.DATAFORSEO_API_PASSWORD
            ? {
                login: env.DATAFORSEO_API_LOGIN,
                password: env.DATAFORSEO_API_PASSWORD,
                baseUrl: env.DATAFORSEO_BASE_URL,
              }
            : undefined,
      });
      if (job.name === "monitoring-request") {
        await executeMonitoringRequest(job.data, {
          pool: infra.pool,
          check,
          processRun: processor.processRun,
        });
      } else {
        await processor.tick();
        await createMonitoringNotifier(infra.pool, env.EMAIL_PAYLOAD_KEY!).drain();
        await dispatchMonitoringRequests(
          infra.pool,
          queueAdapter(bindings.MONITORING_JOBS),
          env.MONITORING_DAILY_CALL_LIMIT,
          Date.now(),
          check,
        );
      }
    } else if (job.name === "publishing-tick") {
      if (env.PUBLISHING_ENABLED)
        await dispatchPublishing(infra.pool, queueAdapter(bindings.PLATFORM_JOBS));
    } else if (job.name === "publish") {
      if (!env.PUBLISHING_ENABLED || !runtime.options.studio) return;
      const value = publishingJob.parse(job.data);
      await new PublishingProcessor(runtime.options.studio).process(value.deliveryId, {
        userId: value.userId,
        tenantId: value.tenantId,
      });
    } else if (job.name === "technical-tick") {
      if (!runtime.options.technical) return;
      const due = await infra.pool.query<{
        schedule_id: string;
        tenant_id: string;
        project_id: string;
        user_id: string;
      }>("SELECT * FROM public.savoir_technical_audit_claim_due($1)", [10]);
      for (const schedule of due.rows) {
        try {
          await runtime.options.technical
            .forOwner({ tenantId: schedule.tenant_id, userId: schedule.user_id })
            .triggerAudit(schedule.tenant_id, schedule.project_id, {
              crawlType: "full_site",
              pagesLimit: 500,
            });
        } catch {
          console.error("Scheduled technical audit failed", { scheduleId: schedule.schedule_id });
        }
      }
    } else {
      throw new Error("Unsupported platform job");
    }
  } finally {
    await infra.close();
  }
}
