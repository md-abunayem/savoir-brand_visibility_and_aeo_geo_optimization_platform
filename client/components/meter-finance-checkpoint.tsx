"use client";
import { useState } from "react";
import { api } from "../lib/api";

type Row = Record<string, string | number | boolean | null>;
type Checkpoint = {
  id: string;
  sourceHash: string;
  capturedAt: string;
  cutoff: string;
  comparison?: { previousHash: string | null; unexplainedUnits: string | null };
  sources: {
    wallet: { available: number; reserved: number | null; used: number } | null;
    openHolds: number;
    reservedResidual: number | null;
    usedResidual: number | null;
    creditExceptions: Row;
    grants: Row[];
    ledger: Row[];
    sandboxPayments: Row[];
    invoiceLines: Row[];
    invoiceSummary: Row[];
    attempts: Row[];
    expenseSummary: Row[];
    unallocatedByCurrency: Row[];
  };
};
function EvidenceTable({
  title,
  rows,
  columns,
}: {
  title: string;
  rows: Row[];
  columns: [string, string][];
}) {
  return (
    <details>
      <summary>
        {title} ({rows.length})
      </summary>
      {rows.length ? (
        <div style={{ overflowX: "auto" }}>
          <table>
            <thead>
              <tr>
                {columns.map(([key, label]) => (
                  <th key={key}>{label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, index) => (
                <tr key={index}>
                  {columns.map(([key]) => (
                    <td key={key}>{String(row[key] ?? "Unknown")}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p>No records in this scope.</p>
      )}
    </details>
  );
}
export function FinanceCheckpoint() {
  const [tenant, setTenant] = useState(""),
    [account, setAccount] = useState(""),
    [category, setCategory] = useState("monitoring");
  const [report, setReport] = useState<Checkpoint | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [endpoint, setEndpoint] = useState(""),
    [month, setMonth] = useState("");
  async function capture(download: boolean) {
    setBusy(true);
    setError("");
    try {
      const result = await api.request<Checkpoint>(
        "/v1/operator/meter/observations/checkpoint",
        {
          method: "POST",
          body: {
            tenant,
            account,
            category,
            action: download ? "export" : "capture",
            ...(download
              ? { expectedHash: report?.sourceHash, expectedId: report?.id }
              : {}),
          },
        },
      );
      setReport(result);
      if (download) {
        const url = URL.createObjectURL(
          new Blob([JSON.stringify(result, null, 2)], {
            type: "application/json",
          }),
        );
        const a = document.createElement("a");
        a.href = url;
        a.download = "synthetic-checkpoint-" + result.id + ".json";
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Checkpoint unavailable");
      setReport(null);
    } finally {
      setBusy(false);
    }
  }
  const s = report?.sources;
  return (
    <section aria-label="Financial checkpoints">
      <h3>Financial checkpoints</h3>
      <fieldset disabled={busy}>
        <legend>Synthetic evidence scope</legend>
        <label>
          Tenant ID
          <input
            value={tenant}
            onChange={(e) => {
              setTenant(e.target.value);
              setReport(null);
            }}
          />
        </label>
        <label>
          Account alias
          <input
            value={account}
            onChange={(e) => {
              setAccount(e.target.value);
              setReport(null);
            }}
          />
        </label>
        <label>
          Wallet category
          <select
            value={category}
            onChange={(e) => {
              setCategory(e.target.value);
              setReport(null);
            }}
          >
            <option>monitoring</option>
            <option>crawl</option>
          </select>
        </label>
        <button
          type="button"
          disabled={!tenant || !account}
          onClick={() => void capture(false)}
        >
          Capture checkpoint
        </button>
      </fieldset>
      {error && <p role="alert">{error}</p>}
      {s && report && (
        <>
          <h4>Wallet and payment evidence</h4>
          <p>
            Unexplained change since prior checkpoint:{" "}
            {report.comparison?.unexplainedUnits ?? "unknown"} units
          </p>
          <p>
            {s.wallet
              ? `Available ${s.wallet.available} · Reserved ${s.wallet.reserved ?? "n/a"} · Used ${s.wallet.used}`
              : "Physical wallet row absent"}
          </p>
          <p>
            Open holds {s.openHolds} · Reserved difference{" "}
            {s.reservedResidual ?? "unknown"} · Used difference{" "}
            {s.usedResidual ?? "unknown"}. Opening balance and verified revenue
            are unknown.
          </p>
          <EvidenceTable
            title="Exceptions"
            rows={Object.entries(s.creditExceptions)
              .filter(([, value]) => Boolean(value))
              .map(([check, value]) => ({ check, value }))}
            columns={[
              ["check", "Check"],
              ["value", "Finding"],
            ]}
          />
          <EvidenceTable
            title="Credit grants"
            rows={s.grants}
            columns={[
              ["referenceHash", "Source reference hash"],
              ["ledgerLinks", "Ledger matches"],
            ]}
          />
          <EvidenceTable
            title="Credit ledger"
            rows={s.ledger}
            columns={[
              ["kind", "Movement"],
              ["at", "Time"],
              ["amount", "Units"],
              ["balanceAfter", "Recorded balance"],
            ]}
          />
          <EvidenceTable
            title="Sandbox payment evidence"
            rows={s.sandboxPayments}
            columns={[
              ["kind", "Event"],
              ["outcome", "Disposition"],
              ["currency", "Currency"],
              ["minorUnits", "Minor units"],
              ["objectHash", "Object hash"],
            ]}
          />
          <h4>Provider expenses</h4>
          <p>
            Actual invoice-reconciled expense is unknown. Totals below use the
            selected account and tenant across all periods.
          </p>
          <EvidenceTable
            title="Observed expense totals"
            rows={s.expenseSummary}
            columns={[
              ["currency", "Currency"],
              ["known_subtotal", "Known subtotal"],
              ["reported_total", "Vendor reported"],
              ["unknown_count", "Unpriced attempts"],
              ["pending_review", "Pending review"],
            ]}
          />
          <label>
            Endpoint filter
            <input
              value={endpoint}
              onChange={(e) => setEndpoint(e.target.value)}
            />
          </label>
          <label>
            Attempt month (UTC)
            <input
              type="month"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
            />
          </label>
          <EvidenceTable
            title="Attempts"
            rows={s.attempts.filter(
              (r) =>
                String(r.endpoint).includes(endpoint) &&
                String(r.started_at).startsWith(month),
            )}
            columns={[
              ["endpoint", "Endpoint"],
              ["requested_model", "Requested"],
              ["returned_model", "Returned"],
              ["tariff_id", "Rate version"],
              ["state", "Match"],
              ["currency", "Valuation currency"],
              ["difference", "Difference"],
            ]}
          />
          <EvidenceTable
            title="Imported amounts by currency"
            rows={s.invoiceSummary}
            columns={[
              ["currency", "Currency"],
              ["category", "Category"],
              ["evidence_class", "Evidence class"],
              ["imported_amount", "Imported amount"],
              ["without_attempt", "Lines without attempt"],
            ]}
          />
          <EvidenceTable
            title="Invoice evidence and corrections"
            rows={s.invoiceLines}
            columns={[
              ["id", "Line ID"],
              ["classification", "Source class"],
              ["category", "Category"],
              ["amount", "Allocated amount"],
              ["currency", "Currency"],
              ["corrects", "Corrected line"],
              ["sourceHash", "Evidence digest"],
            ]}
          />
          <EvidenceTable
            title="Shared account residuals"
            rows={s.unallocatedByCurrency}
            columns={[
              ["category", "Category"],
              ["currency", "Currency"],
              ["amount", "Unallocated amount"],
              ["evidence_class", "Evidence class"],
            ]}
          />
          <p>
            Captured {report.capturedAt} · {report.sourceHash}
          </p>
          <button
            type="button"
            disabled={busy}
            onClick={() => void capture(true)}
          >
            Export redacted checkpoint
          </button>
        </>
      )}
    </section>
  );
}
