import { ShadowAdmin } from "../meter/shadow-admin.js";
import { SandboxAdmin } from "../billing/stripe-sandbox.js";
import type { Pool } from "pg";
import { MeterCatalogService } from "../meter/catalog.service.js";
import { CreditLedgerService, type CreditCategory } from "../billing/credit-ledger.service.js";
import { ApiError } from "../../utils/ApiError.js";

export interface OperatorTenantSummary {
  id: string;
  name: string;
  region: string;
  status: "active" | "paused" | "archived";
  createdAt: string;
  planTier: string;
  subscriptionStatus: string;
  availableCredits: number;
  availableCrawlCredits: number;
  projectCount: number;
  memberCount: number;
  primaryDomain?: string | null;
}

export interface QueueHealthStats {
  queueName: string;
  waiting: number;
  active: number;
  failed: number;
  completedToday: number;
  lastSuccessAt: string | null;
  status: "healthy" | "congested" | "degraded";
}

export interface OperatorAuditLogRecord {
  id: string;
  operatorId: string;
  action: string;
  targetTenantId?: string | null;
  targetTenantName?: string | null;
  details: Record<string, unknown>;
  ipAddress?: string | null;
  createdAt: string;
}

export class OperatorService {
  readonly shadow: ShadowAdmin;
  readonly sandbox: SandboxAdmin;
  readonly meter: MeterCatalogService;
  private ledgerService: CreditLedgerService;

  constructor(
    private pool: Pool,
    testAccount?: string,
    testReadKey?: string,
  ) {
    this.sandbox = new SandboxAdmin(pool, testAccount, testReadKey);
    this.shadow = new ShadowAdmin(pool);
    this.meter = new MeterCatalogService(pool);
    this.ledgerService = new CreditLedgerService(pool);
  }

  async listWebsiteContent() {
    const result = await this.pool.query(
      'SELECT id, platform, title, description, source_url AS "sourceUrl", image_url AS "imageUrl", published, published_at AS "publishedAt", updated_at AS "updatedAt" FROM public.website_content ORDER BY updated_at DESC LIMIT 200',
    );
    return result.rows;
  }

  async listMeterPlanVersions(id?: string) {
    // pg returns NUMERIC price as a decimal string. Source decimals inside JSON
    // are retained as strings as well, including the original margin precision.
    const result = await this.pool.query(
      `SELECT f.segment, v.* FROM public.meter_plan_versions v
       JOIN public.meter_plan_families f ON f.slug = v.family_slug
       WHERE v.status = 'draft' AND ($1::uuid IS NULL OR v.id = $1)
       ORDER BY f.segment, v.price_usd, v.family_slug, v.version DESC`,
      [id ?? null],
    );
    return result.rows;
  }

  async saveWebsiteContent(input: {
    operatorId: string;
    id?: string;
    platform: string;
    title: string;
    description: string;
    sourceUrl: string;
    imageUrl?: string | null;
    published: boolean;
  }) {
    const values = [
      input.platform,
      input.title,
      input.description,
      input.sourceUrl,
      input.imageUrl || null,
      input.published,
    ];
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      await client.query("SELECT set_config('savoir.operator_id', $1, true)", [input.operatorId]);
      const result = input.id
        ? await client.query(
            "UPDATE public.website_content SET platform=$1,title=$2,description=$3,source_url=$4,image_url=$5,published=$6,published_at=CASE WHEN $6 THEN coalesce(published_at,now()) ELSE NULL END,updated_at=now() WHERE id=$7 RETURNING id",
            [...values, input.id],
          )
        : await client.query(
            "INSERT INTO public.website_content(platform,title,description,source_url,image_url,published,published_at) VALUES($1,$2,$3,$4,$5,$6,CASE WHEN $6 THEN now() ELSE NULL END) RETURNING id",
            values,
          );
      if (!result.rowCount) throw new ApiError(404, "Content item not found", "CONTENT_NOT_FOUND");
      await client.query("COMMIT");
      return result.rows[0];
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }

