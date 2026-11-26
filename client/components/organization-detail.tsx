"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { api } from "../lib/api";
import { SavoirLogo } from "./savoir-logo";
import type { OperatorAuditLog } from "../lib/types";
import styles from "./organization-detail.module.css";

type Detail = {
  tenant: { id: string; name: string; region: string; status: string; created_at: string };
  projects: { id: string; brand_name: string; domain: string; status: string }[];
  subscription: { plan_tier: string; status: string } | null;
  balances: { monitoring: { available: number; reserved: number; used: number }; crawl: { available: number; used: number } };
  ledger: { id: string; category: string; amount: number; balanceAfter: number; description: string; createdAt: string }[];
};

export function OrganizationDetail({ id }: { id: string }) {
  const [detail, setDetail] = useState<Detail | null>(null);
  const [audit, setAudit] = useState<OperatorAuditLog[] | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [action, setAction] = useState("status");
  const [status, setStatus] = useState("paused");
  const [category, setCategory] = useState("monitoring");
  const [amount, setAmount] = useState("100");
  const [reason, setReason] = useState("");
  const load = useCallback(async () => {
    const [organization, events] = await Promise.allSettled([
      api.request<Detail>(`/v1/operator/tenants/${encodeURIComponent(id)}`),
      api.request<OperatorAuditLog[]>(`/v1/operator/audit-logs?targetTenantId=${encodeURIComponent(id)}&limit=50`),
    ]);
    if (organization.status === "fulfilled") { setDetail(organization.value); setError(""); }
    else { setDetail(null); setError(organization.reason instanceof Error ? organization.reason.message : "Unable to load organization."); }
    setAudit(events.status === "fulfilled" ? events.value : null);
  }, [id]);
  useEffect(() => { void Promise.resolve().then(load); }, [load]);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (busy) return; setBusy(true); setError(""); setNotice("");
    try {
      await api.request(`/v1/operator/tenants/${encodeURIComponent(id)}/${action === "status" ? "status" : "credits"}`, { method: "POST", body: action === "status" ? { status, reason: reason.trim() } : { category, amount: Number(amount), reason: reason.trim() } });
      setReason(""); setNotice("Organization updated. The action has been recorded in the audit log."); await load();
    } catch (problem) { setError(problem instanceof Error ? problem.message : "Unable to update organization."); }
    finally { setBusy(false); }
  }
  return <main className={styles.page}><header className={styles.header}><SavoirLogo className={styles.logo} /><Link href="/operator#tenants">← Back to organizations</Link></header>
    {error && <p role="alert" className={styles.error}>{error} <button type="button" onClick={() => void load()}>Retry</button> {!detail && <Link href="/operator/login">Admin sign in</Link>}</p>}
    {notice && <p role="status" className={styles.notice}>{notice}</p>}
    {!detail ? !error && <p role="status">Loading organization...</p> : <>
      <div className={styles.title}><div><p className={styles.eyebrow}>ORGANIZATION DETAILS</p><h1>{detail.tenant.name}</h1><p>{detail.tenant.id}</p></div><span className={styles.badge}>{detail.tenant.status}</span></div>
      <div className={styles.metrics}><section><span>Subscription</span><strong>{detail.subscription?.plan_tier ?? "No subscription"}</strong><small>{detail.subscription?.status ?? "Not configured"}</small></section><section><span>Monitoring credits</span><strong>{detail.balances.monitoring.available.toLocaleString()}</strong><small>{detail.balances.monitoring.reserved} reserved · {detail.balances.monitoring.used} used</small></section><section><span>Crawl credits</span><strong>{detail.balances.crawl.available.toLocaleString()}</strong><small>{detail.balances.crawl.used} used</small></section><section><span>Created</span><strong className={styles.date}>{new Date(detail.tenant.created_at).toLocaleDateString()}</strong><small>Region: {detail.tenant.region}</small></section></div>
      <div className={styles.columns}><div className={styles.stack}>
        <section className={styles.panel}><h2>Projects</h2>{detail.projects.length ? <ul className={styles.list}>{detail.projects.map(project => <li key={project.id}><div><strong>{project.brand_name}</strong><small>{project.domain}</small></div><span className={styles.badge}>{project.status}</span></li>)}</ul> : <p>No projects found.</p>}</section>
        <section className={styles.panel}><h2>Recent credit history</h2><p>Latest 20 entries.</p><div className={styles.scroll}><table><thead><tr><th>Date</th><th>Category</th><th>Change</th><th>Balance</th><th>Description</th></tr></thead><tbody>{detail.ledger.map(entry => <tr key={entry.id}><td>{new Date(entry.createdAt).toLocaleString()}</td><td>{entry.category}</td><td>{entry.amount > 0 ? "+" : ""}{entry.amount}</td><td>{entry.balanceAfter}</td><td>{entry.description}</td></tr>)}</tbody></table>{!detail.ledger.length && <p>No credit history recorded.</p>}</div></section>
        <section className={styles.panel}><h2>Organization audit history</h2><p>Latest 50 administrative actions.</p>{audit === null ? <p role="alert">Audit history is unavailable.</p> : audit.length ? <ul className={styles.list}>{audit.map(entry => <li key={entry.id}><div><strong>{entry.action}</strong><small>{new Date(entry.createdAt).toLocaleString()} · {entry.operatorId}</small><p className={styles.details}>{JSON.stringify(entry.details)}</p></div></li>)}</ul> : <p>No administrative actions recorded.</p>}</section>
      </div><section className={styles.panel}><h2>Administrative action</h2><p>Changes require a reason and are recorded against your administrator account.</p><form onSubmit={submit} className={styles.form}><label>Action<select value={action} onChange={event => setAction(event.target.value)}><option value="status">Change status</option><option value="credits">Adjust credits</option></select></label>{action === "status" ? <label>New status<select value={status} onChange={event => setStatus(event.target.value)}><option value="active">Active</option><option value="paused">Paused</option><option value="archived">Archived</option></select></label> : <><label>Credit category<select value={category} onChange={event => setCategory(event.target.value)}><option value="monitoring">Monitoring</option><option value="crawl">Crawl</option></select></label><label>Credit adjustment<input type="number" step="1" required value={amount} onChange={event => setAmount(event.target.value)} /></label><small>Use a positive number to add credits or a negative number to deduct them.</small></>}<label>Reason<textarea minLength={3} maxLength={500} required rows={3} value={reason} onChange={event => setReason(event.target.value)} /></label><button className="button primary" disabled={busy || (action === "credits" && (!Number.isInteger(Number(amount)) || Number(amount) === 0))}>{busy ? "Applying..." : "Apply change"}</button></form></section></div>
    </>}
  </main>;
}
