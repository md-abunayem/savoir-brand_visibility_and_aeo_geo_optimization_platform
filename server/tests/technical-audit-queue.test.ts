import { expect, it, vi } from "vitest";
import type { Pool } from "pg";
import { enqueueTechnicalAudit } from "../src/jobs/technical-audit-queue.js";
import { TechnicalAuditService } from "../src/services/technical/technical-audit.service.js";

it("uses the persisted audit ID as a deterministic BullMQ job ID", async () => {
  const queue = { add: vi.fn().mockResolvedValue(undefined) };
  const job = {
    auditId: "00000000-0000-4000-8000-000000000001",
    tenantId: "00000000-0000-4000-8000-000000000002",
    projectId: "00000000-0000-4000-8000-000000000003",
    userId: "00000000-0000-4000-8000-000000000004",
  };

  await enqueueTechnicalAudit(queue, job);
  await enqueueTechnicalAudit(queue, job);

  expect(queue.add).toHaveBeenCalledTimes(2);
  expect(queue.add).toHaveBeenNthCalledWith(1, "technical-audit", job, {
    jobId: `technical-audit-${job.auditId}`,
  });
  expect(queue.add).toHaveBeenNthCalledWith(2, "technical-audit", job, {
    jobId: `technical-audit-${job.auditId}`,
  });
});

it("queues audits and claims each queued crawl only once", async () => {
  const enqueue = vi.fn().mockResolvedValue(undefined);
  const service = new TechnicalAuditService({} as Pool, { enqueueAudit: enqueue }).forOwner({
    tenantId: "tenant",
    userId: "user",
  });
  const query = vi.spyOn(service as never, "query" as never) as unknown as ReturnType<typeof vi.fn>;
  query
    .mockResolvedValueOnce({ rows: [] })
    .mockResolvedValueOnce({ rows: [{ domain: "example.com" }] })
    .mockResolvedValueOnce({ rows: [] })
    .mockResolvedValueOnce({ rows: [{ id: "audit" }] })
    .mockResolvedValueOnce({
      rows: [{ target_domain: "example.com", crawl_type: "full_site", pages_limit: 5 }],
    })
    .mockResolvedValueOnce({ rows: [] });
  const execute = vi.spyOn(service, "executeAudit").mockResolvedValue(undefined);
  expect(await service.triggerAudit("tenant", "project", { pagesLimit: 5 })).toMatchObject({
    auditId: "audit",
    status: "pending",
  });
  expect(enqueue).toHaveBeenCalledWith({
    auditId: "audit",
    tenantId: "tenant",
    projectId: "project",
    userId: "user",
  });
  expect(execute).not.toHaveBeenCalled();
  await service.runQueuedAudit("audit", "tenant", "project");
  await service.runQueuedAudit("audit", "tenant", "project");
  expect(execute).toHaveBeenCalledTimes(1);
});

it("marks an audit failed when it cannot be queued", async () => {
  const service = new TechnicalAuditService({} as Pool, {
    enqueueAudit: vi.fn().mockRejectedValue(new Error("offline")),
  }).forOwner({ tenantId: "tenant", userId: "user" });
  const query = vi.spyOn(service as never, "query" as never) as unknown as ReturnType<typeof vi.fn>;
  query
    .mockResolvedValueOnce({ rows: [] })
    .mockResolvedValueOnce({ rows: [{ domain: "example.com" }] })
    .mockResolvedValueOnce({ rows: [] })
    .mockResolvedValueOnce({ rows: [{ id: "audit" }] })
    .mockResolvedValueOnce({ rows: [] });
  await expect(service.triggerAudit("tenant", "project")).rejects.toMatchObject({
    code: "AUDIT_QUEUE_UNAVAILABLE",
  });
  expect(query).toHaveBeenLastCalledWith(
    expect.stringContaining("status = 'failed'"),
    expect.arrayContaining(["audit", "tenant", "project"]),
  );
});

it("fails an audit that has stopped reporting progress", async () => {
  const service = new TechnicalAuditService({} as Pool).forOwner({
    tenantId: "tenant",
    userId: "user",
  });
  const query = vi.spyOn(service as never, "query" as never) as unknown as ReturnType<typeof vi.fn>;
  query.mockResolvedValueOnce({ rows: [] }).mockResolvedValueOnce({
    rows: [
      {
        id: "audit",
        tenant_id: "tenant",
        project_id: "project",
        status: "failed",
        error_message:
          "The audit stopped responding before it could finish. Start a new audit to try again.",
        created_at: new Date(),
        updated_at: new Date(),
      },
    ],
  });

  const audit = await service.getLatestAudit("tenant", "project");

  expect(audit?.status).toBe("failed");
  expect(audit?.errorMessage).toContain("Start a new audit");
  expect(query).toHaveBeenNthCalledWith(
    1,
    expect.stringContaining("updated_at < now() - ($4 * interval '1 minute')"),
    expect.arrayContaining(["tenant", "project", expect.any(String), 30]),
  );
});
