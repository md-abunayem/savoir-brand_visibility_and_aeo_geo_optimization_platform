import { AsyncLocalStorage } from "node:async_hooks";
import { createHash, randomUUID } from "node:crypto";
import type { Logger } from "pino";

type Timing = { count: number; durationMs: number };
type Trace = {
  kind: "request" | "job";
  traceId: string;
  requestId?: string;
  jobId?: string;
  queue?: string;
  logger: Logger;
  dbQueries: number;
  dbDurationMs: number;
  dbFailures: number;
  dbSlowQueries: number;
  dbConnectionAcquisitions: number;
  dbConnectionAcquisitionMs: number;
  dbQueryFingerprints: Map<string, number>;
  redisOperations: number;
  redisDurationMs: number;
  redisErrors: number;
  redisByRole: Map<string, { count: number; durationMs: number; errors: number }>;
  cacheResults: Map<string, { hits: number; misses: number }>;
  externalCalls: number;
  externalDurationMs: number;
  externalFailures: number;
  serviceCalls: number;
  serviceDurationMs: number;
  serviceTimings: Map<string, Timing>;
  serializationCalls: number;
  serializationDurationMs: number;
  requestMiddlewareMs?: number;
  queueEnqueues: number;
  queueEnqueueMs: number;
  queueEnqueueFailures: number;
};

const traces = new AsyncLocalStorage<Trace>();
const slowQueryThresholdMs = 1000;
const slowRedisThresholdMs = 250;

function createTrace(
  kind: Trace["kind"],
  logger: Logger,
  ids: Pick<Trace, "traceId" | "requestId" | "jobId" | "queue">,
): Trace {
  return {
    kind,
    ...ids,
    logger,
    dbQueries: 0,
    dbDurationMs: 0,
    dbFailures: 0,
    dbSlowQueries: 0,
    dbConnectionAcquisitions: 0,
    dbConnectionAcquisitionMs: 0,
    dbQueryFingerprints: new Map(),
    redisOperations: 0,
    redisDurationMs: 0,
    redisErrors: 0,
    redisByRole: new Map(),
    cacheResults: new Map(),
    externalCalls: 0,
    externalDurationMs: 0,
    externalFailures: 0,
    serviceCalls: 0,
    serviceDurationMs: 0,
    serviceTimings: new Map(),
    serializationCalls: 0,
    serializationDurationMs: 0,
    queueEnqueues: 0,
    queueEnqueueMs: 0,
    queueEnqueueFailures: 0,
  };
}

function correlationFields(trace: Trace) {
  return {
    traceId: trace.traceId,
    ...(trace.requestId ? { requestId: trace.requestId } : {}),
    ...(trace.jobId
      ? { jobRef: createHash("sha256").update(trace.jobId).digest("hex").slice(0, 16) }
      : {}),
    ...(trace.queue ? { queue: trace.queue } : {}),
  };
}

function safeErrorCode(error: unknown) {
  if (!error || typeof error !== "object" || !("code" in error)) return undefined;
  const code = error.code;
  return typeof code === "string" && /^[A-Z0-9_]{1,32}$/.test(code) ? code : undefined;
}

function isPromiseLike(value: unknown): value is PromiseLike<unknown> {
  return (
    (typeof value === "object" || typeof value === "function") && value !== null && "then" in value
  );
}

function queryFingerprint(query: unknown) {
  const text =
    typeof query === "string"
      ? query
      : query && typeof query === "object" && "text" in query && typeof query.text === "string"
        ? query.text
        : undefined;
  if (!text) return undefined;
  const normalized = text
    .replace(/'(?:''|[^'])*'/gu, "?")
    .replace(/\b\d+(?:\.\d+)?\b/gu, "?")
    .replace(/\s+/gu, " ")
    .trim()
    .toLowerCase();
  return normalized
    ? createHash("sha256").update(normalized).digest("hex").slice(0, 12)
    : undefined;
}

export function runRequestTrace<T>(requestId: string, logger: Logger, operation: () => T): T {
  return traces.run(createTrace("request", logger, { traceId: requestId, requestId }), operation);
}

