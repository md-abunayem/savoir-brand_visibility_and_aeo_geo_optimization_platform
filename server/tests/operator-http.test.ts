import { describe, expect, it, vi } from "vitest";
import request from "supertest";
import { createApp } from "../src/app.js";
import { ApiError } from "../src/utils/ApiError.js";
import { createLogger } from "../src/config/logger.js";

const userId = "11111111-1111-4111-8111-111111111111";
const tenantId = "22222222-2222-4222-8222-222222222222";
function setup(role?: "operator", finance = false) {
  const searchTenants = vi.fn().mockResolvedValue({ tenants: [], totalCount: 0 });
  const updateTenantStatus = vi.fn().mockResolvedValue({});
  const app = createApp({
    operator: {
      meter: {
        authorize: vi.fn(async (_actor: string, capability?: string) => {
          if (capability === "finance_approver" && !finance)
            throw new ApiError(403, "Finance access required");
          return finance ? ["finance_approver"] : ["catalog_editor"];
        }),
      },
      shadow: {
        overview: vi
          .fn()
          .mockResolvedValue({ observations: [], allocations: [], tariffs: [], next: null }),
      },
      searchTenants,
      listMeterPlanVersions: vi.fn(async (id?: string) =>
        !id || id === tenantId ? [{ id: tenantId, status: "draft" }] : [],
      ),
      updateTenantStatus,
      getTenantDetail: vi.fn().mockResolvedValue({ tenant: { id: tenantId } }),
    } as never,
    workerHealth: {
      list: vi
        .fn()
        .mockResolvedValue([
          { name: "monitoring", status: "running", instances: 1, lastHeartbeat: null },
        ]),
    },
    marketingProjectId: tenantId,
    origins: [],
    logger: createLogger("silent"),
    readiness: async () => ({
      ready: true,
      checks: { database: "up", redis: "up", storage: "up" },
    }),
    auth: {
      service: { authenticate: vi.fn().mockResolvedValue({ id: userId, role }) } as never,
      limiter: { consume: vi.fn().mockResolvedValue({ allowed: true }) },
      csrfSecret: "s".repeat(64),
      secureCookies: false,
    },
  });
  return { app, searchTenants, updateTenantStatus };
}
describe("operator session authorization", () => {
  it("only exposes draft catalog and version details to operator sessions", async () => {
    const path = "/v1/operator/meter/plans";
    const customer = setup().app;
    const operator = setup("operator").app;
    for (const uri of [path, path + "/" + tenantId]) {
      expect((await request(customer).get(uri)).status).toBe(401);
      expect((await request(customer).get(uri).set("Cookie", "savoir_access=test")).status).toBe(
        403,
      );
      const result = await request(operator).get(uri).set("Cookie", "savoir_access=test");
      expect(result.status).toBe(200);
      expect(result.headers["cache-control"]).toBe("no-store");
      expect(uri === path ? result.body.data[0] : result.body.data).toMatchObject({
        id: tenantId,
        status: "draft",
      });
    }
    expect(
      (
        await request(operator)
          .get(path + "/invalid")
          .set("Cookie", "savoir_access=test")
      ).status,
    ).toBe(400);
    expect(
      (
        await request(operator)
          .get(path + "/" + userId)
          .set("Cookie", "savoir_access=test")
      ).status,
    ).toBe(404);
  });
  it("denies customers on every simulation and mutation endpoint before inspecting private inputs", async () => {
    const customer = setup().app;
    for (const path of [
      "workspace",
      "preview",
      "drafts",
      "decisions",
      "rates",
      "observations",
      "observations/invoices",
      "observations/tariffs",
    ]) {
      const req =
        path === "workspace" || path === "observations"
          ? request(customer).get("/v1/operator/meter/" + path)
          : request(customer).post("/v1/operator/meter/" + path);
      const response = await req.set("Cookie", "savoir_access=test");
      expect(response.status).toBe(403);
      expect(response.headers["cache-control"]).toBe("no-store");
      expect(response.text).not.toContain("gpt-6-luna");
    }
  });
  it("restricts provider observations to Finance operators", async () => {
    const path = "/v1/operator/meter/observations";
    expect(
      (await request(setup("operator").app).get(path).set("Cookie", "savoir_access=test")).status,
    ).toBe(403);
    const allowed = await request(setup("operator", true).app)
      .get(path)
      .set("Cookie", "savoir_access=test");
    expect(allowed.status).toBe(200);
    expect(allowed.headers["cache-control"]).toBe("no-store");
  });
  it("protects organization details and validates organization IDs", async () => {
    const customer = setup().app;
    expect((await request(customer).get(`/v1/operator/tenants/${tenantId}`)).status).toBe(401);
    expect(
      (
        await request(customer)
          .get(`/v1/operator/tenants/${tenantId}`)
          .set("Cookie", "savoir_access=test")
      ).status,
    ).toBe(403);
    const operator = setup("operator").app;
    expect(
      (
        await request(operator)
          .get("/v1/operator/tenants/invalid")
          .set("Cookie", "savoir_access=test")
      ).status,
    ).toBe(400);
    const result = await request(operator)
      .get(`/v1/operator/tenants/${tenantId}`)
      .set("Cookie", "savoir_access=test");
    expect(result.status).toBe(200);
    expect(result.body.data.tenant.id).toBe(tenantId);
  });
  it("rejects a shared key without a session and denies ordinary users", async () => {
    const { app, searchTenants } = setup();
    expect(
      (
        await request(app)
          .get("/v1/operator/tenants")
          .set("X-Operator-Key", "savoir-operator-secret-2026")
      ).status,
    ).toBe(401);
    expect(
      (await request(app).get("/v1/operator/tenants").set("Cookie", "savoir_access=test")).status,
    ).toBe(403);
    expect(searchTenants).not.toHaveBeenCalled();
  });
  it("requires CSRF and attributes changes to the authenticated operator", async () => {
    const { app, updateTenantStatus } = setup("operator");
    const path = `/v1/operator/tenants/${tenantId}/status`;
    const body = { status: "paused", reason: "Customer requested pause" };
    expect(
      (await request(app).post(path).set("Cookie", "savoir_access=test").send(body)).status,
    ).toBe(403);
    const csrf = await request(app).get("/v1/auth/csrf");
    const token = csrf.body.data.csrfToken;
    const result = await request(app)
      .post(path)
      .set("Cookie", `savoir_access=test; savoir_csrf=${token}`)
      .set("X-CSRF-Token", token)
      .send(body);
    expect(result.status).toBe(200);
    expect(updateTenantStatus).toHaveBeenCalledWith(
      expect.objectContaining({ operatorId: userId, targetTenantId: tenantId }),
    );
    const project = await request(app)
      .get("/v1/operator/marketing-project")
      .set("Cookie", "savoir_access=test");
    expect(project.body.data.projectId).toBe(tenantId);
  });
  it("requires an operator session and CSRF before managing website content", async () => {
    const { app } = setup();
    expect((await request(app).get("/v1/operator/website-content")).status).toBe(401);
    expect(
      (await request(app).get("/v1/operator/website-content").set("Cookie", "savoir_access=test"))
        .status,
    ).toBe(403);
    const operator = setup("operator").app;
    expect(
      (
        await request(operator)
          .post("/v1/operator/website-content")
          .set("Cookie", "savoir_access=test")
          .send({})
      ).status,
    ).toBe(403);
  });
  it("restricts worker telemetry to authenticated operators", async () => {
    const customer = setup().app;
    expect((await request(customer).get("/v1/operator/workers")).status).toBe(401);
    expect(
      (await request(customer).get("/v1/operator/workers").set("Cookie", "savoir_access=test"))
        .status,
    ).toBe(403);
    const operator = setup("operator").app;
    const result = await request(operator)
      .get("/v1/operator/workers")
      .set("Cookie", "savoir_access=test");
    expect(result.status).toBe(200);
    expect(result.body.data[0].status).toBe("running");
  });
});
