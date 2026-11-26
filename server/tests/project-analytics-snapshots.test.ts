import type { Pool } from "pg";
import { describe, expect, it, vi } from "vitest";
import {
  analyticsQueryHash,
  ProjectAnalyticsSnapshots,
  type AnalyticsSnapshotIdentity,
} from "../src/services/analytics/project-analytics-snapshots.js";
import { VisibilityService } from "../src/services/analytics/visibility.service.js";

const identity: AnalyticsSnapshotIdentity = {
  tenantId: "tenant-1",
  projectId: "project-1",
  summaryType: "visibility_overview",
  queryHash: analyticsQueryHash({ days: 7, from: "2026-11-10", to: "2026-11-16" }),
  metricVersion: "visibility-v1",
};

function database(query: ReturnType<typeof vi.fn>) {
  return { query } as unknown as Pick<Pool, "query">;
}

describe("ProjectAnalyticsSnapshots", () => {
  it("falls back when snapshot tables have not been migrated", async () => {
    const error = Object.assign(new Error("relation does not exist"), { code: "42P01" });
    const query = vi.fn().mockRejectedValue(error);
    const onSchemaUnavailable = vi.fn();
    const snapshots = new ProjectAnalyticsSnapshots(database(query), onSchemaUnavailable);

    await expect(snapshots.read(identity)).resolves.toBeNull();
    expect(onSchemaUnavailable).toHaveBeenCalledOnce();
  });

  it("still surfaces snapshot read failures other than a missing table", async () => {
    const error = Object.assign(new Error("database unavailable"), { code: "08006" });
    const snapshots = new ProjectAnalyticsSnapshots(database(vi.fn().mockRejectedValue(error)));

    await expect(snapshots.read(identity)).rejects.toBe(error);
  });

  it("loads only an exact tenant, project, query, version, and source-revision match", async () => {
    const summary = { composite: { score: 64 } };
    const query = vi.fn().mockResolvedValue({ rows: [{ summary_values: summary }], rowCount: 1 });
    const snapshots = new ProjectAnalyticsSnapshots(database(query));

    await expect(snapshots.read(identity)).resolves.toEqual(summary);
    expect(query).toHaveBeenCalledWith(expect.stringContaining("s.source_revision ="), [
      identity.tenantId,
      identity.projectId,
      identity.summaryType,
      identity.queryHash,
      identity.metricVersion,
    ]);
    expect(query.mock.calls[0][0]).toContain("s.tenant_id = $1 AND s.project_id = $2");
  });

  it("publishes only when the source revision is still current", async () => {
    const query = vi.fn().mockResolvedValue({ rows: [], rowCount: 1 });
    const snapshots = new ProjectAnalyticsSnapshots(database(query));
    const source = {
      sourceRevision: "4",
      sourceAnalysisId: "analysis-1",
    };

    await expect(snapshots.publish(identity, source, { value: "complete" })).resolves.toBe(true);
    expect(query.mock.calls[0][0]).toContain(
      "WHERE project_analytics_snapshots.source_revision < EXCLUDED.source_revision",
    );
    expect(query.mock.calls[0][0]).toContain("WHERE $7::bigint =");
    expect(query.mock.calls[0][1][6]).toBe(source.sourceRevision);
  });

  it("uses the source revision compare-and-set when publishers race", async () => {
    let storedRevision = 4;
    const query = vi.fn(async (_sql: string, values: unknown[]) => {
      const incoming = Number(values[6]);
      if (!Number.isSafeInteger(incoming)) throw new TypeError("Expected source revision");
      if (incoming > storedRevision) {
        storedRevision = incoming;
        return { rows: [], rowCount: 1 };
      }
      return { rows: [], rowCount: 0 };
    });
    const snapshots = new ProjectAnalyticsSnapshots(database(query));
    const oldSource = {
      sourceRevision: "3",
      sourceAnalysisId: "analysis-old",
    };
    const newSource = {
      sourceRevision: "5",
      sourceAnalysisId: "analysis-new",
    };

    const [newer, older] = await Promise.all([
      snapshots.publish(identity, newSource, { value: "newer" }),
      snapshots.publish(identity, oldSource, { value: "older" }),
    ]);

    expect(newer).toBe(true);
    expect(older).toBe(false);
    expect(storedRevision).toBe(5);
  });

  it("keeps historical query identities and tenant identities separate", async () => {
    const query = vi.fn().mockResolvedValue({ rows: [], rowCount: 0 });
    const snapshots = new ProjectAnalyticsSnapshots(database(query));
    const alternate = {
      ...identity,
      tenantId: "tenant-2",
      queryHash: analyticsQueryHash({ days: 30, from: "2026-10-18", to: "2026-11-16" }),
    };

    await snapshots.read(identity);
    await snapshots.read(alternate);

    expect(query.mock.calls[0][1]).toEqual([
      "tenant-1",
      "project-1",
      "visibility_overview",
      identity.queryHash,
      "visibility-v1",
    ]);
    expect(query.mock.calls[1][1]).toEqual([
      "tenant-2",
      "project-1",
      "visibility_overview",
      alternate.queryHash,
      "visibility-v1",
    ]);
    expect(alternate.queryHash).not.toBe(identity.queryHash);
  });

  it("propagates database failures without replacing a completed snapshot", async () => {
    const query = vi.fn().mockRejectedValue(new Error("database unavailable"));
    const snapshots = new ProjectAnalyticsSnapshots(database(query));
    const source = {
      sourceRevision: "1",
      sourceAnalysisId: "analysis-1",
    };

    await expect(snapshots.publish(identity, source, { value: "new" })).rejects.toThrow(
      "database unavailable",
    );
  });
});