export async function runJobTrace<T>(
  queue: string,
  jobId: string | undefined,
  logger: Logger,
  operation: () => Promise<T>,
): Promise<T> {
  const traceId = randomUUID();
  const trace = createTrace("job", logger, { traceId, queue, jobId });
  const started = performance.now();
  return traces.run(trace, async () => {
    let failed = false;
    try {
      return await operation();
    } catch (error) {
      failed = true;
      throw error;
    } finally {
      logger.info(
        {
          component: "job",
          ...correlationFields(trace),
          durationMs: Math.round(performance.now() - started),
          failed,
          ...traceMetrics(trace),
        },
        "job processing completed",
      );
    }
  });
}

export function requestTrace() {
  return traces.getStore();
}

export function traceMetrics(trace = traces.getStore()) {
  if (!trace) return {};
  const repeatedQueries = [...trace.dbQueryFingerprints.entries()]
    .filter(([, count]) => count >= 5)
    .map(([fingerprint, count]) => ({ fingerprint, count }));
  return {
    dbQueryCount: trace.dbQueries,
    dbDurationMs: Math.round(trace.dbDurationMs),
    dbFailures: trace.dbFailures,
    dbSlowQueries: trace.dbSlowQueries,
    dbConnectionAcquisitions: trace.dbConnectionAcquisitions,
    dbConnectionAcquisitionMs: Math.round(trace.dbConnectionAcquisitionMs),
    ...(repeatedQueries.length > 0 ? { dbRepeatedQueryPatterns: repeatedQueries } : {}),
    redisOperationCount: trace.redisOperations,
    redisDurationMs: Math.round(trace.redisDurationMs),
    redisErrors: trace.redisErrors,
    ...(trace.redisByRole.size > 0
      ? {
          redisByRole: Object.fromEntries([...trace.redisByRole.entries()]),
        }
      : {}),
    ...(trace.cacheResults.size > 0
      ? {
          cacheResults: Object.fromEntries([...trace.cacheResults.entries()]),
        }
      : {}),
    externalCallCount: trace.externalCalls,
    externalDurationMs: Math.round(trace.externalDurationMs),
    externalFailures: trace.externalFailures,
    serviceCallCount: trace.serviceCalls,
    serviceDurationMs: Math.round(trace.serviceDurationMs),
    ...(trace.serviceTimings.size > 0
      ? {
          serviceTimings: Object.fromEntries(
            [...trace.serviceTimings.entries()].map(([name, timing]) => [
              name,
              { count: timing.count, durationMs: Math.round(timing.durationMs) },
            ]),
          ),
        }
      : {}),
    serializationCalls: trace.serializationCalls,
    serializationDurationMs: Math.round(trace.serializationDurationMs),
    queueEnqueueCount: trace.queueEnqueues,
    queueEnqueueMs: Math.round(trace.queueEnqueueMs),
    queueEnqueueFailures: trace.queueEnqueueFailures,
  };
}

export function recordDatabase(
  durationMs: number,
  failed: boolean,
  query?: unknown,
  error?: unknown,
) {
  const trace = traces.getStore();
  if (!trace) return;
  trace.dbQueries++;
  trace.dbDurationMs += durationMs;
  if (failed) trace.dbFailures++;
  if (durationMs >= slowQueryThresholdMs) trace.dbSlowQueries++;
  const fingerprint = queryFingerprint(query);
  if (fingerprint)
    trace.dbQueryFingerprints.set(
      fingerprint,
      (trace.dbQueryFingerprints.get(fingerprint) ?? 0) + 1,
    );
  if (failed || durationMs >= slowQueryThresholdMs)
    trace.logger.warn(
      {
        component: "database",
        ...correlationFields(trace),
        durationMs: Math.round(durationMs),
        failed,
        errorCode: failed ? safeErrorCode(error) : undefined,
      },
      "database query slow or failed",
    );
}

