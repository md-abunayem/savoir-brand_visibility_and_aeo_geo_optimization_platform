import { createHash, randomUUID } from "node:crypto";
import type { Logger } from "pino";
import { recordCacheResult } from "../observability/trace.js";

const CACHE_PREFIX = "savoir:dashboard:v1";
const METRICS_VERSION = "dashboard-metrics-v1";
const FRESH_FOR_MS = 15_000;
const STALE_FOR_MS = 60_000;
const LOCK_FOR_MS = 10_000;
const LOCK_WAIT_MS = 2_000;

export function sharesRedisEndpoint(first: string, second: string): boolean {
  const a = new URL(first);
  const b = new URL(second);
  const aPort = a.port || (a.protocol === "rediss:" ? "6380" : "6379");
  const bPort = b.port || (b.protocol === "rediss:" ? "6380" : "6379");
  return a.hostname.toLowerCase() === b.hostname.toLowerCase() && aPort === bPort;
}

type CacheIdentity = {
  userId: string;
  tenantId: string;
  projectId: string;
  role?: string;
  dimensions?: unknown;
};

type CacheEntry<T> = {
  freshUntil: number;
  value: T;
};

export interface DashboardCacheRedis {
  get(key: string): Promise<string | null>;
  set(key: string, value: string, expiryMode: "PX", milliseconds: number): Promise<"OK" | null>;
  set(
    key: string,
    value: string,
    expiryMode: "PX",
    milliseconds: number,
    setMode: "NX",
  ): Promise<"OK" | null>;
  del(key: string): Promise<number>;
  exists(key: string): Promise<number>;
  incr(key: string): Promise<number>;
  expire(key: string, seconds: number): Promise<number>;
  eval(script: string, numberOfKeys: number, ...args: string[]): Promise<unknown>;
}

export class DashboardCache {
  private readonly inFlight = new Map<string, Promise<unknown>>();

  constructor(
    private readonly redis: DashboardCacheRedis,
    private readonly logger: Logger,
    private readonly now = Date.now,
  ) {}

  async getOrLoad<T>(
    identity: CacheIdentity,
    load: () => Promise<T>,
    onStale?: () => void,
  ): Promise<T> {
    const revisionKey = this.revisionKey(identity.tenantId, identity.projectId);
    let revision: string;
    try {
      revision = (await this.redis.get(revisionKey)) ?? "0";
    } catch {
      this.cacheFailure("revision_read");
      recordCacheResult("dashboard_redis", false);
      return this.coalesce(this.identityHash(identity), load);
    }

    const responseKey = this.responseKey(identity, revision);
    let entry: CacheEntry<T> | null = null;
    try {
      const serialized = await this.redis.get(responseKey);
      if (serialized) {
        const parsed: unknown = JSON.parse(serialized);
        if (
          parsed &&
          typeof parsed === "object" &&
          "freshUntil" in parsed &&
          typeof parsed.freshUntil === "number" &&
          "value" in parsed
        ) {
          entry = parsed as CacheEntry<T>;
        } else {
          await this.redis.del(responseKey);
        }
      }
    } catch {
      this.cacheFailure("read");
    }

    if (entry) {
      recordCacheResult("dashboard_redis", true);
      if (entry.freshUntil > this.now()) return entry.value;
      onStale?.();
      this.refresh(responseKey, identity, revision, load);
      return entry.value;
    }

    recordCacheResult("dashboard_redis", false);
    return this.coalesce(responseKey, async () => {
      const lockKey = `${responseKey}:lock`;
      const token = randomUUID();
      let acquired = false;
      try {
        acquired = (await this.redis.set(lockKey, token, "PX", LOCK_FOR_MS, "NX")) === "OK";
        if (!acquired) {
          const until = this.now() + LOCK_WAIT_MS;
          while (this.now() < until) {
            await new Promise((resolve) => setTimeout(resolve, 50));
            const serialized = await this.redis.get(responseKey);
            if (serialized) {
              const shared = JSON.parse(serialized) as CacheEntry<T>;
              if (shared && typeof shared.freshUntil === "number" && "value" in shared)
                return shared.value;
            }
            if (!(await this.redis.exists(lockKey))) break;
          }
          acquired = (await this.redis.set(lockKey, token, "PX", LOCK_FOR_MS, "NX")) === "OK";
        }
      } catch {
        this.cacheFailure("lock");
      }

      try {
        const value = await load();
        await this.write(responseKey, value);
        return value;
      } finally {
        if (acquired) {
          try {
            await this.redis.eval(
              "if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('del', KEYS[1]) else return 0 end",
              1,
              lockKey,
              token,
            );
          } catch {
            this.cacheFailure("lock_release");
          }
        }
      }
    });
  }

  async invalidateProject(tenantId: string, projectId: string): Promise<void> {
    try {
      const key = this.revisionKey(tenantId, projectId);
      await this.redis.incr(key);
      await this.redis.expire(key, 30 * 24 * 60 * 60);
    } catch {
      this.cacheFailure("invalidate");
    }
  }

  private refresh<T>(
    key: string,
    identity: CacheIdentity,
    revision: string,
    load: () => Promise<T>,
  ) {
    const lockKey = `${key}:lock`;
    const token = randomUUID();
    const refresh = this.coalesce(key, async () => {
      let acquired: boolean;
      try {
        acquired = (await this.redis.set(lockKey, token, "PX", LOCK_FOR_MS, "NX")) === "OK";
      } catch {
        this.cacheFailure("refresh_lock");
        return;
      }
      if (!acquired) return;
      try {
        const value = await load();
        const currentRevision = await this.redis.get(
          this.revisionKey(identity.tenantId, identity.projectId),
        );
        if ((currentRevision ?? "0") === revision) await this.write(key, value);
      } finally {
        try {
          await this.redis.eval(
            "if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('del', KEYS[1]) else return 0 end",
            1,
            lockKey,
            token,
          );
        } catch {
          this.cacheFailure("refresh_lock_release");
        }
      }
    });
    void refresh.catch(() => this.cacheFailure("refresh"));
  }

  private async write<T>(key: string, value: T): Promise<void> {
    try {
      const entry: CacheEntry<T> = { freshUntil: this.now() + FRESH_FOR_MS, value };
      await this.redis.set(key, JSON.stringify(entry), "PX", FRESH_FOR_MS + STALE_FOR_MS);
    } catch {
      this.cacheFailure("write");
    }
  }

  private coalesce<T>(key: string, load: () => Promise<T>): Promise<T> {
    const pending = this.inFlight.get(key);
    if (pending) return pending as Promise<T>;
    const result = load().finally(() => this.inFlight.delete(key));
    this.inFlight.set(key, result);
    return result;
  }

  private revisionKey(tenantId: string, projectId: string) {
    return `${CACHE_PREFIX}:revision:${this.digest(`${tenantId}:${projectId}`)}`;
  }

  private responseKey(identity: CacheIdentity, revision: string) {
    const keyIdentity = { ...identity, metricsVersion: METRICS_VERSION, revision };
    return `${CACHE_PREFIX}:response:${this.identityHash(keyIdentity)}`;
  }

  private identityHash(identity: unknown) {
    return createHash("sha256").update(JSON.stringify(identity)).digest("hex");
  }

  private digest(value: string) {
    return createHash("sha256").update(value).digest("hex");
  }

  private cacheFailure(operation: string) {
    this.logger.warn(
      { component: "dashboard_cache", operation },
      "dashboard cache unavailable; using persisted data",
    );
  }
}
