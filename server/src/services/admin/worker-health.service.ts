export const WORKER_NAMES = ["monitoring", "technical-audit", "email", "publishing"] as const;
export type WorkerName = (typeof WORKER_NAMES)[number];
export const HEARTBEAT_WINDOW_MS = 60_000;
export const heartbeatKey = (name: WorkerName) => `savoir:worker-heartbeat:${name}`;

export interface WorkerHealthRedis {
  zcount(key: string, min: number | string, max: number | string): Promise<number>;
  zrevrange(key: string, start: number, stop: number, withScores: "WITHSCORES"): Promise<string[]>;
}
export type WorkerHealth = {
  name: WorkerName;
  status: "running" | "not_reporting" | "disabled" | "unavailable";
  instances: number | null;
  lastHeartbeat: string | null;
};

export function createWorkerHealthService(
  redis: WorkerHealthRedis | undefined,
  enabled: Record<WorkerName, boolean>,
) {
  return {
    async list(): Promise<WorkerHealth[]> {
      return Promise.all(
        WORKER_NAMES.map(async (name): Promise<WorkerHealth> => {
          if (!enabled[name])
            return { name, status: "disabled", instances: 0, lastHeartbeat: null };
          if (!redis) return { name, status: "unavailable", instances: null, lastHeartbeat: null };
          try {
            const [count, latest] = await Promise.all([
              redis.zcount(heartbeatKey(name), Date.now() - HEARTBEAT_WINDOW_MS, "+inf"),
              redis.zrevrange(heartbeatKey(name), 0, 0, "WITHSCORES"),
            ]);
            const timestamp = Number(latest[1]);
            return {
              name,
              status: count > 0 ? "running" : "not_reporting",
              instances: count,
              lastHeartbeat:
                Number.isFinite(timestamp) && timestamp > 0 && timestamp <= 8640000000000000
                  ? new Date(timestamp).toISOString()
                  : null,
            };
          } catch {
            return { name, status: "unavailable", instances: null, lastHeartbeat: null };
          }
        }),
      );
    },
  };
}
export type WorkerHealthService = ReturnType<typeof createWorkerHealthService>;
