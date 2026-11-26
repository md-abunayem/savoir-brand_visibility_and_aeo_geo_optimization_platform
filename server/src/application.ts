import { ActionRemediationService } from "./services/action-center/remediation.service.js";
import { createRemediationAgent } from "./services/action-center/remediation-agent.js";
import { CitationVerificationService } from "./services/analytics/citation-verification.service.js";
import { TechnicalVerificationService } from "./services/technical/browser-verification.service.js";
import { VerificationService } from "./services/verification/service.js";
import { verificationConfig } from "./services/verification/config.js";
import { verificationEvidenceStore } from "./services/verification/evidence.js";
import { configureShadow } from "./services/meter/observation.js";
import { createProjectService } from "./services/project.service.js";
import { ApprovalService } from "./services/publishing/approval.service.js";
import { PublicMediaService } from "./services/publishing/media.service.js";
import { QaService } from "./services/intelligence/qa.service.js";
import { QaClassifierService } from "./services/intelligence/qa-classifier.service.js";
import { SocialAnalyticsService } from "./services/publishing/social-analytics.service.js";
import { createProjectManagementService } from "./services/project-management.service.js";
import { createMonitoringService } from "./services/monitoring/monitoring.service.js";
import { createMonitoringEvidence } from "./services/monitoring/evidence.js";
import { createGeminiProvider } from "./services/monitoring/gemini.adapter.js";
import { createOpenRouterProvider } from "./services/monitoring/openrouter.adapter.js";
import { createOpenAIProvider } from "./services/monitoring/openai.adapter.js";
import { createSerpProvider } from "./services/monitoring/serp.adapter.js";
import { createDataForSeoProvider } from "./services/monitoring/dataforseo.adapter.js";
import { createMultiEngineProvider } from "./services/monitoring/multi-engine.provider.js";
import { createPasswordResetService } from "./services/password-reset.service.js";
import { createRegistrationService } from "./services/registration.service.js";
import { createPasswordSafetyCheck } from "./services/password-safety.service.js";
import { createAuthService } from "./services/auth.service.js";
import { createOAuthService } from "./services/oauth.service.js";
import { createOnboardingService } from "./services/onboarding.service.js";
import { createRateLimiter } from "./services/rate-limit.service.js";
import { AnswerService } from "./services/answer/answer.service.js";
import { VisibilityService } from "./services/analytics/visibility.service.js";
import { CitationService } from "./services/analytics/citation.service.js";
import { CompetitorService } from "./services/analytics/competitor.service.js";
import { GraderService } from "./services/grader/grader.service.js";
import { TechnicalAuditService } from "./services/technical/technical-audit.service.js";
import { AxoService } from "./services/axo/axo.service.js";
import { ContentService } from "./services/content/content.service.js";
import { ActionCenterService } from "./services/action-center/action-center.service.js";
import { IntegrationsService } from "./services/integrations/integrations.service.js";
import { ApiKeyService } from "./services/integrations/api-key.service.js";
import { GoogleSync } from "./services/integrations/google-sync.js";
import { createHash } from "node:crypto";
import { TrafficAnalyticsService } from "./services/integrations/traffic-analytics.service.js";
import { ExecutiveDashboardService } from "./services/reporting/executive-dashboard.service.js";
import { AlertEngineService } from "./services/reporting/alert-engine.service.js";
import { ReportGeneratorService } from "./services/reporting/report-generator.service.js";
import { StripeAdapter } from "./services/billing/stripe.adapter.js";
import { BillingService } from "./services/billing/billing.service.js";
import { CreditLedgerService } from "./services/billing/credit-ledger.service.js";
import { OperatorService } from "./services/admin/operator.service.js";
import {
  createWorkerHealthService,
  type WorkerHealthRedis,
} from "./services/admin/worker-health.service.js";

import type { Environment } from "./config/env.js";
import type { Logger } from "pino";
import type { createInfrastructure } from "./services/infrastructure.service.js";
import { createApp } from "./app.js";
import { instrumentJobQueue } from "./observability/bullmq.js";