export function recordConnectionAcquisition(durationMs: number, error?: unknown) {
  const trace = traces.getStore();
  if (!trace) return;
  trace.dbConnectionAcquisitions++;
  trace.dbConnectionAcquisitionMs += durationMs;
  const failed = error !== undefined && error !== null;
  if (failed || durationMs >= slowQueryThresholdMs)
    trace.logger.warn(
      {
        component: "database",
        ...correlationFields(trace),
        operation: "connection_acquisition",
        durationMs: Math.round(durationMs),
        errorCode: safeErrorCode(error),
        failed,
      },
      "database connection acquisition slow or failed",
    );
}

export function recordRedis(role: string, operation: string, durationMs: number, error?: unknown) {
  const trace = traces.getStore();
  if (!trace) return;
  const failed = error !== undefined && error !== null;
  trace.redisOperations++;
  trace.redisDurationMs += durationMs;
  if (failed) trace.redisErrors++;
  const metrics = trace.redisByRole.get(role) ?? { count: 0, durationMs: 0, errors: 0 };
  metrics.count++;
  metrics.durationMs += durationMs;
  if (failed) metrics.errors++;
  trace.redisByRole.set(role, metrics);
  if (failed || durationMs >= slowRedisThresholdMs)
    trace.logger.warn(
      {
        component: "redis",
        role,
        operation,
        ...correlationFields(trace),
        durationMs: Math.round(durationMs),
        errorCode: safeErrorCode(error),
        failed,
      },
      "redis operation slow or failed",
    );
}

export function recordCacheResult(backend: string, hit: boolean) {
  const trace = traces.getStore();
  if (!trace) return;
  const result = trace.cacheResults.get(backend) ?? { hits: 0, misses: 0 };
  if (hit) result.hits++;
  else result.misses++;
  trace.cacheResults.set(backend, result);
}

export function recordExternal(
  provider: string,
  operation: string,
  durationMs: number,
  failed: boolean,
) {
  const trace = traces.getStore();
  if (!trace) return;
  trace.externalCalls++;
  trace.externalDurationMs += durationMs;
  if (failed) trace.externalFailures++;
  trace.logger.info(
    {
      component: "external_provider",
      provider,
      operation,
      ...correlationFields(trace),
      durationMs: Math.round(durationMs),
      failed,
    },
    "external call completed",
  );
}

export async function measureExternal<T>(
  provider: string,
  operation: string,
  call: () => Promise<T>,
  logger?: Logger,
): Promise<T> {
  const started = performance.now();
  let failed = false;
  try {
    return await call();
  } catch (error) {
    failed = true;
    throw error;
  } finally {
    const durationMs = performance.now() - started;
    if (traces.getStore()) recordExternal(provider, operation, durationMs, failed);
    else
      logger?.info(
        {
          component: "external_provider",
          provider,
          operation,
          durationMs: Math.round(durationMs),
          failed,
        },
        "external call completed",
      );
  }
}

export function recordService(name: string, durationMs: number) {
  const trace = traces.getStore();
  if (!trace) return;
  trace.serviceCalls++;
  trace.serviceDurationMs += durationMs;
  const timing = trace.serviceTimings.get(name) ?? { count: 0, durationMs: 0 };
  timing.count++;
  timing.durationMs += durationMs;
  trace.serviceTimings.set(name, timing);
}

export function measureService<T>(name: string, operation: () => T): T {
  const started = performance.now();
  try {
    const result = operation();
    if (isPromiseLike(result)) {
      return Promise.resolve(result).finally(() =>
        recordService(name, performance.now() - started),
      ) as T;
    }
    recordService(name, performance.now() - started);
    return result;
  } catch (error) {
    recordService(name, performance.now() - started);
    throw error;
  }
}

export function recordSerialization(durationMs: number) {
  const trace = traces.getStore();
  if (!trace) return;
  trace.serializationCalls++;
  trace.serializationDurationMs += durationMs;
}

export function recordQueueEnqueue(durationMs: number, failed: boolean) {
  const trace = traces.getStore();
  if (!trace) return;
  trace.queueEnqueues++;
  trace.queueEnqueueMs += durationMs;
  if (failed) trace.queueEnqueueFailures++;
}
