"use client";
import { useEffect, useState, useRef, useCallback } from "react";
import { api } from "../lib/api";

type History = {
  id: string;
  status: string;
  created_at: string;
  completed_at: string | null;
};
type Finding = { id: string; audit_id: string; title: string; code: string };
type Details = {
  finding: Finding;
  capability: {
    canApprove: boolean;
    available: boolean;
    eligible: boolean;
    synthetic: boolean;
    explanation: string;
    reservation: number;
  };
  history: History[];
};
type Attempt = {
  id: string;
  status: string;
  objective: string;
  expected: string;
  created_at: string;
  completed_at: string | null;
  evidenceRef: string | null;
  result: {
    observed: string;
    reason: string;
    durationSeconds: number | null;
    credits: number | null;
    nextAction: string;
    confidence: string;
  } | null;
};
const active = (status: string) => ["queued", "running"].includes(status);
export const verificationLabel = (status: string) =>
  ({
    queued: "Queued",
    running: "Running",
    verified: "Verified",
    issue_detected: "Issue confirmed",
    inconclusive: "Inconclusive",
    provider_error: "Provider error",
    cancelled: "Cancelled",
    budget_exceeded: "Budget exceeded",
    timed_out: "Timed out",
  })[status] ?? "Not verified";
export function VerificationState({
  loading,
  error,
  canWrite,
  available,
  children,
}: {
  loading: boolean;
  error: string | null;
  canWrite: boolean;
  available: boolean;
  children?: React.ReactNode;
}) {
  if (loading)
    return (
      <p className="audit-inline-state" role="status">
        Loading browser verification…
      </p>
    );
  if (error)
    return (
      <p className="audit-alert" role="alert">
        {error}
      </p>
    );
  return (
    <div>
      {!canWrite && (
        <p>Owner access is required to approve browser verification.</p>
      )}
      {!available && <p>Verification unavailable</p>}
      {children}
    </div>
  );
}
export function FindingVerification({
  basePath,
  auditId,
  issueId,
  onChange,
}: {
  basePath: string;
  auditId: string;
  issueId: string;
  onChange?: () => void;
}) {
  const path =
    basePath + "/audits/" + auditId + "/issues/" + issueId + "/verification";
  const [details, setDetails] = useState<Details | null>(null),
    [attempt, setAttempt] = useState<Attempt | null>(null);
  const [error, setError] = useState<string | null>(null),
    [loading, setLoading] = useState(true),
    [busy, setBusy] = useState(false);
  const [approved, setApproved] = useState(false),
    [variant, setVariant] = useState("broken"),
    [evidence, setEvidence] = useState<unknown>(null);
  const [owner, setOwner] = useState(false);
  const key = useRef<string | null>(null);
  const reload = useCallback(async () => {
    const next = await api.request<Details>(path);
    setDetails(next);
    if (next.history[0])
      setAttempt(await api.request<Attempt>(path + "/" + next.history[0].id));
    onChange?.();
    window.dispatchEvent(
      new CustomEvent("technical-verification-updated", { detail: auditId }),
    );
  }, [path, onChange, auditId]);
  useEffect(() => {
    let ignore = false;
    const controller = new AbortController();
    async function load() {
      try {
        const next = await api.request<Details>(path, {
          signal: controller.signal,
        });
        if (ignore) return;
        setDetails(next);
        setOwner(next.capability.canApprove);
        if (next.history[0]) {
          const latest = await api.request<Attempt>(
            path + "/" + next.history[0].id,
            { signal: controller.signal },
          );
          if (!ignore) setAttempt(latest);
        }
      } catch (e) {
        if (!ignore)
          setError(
            e instanceof Error ? e.message : "Could not load verification.",
          );
      } finally {
        if (!ignore) setLoading(false);
      }
    }
    void load();
    return () => {
      ignore = true;
      controller.abort();
    };
  }, [path]);
  useEffect(() => {
    if (!details?.history.some((row) => active(row.status))) return;
    let stopped = false;
    const timer = setTimeout(() => {
      if (!stopped)
        void reload().catch((e) =>
          setError(
            e instanceof Error ? e.message : "Could not refresh verification.",
          ),
        );
    }, 3000);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [attempt, details, reload]);
  async function submit() {
    if (!approved || !owner || !details?.capability.available) return;
    setBusy(true);
    setError(null);
    key.current ??= crypto.randomUUID();
    try {
      await api.request(path, {
        method: "POST",
        body: {
          idempotencyKey: key.current,
          approveProviderCredits: true,
          variant,
          previousAttemptId: details.history[0]?.id,
        },
      });
      key.current = null;
      setApproved(false);
      setEvidence(null);
      await reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Verification request failed.");
    } finally {
      setBusy(false);
    }
  }
  async function cancel() {
    if (!attempt || !owner) return;
    setBusy(true);
    try {
      await api.request(path + "/" + attempt.id + "/cancel", {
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
    <section
      className="audit-recommendation audit-verification"
      aria-label="Browser verification"
    >
      <h3>Browser verification</h3>
      {error && (
        <button
          className="text-button"
          onClick={() => {
            setError(null);
            void reload().catch((e) => setError(String(e)));
          }}
        >
          Retry loading
        </button>
      )}
      <VerificationState
        loading={loading}
        error={error}
        canWrite={owner}
        available={!!details?.capability.available}
      >
        {details && (
          <>
            <p>
              {details.capability.synthetic
                ? "Synthetic development finding"
                : "Customer audit finding"}
            </p>
            <p>{details.capability.explanation}</p>
            <p role="status">
              {attempt ? verificationLabel(attempt.status) : "Not verified"}
            </p>
            {details.capability.available && owner && (
              <>
                <label>
                  Fixture version{" "}
                  <select
                    value={variant}
                    onChange={(e) => {
                      setVariant(e.target.value);
                      key.current = null;
                    }}
                    disabled={
                      busy || details.history.some((row) => active(row.status))
                    }
                  >
                    <option value="broken">Original fixture</option>
                    <option value="fixed">Corrected fixture</option>
                  </select>
                </label>
                <p>
                  Reservation of {details.capability.reservation} provider
                  credits. Actual consumption can exceed this reservation.
                </p>
                <label>
                  <input
                    type="checkbox"
                    checked={approved}
                    onChange={(e) => setApproved(e.target.checked)}
                  />{" "}
                  I approve provider credit consumption for this attempt.
                </label>
                <button
                  className="button primary"
                  disabled={
                    !approved ||
                    busy ||
                    details.history.some((row) => active(row.status))
                  }
                  onClick={() => void submit()}
                >
                  {busy
                    ? "Saving…"
                    : attempt
                      ? "Re-verify with Kane CLI"
                      : "Verify with Kane CLI"}
                </button>
              </>
            )}
            {attempt && (
              <>
                {active(attempt.status) && owner && (
                  <button
                    className="button"
                    disabled={busy}
                    onClick={() => void cancel()}
                  >
                    Cancel verification
                  </button>
                )}
                <p>
                  Attempt submitted{" "}
                  {new Date(attempt.created_at).toLocaleString()}
                </p>
                <dl>
                  <dt>Objective</dt>
                  <dd>{attempt.objective}</dd>
                  <dt>Expected outcome</dt>
                  <dd>{attempt.expected}</dd>
                  <dt>Observed outcome</dt>
                  <dd>
                    {attempt.result?.observed ?? "Awaiting browser observation"}
                  </dd>
                  <dt>Failure or completion reason</dt>
                  <dd>{attempt.result?.reason ?? "Pending"}</dd>
                  <dt>Duration</dt>
                  <dd>
                    {attempt.result?.durationSeconds == null
                      ? "Unknown"
                      : attempt.result.durationSeconds + " seconds"}
                  </dd>
                  <dt>Reported provider credits</dt>
                  <dd>{attempt.result?.credits ?? "Unknown"}</dd>
                  <dt>Recommended next action</dt>
                  <dd>
                    {attempt.result?.nextAction?.replaceAll("_", " ") ??
                      "Await verification"}
                  </dd>
                  <dt>Confidence</dt>
                  <dd>{attempt.result?.confidence ?? "Uncertain"}</dd>
                </dl>
                {attempt.evidenceRef && (
                  <button
                    className="button"
                    onClick={() =>
                      void api
                        .request(path + "/" + attempt.id + "/evidence")
                        .then(setEvidence)
                        .catch((e) => setError(e.message))
                    }
                  >
                    View redacted evidence manifest
                  </button>
                )}
                {evidence != null && (
                  <pre className="audit-snippet">
                    {JSON.stringify(evidence, null, 2)}
                  </pre>
                )}
              </>
            )}
            <details>
              <summary>Attempt history ({details.history.length})</summary>
              <ul>
                {details.history.map((row) => (
                  <li key={row.id}>
                    <button
                      className="text-button"
                      onClick={() => {
                        setEvidence(null);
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
export function BrowserVerificationSummary({
  basePath,
  auditId,
}: {
  basePath: string;
  auditId: string;
}) {
  const [summary, setSummary] = useState<Record<string, number> | null>(null),
    [error, setError] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    async function load() {
      try {
        const data = await api.request<Record<string, number>>(
          basePath + "/audits/" + auditId + "/verification",
          { signal: controller.signal },
        );
        if (controller.signal.aborted) return;
        setSummary(data);
        setError(false);
        clearTimeout(timer);
        if (data.active) timer = setTimeout(() => void load(), 3000);
      } catch {
        if (!controller.signal.aborted) setError(true);
      }
    }
    const changed = (e: Event) => {
      if ((e as CustomEvent).detail === auditId) void load();
    };
    window.addEventListener("technical-verification-updated", changed);
    void load();
    return () => {
      controller.abort();
      clearTimeout(timer);
      window.removeEventListener("technical-verification-updated", changed);
    };
  }, [basePath, auditId]);
  return (
    <section className="audit-panel">
      <h2>Browser verification</h2>
      {error ? (
        <p role="alert">Browser verification summary could not be loaded.</p>
      ) : summary ? (
        <dl className="audit-verification-counts">
          {Object.entries(summary).map(([key, value]) => (
            <div key={key}>
              <dt>
                {
                  (
                    {
                      eligible: "Eligible findings",
                      verified: "Verified",
                      confirmed: "Confirmed browser issues",
                      unverified: "Unverified",
                      inconclusive: "Inconclusive",
                      active: "Active attempts",
                    } as Record<string, string>
                  )[key]
                }
              </dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <p role="status">Loading verification summary…</p>
      )}
    </section>
  );
}
export function VerificationDemos({ basePath }: { basePath: string }) {
  const [rows, setRows] = useState<Finding[]>([]),
    [error, setError] = useState<string | null>(null),
    [owner, setOwner] = useState(false),
    [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const [capability, setCapability] = useState<{
    available: boolean;
    explanation: string;
  } | null>(null);
  useEffect(() => {
    if (!open) return;
    let ignore = false;
    api
      .request<{
        findings: Finding[];
        available: boolean;
        explanation: string;
      }>(basePath + "/verification/demos")
      .then((rows) => {
        if (!ignore) {
          setRows(rows.findings);
          setCapability(rows);
          setOwner(true);
        }
      })
      .catch((e) => {
        if (!ignore) setError(e.message);
      });
    return () => {
      ignore = true;
    };
  }, [basePath, open]);
  async function create() {
    setBusy(true);
    try {
      await api.request(basePath + "/verification/demos", {
        method: "POST",
        body: {},
      });
      const loaded = await api.request<{
        findings: Finding[];
        available: boolean;
        explanation: string;
      }>(basePath + "/verification/demos");
      setRows(loaded.findings);
      setCapability(loaded);
      setError(null);
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Could not create demonstration.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <details
      className="audit-panel"
      onToggle={(e) => setOpen(e.currentTarget.open)}
    >
      <summary>Synthetic browser verification demonstration</summary>
      <p>
        Server-owned development fixtures. These findings are separate from
        customer audits. Browser results appear only after an approved
        execution.
      </p>
      {error && <p role="alert">{error}</p>}
      {capability && <p>{capability.explanation}</p>}
      {owner && capability?.available && rows.length === 0 && (
        <button
          className="button"
          disabled={busy}
          onClick={() => void create()}
        >
          {busy ? "Creating…" : "Prepare synthetic findings"}
        </button>
      )}
      {rows.map((row) => (
        <details key={row.id}>
          <summary>{row.title}</summary>
          <FindingVerification
            basePath={basePath}
            auditId={row.audit_id}
            issueId={row.id}
          />
        </details>
      ))}
    </details>
  );
}
