"use client";

import { useState } from "react";
import { FinanceCheckpoint } from "./meter-finance-checkpoint";
import { api } from "../lib/api";
type Observation = {
  id: string;
  root_id: string;
  parent_id: string;
  tenant_id: string | null;
  started_at: string;
  purpose: string;
  endpoint: string;
  requested_model: string | null;
  returned_model: string | null;
  outcome: string;
  completion: string | null;
  transport: string;
  currency: string | null;
  known_subtotal: string | null;
  total: string | null;
  missing: string[];
  basis: string | null;
  invoice_currency: string | null;
  invoice_amount: string | null;
  difference: string | null;
  units: Record<string, number | null> | null;
  usage_detail: Record<string, number | null> | null;
};
type Cursor = { before: string; id: string };
type Data = {
  observations: Observation[];
  allocations: {
    category: string;
    currency: string;
    tenant_id: string | null;
    matched: boolean;
    evidence_class: string;
    amount: string;
    lines: string;
  }[];
  tariffs: {
    id: string;
    endpoint: string;
    model: string;
    currency: string;
    effective_from: string;
    effective_until: string;
    evidence_hash: string;
    account_scope: string;
    prices: Record<string, string>;
  }[];
  next: Cursor | null;
};
const path = "/v1/operator/meter/observations";
const money = (n: string | null, c: string | null) =>
  n === null ? "Unknown" : (c ?? "Currency unknown") + " " + n;