import { createTenantQueryPool } from "./db/tenant-query.js";
import type { JobQueue } from "./jobs/job-queue.js";
import { enqueueTechnicalAudit } from "./jobs/technical-audit-queue.js";

import type { CounterStore } from "./services/rate-limit.service.js";
import type { OAuthStateStore } from "./services/oauth.service.js";
import type { DashboardCache } from "./services/dashboard-cache.js";
export type ApplicationInfrastructure = Omit<
  ReturnType<typeof createInfrastructure>,
  "redis" | "dashboardCache" | "operatorPool"
> & {
  redis: CounterStore & OAuthStateStore;
  dashboardCache?: DashboardCache;
  meterRuntime?: "node" | "cloudflare";
  operatorPool?: import("pg").Pool;
};
export async function createApplication(
  env: Environment,
  infrastructure: ApplicationInfrastructure,
  logger: Logger,
  monitoringQueue?: JobQueue,
  draining = () => false,
  technicalQueue?: JobQueue,
) {
  configureShadow(
    infrastructure.pool,
    env.METER_ACCOUNT_SCOPE,
    infrastructure.meterRuntime ?? "node",
  );
  monitoringQueue = monitoringQueue
    ? instrumentJobQueue(monitoringQueue, "monitoring", logger)
    : undefined;
  technicalQueue = technicalQueue
    ? instrumentJobQueue(technicalQueue, "technical-audit-crawls", logger)
    : undefined;
  const tenantQueries = createTenantQueryPool(infrastructure.pool);
  const oauth =
    env.AUTH_ENABLED && env.GOOGLE_AUTH_ENABLED && env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET
      ? createOAuthService(infrastructure.pool, infrastructure.redis, env.AUTH_JWT_SECRET ?? "", {
          clientId: env.GOOGLE_CLIENT_ID,
          clientSecret: env.GOOGLE_CLIENT_SECRET,
          redirectUri: env.GOOGLE_REDIRECT_URI,
        })
      : undefined;
  const auth = env.AUTH_ENABLED
    ? {
        service: await createAuthService(
          infrastructure.pool,
          env.AUTH_JWT_SECRET ?? "",
          env.OPERATOR_USER_IDS,
        ),
        oauth,
        registration: await createRegistrationService(
          infrastructure.pool,
          env.EMAIL_PAYLOAD_KEY ?? "",
          createPasswordSafetyCheck(),
          { requireEmailVerification: env.EMAIL_VERIFICATION_ENABLED },
        ),
        passwordReset: await createPasswordResetService(
          infrastructure.pool,
          env.EMAIL_PAYLOAD_KEY ?? "",
          createPasswordSafetyCheck(),
        ),
        limiter: createRateLimiter(infrastructure.redis),
        csrfSecret: env.AUTH_CSRF_SECRET ?? "",
        secureCookies: env.NODE_ENV === "production",
        requireEmailVerification: env.EMAIL_VERIFICATION_ENABLED,
      }
    : undefined;
  const onboarding = auth
    ? createOnboardingService(infrastructure.pool, {
        firecrawlApiKey: env.FIRECRAWL_API_KEY,
        firecrawlApiUrl: env.FIRECRAWL_API_URL,
        geminiApiKey: env.GEMINI_API_KEY,
        monitoringEngines: [
          {
            engine: "openrouter",
            model: env.OPENROUTER_MODEL,
            enabled: env.MONITORING_ENABLED && Boolean(env.OPENROUTER_API_KEY),
          },
          {
            engine: "gemini",
            model: env.GEMINI_MODEL,
            enabled: env.MONITORING_ENABLED && Boolean(env.GEMINI_API_KEY),
          },
          {
            engine: "openai",
            model: env.OPENAI_MODEL,
            enabled: env.MONITORING_ENABLED && Boolean(env.OPENAI_API_KEY),
          },
          {
            engine: "google_ai_overviews",
            model: "google-ai-overview-surface",
            enabled: env.MONITORING_ENABLED && Boolean(env.SERP_PROVIDER_API_KEY),
          },
          {
            engine: "google_ai_mode",
            model: "google-ai-mode-surface",
            enabled:
              env.MONITORING_ENABLED &&
              Boolean(env.DATAFORSEO_API_LOGIN && env.DATAFORSEO_API_PASSWORD),
          },
        ],
        allowLocalTest: env.NODE_ENV !== "production",
      })
    : undefined;
  const multiEngineProvider = createMultiEngineProvider(
    {
      ...(env.DATAFORSEO_API_LOGIN && env.DATAFORSEO_API_PASSWORD
        ? {
            google_ai_mode: createDataForSeoProvider({
              login: env.DATAFORSEO_API_LOGIN,
              password: env.DATAFORSEO_API_PASSWORD,
              baseUrl: env.DATAFORSEO_BASE_URL,
            }),
          }
        : {}),
      ...(env.OPENROUTER_API_KEY
        ? {
            openrouter: createOpenRouterProvider({
              apiKey: env.OPENROUTER_API_KEY,
              maxOutputTokens: env.OPENROUTER_MAX_OUTPUT_TOKENS,
            }),
          }
        : {}),
      ...(env.GEMINI_API_KEY
        ? {
            gemini: createGeminiProvider({
              apiKey: env.GEMINI_API_KEY,
              maxOutputTokens: env.GEMINI_MAX_OUTPUT_TOKENS,
              searchGrounding: env.GEMINI_SEARCH_GROUNDING,
              inputUsdPerMillion: env.GEMINI_INPUT_USD_PER_MILLION,
              outputUsdPerMillion: env.GEMINI_OUTPUT_USD_PER_MILLION,
            }),
          }
        : {}),
      ...(env.OPENAI_API_KEY
        ? {
            openai: createOpenAIProvider({
              apiKey: env.OPENAI_API_KEY,
              maxOutputTokens: env.OPENAI_MAX_OUTPUT_TOKENS,
              inputUsdPerMillion: env.OPENAI_INPUT_USD_PER_MILLION,
              outputUsdPerMillion: env.OPENAI_OUTPUT_USD_PER_MILLION,
            }),
          }
        : {}),
      ...(env.SERP_PROVIDER_API_KEY
        ? {
            google_ai_overviews: createSerpProvider({
              apiKey: env.SERP_PROVIDER_API_KEY,
              baseUrl: env.SERP_PROVIDER_BASE_URL,
              costPerCallUsd: env.SERP_COST_PER_CALL_USD,
            }),
          }
        : {}),
    },
    logger,
  );

  const stripeAdapter = new StripeAdapter({
    secretKey: env.STRIPE_SECRET_KEY,
    webhookSecret: env.STRIPE_WEBHOOK_SECRET,
    starterPriceId: env.STRIPE_STARTER_PRICE_ID,
    growthPriceId: env.STRIPE_GROWTH_PRICE_ID,
    enterprisePriceId: env.STRIPE_ENTERPRISE_PRICE_ID,
  });
  const creditLedgerService = new CreditLedgerService(infrastructure.pool);
  const testConnection = {
    account: env.STRIPE_TEST_ACCOUNT_ID,
    secret: env.STRIPE_TEST_ENDPOINT_SECRET,
  };
  if (testConnection.secret && testConnection.secret === env.STRIPE_WEBHOOK_SECRET)
    throw new Error("Use a dedicated test endpoint signing secret");
  const billingService = new BillingService(infrastructure.pool, stripeAdapter, testConnection);
  let operatorService: OperatorService | undefined;
  if (infrastructure.operatorPool) {
    const role = await infrastructure.operatorPool.query<{
      rolsuper: boolean;
      rolbypassrls: boolean;
      rolcreaterole: boolean;
      rolcreatedb: boolean;
      is_operator: boolean;
      is_runtime: boolean;
      extra_membership: boolean;
    }>(
      "SELECT rolsuper,rolbypassrls,rolcreaterole,rolcreatedb,pg_has_role(current_user,'savoir_operator','member') AS is_operator,pg_has_role(current_user,'savoir_runtime','member') AS is_runtime, (EXISTS (SELECT 1 FROM pg_auth_members m WHERE m.member = pg_roles.oid AND m.roleid <> 'savoir_operator'::regrole) OR EXISTS (SELECT 1 FROM pg_auth_members m WHERE m.member = 'savoir_operator'::regrole)) AS extra_membership FROM pg_roles WHERE rolname=current_user",
    );
    const [operatorDb, runtimeDb, runtimeRole] = await Promise.all([
      infrastructure.operatorPool.query<{ name: string }>("SELECT current_database() AS name"),
      infrastructure.pool.query<{ name: string }>("SELECT current_database() AS name"),
      infrastructure.pool.query<{ is_operator: boolean }>(
        "SELECT pg_has_role(current_user, 'savoir_operator', 'member') AS is_operator",
      ),
    ]);
    if (operatorDb.rows[0]?.name !== runtimeDb.rows[0]?.name || runtimeRole.rows[0]?.is_operator)
      throw new Error(
        "Operator database must match the application database and use a separate role",
      );
    const row = role.rows[0];
    if (
      !row ||
      row.rolsuper ||
      row.rolbypassrls ||
      row.rolcreaterole ||
      row.rolcreatedb ||
      !row.is_operator ||
      row.is_runtime ||
      row.extra_membership
    )
      throw new Error("Operator database requires an isolated restricted operator role");
    operatorService = new OperatorService(
      infrastructure.operatorPool,
      testConnection.secret ? testConnection.account : undefined,
      env.STRIPE_TEST_READ_KEY,
    );
  }
  const technical = new TechnicalAuditService(infrastructure.pool, {
    firecrawlApiKey: env.FIRECRAWL_API_KEY,
    firecrawlApiUrl: env.FIRECRAWL_API_URL,
    allowLocalTest: env.NODE_ENV !== "production",
    onProjectResultsChanged: infrastructure.dashboardCache
      ? (tenantId, projectId) =>
          infrastructure.dashboardCache!.invalidateProject(tenantId, projectId)
      : undefined,
    requestTimeoutMs: 30000,
    ...(technicalQueue
      ? { enqueueAudit: (job) => enqueueTechnicalAudit(technicalQueue, job) }
      : {}),
  });

  let verificationSettings;
  try {
    verificationSettings = verificationConfig({ ...process.env, NODE_ENV: env.NODE_ENV });
  } catch {
    verificationSettings = verificationConfig({});
  }
  const sharedVerification = new VerificationService(
    infrastructure.pool,
    verificationSettings,
    verificationEvidenceStore(infrastructure.storage, env.S3_BUCKET),
  );
  const technicalVerification = new TechnicalVerificationService(
    infrastructure.pool,
    verificationSettings,
    sharedVerification,
  );
  const citationVerification = new CitationVerificationService(
    infrastructure.pool,
    verificationSettings,
    sharedVerification,
    !!env.GEMINI_API_KEY,
  );
  const actionRemediation = new ActionRemediationService(
    infrastructure.pool,
    verificationSettings,
    sharedVerification,
    technicalVerification,
    citationVerification,
    env.GEMINI_API_KEY
      ? createRemediationAgent({ apiKey: env.GEMINI_API_KEY, model: env.GEMINI_MODEL })
      : undefined,
    Number(process.env.REMEDIATION_ITERATION_LIMIT ?? 2),
    Number(process.env.REMEDIATION_MODEL_CALL_BUDGET ?? 2),
  );
  const options = {
    actionRemediation,
    technicalVerification,
    citationVerification,

    studio: auth
      ? new ApprovalService(
          infrastructure.pool,
          {
            enabled: env.PUBLISHING_ENABLED,
            tokenKey: env.PUBLISHING_TOKEN_KEY,
            apiKey: env.GEMINI_API_KEY,
            model: env.GEMINI_MODEL,
          },
          new PublicMediaService(infrastructure.publicStorage, {
            bucket: env.S3_PUBLIC_BUCKET,
            privateBucket: env.S3_BUCKET,
            publicBaseUrl: env.S3_PUBLIC_BASE_URL,
          }),
        )
      : undefined,
    qa: auth
      ? new QaService(
          infrastructure.pool,
          new QaClassifierService({ apiKey: env.GEMINI_API_KEY, model: env.GEMINI_MODEL }),
        )
      : undefined,
    socialAnalytics: auth
      ? new SocialAnalyticsService(
          infrastructure.pool,
          createHash("sha256")
            .update("savoir-publishing:" + (env.AUTH_JWT_SECRET ?? ""))
            .digest(),
        )
      : undefined,
    monitoringQueue,
    auth,
    projects: auth ? createProjectService(infrastructure.pool) : undefined,
    projectManagement: auth
      ? createProjectManagementService(
          infrastructure.pool,
          technical,
          {
            firecrawlConfigured: Boolean(env.FIRECRAWL_API_KEY),
            dailyCallLimit: env.MONITORING_DAILY_CALL_LIMIT,
            allowLocalTest: env.NODE_ENV === "test",
            engines: [
              {
                engine: "openrouter",
                name: "OpenRouter / GPT-6 Luna",
                model: env.OPENROUTER_MODEL,
                configured: Boolean(env.OPENROUTER_API_KEY && env.MONITORING_ENABLED),
                requiresGrounding: true,
              },
              {
                engine: "gemini",
                name: "Gemini",
                model: env.GEMINI_MODEL,
                configured: Boolean(env.GEMINI_API_KEY && env.MONITORING_ENABLED),
                requiresGrounding: env.GEMINI_SEARCH_GROUNDING,
              },
              {
                engine: "openai",
                name: "ChatGPT",
                model: env.OPENAI_MODEL,
                configured: Boolean(env.OPENAI_API_KEY && env.MONITORING_ENABLED),
                requiresGrounding: true,
              },
              {
                engine: "google_ai_overviews",
                name: "Google AI Overviews",
                model: "google-ai-overview-surface",
                configured: Boolean(env.SERP_PROVIDER_API_KEY && env.MONITORING_ENABLED),
                requiresGrounding: false,
              },
              {
                engine: "google_ai_mode",
                name: "Google AI Mode",
                model: "google-ai-mode-surface",
                configured: Boolean(
                  env.DATAFORSEO_API_LOGIN && env.DATAFORSEO_API_PASSWORD && env.MONITORING_ENABLED,
                ),
                requiresGrounding: false,
              },
            ],
          },
          infrastructure.dashboardCache,
        )
      : undefined,
    onboarding,
    answers: auth ? new AnswerService(tenantQueries) : undefined,
    visibility: auth ? new VisibilityService(tenantQueries, logger) : undefined,
    citations: auth ? new CitationService(tenantQueries) : undefined,
    competitors: auth
      ? new CompetitorService(tenantQueries, infrastructure.dashboardCache)
      : undefined,
    technical: auth
      ? new TechnicalAuditService(infrastructure.pool, {
          firecrawlApiKey: env.FIRECRAWL_API_KEY,
          firecrawlApiUrl: env.FIRECRAWL_API_URL,
          allowLocalTest: env.NODE_ENV !== "production",
          onProjectResultsChanged: infrastructure.dashboardCache
            ? (tenantId, projectId) =>
                infrastructure.dashboardCache!.invalidateProject(tenantId, projectId)
            : undefined,
          ...(technicalQueue
            ? { enqueueAudit: (job) => enqueueTechnicalAudit(technicalQueue, job) }
            : {}),
        })
      : undefined,
    axo: auth
      ? new AxoService(tenantQueries, {
          allowLocalTest: env.NODE_ENV !== "production",
        })
      : undefined,
    content: auth ? new ContentService(tenantQueries) : undefined,
    actions: auth ? new ActionCenterService(tenantQueries) : undefined,
    apiKeys: auth ? new ApiKeyService(infrastructure.pool, auth.limiter) : undefined,
    integrations: auth
      ? new IntegrationsService(
          tenantQueries,
          false,
          new GoogleSync(
            infrastructure.pool,
            createHash("sha256")
              .update("savoir-integrations:" + env.AUTH_JWT_SECRET!)
              .digest(),
            { clientId: env.GOOGLE_CLIENT_ID, clientSecret: env.GOOGLE_CLIENT_SECRET },
          ),
          createHash("sha256")
            .update("savoir-integrations:" + env.AUTH_JWT_SECRET!)
            .digest(),
        )
      : undefined,
    traffic: auth ? new TrafficAnalyticsService(tenantQueries) : undefined,
    dashboard: auth ? new ExecutiveDashboardService(tenantQueries) : undefined,
    alerts: auth
      ? new AlertEngineService(
          tenantQueries,
          undefined,
          env.EMAIL_PAYLOAD_KEY ??
            "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
        )
      : undefined,
    reports: auth
      ? new ReportGeneratorService(
          tenantQueries,
          env.EMAIL_PAYLOAD_KEY ??
            "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
        )
      : undefined,
    billing: billingService,
    ledger: creditLedgerService,
    operator: operatorService,
    workerHealth: createWorkerHealthService(
      typeof (infrastructure.redis as unknown as WorkerHealthRedis).zcount === "function"
        ? (infrastructure.redis as unknown as WorkerHealthRedis)
        : undefined,
      {
        monitoring: env.MONITORING_ENABLED,
        "technical-audit": true,
        email: env.MAIL_ENABLED,
        publishing: env.PUBLISHING_ENABLED,
      },
    ),
    websiteContentPool: infrastructure.pool,
    marketingProjectId: env.SAVOIR_MARKETING_PROJECT_ID,
    grader: new GraderService(infrastructure.pool, multiEngineProvider, {
      enqueueReport: technicalQueue
        ? (reportId) =>
            technicalQueue.add(
              "grader-report",
              { reportId },
              {
                jobId: `grader-${reportId}`,
                attempts: 1,
                removeOnComplete: true,
                removeOnFail: { count: 100 },
              },
            )
        : undefined,
      geminiModel: env.GEMINI_MODEL,
      openaiModel: env.OPENAI_MODEL,
    }),
    monitoring: auth
      ? createMonitoringService(
          infrastructure.pool,
          createMonitoringEvidence(infrastructure.storage, env.S3_BUCKET),
          {
            model: env.GEMINI_MODEL,
            enabled: env.MONITORING_ENABLED,
            wakeQueue: monitoringQueue
              ? async () => {
                  await monitoringQueue.add(
                    "monitoring-tick",
                    {},
                    { jobId: "monitoring-wake", removeOnFail: true },
                  );
                }
              : undefined,
            openrouter: {
              enabled: Boolean(env.OPENROUTER_API_KEY && env.MONITORING_ENABLED),
              model: env.OPENROUTER_MODEL,
            },
            gemini: {
              enabled: Boolean(env.GEMINI_API_KEY && env.MONITORING_ENABLED),
              model: env.GEMINI_MODEL,
            },
            openai: {
              enabled: Boolean(env.OPENAI_API_KEY && env.MONITORING_ENABLED),
              model: env.OPENAI_MODEL,
            },
            serp: {
              enabled: Boolean(env.SERP_PROVIDER_API_KEY && env.MONITORING_ENABLED),
              model: "google-ai-overview-surface",
              baseUrl: env.SERP_PROVIDER_BASE_URL,
            },
            aiMode: {
              enabled: Boolean(
                env.DATAFORSEO_API_LOGIN && env.DATAFORSEO_API_PASSWORD && env.MONITORING_ENABLED,
              ),
            },
          },
          multiEngineProvider,
          infrastructure.dashboardCache,
        )
      : undefined,
    origins: env.CORS_ORIGIN,
    logger,
    readiness: infrastructure.readiness,
    draining,
  } satisfies import("./app.js").AppOptions;
  return { app: createApp(options), options, provider: multiEngineProvider };
}
