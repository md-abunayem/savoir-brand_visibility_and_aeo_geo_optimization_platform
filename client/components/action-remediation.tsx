"use client";
import { useEffect, useRef, useState } from "react";
import { api, ApiError } from "../lib/api";
import { VerificationState } from "./technical-verification";
type Revision = {
  id: string;
  parent_id: string | null;
  body: { scenario: string; repaired: boolean; claim: string | null };
  content_hash: string;
};
type Proposal = {
  id: string;
  revision_id: string;
  attempt_id: string;
  status: string;
  mode: string;
  decision: {
    operation: string;
    cause: string;
    risk: string;
    uncertainty: string;
  } | null;
  evidenceUnavailable: boolean;
  changeSet?: unknown;
  model_usage?: unknown;
  input_hash?: string;
};
type Detail = {
  cycle: {
    state: string;
    current_revision_id: string | null;
    current_attempt_id: string;
    iterations: number;
    iteration_limit: number;
  };
  context: {
    source: unknown;
    synthetic: boolean;
    objectiveVersion: string;
    expected: string;
    observed: string;
    status: string;
    evidenceRef: string | null;
    evidenceUntil: string | null;
    reason: string;
    progress: number;
    credits: string | null;
  };
  revisions: Revision[];
  proposals: Proposal[];
  events: {
    id: string;
    event: string;
    actor_id: string;
    created_at: string;
    proposal_id: string | null;
    revision_id: string | null;
    attempt_id: string | null;
  }[];
  links: {
    attempt_id: string;
    source_kind: string;
    status: string;
    expected: string;
    observed: string | null;
    reason: string | null;
    credits: string | null;
    fixture_revision_id: string | null;
  }[];
  eligibility: { canPropose: boolean; guidance: string };
  capability: {
    canApprove: boolean;
    developmentEnabled: boolean;
    modelAvailable: boolean;
    reservation: number;
  };
};
export function RemediationState({
  loading,
  error,
  canApprove = true,
}: {
  loading?: boolean;
  error?: string;
  canApprove?: boolean;
}) {
  return (
    <VerificationState
      loading={!!loading}
      error={error ?? null}
      canWrite={canApprove}
      available={true}
    />
  );
}
export function ActionRemediation({
  base,
  actionId,
}: {
  base: string;
  actionId: string;
}) {
  const path = base + "/" + actionId + "/remediation";
  const [data, setData] = useState<Detail | null>(null),
    [loading, setLoading] = useState(true),
    [missing, setMissing] = useState(false),
    [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false),
    [modelConsent, setModelConsent] = useState(false),
    [creditConsent, setCreditConsent] = useState(false),
    [proof, setProof] = useState<unknown>();
  const [revision, setRevision] = useState(0);
  const key = useRef<string | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    async function load() {
      try {
        const next = await api.request<Detail>(path, {
          signal: controller.signal,
        });
        if (controller.signal.aborted) return;
        setData(next);
        setMissing(false);
        setError(undefined);
        if (
          [
            "reverification_queued",
            "reverification_running",
            "proposal_generating",
          ].includes(next.cycle.state)
        )
          timer = setTimeout(() => void load(), 3000);
      } catch (e) {
        if (!controller.signal.aborted) {
          if (e instanceof ApiError && e.status === 404) setMissing(true);
          else
            setError(
              e instanceof Error ? e.message : "Remediation unavailable",
            );
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void load();
    return () => {
      controller.abort();
      if (timer) clearTimeout(timer);
    };
  }, [path, revision]);
  async function write(operation: string, body: unknown) {
    setBusy(true);
    setError(undefined);
    try {
      await api.request(path + "/" + operation, {
        method: "POST",
        body: JSON.stringify(body),
      });
      key.current = null;
      setModelConsent(false);
      setCreditConsent(false);
      setRevision((v) => v + 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Request failed");
    } finally {
      setBusy(false);
    }
  }
  if (loading || error)
    return <RemediationState loading={loading} error={error} />;
  if (missing)
    return (
      <p>
        No browser verification is linked. Link an existing attempt from
        Verification findings in Action Center.
      </p>
    );
  if (!data) return null;
  const p = data.proposals.find((p) =>
    ["awaiting_approval", "approved"].includes(p.status),
  );
  const current = data.revisions.find(
    (r) => r.id === data.cycle.current_revision_id,
  );
  return (
    <section
      className="audit-verification-panel"
      aria-label="Evidence-driven remediation"
    >
      <h3>Verification and remediation</h3>
      <p>
        {data.context.synthetic
          ? "Synthetic development action"
          : "Customer action: reviewed workflow only"}
        . Live closed-loop acceptance remains pending.
      </p>
      <dl>
        <dt>Remediation state</dt>
        <dd>{data.cycle.state.replaceAll("_", " ")}</dd>
        <dt>Source</dt>
        <dd>
          <pre>{JSON.stringify(data.context.source, null, 2)}</pre>
        </dd>
        <dt>Original objective</dt>
        <dd>{data.context.objectiveVersion}</dd>
        <dt>Expected / observed</dt>
        <dd>
          {data.context.expected} / {data.context.observed}
        </dd>
        <dt>Current browser status</dt>
        <dd>
          {data.context.status} | {data.context.reason} |{" "}
          {data.context.progress} completed steps
        </dd>
        <dt>Reported Kane credits</dt>
        <dd>{data.context.credits ?? "Unknown"}</dd>
        <dt>Evidence</dt>
        <dd>
          {data.context.evidenceRef
            ? "Available until " +
              new Date(data.context.evidenceUntil!).toLocaleString()
            : "Unavailable"}
        </dd>
      </dl>
      <p>{data.eligibility.guidance}</p>
      <p>
        Reviewed model attempts {data.cycle.iterations} /{" "}
        {data.cycle.iteration_limit}. Every model call and browser re-test needs
        separate approval.
      </p>
      <RemediationState canApprove={data.capability.canApprove} />
      {data.eligibility.canPropose &&
        data.capability.developmentEnabled &&
        data.capability.modelAvailable &&
        ["awaiting_proposal", "correction_unsuccessful", "rejected"].includes(
          data.cycle.state,
        ) && (
          <div>
            <label>
              <input
                type="checkbox"
                checked={modelConsent}
                onChange={(e) => setModelConsent(e.target.checked)}
              />
              Approve one metered AI proposal for this evidence and current
              revision
            </label>
            <button
              disabled={busy || !modelConsent}
              onClick={() => {
                key.current ??= crypto.randomUUID();
                void write("proposals", {
                  idempotencyKey: key.current,
                  approveModelUsage: true,
                });
              }}
            >
              Generate AI proposal
            </button>
          </div>
        )}
      {data.proposals.map((proposal) => (
        <details key={proposal.id} open={proposal === p}>
          <summary>
            Proposal {proposal.id} | {proposal.status} |{" "}
            {proposal.mode === "simulated"
              ? "Simulated model output"
              : "AI model request"}
          </summary>
          <p>
            Evidence attempt {proposal.attempt_id}. Target revision{" "}
            {proposal.revision_id}.
          </p>
          {proposal.decision ? (
            <>
              <p>
                Proposed operation:{" "}
                {proposal.decision.operation.replaceAll("_", " ")}. Probable
                cause: {proposal.decision.cause.replaceAll("_", " ")}.
              </p>
              <p>
                Risk: {proposal.decision.risk}. Uncertainty:{" "}
                {proposal.decision.uncertainty}. Scope: registered synthetic
                document only. Rollback restores the preserved baseline as
                another immutable revision.
              </p>
              <p>
                The original objective and acceptance criteria remain unchanged.
              </p>
            </>
          ) : (
            <p>
              Decision details unavailable, expired or awaiting valid model
              output.
            </p>
          )}
          <p>AI input SHA-256: {proposal.input_hash}</p>
          <details>
            <summary>Separately metered model usage</summary>
            <pre>{JSON.stringify(proposal.model_usage ?? [], null, 2)}</pre>
          </details>
          {proposal.changeSet ? (
            <pre>{JSON.stringify(proposal.changeSet, null, 2)}</pre>
          ) : null}
          {proposal.status === "awaiting_approval" && (
            <div>
              <button
                disabled={busy || !proposal.decision}
                onClick={() =>
                  void write("decision", {
                    proposalId: proposal.id,
                    revisionId: proposal.revision_id,
                    decision: "approve",
                  })
                }
              >
                Approve this proposal and revision
              </button>
              <button
                disabled={busy}
                onClick={() =>
                  void write("decision", {
                    proposalId: proposal.id,
                    revisionId: proposal.revision_id,
                    decision: "reject",
                  })
                }
              >
                Reject proposal
              </button>
            </div>
          )}
          {proposal.status === "approved" && (
            <button
              disabled={
                busy || proposal.decision?.operation === "manual_review"
              }
              onClick={() =>
                void write("apply", {
                  proposalId: proposal.id,
                  revisionId: proposal.revision_id,
                })
              }
            >
              Apply approved synthetic correction
            </button>
          )}
        </details>
      ))}
      {current && (
        <details>
          <summary>Actual target revisions and change set</summary>
          {data.revisions.map((r) => (
            <div key={r.id}>
              <p>
                Revision {r.id} | parent {r.parent_id ?? "baseline"} | SHA-256{" "}
                {r.content_hash}
              </p>
              <pre>{JSON.stringify(r.body, null, 2)}</pre>
            </div>
          ))}
        </details>
      )}
      {data.cycle.state === "awaiting_reverification_approval" && (
        <div>
          <label>
            <input
              type="checkbox"
              checked={creditConsent}
              onChange={(e) => setCreditConsent(e.target.checked)}
            />
            Approve one Kane re-test of revision {current?.id}. Reservation{" "}
            {data.capability.reservation} credits is admission control.
          </label>
          <button
            disabled={busy || !creditConsent}
            onClick={() => {
              key.current ??= crypto.randomUUID();
              void write("reverify", {
                idempotencyKey: key.current,
                revisionId: current?.id,
                approveProviderCredits: true,
              });
            }}
          >
            Re-verify unchanged policy
          </button>
        </div>
      )}
      {[
        "reverification_queued",
        "reverification_running",
        "proposal_generating",
        "awaiting_approval",
        "approved",
      ].includes(data.cycle.state) && (
        <button disabled={busy} onClick={() => void write("cancel", {})}>
          Cancel current workflow
        </button>
      )}
      {current &&
        [
          "awaiting_reverification_approval",
          "correction_unsuccessful",
          "inconclusive",
          "provider_error",
          "verified_resolution",
          "cancelled",
        ].includes(data.cycle.state) && (
          <button
            disabled={busy}
            onClick={() => void write("rollback", { revisionId: current.id })}
          >
            Roll back controlled correction
          </button>
        )}
      <details>
        <summary>Browser attempt history and private evidence</summary>
        {data.links.map((l) => (
          <div key={l.attempt_id}>
            <span>
              {l.attempt_id} | {l.source_kind} | {l.status} | expected{" "}
              {l.expected} | observed {l.observed ?? "Unknown"} | {l.reason} |
              credits {l.credits ?? "Unknown"} | revision{" "}
              {l.fixture_revision_id ?? "Original fixture"}{" "}
            </span>
            <button
              onClick={async () => {
                try {
                  setProof(
                    await api.request(path + "/evidence/" + l.attempt_id),
                  );
                } catch (e) {
                  setError(
                    e instanceof Error ? e.message : "Evidence unavailable",
                  );
                }
              }}
            >
              Inspect authorized evidence manifest
            </button>
          </div>
        ))}
      </details>
      <RemediationTimeline events={data.events} />
      <button
        onClick={async () => {
          try {
            setProof(await api.request(path + "/export"));
          } catch (e) {
            setError(e instanceof Error ? e.message : "Export unavailable");
          }
        }}
      >
        Prepare sanitized demonstration record
      </button>
      {proof !== undefined && (
        <details open>
          <summary>Authorized record</summary>
          <pre>{JSON.stringify(proof, null, 2)}</pre>
        </details>
      )}
    </section>
  );
}
export function VerificationActionLinks({ base }: { base: string }) {
  const [show, setShow] = useState(false),
    [synthetic, setSynthetic] = useState(false),
    [attempts, setAttempts] = useState<
      {
        id: string;
        status: string;
        objective_version: string;
        synthetic: boolean;
      }[]
    >([]),
    [action, setAction] = useState<string>(),
    [error, setError] = useState<string>(),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!show) return;
    const c = new AbortController();
    api
      .request<typeof attempts>(
        base + "/verification/candidates?includeSynthetic=" + synthetic,
        { signal: c.signal },
      )
      .then(setAttempts)
      .catch((e) => {
        if (!c.signal.aborted)
          setError(e instanceof Error ? e.message : "Unable to load findings");
      });
    return () => c.abort();
  }, [base, show, synthetic]);
  return (
    <section className="audit-verification-panel">
      <button onClick={() => setShow((v) => !v)}>Verification findings</button>
      {show && (
        <>
          <p>
            Link existing technical or citation browser results. This starts no
            paid execution. Prepare initial synthetic fixtures and approve their
            browser test in Technical Audit or Citation Intelligence first.
          </p>
          <label>
            <input
              type="checkbox"
              checked={synthetic}
              onChange={(e) => {
                setSynthetic(e.target.checked);
                setAction(undefined);
                setError(undefined);
              }}
            />
            Include synthetic development demonstrations
          </label>
          {error && <p role="alert">{error}</p>}
          {attempts.length === 0 && <p>No matching browser attempts.</p>}
          {attempts.map((a) => (
            <p key={a.id}>
              {a.synthetic ? "Synthetic" : "Customer"} | {a.objective_version} |{" "}
              {a.status} | {a.id}{" "}
              <button
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    const r = await api.request<{ actionId: string }>(
                      base + "/verification/link",
                      {
                        method: "POST",
                        body: JSON.stringify({
                          attemptId: a.id,
                          includeSynthetic: synthetic,
                        }),
                      },
                    );
                    setAction(r.actionId);
                    setError(undefined);
                  } catch (e) {
                    setError(e instanceof Error ? e.message : "Link failed");
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                Link to Action Center
              </button>
            </p>
          ))}
          {action && (
            <ActionRemediation key={action} base={base} actionId={action} />
          )}
        </>
      )}
    </section>
  );
}

export function RemediationTimeline({
  events,
}: {
  events: {
    id: string;
    event: string;
    actor_id: string;
    created_at: string;
    proposal_id: string | null;
    revision_id: string | null;
    attempt_id: string | null;
  }[];
}) {
  return (
    <details>
      <summary>Agent activity timeline</summary>
      <ol>
        {events.map((e) => (
          <li key={e.id}>
            {e.event.replaceAll("_", " ")} |{" "}
            {new Date(e.created_at).toLocaleString()} | actor {e.actor_id}
            {e.attempt_id ? " | attempt " + e.attempt_id : ""}
            {e.revision_id ? " | revision " + e.revision_id : ""}
          </li>
        ))}
      </ol>
    </details>
  );
}
