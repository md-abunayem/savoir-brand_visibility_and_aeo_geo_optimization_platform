import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { createDatabaseFixture } from "./database-fixture.js";
import { MemoryService } from "../../src/services/memory/memory.service.js";

let fixture: Awaited<ReturnType<typeof createDatabaseFixture>>;
const tenantId = randomUUID(),
  userId = randomUUID(),
  project = randomUUID();
const values = Array(768).fill(0.25);
beforeAll(async () => {
  fixture = await createDatabaseFixture();
  await fixture.database.query(
    "INSERT INTO users(id,name,email,email_verified_at) VALUES($1,'test','memory@test.invalid',now())",
    [userId],
  );
  await fixture.database.query("INSERT INTO tenants(id,name) VALUES($1,'test')", [tenantId]);
  await fixture.database.query(
    "INSERT INTO memberships(tenant_id,user_id,role) VALUES($1,$2,'owner')",
    [tenantId, userId],
  );
  await fixture.database.query(
    "INSERT INTO projects(id,tenant_id,brand_name,domain,status) VALUES($1,$2,'test','test.invalid','active')",
    [project, tenantId],
  );
}, 180000);
afterAll(async () => {
  vi.unstubAllGlobals();
  await fixture?.close();
});

it("validates raw SDK responses and isolates legacy writes from cosine search", async () => {
  const svc = new MemoryService(fixture.runtime, { userId, tenantId }, "offline");
  let raw: Record<string, unknown> = { modelVersion: "other" };
  const transport = vi.fn(async () => Response.json({ ...raw, embeddings: [{ values }] }));
  vi.stubGlobal("fetch", transport);
  const data = { brandVoice: "fixture", approvalStatus: "approved" as const };
  await expect(svc.saveBrandMemory(project, data)).rejects.toMatchObject({
    code: "MEMORY_EMBEDDING_INVALID",
  });
  expect((await fixture.database.query("SELECT id FROM brand_memory")).rows).toEqual([]);
  raw = { modelVersion: "models/text-embedding-004" };
  const { id } = await svc.saveBrandMemory(project, data);
  const metadata = async () =>
    (
      await fixture.database.query(
        "SELECT embedding_returned_model,embedding_revision,embedding_space FROM brand_memory WHERE id=$1",
        [id],
      )
    ).rows[0];
  const initial = await metadata();
  expect(initial.embedding_returned_model).toBe("text-embedding-004");
  expect((await svc.searchRelevantFacts(project, "fixture")).map((r) => r.id)).toEqual([id]);
  raw = {};
  await svc.saveBrandMemory(project, { ...data, brandVoice: "new facts" }, id);
  const revised = await metadata();
  expect(revised.embedding_revision).not.toBe(initial.embedding_revision);
  expect(revised.embedding_returned_model).toBeNull();
  const beforeReplay = transport.mock.calls.length;
  await svc.saveBrandMemory(project, { ...data, brandVoice: "new facts" }, id);
  expect(await metadata()).toEqual(revised);
  expect(transport).toHaveBeenCalledTimes(beforeReplay);
  expect((await fixture.database.query("SELECT id FROM brand_memory")).rows).toEqual([{ id }]);
  let started!: () => void, resume!: () => void;
  const inFlight = new Promise<void>((resolve) => {
    started = resolve;
  });
  const release = new Promise<void>((resolve) => {
    resume = resolve;
  });
  transport.mockImplementationOnce(async () => {
    started();
    await release;
    return Response.json({ embeddings: [{ values }] });
  });
  const stale = svc.saveBrandMemory(project, { ...data, brandVoice: "stale" }, id);
  await inFlight;
  try {
    await svc.saveBrandMemory(project, { ...data, brandVoice: "winner" }, id);
  } finally {
    resume();
  }
  await expect(stale).rejects.toMatchObject({ code: "MEMORY_REVISION_CONFLICT" });
  expect((await svc.getApprovedBrandRules(project))[0]?.facts.brandVoice).toBe("winner");
  // An older application updates the facts or vector without a fresh identity stamp.
  await fixture.database.query("UPDATE brand_memory SET brand_voice='legacy edit' WHERE id=$1", [
    id,
  ]);
  expect((await metadata()).embedding_space).toBeNull();
  expect(await svc.searchRelevantFacts(project, "fixture")).toEqual([]);
  expect((await svc.getApprovedBrandRules(project)).map((r) => r.id)).toEqual([id]);
  const foreign = new MemoryService(fixture.runtime, { userId, tenantId: randomUUID() }, "offline");
  const count = transport.mock.calls.length;
  await expect(foreign.searchRelevantFacts(project, "fixture")).rejects.toThrow();
  expect(transport).toHaveBeenCalledTimes(count);
});
