"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../lib/api";
import { VerificationState, verificationLabel } from "./technical-verification";
import type { Project } from "../lib/types";

type Dimensions = {
  accessibility: string;
  integrity: string;
  claimSupport: string;
  explanation: string;
  nextAction: string;
  uncertainty: string;
  evidence: {
    expectedTitle: string;
    pageTitle: string;
    sourceRef: string;
    finalPath: string;
    excerpt: string;
    observedAt: string;
    contentHash: string;
    packHash: string;
    redirected: boolean;
    statusCode: number;
    location: string;
  } | null;
  analysis: { method: string; status: string; quote: string };
};
type CitationRow = {
  id: string;
  url?: string;
  title?: string;
  answer_id?: string;
  status?: string;
  completed_at?: string | null;
  evidence_available?: boolean;
  dimensions?: Dimensions | null;
};
type Detail = {
  record: {
    id: string;
    url: string;
    answer_id: string | null;
    original_claim: string | null;
    corrected_claim: string | null;
    source_identity: string;
  };
  capability: {
    available: boolean;
    canApprove: boolean;
    synthetic: boolean;
    semanticAvailable: boolean;
    explanation: string;
    reservation: number;
  };
  history: { id: string; status: string; created_at: string }[];
};
type Attempt = {
  id: string;
  status: string;
  objective: string;
  expected: string;
  created_at: string;
  completed_at: string | null;
  evidenceRef: string | null;
  citation_context: {
    claim: string | null;
    claimVersion: string;
    sourceIdentity: string;
  } | null;
  dimensions: Dimensions;
  result: {
    credits: number | null;
    durationSeconds: number | null;
    reason: string;
  } | null;
};
const active = (status: string) => ["queued", "running"].includes(status);
export const dimensionLabel = (value: string) =>
  value.replaceAll("_", " ").replace(/^./, (v) => v.toUpperCase());