  async deleteWebsiteContent(id: string, operatorId: string) {
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      await client.query("SELECT set_config('savoir.operator_id', $1, true)", [operatorId]);
      const result = await client.query(
        "DELETE FROM public.website_content WHERE id=$1 RETURNING id",
        [id],
      );
      if (!result.rowCount) throw new ApiError(404, "Content item not found", "CONTENT_NOT_FOUND");
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }

  /**
   * Cross-tenant search and overview (ADM-FR-008)
   */
  async searchTenants(params: {
    query?: string;
    planTier?: string;
    status?: string;
    limit?: number;
    offset?: number;
  }): Promise<{ tenants: OperatorTenantSummary[]; totalCount: number }> {
    const limit = Math.min(100, Math.max(1, params.limit || 25));
    const offset = Math.max(0, params.offset || 0);

    const conditions: string[] = [];
    const values: unknown[] = [];
    let idx = 1;

    if (params.query && params.query.trim()) {
      conditions.push(
        `(t.name ILIKE $${idx} OR t.id::text ILIKE $${idx} OR p.domain ILIKE $${idx})`,
      );
      values.push(`%${params.query.trim()}%`);
      idx++;
    }

    if (params.status && params.status !== "all") {
      conditions.push(`t.status = $${idx}`);
      values.push(params.status);
      idx++;
    }

    if (params.planTier && params.planTier !== "all") {
      conditions.push(`s.plan_tier = $${idx}`);
      values.push(params.planTier);
      idx++;
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

    const countQuery = `
      SELECT COUNT(DISTINCT t.id) as total
      FROM tenants t
      LEFT JOIN projects p ON p.tenant_id = t.id
      LEFT JOIN tenant_subscriptions s ON s.tenant_id = t.id
      ${whereClause}
    `;
    const countRes = await this.pool.query(countQuery, values);
    const totalCount = parseInt(countRes.rows[0]?.total || "0", 10);

    const query = `
      SELECT
        t.id,
        t.name,
        t.region,
        t.status,
        t.created_at,
        coalesce(s.plan_tier, 'starter') as plan_tier,
        coalesce(s.status, 'active') as sub_status,
        coalesce(c.available, 0) as available_credits,
        coalesce(cc.available, 500) as available_crawl_credits,
        count(DISTINCT p.id) as project_count,
        count(DISTINCT m.user_id) as member_count,
        min(p.domain) as primary_domain
      FROM tenants t
      LEFT JOIN tenant_subscriptions s ON s.tenant_id = t.id
      LEFT JOIN monitoring_credits c ON c.tenant_id = t.id
      LEFT JOIN crawl_credits cc ON cc.tenant_id = t.id
      LEFT JOIN projects p ON p.tenant_id = t.id
      LEFT JOIN memberships m ON m.tenant_id = t.id
      ${whereClause}
      GROUP BY t.id, t.name, t.region, t.status, t.created_at, s.plan_tier, s.status, c.available, cc.available
      ORDER BY t.created_at DESC, t.id DESC
      LIMIT $${idx} OFFSET $${idx + 1}
    `;

    values.push(limit, offset);
    const res = await this.pool.query(query, values);

    const tenants: OperatorTenantSummary[] = res.rows.map((row) => ({
      id: row.id,
      name: row.name,
      region: row.region,
      status: row.status,
      createdAt: new Date(row.created_at).toISOString(),
      planTier: row.plan_tier,
      subscriptionStatus: row.sub_status,
      availableCredits: Number(row.available_credits),
      availableCrawlCredits: Number(row.available_crawl_credits),
      projectCount: Number(row.project_count),
      memberCount: Number(row.member_count),
      primaryDomain: row.primary_domain,
    }));

    return { tenants, totalCount };
  }

  /**
   * Detailed Tenant Information
   */
  async getTenantDetail(targetTenantId: string): Promise<Record<string, unknown>> {
    const [tenantRes, projectsRes, subRes, balances, ledger] = await Promise.all([
      this.pool.query(`SELECT id, name, region, status, created_at FROM tenants WHERE id = $1`, [
        targetTenantId,
      ]),
      this.pool.query(
        `SELECT id, brand_name, domain, status, created_at FROM projects WHERE tenant_id = $1`,
        [targetTenantId],
      ),
      this.pool.query(
        `SELECT tenant_id, plan_tier, status FROM tenant_subscriptions WHERE tenant_id = $1`,
        [targetTenantId],
      ),
      this.ledgerService.getBalances(targetTenantId),
      this.ledgerService.getLedgerHistory(targetTenantId, { limit: 20 }),
    ]);

    if (tenantRes.rowCount === 0) {
      throw new ApiError(404, "Tenant not found", "TENANT_NOT_FOUND");
    }

    return {
      tenant: tenantRes.rows[0],
      projects: projectsRes.rows,
      subscription: subRes.rows[0] || null,
      balances,
      ledger,
    };
  }

  /**
   * Pause / Resume / Archive Tenant controls (ADM-FR-009)
   */
  async updateTenantStatus(params: {
    operatorId: string;
    targetTenantId: string;
    status: "active" | "paused" | "archived";
    reason: string;
    ipAddress?: string;
  }): Promise<{ status: string }> {
    try {
      const result = await this.pool.query<{ status: string }>(
        "SELECT public.savoir_operator_set_status($1::uuid,$2::uuid,$3,$4,$5) AS status",
        [
          params.operatorId,
          params.targetTenantId,
          params.status,
          params.reason,
          params.ipAddress ?? null,
        ],
      );
      return { status: result.rows[0]!.status };
    } catch (error) {
      if (typeof error === "object" && error !== null && "code" in error && error.code === "P0002")
        throw new ApiError(404, "Tenant not found", "TENANT_NOT_FOUND");
      throw error;
    }
  }

  async adjustCredits(params: {
    operatorId: string;
    targetTenantId: string;
    category: CreditCategory;
    amount: number;
    reason: string;
    ipAddress?: string;
  }): Promise<{ balanceAfter: number }> {
    if (!Number.isInteger(params.amount) || params.amount === 0)
      throw new ApiError(400, "Adjustment amount must be a nonzero integer", "INVALID_AMOUNT");
    try {
      const result = await this.pool.query<{ balance_after: number }>(
        "SELECT public.savoir_operator_adjust_credits($1::uuid,$2::uuid,$3,$4,$5,$6) AS balance_after",
        [
          params.operatorId,
          params.targetTenantId,
          params.category,
          params.amount,
          params.reason,
          params.ipAddress ?? null,
        ],
      );
      return { balanceAfter: Number(result.rows[0]!.balance_after) };
    } catch (error) {
      if (typeof error === "object" && error !== null && "code" in error) {
        if (error.code === "P0002") throw new ApiError(404, "Tenant not found", "TENANT_NOT_FOUND");
        if (error.code === "23514")
          throw new ApiError(
            400,
            "Adjustment would produce an invalid credit balance",
            "INVALID_AMOUNT",
          );
      }
      throw error;
    }
  }

  /**
   * Platform queue health and worker status (ADM-FR-011)
   */
  async getQueueHealth(): Promise<QueueHealthStats[]> {
    const [runsRes, emailRes, auditsRes] = await Promise.all([
      this.pool.query(`
        SELECT
          count(*) FILTER (WHERE status = 'queued') as waiting,
          count(*) FILTER (WHERE status = 'running') as active,
          count(*) FILTER (WHERE status = 'failed') as failed,
          count(*) FILTER (WHERE status = 'succeeded' AND completed_at >= CURRENT_DATE) as completed_today,
          max(completed_at) FILTER (WHERE status = 'succeeded') as last_success_at
        FROM monitoring_runs
      `),
      this.pool.query(`
        SELECT
          count(*) FILTER (WHERE status = 'pending') as waiting,
          count(*) FILTER (WHERE status = 'processing') as active,
          count(*) FILTER (WHERE status IN ('failed','uncertain')) as failed,
          count(*) FILTER (WHERE status = 'accepted' AND created_at >= CURRENT_DATE) as completed_today
        FROM email_outbox
      `),
      this.pool.query(`
        SELECT
          count(*) FILTER (WHERE status = 'pending') as waiting,
          count(*) FILTER (WHERE status = 'running') as active,
          count(*) FILTER (WHERE status = 'failed') as failed,
          count(*) FILTER (WHERE status = 'completed' AND completed_at >= CURRENT_DATE) as completed_today,
          max(completed_at) FILTER (WHERE status = 'completed') as last_success_at
        FROM technical_audits
      `),
    ]);

    const mon = runsRes.rows[0];
    const email = emailRes.rows[0];
    const audits = auditsRes.rows[0];

    const monFailed = Number(mon.failed || 0);
    const monWaiting = Number(mon.waiting || 0);

    return [
      {
        queueName: "monitoring-runs",
        waiting: monWaiting,
        active: Number(mon.active || 0),
        failed: monFailed,
        completedToday: Number(mon.completed_today || 0),
        lastSuccessAt: mon.last_success_at ? new Date(mon.last_success_at).toISOString() : null,
        status: monFailed > 50 ? "degraded" : monWaiting > 200 ? "congested" : "healthy",
      },
      {
        queueName: "crawler-audits",
        waiting: Number(audits.waiting || 0),
        active: Number(audits.active || 0),
        failed: Number(audits.failed || 0),
        completedToday: Number(audits.completed_today || 0),
        lastSuccessAt: audits.last_success_at
          ? new Date(audits.last_success_at).toISOString()
          : null,
        status:
          Number(audits.failed || 0) > 50
            ? "degraded"
            : Number(audits.waiting || 0) > 200
              ? "congested"
              : "healthy",
      },
      {
        queueName: "email-outbox",
        waiting: Number(email.waiting || 0),
        active: Number(email.active || 0),
        failed: Number(email.failed || 0),
        completedToday: Number(email.completed_today || 0),
        lastSuccessAt: null,
        status: Number(email.failed || 0) > 10 ? "degraded" : "healthy",
      },
    ];
  }

  /**
   * Immutable Operator Audit Logs query (ADM-FR-012)
   */
  async getAuditLogs(params: {
    limit?: number;
    offset?: number;
    targetTenantId?: string;
  }): Promise<OperatorAuditLogRecord[]> {
    const limit = Math.min(100, Math.max(1, params.limit || 50));
    const offset = Math.max(0, params.offset || 0);

    const values: unknown[] = [limit, offset];
    let whereClause = "";

    if (params.targetTenantId) {
      whereClause = "WHERE a.target_tenant_id = $3";
      values.push(params.targetTenantId);
    }

    const query = `
      SELECT
        a.id,
        a.operator_id,
        a.action,
        a.target_tenant_id,
        t.name as target_tenant_name,
        CASE WHEN left(a.action,6)='meter_' THEN '{}'::jsonb ELSE a.details END AS details,
        a.ip_address,
        a.created_at
      FROM operator_audit_logs a
      LEFT JOIN tenants t ON t.id = a.target_tenant_id
      ${whereClause}
      ORDER BY a.created_at DESC
      LIMIT $1 OFFSET $2
    `;

    const res = await this.pool.query(query, values);
    return res.rows.map((row) => ({
      id: row.id,
      operatorId: row.operator_id,
      action: row.action,
      targetTenantId: row.target_tenant_id,
      targetTenantName: row.target_tenant_name,
      details: row.details,
      ipAddress: row.ip_address,
      createdAt: new Date(row.created_at).toISOString(),
    }));
  }
}
