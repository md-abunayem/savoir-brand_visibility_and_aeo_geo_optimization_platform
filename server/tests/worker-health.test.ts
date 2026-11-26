import { describe, expect, it, vi } from "vitest";
import {
  createWorkerHealthService,
  heartbeatKey,
  type WorkerHealthRedis,
} from "../src/services/admin/worker-health.service.js";

describe("worker health", () => {
  it("separates reporting, missing, disabled and unavailable workers", async () => {
    const redis: WorkerHealthRedis = {
      zcount: vi.fn(async (key) => {
        if (key === heartbeatKey("publishing")) throw new Error("redis failure");
        return key === heartbeatKey("monitoring") ? 2 : 0;
      }),
      zrevrange: vi.fn(async (key) =>
        key === heartbeatKey("monitoring") ? ["instance", String(Date.now())] : [],
      ),
    };
    const service = createWorkerHealthService(redis, {
      monitoring: true,
      "technical-audit": true,
      email: false,
      publishing: true,
    });
    const result = await service.list();
    expect(result).toEqual([
      expect.objectContaining({
        name: "monitoring",
        status: "running",
        instances: 2,
        lastHeartbeat: expect.any(String),
      }),
      expect.objectContaining({ name: "technical-audit", status: "not_reporting", instances: 0 }),
      expect.objectContaining({ name: "email", status: "disabled" }),
      expect.objectContaining({ name: "publishing", status: "unavailable", instances: null }),
    ]);
    expect(redis.zcount).not.toHaveBeenCalledWith(
      heartbeatKey("email"),
      expect.anything(),
      expect.anything(),
    );
  });
  it("does not report enabled workers as healthy when Redis is unavailable", async () => {
    const service = createWorkerHealthService(undefined, {
      monitoring: true,
      "technical-audit": true,
      email: false,
      publishing: false,
    });
    expect((await service.list()).map((item) => item.status)).toEqual([
      "unavailable",
      "unavailable",
      "disabled",
      "disabled",
    ]);
  });
});
