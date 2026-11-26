"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "../lib/api";
import { MeterQuote } from "./meter-quote";
import styles from "./customer-meter.module.css";
type Usage = {
  tenantId: string;
  asOf: string;
  windowStart: string;
  planVersion: number | null;
  subscription: null | {
    tier: string;
    status: string;
    periodEnd: string | null;
    cancelAtPeriodEnd: boolean;
    monitoringAllowance: number;
    crawlAllowance: number;
    hasPortal: boolean;
  };
  balance: null | { available: number; reserved: number; used: number };
  crawl: null | { available: number; used: number };
  projects: number;
  seats: number;
  daysRemaining: number | null;
  lowBalance: boolean;
  usage: {
    project_id: string;
    project: string;
    engine: string;
    used: number;
    queued: number;
    processing: number;
  }[];
};
function date(s: string) {
  return new Date(s).toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}
export function CustomerUsage({
  tenantId,
  onManage,
}: {
  tenantId: string;
  onManage: () => void;
}) {
  const [data, setData] = useState<Usage | null>(null),
    [error, setError] = useState(""),
    [revision, refresh] = useState(0),
    [portalBusy, setPortalBusy] = useState(false);
  const [features, setFeatures] = useState({
    pages: 0,
    documents: 0,
    scans: 0,
    reviews: 0,
  });
  const base = "/v1/billing/tenants/" + tenantId;
  useEffect(() => {
    const c = new AbortController();
    api
      .request<Usage>(base + "/meter", { signal: c.signal })
      .then((d) => {
        if (!c.signal.aborted) {
          setData(d);
          setError("");
        }
      })
      .catch(() => {
        if (!c.signal.aborted) {
          setData(null);
          setError("Workspace usage could not be loaded.");
        }
      });
    return () => c.abort();
  }, [base, revision]);
  const d = data?.tenantId === tenantId ? data : null;
  async function portal() {
    setPortalBusy(true);
    try {
      const r = await api.request<{ url: string }>(base + "/portal", {
        method: "POST",
        body: { returnUrl: window.location.href },
      });
      window.location.assign(r.url);
    } catch {
      setError("The invoice portal could not be opened.");
      setPortalBusy(false);
    }
  }

  return (
    <section className={styles.usage} aria-labelledby="meter-heading">
      <h1 id="meter-heading">Plan and usage</h1>
      <div className={styles.actions}>
        <Link href="/pricing">Published plans</Link>
        <button onClick={() => refresh((n) => n + 1)}>Refresh usage</button>
        <button onClick={onManage}>Existing billing controls</button>
      </div>
      {error && <p role="alert">{error}</p>}
      {!d && !error && <p role="status">Loading workspace usage…</p>}
      {d && (
        <>
          <section>
            <h2>{d.subscription?.tier ?? "No recorded subscription"}</h2>
            {d.subscription && (
              <>
                <p>Subscription · {d.subscription.status}</p>
                <p>
                  Current period ends{" "}
                  {d.subscription.periodEnd
                    ? date(d.subscription.periodEnd)
                    : "on an unconfirmed date"}
                  {d.subscription.cancelAtPeriodEnd
                    ? " · cancellation scheduled"
                    : ""}
                  .
                </p>
                <p>
                  Monthly allowance · {d.subscription.monitoringAllowance}{" "}
                  monitoring credits and {d.subscription.crawlAllowance} crawl
                  credits.
                </p>
              </>
            )}
            <p>
              Effective Meter plan version · {d.planVersion ?? "Unassigned"}
            </p>
            <p>
              Projects sharing this balance · {d.projects} (excluding archived). Assigned seats · {d.seats}. Project and seat limits are unconfirmed.
            </p>
            {d.subscription && <p>Invoice amounts, billing currency and applicable taxes appear on your issued invoices. Studio, grader and review allowances are unconfirmed for this subscription.</p>}
            {d.subscription?.hasPortal ? (
              <button disabled={portalBusy} onClick={portal}>
                View invoices in Stripe
              </button>
            ) : (
              <p>Invoice portal unavailable for this workspace.</p>
            )}
          </section>
          <section>
            <h2>Monitoring balance</h2>
            {d.balance ? (
              <dl>
                {Object.entries(d.balance).map(([k, v]) => (
                  <div key={k}>
                    <dt>
                      {k === "used"
                        ? "Used to date"
                        : k === "available"
                          ? "Available"
                          : "Reserved"}
                    </dt>
                    <dd>{v.toLocaleString()}</dd>
                  </div>
                ))}
              </dl>
            ) : (
              <p>Monitoring balance has not been provisioned.</p>
            )}
            {d.crawl && (
              <p>
                Crawl credits · {d.crawl.available} available · {d.crawl.used}{" "}
                used.
              </p>
            )}
            {d.lowBalance && (
              <p role="status">
                {d.balance?.available === 0
                  ? "Monitoring credits exhausted."
                  : "Low balance · one week or less at recent usage."}
              </p>
            )}
            <p>
              {d.daysRemaining === null
                ? "Forecast unavailable until a balance and recent consumption are recorded."
                : d.daysRemaining +
                  " days of monitoring remaining at the trailing 30-day average."}
            </p>
          </section>
          <section>
            <h2>Usage by project and engine</h2>
            <p>
              Committed credits from {date(d.windowStart)} to {date(d.asOf)}{" "}
              UTC. Pending counts include all queued and processing jobs.
            </p>
            {d.usage.length ? (
              <div className={styles.scroll}>
                <table>
                  <caption>Monitoring usage and pending jobs</caption>
                  <thead>
                    <tr>
                      {[
                        "Project",
                        "Engine",
                        "Used",
                        "Queued",
                        "Processing",
                      ].map((h) => (
                        <th scope="col" key={h}>
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {d.usage.map((r) => (
                      <tr key={r.project_id + r.engine}>
                        <th scope="row">{r.project}</th>
                        <td>{r.engine}</td>
                        <td>{r.used}</td>
                        <td>{r.queued}</td>
                        <td>{r.processing}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p>No recent usage or pending monitoring jobs.</p>
            )}
            <a href={base + "/meter/export"}>
              Export usage snapshot (JSON)
            </a>
          </section>
          <details>
            <summary>Estimate feature usage</summary>
            {(Object.keys(features) as (keyof typeof features)[]).map((k) => (
              <label key={k}>
                {
                  {
                    pages: "Crawl pages",
                    documents: "Studio documents",
                    scans: "Grader scans",
                    reviews: "Explicit reviews",
                  }[k]
                }
                <input
                  type="number"
                  min={0}
                  max={k === "pages" ? 10000 : 1000}
                  value={features[k]}
                  onChange={(e) =>
                    setFeatures({ ...features, [k]: Number(e.target.value) })
                  }
                />
              </label>
            ))}
            <MeterQuote
              selection={
                Object.values(features).some((n) => n > 0)
                  ? {
                      engines: [],
                      prompts: 0,
                      markets: [{ country: "US", language: "en" }],
                      samples: 1,
                      features,
                    }
                  : null
              }
            />
          </details>
        </>
      )}
    </section>
  );
}
