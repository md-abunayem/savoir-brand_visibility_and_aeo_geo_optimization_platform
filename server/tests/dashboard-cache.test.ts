import { describe, expect, it, vi } from "vitest";
import {
  DashboardCache,
  sharesRedisEndpoint,
  type DashboardCacheRedis,
} from "../src/services/dashboard-cache.js";
import type { Logger } from "pino";

class MemoryRedis implements DashboardCacheRedis {
  private readonly values = new Map<string, { value: string; expiresAt: number }>();
  fail = false;

  constructor(private readonly now: () => number) {}

  async get(key: string) {
    this.checkFailure();
    const entry = this.values.get(key);
    if (!entry || entry.expiresAt <= this.now()) {
      this.values.delete(key);
      return null;
    }
    return entry.value;
  }

  async set(
    key: string,
    value: string,
    _expiryMode: "PX",
    milliseconds: number,
    setMode?: "NX",
  ): Promise<"OK" | null> {
    this.checkFailure();
    const existing = this.values.get(key);
    if (setMode === "NX" && existing && existing.expiresAt > this.now()) return null;
    if (existing && existing.expiresAt <= this.now()) this.values.delete(key);
    this.values.set(key, { value, expiresAt: this.now() + milliseconds });
    return "OK";
  }

  async del(key: string) {
    this.checkFailure();
    return Number(this.values.delete(key));
  }

  async exists(key: string) {
    this.checkFailure();
    return Number(Boolean(await this.get(key)));
  }

  async incr(key: string) {
    this.checkFailure();
    const current = Number((await this.get(key)) ?? "0") + 1;
    this.values.set(key, { value: String(current), expiresAt: Number.POSITIVE_INFINITY });
    return current;
  }

  async expire(key: string, seconds: number) {
    this.checkFailure();
    const entry = this.values.get(key);
    if (!entry) return 0;
    entry.expiresAt = this.now() + seconds * 1000;
    return 1;
  }

  async eval(_script: string, _numberOfKeys: number, lockKey: string, token: string) {
    this.checkFailure();
    if ((await this.get(lockKey)) === token) return this.del(lockKey);
    return 0;
  }

  private checkFailure() {
    if (this.fail) throw new Error("Redis unavailable");
  }
}

describe("DashboardCache", () => {
  it("recognizes shared Redis endpoints even when database paths differ", () => {
    expect(sharesRedisEndpoint("redis://cache.local:6379/0", "redis://cache.local:6379/1")).toBe(
      true,
    );
    expect(sharesRedisEndpoint("redis://cache.local:6380", "redis://queue.local:6379")).toBe(false);
  });

  it("serves fresh entries, separates tenants, and invalidates a project", async () => {
    let now = 1_000;
    const redis = new MemoryRedis(() => now);
    const cache = new DashboardCache(redis, { warn: vi.fn() } as unknown as Logger, () => now);
    const identity = {
      userId: "user-1",
      tenantId: "tenant-1",
      projectId: "project-1",
      dimensions: { days: 7 },
    };
    const firstLoader = vi.fn(async () => ({ value: 1 }));

    await expect(cache.getOrLoad(identity, firstLoader)).resolves.toEqual({ value: 1 });
    await expect(cache.getOrLoad(identity, async () => ({ value: 2 }))).resolves.toEqual({
      value: 1,
    });
    expect(firstLoader).toHaveBeenCalledTimes(1);

    await expect(
      cache.getOrLoad({ ...identity, tenantId: "tenant-2" }, async () => ({ value: 3 })),
    ).resolves.toEqual({ value: 3 });

    await cache.invalidateProject(identity.tenantId, identity.projectId);
    await expect(cache.getOrLoad(identity, async () => ({ value: 4 }))).resolves.toEqual({
      value: 4,
    });
    now += 75_001;
    await expect(cache.getOrLoad(identity, async () => ({ value: 5 }))).resolves.toEqual({
      value: 5,
    });
  });

  it("coalesces concurrent misses and serves stale data while revalidating", async () => {
    let now = 10_000;
    const redis = new MemoryRedis(() => now);
    const logger = { warn: vi.fn() } as unknown as Logger;
    const cache = new DashboardCache(redis, logger, () => now);
    const secondCache = new DashboardCache(redis, logger, () => now);
    const identity = { userId: "u", tenantId: "t", projectId: "p" };
    let loads = 0;
    const slowLoad = async () => {
      loads++;
      await new Promise((resolve) => setTimeout(resolve, 10));
      return loads;
    };
    const [first, concurrent] = await Promise.all([
      cache.getOrLoad(identity, slowLoad),
      secondCache.getOrLoad(identity, slowLoad),
    ]);
    expect(first).toBe(1);
    expect(concurrent).toBe(1);
    expect(loads).toBe(1);

    now += 15_001;
    let stale = false;
    await expect(
      cache.getOrLoad(identity, slowLoad, () => {
        stale = true;
      }),
    ).resolves.toBe(1);
    expect(stale).toBe(true);
    await new Promise((resolve) => setTimeout(resolve, 20));
    await expect(cache.getOrLoad(identity, slowLoad)).resolves.toBe(2);
  });

  it("falls back to the persisted loader when Redis fails", async () => {
    const redis = new MemoryRedis(Date.now);
    const logger = { warn: vi.fn() };
    const cache = new DashboardCache(redis, logger as unknown as Logger);
    redis.fail = true;
    const loader = vi.fn(async () => ({ persisted: true }));

    await expect(
      cache.getOrLoad({ userId: "u", tenantId: "t", projectId: "p" }, loader),
    ).resolves.toEqual({ persisted: true });
    expect(loader).toHaveBeenCalledOnce();
    expect(logger.warn).toHaveBeenCalled();
  });
});
