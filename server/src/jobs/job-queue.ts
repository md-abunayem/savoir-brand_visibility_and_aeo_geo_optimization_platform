/** Transport-neutral interface: PostgreSQL owns job claims and idempotency. */
export interface JobQueue {
  add(
    name: string,
    data: unknown,
    options?: {
      jobId?: string;
      delay?: number;
      attempts?: number;
      removeOnComplete?: boolean;
      removeOnFail?: boolean | { count: number };
    },
  ): Promise<unknown>;
}
export interface DispatchQueue extends JobQueue {
  getJob(
    id: string,
  ): Promise<{ getState(): Promise<string>; remove(): Promise<unknown> } | undefined>;
}