export function CitationResult({ attempt }: { attempt: Attempt }) {
  const dimensions = attempt.dimensions;
  return (
    <article className="audit-recommendation audit-verification">
      <h4>{verificationLabel(attempt.status)}</h4>
      <dl>
        <dt>Source accessibility</dt>
        <dd>{dimensionLabel(dimensions.accessibility)}</dd>
        <dt>Destination integrity</dt>
        <dd>{dimensionLabel(dimensions.integrity)}</dd>
        <dt>Claim support</dt>
        <dd>{dimensionLabel(dimensions.claimSupport)}</dd>
        <dt>Associated claim</dt>
        <dd>
          {attempt.citation_context?.claim ??
            "No explicit claim-to-source association"}
        </dd>
        <dt>Verification policy</dt>
        <dd>{attempt.objective}</dd>
        <dt>Expected source</dt>
        <dd>{attempt.citation_context?.sourceIdentity ?? attempt.expected}</dd>
        <dt>Explanation</dt>
        <dd>{dimensions.explanation}</dd>
        <dt>Recommended next action</dt>
        <dd>{dimensionLabel(dimensions.nextAction)}</dd>
        <dt>Uncertainty</dt>
        <dd>{dimensionLabel(dimensions.uncertainty)}</dd>
        <dt>Analysis method</dt>
        <dd>
          {dimensions.analysis.method} ·{" "}
          {dimensionLabel(dimensions.analysis.status)}
        </dd>
        <dt>Provider reason</dt>
        <dd>{attempt.result?.reason ?? "Pending"}</dd>
        <dt>Reported Kane credits</dt>
        <dd>{attempt.result?.credits ?? "Unknown"}</dd>
        <dt>Duration</dt>
        <dd>
          {attempt.result?.durationSeconds == null
            ? "Unknown"
            : attempt.result.durationSeconds + " seconds"}
        </dd>
        <dt>Submitted</dt>
        <dd>{new Date(attempt.created_at).toLocaleString()}</dd>
      </dl>
      {dimensions.evidence && (
        <details>
          <summary>Validated source evidence</summary>
          <p>{dimensions.evidence.sourceRef}</p>
          <p>
            Observed destination {dimensions.evidence.finalPath} ·{" "}
            {dimensions.evidence.pageTitle}
          </p>
          <blockquote>
            {dimensions.evidence.excerpt || "No source excerpt is available."}
          </blockquote>
          <p>
            HTTP {dimensions.evidence.statusCode} |{" "}
            {dimensions.evidence.location}
          </p>
          <p>{dimensions.evidence.observedAt}</p>
          <p>Content SHA-256 {dimensions.evidence.contentHash}</p>
          <p>Pack SHA-256 {dimensions.evidence.packHash}</p>
          {dimensions.analysis.quote && (
            <p>Analysis evidence quote — {dimensions.analysis.quote}</p>
          )}
        </details>
      )}
    </article>
  );
}
function CitationControls({
  base,
  kind,
  id,
  onUpdate,
}: {
  base: string;
  kind: "records" | "demos";
  id: string;
  onUpdate: () => void;
}) {
  const path = base + "/verification/" + kind + "/" + id;
  const [detail, setDetail] = useState<Detail | null>(null),
    [attempt, setAttempt] = useState<Attempt | null>(null);
  const [loading, setLoading] = useState(true),
    [error, setError] = useState<string | null>(null),
    [busy, setBusy] = useState(false);
  const [approved, setApproved] = useState(false),
    [semantic, setSemantic] = useState(false),
    [variant, setVariant] = useState("original"),
    [manifest, setManifest] = useState<unknown>(null);
  const requestKey = useRef<string | null>(null);
  const latestStatus = useRef<string | null>(null);
  const reload = useCallback(async () => {
    const next = await api.request<Detail>(path);
    setDetail(next);
    if (next.history[0]) {
      const current = await api.request<Attempt>(
        path + "/" + next.history[0].id,
      );
      setAttempt(current);
      if (latestStatus.current !== current.status) {
        latestStatus.current = current.status;
        onUpdate();
      }
    }
  }, [path, onUpdate]);
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const next = await api.request<Detail>(path, {
          signal: controller.signal,
        });
        setDetail(next);
        if (next.history[0])
          setAttempt(
            await api.request<Attempt>(path + "/" + next.history[0].id, {
              signal: controller.signal,
            }),
          );
      } catch (e) {
        if (!controller.signal.aborted)
          setError(
            e instanceof Error
              ? e.message
              : "Citation verification could not be loaded.",
          );
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void load();
    return () => controller.abort();
  }, [path]);
  useEffect(() => {
    if (!detail?.history.some((row) => active(row.status))) return;
    const timer = setTimeout(
      () => void reload().catch((e) => setError(e.message)),
      3000,
    );
    return () => clearTimeout(timer);
  }, [detail, attempt, reload]);
  async function submit() {
    if (
      !approved ||
      !detail?.capability.available ||
      !detail.capability.canApprove
    )
      return;
    setBusy(true);
    setError(null);
    requestKey.current ??= crypto.randomUUID();
    try {
      await api.request(path, {
        method: "POST",
        body: {
          idempotencyKey: requestKey.current,
          approveProviderCredits: true,
          approveSemanticAnalysis: semantic,
          variant,
          previousAttemptId: detail.history[0]?.id,
        },
      });
      requestKey.current = null;
      setApproved(false);
      setSemantic(false);
      setManifest(null);
      await reload();
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "Citation verification request failed.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function cancel() {
    const current = detail?.history.find((row) => active(row.status));
    if (!current) return;
    setBusy(true);
    try {
      await api.request(path + "/" + current.id + "/cancel", {
        method: "POST",
      });
      await reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Cancellation failed.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="audit-verification">
      <h3>Citation verification details</h3>
      {error && (
        <button
          className="text-button"
          onClick={() => {
            setError(null);
            void reload().catch((e) => setError(e.message));
          }}
        >
          Retry loading
        </button>
      )}
      <VerificationState
        loading={loading}
        error={error}
        canWrite={!!detail?.capability.canApprove}
        available={!!detail?.capability.available}
      >
        {detail && (
          <>
            <p>
              {detail.capability.synthetic
                ? "Synthetic demonstration citation"
                : "Citation observed in an AI answer"}
            </p>
            <p>{detail.record.url}</p>
            <p>
              Claim for the selected version:{" "}
              {(variant === "corrected"
                ? detail.record.corrected_claim
                : detail.record.original_claim) ??
                "No explicit claim-to-source association"}
            </p>
            <p>Expected source {detail.record.source_identity}</p>
            {detail.record.answer_id && (
              <p>Originating answer {detail.record.answer_id}</p>
            )}
            <p>{detail.capability.explanation}</p>
            {!attempt && <p>Not verified</p>}
            {detail.capability.available && detail.capability.canApprove && (
              <>
                <label>
                  Content/citation version{" "}
                  <select
                    value={variant}
                    disabled={
                      busy || detail.history.some((row) => active(row.status))
                    }
                    onChange={(e) => {
                      setVariant(e.target.value);
                      requestKey.current = null;
                    }}
                  >
                    <option value="original">Original</option>
                    <option value="corrected">Corrected</option>
                  </select>
                </label>
                <p>
                  Reservation of {detail.capability.reservation} Kane credits.
                  Actual provider consumption can exceed the reservation.
                </p>
                <label>
                  <input
                    type="checkbox"
                    checked={approved}
                    onChange={(e) => setApproved(e.target.checked)}
                  />{" "}
                  I approve Kane provider credit consumption for this attempt.
                </label>
                {detail.capability.semanticAvailable ? (
                  <label>
                    <input
                      type="checkbox"
                      checked={semantic}
                      onChange={(e) => {
                        setSemantic(e.target.checked);
                        requestKey.current = null;
                      }}
                    />{" "}
                    I also approve separately metered LLM analysis if
                    deterministic comparisons are insufficient.
                  </label>
                ) : (
                  <p>
                    Optional semantic provider analysis is unavailable.
                    Deterministic comparisons can run against validated
                    evidence.
                  </p>
                )}
                <button
                  className="button primary"
                  disabled={
                    !approved ||
                    busy ||
                    detail.history.some((row) => active(row.status))
                  }
                  onClick={() => void submit()}
                >
                  {busy
                    ? "Saving…"
                    : attempt
                      ? "Re-verify citation"
                      : "Verify citation with Kane CLI"}
                </button>
              </>
            )}
            {detail.history.some((row) => active(row.status)) &&
              detail.capability.canApprove && (
                <button
                  className="button"
                  disabled={busy}
                  onClick={() => void cancel()}
                >
                  Cancel verification
                </button>
              )}
            {attempt && <CitationResult attempt={attempt} />}
            {attempt?.evidenceRef && (
              <button
                className="button"
                onClick={() =>
                  void api
                    .request(path + "/" + attempt.id + "/evidence")
                    .then(setManifest)
                    .catch((e) => setError(e.message))
                }
              >
                View redacted evidence manifest
              </button>
            )}
            {manifest != null && <pre>{JSON.stringify(manifest, null, 2)}</pre>}
            <details>
              <summary>Attempt history ({detail.history.length})</summary>
              <ul>
                {detail.history.map((row) => (
                  <li key={row.id}>
                    <button
                      className="text-button"
                      onClick={() => {
                        setManifest(null);
                        requestKey.current = null;
                        void api
                          .request<Attempt>(path + "/" + row.id)
                          .then(setAttempt)
                          .catch((e) => setError(e.message));
                      }}
                    >
                      {verificationLabel(row.status)} ·{" "}
                      {new Date(row.created_at).toLocaleString()}
                    </button>
                  </li>
                ))}
              </ul>
            </details>
          </>
        )}
      </VerificationState>
    </section>
  );
}
export function CitationVerificationPanel({
  project,
  filterUrl,
  onClearFilter,
  days,
  engine,
}: {
  project: Project;
  filterUrl: string | null;
  onClearFilter: () => void;
  days: number;
  engine: string;
}) {
  const base =
    "/v1/tenants/" +
    project.tenantId +
    "/projects/" +
    project.id +
    "/citations";
  const [rows, setRows] = useState<CitationRow[]>([]),
    [summary, setSummary] = useState<Record<string, number> | null>(null);
  const [error, setError] = useState<string | null>(null),
    [loading, setLoading] = useState(true),
    [offset, setOffset] = useState(0),
    [next, setNext] = useState<number | null>(null),
    [revision, setRevision] = useState(0);
  const [selected, setSelected] = useState<{
    kind: "records" | "demos";
    id: string;
  } | null>(null);
  const [demos, setDemos] = useState<CitationRow[]>([]),
    [demoOpen, setDemoOpen] = useState(false),
    [demoAvailable, setDemoAvailable] = useState(false),
    [demoBusy, setDemoBusy] = useState(false);
  const update = useCallback(() => setRevision((v) => v + 1), []);
  useEffect(() => {
    const controller = new AbortController();
    const query = new URLSearchParams({
      offset: String(filterUrl ? 0 : offset),
      days: String(days),
      engine,
    });
    if (filterUrl) query.set("url", filterUrl);
    api
      .request<{ records: CitationRow[]; nextOffset: number | null }>(
        base + "/verification/records?" + query,
        { signal: controller.signal },
      )
      .then((data) => {
        setRows(data.records);
        setNext(data.nextOffset);
        setError(null);
      })
      .catch((e) => {
        if (!controller.signal.aborted) setError(e.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [base, filterUrl, offset, revision, days, engine]);
  useEffect(() => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    async function load() {
      try {
        const data = await api.request<Record<string, number>>(
          base +
            "/verification/summary?" +
            new URLSearchParams({ days: String(days), engine }),
          { signal: controller.signal },
        );
        setSummary(data);
        if (data.active) timer = setTimeout(() => void load(), 3000);
      } catch (e) {
        if (!controller.signal.aborted)
          setError(
            e instanceof Error
              ? e.message
              : "Verification summary could not be loaded.",
          );
      }
    }
    void load();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [base, revision, days, engine]);
  useEffect(() => {
    if (!demoOpen) return;
    let ignore = false;
    api
      .request<{ available: boolean; records: CitationRow[] }>(
        base + "/verification/demos",
      )
      .then((data) => {
        if (!ignore) {
          setDemos(data.records);
          setDemoAvailable(data.available);
        }
      })
      .catch((e) => {
        if (!ignore) setError(e.message);
      });
    return () => {
      ignore = true;
    };
  }, [base, demoOpen, revision]);
  async function prepare() {
    setDemoBusy(true);
    try {
      await api.request(base + "/verification/demos", {
        method: "POST",
        body: {},
      });
      update();
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "Synthetic citations could not be prepared.",
      );
    } finally {
      setDemoBusy(false);
    }
  }
  return (
    <section
      id="citation-verification"
      className="audit-panel citation-verification-panel"
    >
      <h2>Citation reliability observations</h2>
      <p>
        Individual citation records observed in AI answers. Aggregated domain
        frequency remains a separate measurement. Counts use each record’s
        latest attempt, and dimensions can overlap.
      </p>
      {summary && (
        <dl className="audit-verification-counts">
          {Object.entries(summary).map(([key, value]) => (
            <div key={key}>
              <dt>
                {
                  (
                    {
                      eligible: "Eligible citations",
                      accessible: "Accessible",
                      broken: "Broken destinations",
                      integrity_verified: "Verified integrity",
                      unsupported_claims: "Unsupported or contradicted",
                      inconclusive: "Inconclusive/provider errors",
                      unverified: "Unverified",
                      active: "Active attempts",
                    } as Record<string, string>
                  )[key]
                }
              </dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      )}
      {filterUrl && (
        <p>
          Observations for {filterUrl}{" "}
          <button className="text-button" onClick={onClearFilter}>
            Show all
          </button>
        </p>
      )}
      {error && (
        <p role="alert">
          {error}{" "}
          <button className="text-button" onClick={update}>
            Retry
          </button>
        </p>
      )}
      {loading ? (
        <p role="status">Loading citation verification…</p>
      ) : rows.length ? (
        <div className="citation-verification-table-wrap">
          <table className="citation-verification-table">
            <thead>
              <tr>
                <th>Citation source</th>
                <th>Accessibility</th>
                <th>Destination integrity</th>
                <th>Claim support</th>
                <th>Last verification</th>
                <th>Evidence</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id}>
                  <td>
                    {row.url}
                    <small>Answer {row.answer_id}</small>
                  </td>
                  <td>
                    {dimensionLabel(
                      row.dimensions?.accessibility ?? "not_verified",
                    )}
                  </td>
                  <td>
                    {dimensionLabel(
                      row.dimensions?.integrity ?? "not_verified",
                    )}
                  </td>
                  <td>
                    {dimensionLabel(
                      row.dimensions?.claimSupport ?? "not_evaluated",
                    )}
                  </td>
                  <td>
                    {row.completed_at
                      ? new Date(row.completed_at).toLocaleString()
                      : "Not verified"}
                  </td>
                  <td>
                    {row.evidence_available ? "Available" : "Unavailable"}
                  </td>
                  <td>
                    <button
                      className="text-button"
                      onClick={() =>
                        setSelected({ kind: "records", id: row.id })
                      }
                    >
                      Verification details
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p>
          No individual citation observations are available for this selection.
        </p>
      )}
      <div>
        {!filterUrl && offset > 0 && (
          <button
            className="button"
            onClick={() => {
              setLoading(true);
              setOffset(Math.max(0, offset - 25));
            }}
          >
            Previous observations
          </button>
        )}
        {next != null && !filterUrl && (
          <button
            className="button"
            onClick={() => {
              setLoading(true);
              setOffset(next);
            }}
          >
            Next observations
          </button>
        )}
      </div>
      <details onToggle={(e) => setDemoOpen(e.currentTarget.open)}>
        <summary>Synthetic citation demonstration</summary>
        <p>
          Server-owned sources and explicitly associated claims. These records
          do not enter customer citation analytics.
        </p>
        {!demoAvailable && demoOpen && (
          <p>
            Execution requires an explicitly enabled development fixture
            environment.
          </p>
        )}
        {demoAvailable && demos.length === 0 && (
          <button
            className="button"
            disabled={demoBusy}
            onClick={() => void prepare()}
          >
            {demoBusy ? "Preparing…" : "Prepare synthetic citations"}
          </button>
        )}
        {demos.map((row) => (
          <p key={row.id}>
            <button
              className="text-button"
              onClick={() => setSelected({ kind: "demos", id: row.id })}
            >
              Synthetic {row.title}
            </button>
          </p>
        ))}
      </details>
      {selected && (
        <CitationControls
          key={selected.kind + selected.id}
          base={base}
          kind={selected.kind}
          id={selected.id}
          onUpdate={update}
        />
      )}
    </section>
  );
}
