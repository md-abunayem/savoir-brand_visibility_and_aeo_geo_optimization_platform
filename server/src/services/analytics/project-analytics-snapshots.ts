import { createHash } from "node:crypto";
import type { Pool } from "pg";

export const VISIBILITY_METRIC_VERSION = "visibility-v1";

export type AnalyticsSummaryType = "visibility_overview" | "visibility_trend";

export interface AnalyticsSnapshotIdentity {
  tenantId: string;
  projectId: string;
  summaryType: AnalyticsSummaryType;
  queryHash: string;
  metricVersion: string;
}

export interface AnalyticsSnapshotSource {
  sourceRevision: string;
  sourceAnalysisId: string | null;
}

type Queryable = Pick<Pool, "query">;

function isUndefinedTableError(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === "42P01";
}

const CURRENT_REVISION_SQL = `COALESCE((
  SELECT r.revision
  FROM public.project_analytics_revisions r
  WHERE r.tenant_id = $1 AND r.project_id = $2
), 0)`;

export function analyticsQueryHash(value: unknown): string {
  return createHash("sha256").update(JSON.stringify(value)).digest("hex");
}

export class ProjectAnalyticsSnapshots {
  constructor(
    private readonly db: Queryable,
    private readonly onSchemaUnavailable?: () => void,
  ) {}

  async read<T>(identity: AnalyticsSnapshotIdentity): Promise<T | null> {
    try {
      const result = await this.db.query<{ summary_values: T }>(
        `SELECT s.summary_values
         FROM public.project_analytics_snapshots s
         WHERE s.tenant_id = $1 AND s.project_id = $2
           AND s.summary_type = $3 AND s.query_hash = $4
           AND s.metric_version = $5 AND s.status = 'complete'
           AND s.source_revision = (${CURRENT_REVISION_SQL})`,
        [
          identity.tenantId,
          identity.projectId,
          identity.summaryType,
          identity.queryHash,
          identity.metricVersion,
        ],
      );
      return result.rows[0]?.summary_values ?? null;
    } catch (error) {
      if (!isUndefinedTableError(error)) throw error;
      this.onSchemaUnavailable?.();
      return null;
    }
  }

  async source(identity: Pick<AnalyticsSnapshotIdentity, "tenantId" | "projectId">) {
    const result = await this.db.query<{
      source_revision: string;
      source_analysis_id: string | null;
    }>(
      `SELECT
         (${CURRENT_REVISION_SQL})::text AS source_revision,
         (SELECT r.id
          FROM public.monitoring_runs r
          WHERE r.tenant_id = $1 AND r.project_id = $2 AND r.completed_at IS NOT NULL
          ORDER BY r.completed_at DESC, r.id DESC
          LIMIT 1) AS source_analysis_id`,
      [identity.tenantId, identity.projectId],
    );
    const row = result.rows[0];
    if (!row) throw new Error("Unable to read project analytics snapshot source");
    return {
      sourceRevision: row.source_revision,
      sourceAnalysisId: row.source_analysis_id,
    };
  }

  async publish<T>(
    identity: AnalyticsSnapshotIdentity,
    source: AnalyticsSnapshotSource,
    value: T,
  ): Promise<boolean> {
    const result = await this.db.query(
      `INSERT INTO public.project_analytics_snapshots (
         tenant_id, project_id, source_analysis_id, summary_type, query_hash,
         metric_version, status, source_revision, summary_values, calculated_at, updated_at
       )
       SELECT $1, $2, $3, $4, $5, $6, 'complete', $7, $8::jsonb, now(), now()
       WHERE $7::bigint = (${CURRENT_REVISION_SQL})
       ON CONFLICT (tenant_id, project_id, summary_type, query_hash, metric_version)
       DO UPDATE SET
         source_analysis_id = EXCLUDED.source_analysis_id,
         status = EXCLUDED.status,
         source_revision = EXCLUDED.source_revision,
         summary_values = EXCLUDED.summary_values,
         calculated_at = EXCLUDED.calculated_at,
         updated_at = EXCLUDED.updated_at
       WHERE project_analytics_snapshots.source_revision < EXCLUDED.source_revision`,
      [
        identity.tenantId,
        identity.projectId,
        source.sourceAnalysisId,
        identity.summaryType,
        identity.queryHash,
        identity.metricVersion,
        source.sourceRevision,
        JSON.stringify(value),
      ],
    );
    return result.rowCount === 1;
  }
}
