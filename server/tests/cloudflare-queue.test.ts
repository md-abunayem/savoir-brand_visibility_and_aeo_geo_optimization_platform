import { expect, it, vi } from "vitest";
import { cloudflareQueue } from "../src/jobs/cloudflare-queue.js";

it("converts BullMQ delays to Cloudflare seconds and bounds transport delay", async () => {
  const send = vi.fn().mockResolvedValue(undefined);
  const queue = cloudflareQueue({ send });
  await queue.add("monitoring-request", { runId: "example" }, { delay: 1501 });
  expect(send).toHaveBeenLastCalledWith(
    { name: "monitoring-request", data: { runId: "example" } },
    { delaySeconds: 2 },
  );
  await queue.add("publish", {}, { delay: 86400000 });
  expect(send).toHaveBeenLastCalledWith({ name: "publish", data: {} }, { delaySeconds: 43200 });
});
it("propagates enqueue failures so the durable outbox can recover", async () => {
  const queue = cloudflareQueue({ send: vi.fn().mockRejectedValue(new Error("unavailable")) });
  await expect(queue.add("monitoring-request", {})).rejects.toThrow("unavailable");
});
