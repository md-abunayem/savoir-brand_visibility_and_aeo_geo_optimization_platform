import { Router } from "express";
import type { Request, Response } from "express";
import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { authenticate } from "../middlewares/auth.middleware.js";
import { createCsrf } from "../middlewares/csrf.middleware.js";
import { ApiError } from "../utils/ApiError.js";
import type { AuthRouteOptions } from "./auth.routes.js";
import {
  searchTenantsInput,
  updateTenantStatusInput,
  adjustCreditsInput,
  listAuditLogsInput,
} from "../validations/operator.validation.js";
import type { OperatorService } from "../services/admin/operator.service.js";
import type { WorkerHealthService } from "../services/admin/worker-health.service.js";
import { z } from "zod";

const secureUrl = z
  .string()
  .url()
  .max(2048)
  .refine((value) => {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password;
  }, "Use an HTTPS URL without credentials");
const websiteContentInput = z.object({
  platform: z.enum(["instagram", "linkedin", "facebook", "youtube", "other"]),
  title: z.string().trim().min(1).max(180),
  description: z.string().trim().max(1000),
  sourceUrl: secureUrl,
  imageUrl: secureUrl.nullable().optional(),
  published: z.boolean(),
});

export function createOperatorRoutes(
  operatorService: OperatorService,
  auth: AuthRouteOptions,
  marketingProjectId?: string,
  workerHealth?: WorkerHealthService,
): Router {
  const router = Router();

  router.use((_req, res, next) => {
    res.setHeader("Cache-Control", "no-store");
    next();
  });
  router.use(authenticate(auth.service));
  router.use((_req, res, next) => {
    if (res.locals.user.role !== "operator")
      return next(new ApiError(403, "Operator access required", "OPERATOR_FORBIDDEN"));
    next();
  });
  const csrf = createCsrf(auth.csrfSecret, auth.secureCookies);
  router.use((req, res, next) => (req.method === "GET" ? next() : csrf.verify(req, res, next)));
  router.use(
    "/meter",
    asyncHandler(async (_req, res, next) => {
      await operatorService.meter.authorize(res.locals.user.id);
      next();
    }),
  );
  router.use(
    "/meter/observations",
    asyncHandler(async (_req, res, next) => {
      await operatorService.meter.authorize(res.locals.user.id, "finance_approver");
      next();
    }),
  );
  router.post(
    "/meter/observations/checkpoint",
    asyncHandler(async (req, res) => {
      res.json(
        new ApiResponse(
          200,
          "Scoped reconciliation checkpoint",
          await operatorService.shadow.checkpoint(res.locals.user.id, req.body),
        ),
      );
    }),
  );
  router.get(
    "/meter/observations",
    asyncHandler(async (req, res) => {
      res.json(
        new ApiResponse(
          200,
          "Shadow observations",
          await operatorService.shadow.overview(req.query),
        ),
      );
    }),
  );
  router.post(
    "/meter/observations/invoices",
    asyncHandler(async (req, res) => {
      res.json(
        new ApiResponse(
          200,
          "Invoice import",
          await operatorService.shadow.import(res.locals.user.id, req.body),
        ),
      );
    }),
  );
  router.post(
    "/meter/observations/tariffs",
    asyncHandler(async (req, res) => {
      res
        .status(201)
        .json(
          new ApiResponse(
            201,
            "Evidence-backed tariff",
            await operatorService.shadow.register(res.locals.user.id, req.body),
          ),
        );
    }),
  );
  router.use(
    "/meter/stripe-test",
    asyncHandler(async (_req, res, next) => {
      await operatorService.meter.authorize(res.locals.user.id, "sandbox_merchant");
      next();
    }),
  );
  router.get(
    "/meter/stripe-test",
    asyncHandler(async (_req, res) => {
      res.json(
        new ApiResponse(200, "Test reconciliation", await operatorService.sandbox.overview()),
      );
    }),
  );
  router.post(
    "/meter/stripe-test/lines",
    asyncHandler(async (req, res) => {
      res.json(
        new ApiResponse(
          200,
          "Test checkout evidence",
          await operatorService.sandbox.readLines(res.locals.user.id, req.body),
        ),
      );
    }),
  );
  router.post(
    "/meter/stripe-test/mappings",
    asyncHandler(async (req, res) => {
      res.json(
        new ApiResponse(
          200,
          "Sandbox mapping",
          await operatorService.sandbox.map(res.locals.user.id, req.body),
        ),
      );
    }),
  );
  router.get(
    "/meter/workspace",
    asyncHandler(async (_req, res) => {
      res.json(
        new ApiResponse(
          200,
          "Private catalog",
          await operatorService.meter.workspace(res.locals.user.id),
        ),
      );
    }),
  );
  router.post(
    "/meter/preview",
    asyncHandler(async (req, res) => {
      res.json(new ApiResponse(200, "Modeled cost", await operatorService.meter.preview(req.body)));
    }),
  );
  router.post(
    "/meter/drafts",
    asyncHandler(async (req, res) => {
      res
        .status(201)
        .json(
          new ApiResponse(
            201,
            "Draft saved",
            await operatorService.meter.save(res.locals.user.id, req.body),
          ),
        );
    }),
  );
  router.post(
    "/meter/decisions",
    asyncHandler(async (req, res) => {
      res.json(
        new ApiResponse(
          200,
          "Decision recorded",
          await operatorService.meter.decide(res.locals.user.id, req.body),
        ),
      );
    }),
  );
  router.post(
    "/meter/rates",
    asyncHandler(async (req, res) => {
      res
        .status(201)
        .json(
          new ApiResponse(
            201,
            "Rate card recorded",
            await operatorService.meter.saveRate(res.locals.user.id, req.body),
          ),
        );
    }),
  );
  router.get(
    "/meter/plans",
    asyncHandler(async (_req, res) => {
      res.json(
        new ApiResponse(200, "Draft plan versions", await operatorService.listMeterPlanVersions()),
      );
    }),
  );
  router.get(
    "/meter/plans/:id",
    asyncHandler(async (req, res) => {
      const [version] = await operatorService.listMeterPlanVersions(z.uuid().parse(req.params.id));
      if (!version) throw new ApiError(404, "Plan version not found", "METER_VERSION_NOT_FOUND");
      res.json(new ApiResponse(200, "Draft plan version", version));
    }),
  );
  router.get(
    "/workers",
    asyncHandler(async (_req, res) => {
      if (!workerHealth)
        throw new ApiError(503, "Worker status is unavailable", "WORKER_STATUS_UNAVAILABLE");
      res.json(new ApiResponse(200, "Worker status", await workerHealth.list()));
    }),
  );
  router.get("/marketing-project", (_req, res) => {
    if (!marketingProjectId)
      throw new ApiError(
        503,
        "Savoir marketing project is not configured",
        "MARKETING_PROJECT_NOT_CONFIGURED",
      );
    res.json(new ApiResponse(200, "Marketing project", { projectId: marketingProjectId }));
  });

  router.get(
    "/website-content",
    asyncHandler(async (_req, res) => {
      res.json(new ApiResponse(200, "Website content", await operatorService.listWebsiteContent()));
    }),
  );
  router.post(
    "/website-content",
    asyncHandler(async (req, res) => {
      const item = await operatorService.saveWebsiteContent({
        ...websiteContentInput.parse(req.body),
        operatorId: res.locals.user.id,
      });
      res.status(201).json(new ApiResponse(201, "Content created", item));
    }),
  );
  router.put(
    "/website-content/:id",
    asyncHandler(async (req, res) => {
      const id = z.string().uuid().parse(req.params.id);
      const item = await operatorService.saveWebsiteContent({
        ...websiteContentInput.parse(req.body),
        id,
        operatorId: res.locals.user.id,
      });
      res.json(new ApiResponse(200, "Content updated", item));
    }),
  );
  router.delete(
    "/website-content/:id",
    asyncHandler(async (req, res) => {
      await operatorService.deleteWebsiteContent(
        z.string().uuid().parse(req.params.id),
        res.locals.user.id,
      );
      res.json(new ApiResponse(200, "Content deleted", null));
    }),
  );

  // 1. Search Tenants (ADM-FR-008)
  router.get(
    "/tenants",
    asyncHandler(async (req: Request, res: Response) => {
      const query = searchTenantsInput.parse(req.query);
      const result = await operatorService.searchTenants(query);
      return res.json(new ApiResponse(200, "Tenants list retrieved successfully.", result));
    }),
  );

  // 2. Tenant Detail (ADM-FR-008)
  router.get(
    "/tenants/:tenantId",
    asyncHandler(async (req: Request, res: Response) => {
      const tenantId = z.uuid().parse(req.params.tenantId);
      const detail = await operatorService.getTenantDetail(tenantId);
      return res.json(new ApiResponse(200, "Tenant details retrieved successfully.", detail));
    }),
  );

  // 3. Update Tenant Status (Pause / Resume / Archive) (ADM-FR-009)
  router.post(
    "/tenants/:tenantId/status",
    asyncHandler(async (req: Request, res: Response) => {
      const tenantId = z.uuid().parse(req.params.tenantId);
      const body = updateTenantStatusInput.parse(req.body);
      const operatorId = res.locals.user.id;
      const ipAddress = req.ip || undefined;

      const result = await operatorService.updateTenantStatus({
        operatorId,
        targetTenantId: tenantId,
        status: body.status,
        reason: body.reason,
        ipAddress,
      });

      return res.json(new ApiResponse(200, "Tenant status updated successfully.", result));
    }),
  );

  // 4. Adjust Credits (ADM-FR-010)
  router.post(
    "/tenants/:tenantId/credits",
    asyncHandler(async (req: Request, res: Response) => {
      const tenantId = z.uuid().parse(req.params.tenantId);
      const body = adjustCreditsInput.parse(req.body);
      const operatorId = res.locals.user.id;
      const ipAddress = req.ip || undefined;

      const result = await operatorService.adjustCredits({
        operatorId,
        targetTenantId: tenantId,
        category: body.category,
        amount: body.amount,
        reason: body.reason,
        ipAddress,
      });

      return res.json(new ApiResponse(200, "Credits adjusted successfully.", result));
    }),
  );

  // 5. Queue Health Telemetry (ADM-FR-011)
  router.get(
    "/queues",
    asyncHandler(async (_req: Request, res: Response) => {
      const queues = await operatorService.getQueueHealth();
      return res.json(new ApiResponse(200, "Queue health statistics retrieved.", queues));
    }),
  );

  // 6. Operator Audit Logs (ADM-FR-012)
  router.get(
    "/audit-logs",
    asyncHandler(async (req: Request, res: Response) => {
      const query = listAuditLogsInput.parse(req.query);
      const logs = await operatorService.getAuditLogs(query);
      return res.json(new ApiResponse(200, "Operator audit logs retrieved.", logs));
    }),
  );

  return router;
}