export function MeterObservations() {
  const [data, setData] = useState<Data | null>(null),
    [error, setError] = useState(""),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  const [mode, setMode] = useState("invoices"),
    [input, setInput] = useState(""),
    [preview, setPreview] = useState("");
  async function load(cursor?: Cursor) {
    const next = await api.request<Data>(
      path + (cursor ? "?" + new URLSearchParams(cursor) : ""),
    );
    setData((old) =>
      cursor && old
        ? { ...next, observations: [...old.observations, ...next.observations] }
        : next,
    );
  }
  async function act(fn: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Request failed");
    } finally {
      setBusy(false);
    }
  }
  async function submit(dryRun: boolean) {
    const parsed: unknown = JSON.parse(input);
    if (mode === "tariffs") {
      await api.request(path + "/tariffs", { method: "POST", body: parsed });
      setMessage("Tariff version recorded.");
      setInput("");
    } else {
      const result = await api.request<{ newLines: number; existing: number }>(
        path + "/invoices",
        { method: "POST", body: { dryRun, lines: parsed } },
      );
      setMessage(
        (dryRun ? "Preview" : "Import") +
          " · " +
          result.newLines +
          " new lines · " +
          result.existing +
          " already recorded",
      );
      setPreview(dryRun ? input : "");
    }
    if (!dryRun) await load();
  }
  return (
    <details
      onToggle={(e) => {
        if (e.currentTarget.open && !data && !busy) void act(() => load());
      }}
    >
      <summary>Observed costs and invoice reconciliation</summary>
      <FinanceCheckpoint />
      <button disabled={busy} onClick={() => void act(() => load())}>
        Refresh observations
      </button>
      {error && <p role="alert">{error}</p>}
      {message && <p role="status">{message}</p>}
      {data && (
        <>
          <p>
            Costs retain their source currencies. An unconfirmed dispatch may
            have incurred an expense.
          </p>
          {data.observations.length === 0 ? (
            <p>No provider attempts recorded.</p>
          ) : (
            <div style={{ overflowX: "auto" }}>
              <table>
                <thead>
                  <tr>
                    <th>Observed attempt</th>
                    <th>Outcome</th>
                    <th>Known subtotal</th>
                    <th>Provider cost</th>
                    <th>Imported invoice lines</th>
                    <th>Difference</th>
                  </tr>
                </thead>
                <tbody>
                  {data.observations.map((o) => (
                    <tr key={o.id}>
                      <td>
                        <details>
                          <summary>
                            {o.endpoint} · {o.started_at}
                          </summary>
                          <p>
                            Requested {o.requested_model ?? "unreported"} ·
                            returned {o.returned_model ?? "unreported"}
                          </p>
                          <p>
                            {o.purpose} · {o.transport} · tenant{" "}
                            {o.tenant_id ?? "platform"} · root {o.root_id} ·
                            parent {o.parent_id} · attempt {o.id}
                          </p>
                          <pre>
                            {JSON.stringify(
                              { units: o.units, detail: o.usage_detail },
                              null,
                              2,
                            )}
                          </pre>
                        </details>
                      </td>
                      <td>
                        {o.outcome} · {o.completion ?? "pending"}
                      </td>
                      <td>{money(o.known_subtotal, o.currency)}</td>
                      <td>
                        {money(o.total, o.currency)} · {o.basis ?? "pending"}
                        <small> {o.missing.join(", ")}</small>
                      </td>
                      <td>{money(o.invoice_amount, o.invoice_currency)}</td>
                      <td>{money(o.difference, o.currency)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {data.next && (
            <button
              disabled={busy}
              onClick={() => void act(() => load(data.next!))}
            >
              Load older attempts
            </button>
          )}
          <h4>Invoice allocations</h4>
          {!data.allocations.length && <p>No invoice lines imported.</p>}
          {data.allocations.map((a) => (
            <p
              key={[
                a.category,
                a.currency,
                a.tenant_id,
                a.matched,
                a.evidence_class,
              ].join("-")}
            >
              {a.category} · {a.matched ? "allocated" : "unallocated"} ·{" "}
              {a.tenant_id ?? "account"} · {money(a.amount, a.currency)} ·{" "}
              {a.lines} lines
            </p>
          ))}
          <details>
            <summary>Effective tariffs ({data.tariffs.length})</summary>
            {data.tariffs.map((t) => (
              <p key={t.id}>
                {t.endpoint} {t.model} · {t.account_scope} · {t.effective_from}{" "}
                to {t.effective_until} · source hash {t.evidence_hash} · {t.currency} per
                unit {JSON.stringify(t.prices)}
              </p>
            ))}
          </details>
          <label>
            Import type
            <select
              value={mode}
              onChange={(e) => {
                setMode(e.target.value);
                setInput("");
                setPreview("");
                setMessage("");
              }}
            >
              <option value="invoices">Invoice lines</option>
              <option value="tariffs">Account tariff</option>
            </select>
          </label>
          <p>
            {mode === "invoices"
              ? "Paste a JSON array of invoice lines. Each line needs vendor, account_scope, bill_ref, line_ref, category (provider, payment or storage), currency, amount as a decimal string, incurred_at, evidence_ref and attempt_id (or null). Use evidence_class synthetic for fixtures. Optional source_hash (SHA-256), sku (endpoint), corrects_id (prior line UUID), disputed and allocations (tenant UUID to decimal amount) preserve evidence. Corrections are signed deltas. Import only independent charge lines."
              : "Paste one JSON object with endpoint, model (empty for retrieval), account_scope, effective_from, effective_until, currency, evidence_ref and prices. Each price is a decimal string per single unit. Omit unknown rates."}
          </p>
          <label>
            Redacted source JSON
            <textarea
              rows={6}
              value={input}
              onChange={(e) => {
                setInput(e.target.value);
                setPreview("");
              }}
            />
          </label>
          {mode === "invoices" && (
            <button
              disabled={busy || !input}
              onClick={() => void act(() => submit(true))}
            >
              Preview invoice import
            </button>
          )}
          <button
            disabled={
              busy || !input || (mode === "invoices" && preview !== input)
            }
            onClick={() => void act(() => submit(false))}
          >
            {mode === "invoices"
              ? "Record invoice lines"
              : "Record dated tariff"}
          </button>
        </>
      )}
    </details>
  );
}
