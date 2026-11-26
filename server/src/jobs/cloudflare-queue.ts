import type { DispatchQueue } from "./job-queue.js";

export interface PlatformJob {
  name: string;
  data: unknown;
}
export interface QueueSender {
  send(body: PlatformJob, options: { delaySeconds: number }): Promise<unknown>;
}
export function cloudflareQueue(queue: QueueSender): DispatchQueue {
  return {
    // Cloudflare delivery is at-least-once. PostgreSQL claims provide idempotency.
    async getJob() {
      return undefined;
    },
    async add(name, data, options) {
      await queue.send(
        { name, data },
        {
          delaySeconds: Math.min(43200, Math.max(0, Math.ceil((options?.delay ?? 0) / 1000))),
        },
      );
    },
  };
}
