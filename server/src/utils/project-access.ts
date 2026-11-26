import type { Pool } from "pg";
import { ApiError } from "./ApiError.js";

export interface ProjectAccessContext {
  tenantId: string;
  userId: string;
}

export async function assertProjectAccess(
  pool: Pool,
  context: ProjectAccessContext,
  projectId: string,
  write = false,
) {
  const result = await pool.query<{ role: string }>(
    `SELECT m.role
     FROM public.projects p
     JOIN public.memberships m ON m.tenant_id = p.tenant_id
     WHERE p.id = $1 AND p.tenant_id = $2 AND m.user_id = $3`,
    [projectId, context.tenantId, context.userId],
  );
  const role = result.rows[0]?.role;
  if (!role) {
    throw new ApiError(404, "Project not found or access denied", "PROJECT_NOT_FOUND");
  }
  if (write && !["owner", "admin", "analyst"].includes(role)) {
    throw new ApiError(403, "Analyst access or higher is required", "INSUFFICIENT_ROLE");
  }
  return role;
}

export async function recordProjectAuditEvent(
  pool: Pool,
  context: ProjectAccessContext,
  projectId: string,
  kind: string,
  details: Record<string, unknown>,
) {
  await pool.query(
    `INSERT INTO public.monitoring_events (tenant_id, project_id, kind, details)
     VALUES ($1, $2, $3, $4)`,
    [context.tenantId, projectId, kind, JSON.stringify({ ...details, userId: context.userId })],
  );
}
