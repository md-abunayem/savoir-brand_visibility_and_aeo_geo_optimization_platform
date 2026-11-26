import type { Logger } from "pino";
import { recordRedis, requestTrace } from "./trace.js";

const measuredCommands = new Set([
  "decr",
  "del",
  "eval",
  "evalsha",
  "exists",
  "expire",
  "get",
  "getdel",
  "hdel",
  "hget",
  "hset",
  "incr",
  "mget",
  "ping",
  "set",
  "setex",
  "ttl",
]);

function errorCode(error: unknown) {
  if (!error || typeof error !== "object" || !("code" in error)) return undefined;
  const code = error.code;
  return typeof code === "string" && /^[A-Z0-9_]{1,32}$/.test(code) ? code : undefined;
}

export function instrumentRedis<T extends object>(client: T, logger: Logger, role: string): T {
  return new Proxy(client, {
    get(target, property) {
      const value = Reflect.get(target, property, target);
      if (typeof value !== "function") return value;
      if (typeof property !== "string" || !measuredCommands.has(property.toLowerCase()))
        return value.bind(target);
      return (...args: unknown[]) => {
        const started = performance.now();
        const result = Reflect.apply(value, target, args);
        if (!result || typeof result !== "object" || !("then" in result)) return result;
        return Promise.resolve(result).then(
          (response) => {
            recordRedis(role, property.toLowerCase(), performance.now() - started);
            return response;
          },
          (error: unknown) => {
            const durationMs = performance.now() - started;
            if (requestTrace()) recordRedis(role, property.toLowerCase(), durationMs, error);
            else
              logger.warn(
                {
                  component: "redis",
                  role,
                  operation: property.toLowerCase(),
                  durationMs: Math.round(durationMs),
                  errorCode: errorCode(error),
                  failed: true,
                },
                "redis operation failed",
              );
            throw error;
          },
        );
      };
    },
  });
}
