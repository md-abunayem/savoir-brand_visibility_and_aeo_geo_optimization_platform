import { randomUUID } from "node:crypto";
import { Redis } from "ioredis";
import type { Worker } from "bullmq";
import {
  heartbeatKey,
  HEARTBEAT_WINDOW_MS,
  type WorkerName,
} from "../services/admin/worker-health.service.js";

/** Reports only while all workers and the queue connection are ready. Multiple instances are independent. */
export function startWorkerHeartbeat(
  name: WorkerName,
  redisUrl: string,
  workers: Worker[],
  warn: () => void,
) {
  const redis = new Redis(redisUrl, {
    maxRetriesPerRequest: 1,
    connectTimeout: 3000,
    commandTimeout: 3000,
    enableOfflineQueue: false,
  });
  redis.on("error", warn);
  const id = randomUUID();
  const key = heartbeatKey(name);
  let stopping = false;
  let pending: Promise<void> | undefined;
  const beat = () => {
    if (stopping || pending) return;
    pending = (async () => {
      const clients = await Promise.all(workers.map((worker) => worker.getBackend().client));
      if (
        stopping ||
        redis.status !== "ready" ||
        workers.some((worker) => !worker.isRunning() || worker.isPaused()) ||
        clients.some((client) => client.status !== "ready")
      )
        return;
      const now = Date.now();
      await redis.zadd(key, now, id);
      await redis.zremrangebyscore(key, "-inf", now - HEARTBEAT_WINDOW_MS * 10);
    })()
      .catch(warn)
      .finally(() => {
        pending = undefined;
      });
  };
  beat();
  redis.on("ready", beat);
  const timer = setInterval(beat, 10_000);
  timer.unref();
  return async () => {
    stopping = true;
    clearInterval(timer);
    await pending;
    try {
      if (redis.status === "ready") await redis.zrem(key, id);
    } catch {
      /* Heartbeats expire from the active window. */
    } finally {
      redis.disconnect();
    }
  };
}
