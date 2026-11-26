function meterOperation(summary: string, role: string, success: number) {
  return {
    tags: ["Internal Operator Administration (M15)"],
    summary,
    description:
      "Private shadow catalog. Requires a signed-in operator with " +
      role +
      ". Mutations require CSRF.",
    responses: {
      [success]: { description: "Private result" },
      400: { description: "Invalid inputs" },
      401: { description: "Authentication required" },
      403: { description: "Meter permission required" },
      409: { description: "Version or state conflict" },
    },
  };
}
export const operatorOpenApiPaths = {
  "/v1/operator/meter/observations/checkpoint": {
    post: meterOperation("Capture or export scoped synthetic evidence", "finance_approver", 200),
  },
  "/v1/operator/meter/observations": {
    get: meterOperation(
      "Read shadow attempts and original-currency cost allocations",
      "finance_approver",
      200,
    ),
  },
  "/v1/operator/meter/observations/invoices": {
    post: meterOperation("Preview or record evidenced invoice lines", "finance_approver", 200),
  },
  "/v1/operator/meter/observations/tariffs": {
    post: meterOperation("Register an effective-dated account tariff", "finance_approver", 201),
  },
  "/v1/operator/meter/workspace": {
    get: meterOperation(
      "Read version history, entitlements and rate cards",
      "Meter read access",
      200,
    ),
  },
  "/v1/operator/meter/preview": {
    post: meterOperation("Compute a decimal shadow preview", "Meter read access", 200),
  },
  "/v1/operator/meter/drafts": {
    post: meterOperation("Create, clone or append a draft version", "catalog_editor", 201),
  },
  "/v1/operator/meter/decisions": {
    post: meterOperation(
      "Approve a draft, archive a version or delete an unused draft",
      "the capability for the requested decision",
      200,
    ),
  },
  "/v1/operator/meter/rates": {
    post: meterOperation("Record a Finance-reviewed draft rate revision", "finance_approver", 201),
  },
  "/v1/operator/meter/stripe-test": {
    get: meterOperation("Inspect test payment evidence", "sandbox_merchant", 200),
  },
  "/v1/operator/meter/stripe-test/mappings": {
    post: meterOperation("Map a signed test price", "sandbox_merchant", 200),
  },
  "/v1/operator/meter/stripe-test/lines": {
    post: meterOperation(
      "Read existing test Checkout Session line evidence",
      "sandbox_merchant",
      200,
    ),
  },
  "/v1/operator/meter/plans": {
    get: {
      tags: ["Internal Operator Administration (M15)"],
      summary: "List private draft plan versions with illustrative v4 cost snapshots",
      responses: {
        200: { description: "Draft versions" },
        401: { description: "Authentication required" },
        403: { description: "Operator required" },
      },
    },
  },
  "/v1/operator/meter/plans/{id}": {
    get: {
      tags: ["Internal Operator Administration (M15)"],
      summary: "Read a private plan version by its immutable ID",
      parameters: [
        { name: "id", in: "path", required: true, schema: { type: "string", format: "uuid" } },
      ],
      responses: {
        200: { description: "Draft version" },
        400: { description: "Invalid ID" },
        401: { description: "Authentication required" },
        403: { description: "Operator required" },
        404: { description: "Unknown version" },
      },
    },
  },
  "/v1/operator/workers": {
    get: {
      tags: ["Internal Operator Administration (M15)"],
      summary: "Read worker heartbeat status",
      description:
        "Returns enabled, running, not reporting, or unavailable status based on recent worker heartbeats. Disabled workers are not expected to report.",
      responses: {
        200: { description: "Worker status returned" },
        401: { description: "Authentication required" },
        403: { description: "Operator access required" },
        503: { description: "Worker status unavailable" },
      },
    },
  },
  "/v1/operator/tenants": {
    get: {
      tags: ["Internal Operator Administration (M15)"],
      summary: "Cross-Tenant Search & Directory (ADM-FR-008)",
      description:
        "Searches and filters customer tenants by name, plan tier, status, credit balance, and project count.",
      parameters: [
        { name: "query", in: "query", schema: { type: "string" } },
        {
          name: "planTier",
          in: "query",
          schema: { type: "string", enum: ["starter", "growth", "enterprise", "all"] },
        },
        {
          name: "status",
          in: "query",
          schema: { type: "string", enum: ["active", "paused", "archived", "all"] },
        },
        { name: "limit", in: "query", schema: { type: "integer", default: 25 } },
        { name: "offset", in: "query", schema: { type: "integer", default: 0 } },
      ],
      responses: {
        200: { description: "Tenants list retrieved successfully" },
        401: { description: "Missing operator credentials" },
        403: { description: "Forbidden" },
      },
    },
  },
  "/v1/operator/tenants/{tenantId}": {
    get: {
      tags: ["Internal Operator Administration (M15)"],
      summary: "Get Deep Tenant Profile (ADM-FR-008)",
      description:
        "Returns deep operational details for a target tenant: projects, subscriptions, balances, and history.",
      parameters: [
        {
          name: "tenantId",
          in: "path",
          required: true,
          schema: { type: "string", format: "uuid" },
        },
      ],
      responses: {
        200: { description: "Tenant details retrieved successfully" },
        404: { description: "Tenant not found" },
      },
    },
  },
  "/v1/operator/tenants/{tenantId}/status": {
    post: {
      tags: ["Internal Operator Administration (M15)"],
      summary: "Update Tenant Status (Pause / Resume / Archive) (ADM-FR-009)",
      description: "Pauses or resumes tenant operations with mandatory operational audit logging.",
      parameters: [
        {
          name: "tenantId",
          in: "path",
          required: true,
          schema: { type: "string", format: "uuid" },
        },
      ],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: {
              type: "object",
              required: ["status", "reason"],
              properties: {
                status: { type: "string", enum: ["active", "paused", "archived"] },
                reason: { type: "string" },
              },
            },
          },
        },
      },
      responses: {
        200: { description: "Tenant status updated successfully" },
        404: { description: "Tenant not found" },
      },
    },
  },
  "/v1/operator/tenants/{tenantId}/credits": {
    post: {
      tags: ["Internal Operator Administration (M15)"],
      summary: "Manual Credit Adjustment (ADM-FR-010)",
      description:
        "Manually adjusts monitoring or crawl credits for a customer tenant with immutable audit logging.",
      parameters: [
        {
          name: "tenantId",
          in: "path",
          required: true,
          schema: { type: "string", format: "uuid" },
        },
      ],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: {
              type: "object",
              required: ["category", "amount", "reason"],
              properties: {
                category: { type: "string", enum: ["monitoring", "crawl"] },
                amount: { type: "integer" },
                reason: { type: "string" },
              },
            },
          },
        },
      },
      responses: {
        200: { description: "Credits adjusted successfully" },
        400: { description: "Invalid amount or parameters" },
      },
    },
  },
  "/v1/operator/queues": {
    get: {
      tags: ["Internal Operator Administration (M15)"],
      summary: "Get Platform Queue Health (ADM-FR-011)",
      description:
        "Returns health statistics and backlog depths across monitoring, grader, crawler, and email queues.",
      parameters: [],
      responses: {
        200: { description: "Queue health statistics retrieved" },
      },
    },
  },
  "/v1/operator/audit-logs": {
    get: {
      tags: ["Internal Operator Administration (M15)"],
      summary: "Query Operator Audit Logs (ADM-FR-012)",
      description: "Returns immutable administrative action history.",
      parameters: [
        { name: "targetTenantId", in: "query", schema: { type: "string", format: "uuid" } },
        { name: "limit", in: "query", schema: { type: "integer", default: 50 } },
        { name: "offset", in: "query", schema: { type: "integer", default: 0 } },
      ],
      responses: {
        200: { description: "Operator audit logs retrieved" },
      },
    },
  },
};