describe("VisibilityService snapshots", () => {
  function missingSnapshotSchemaDatabase() {
    return vi.fn(async (sql: string) => {
      if (sql.includes("project_analytics_snapshots")) {
        throw Object.assign(new Error("relation does not exist"), { code: "42P01" });
      }
      if (sql.includes("FROM public.projects")) {
        return {
          rows: [
            {
              id: "project-1",
              tenant_id: "tenant-1",
              brand_name: "Savoir",
              domain: "savoir.example",
              description: null,
            },
          ],
          rowCount: 1,
        };
      }
      if (sql.includes("count(*) FILTER")) {
        return { rows: [{ total_attempted: 0, failed_count: 0 }], rowCount: 1 };
      }
      return { rows: [], rowCount: 0 };
    });
  }

  it("calculates overview metrics when snapshot tables are not installed", async () => {
    const query = missingSnapshotSchemaDatabase();
    const visibility = new VisibilityService(database(query));

    const result = await visibility.getVisibilityOverview(
      { tenantId: "tenant-1", userId: "user-1" },
      "project-1",
      { days: 7 },
    );

    expect(result.project.brandName).toBe("Savoir");
    expect(result.metrics.visibilityRate.n).toBe(0);
    expect(query).toHaveBeenCalledWith(
      expect.stringContaining("FROM public.monitoring_runs r"),
      expect.any(Array),
    );
  });

  it("calculates trend points when snapshot tables are not installed", async () => {
    const query = missingSnapshotSchemaDatabase();
    const visibility = new VisibilityService(database(query));

    const result = await visibility.getTrend(
      { tenantId: "tenant-1", userId: "user-1" },
      "project-1",
      { days: 7 },
    );

    expect(result.points).toHaveLength(7);
    expect(query).toHaveBeenCalledWith(
      expect.stringContaining("FROM public.monitoring_runs r"),
      expect.any(Array),
    );
  });

  it("serves the authorized default dashboard overview without recalculating raw analytics", async () => {
    const snapshot = { composite: { score: 72 } };
    const query = vi
      .fn()
      .mockResolvedValueOnce({
        rows: [
          {
            id: "project-1",
            tenant_id: "tenant-1",
            brand_name: "Savoir",
            domain: "savoir.example",
            description: null,
          },
        ],
        rowCount: 1,
      })
      .mockResolvedValueOnce({ rows: [{ summary_values: snapshot }], rowCount: 1 });
    const visibility = new VisibilityService(database(query));

    await expect(
      visibility.getVisibilityOverview({ tenantId: "tenant-1", userId: "user-1" }, "project-1", {
        days: 7,
      }),
    ).resolves.toBe(snapshot);
    expect(query).toHaveBeenCalledTimes(2);
    expect(query.mock.calls[1][0]).toContain("public.project_analytics_snapshots");
  });
});
