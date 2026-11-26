"use client";

import { useCallback, useEffect, useState } from "react";
import { Activity, AlertTriangle, CheckCircle2, Clock3, PauseCircle, RefreshCw } from "lucide-react";
import { api } from "../lib/api";
import type { QueueHealthStats } from "../lib/types";
import styles from "./operator-operations.module.css";

type Worker = { name: "monitoring" | "technical-audit" | "email" | "publishing"; status: "running" | "not_reporting" | "disabled" | "unavailable"; instances: number | null; lastHeartbeat: string | null };
const names: Record<Worker["name"], string> = { monitoring: "Monitoring", "technical-audit": "Technical audits", email: "Email delivery", publishing: "Customer publishing" };
const help: Record<Worker["name"], string> = { monitoring: "Collects AI monitoring results.", "technical-audit": "Processes website audits.", email: "Delivers account and notification emails.", publishing: "Handles customer social publishing; separate from website updates." };
const statusText: Record<Worker["status"], string> = { running: "Reporting", not_reporting: "Not reporting", disabled: "Disabled", unavailable: "Unavailable" };

export function OperatorOperations({ queues, queuesAvailable }: { queues: QueueHealthStats[]; queuesAvailable: boolean }) {
  const [workers, setWorkers] = useState<Worker[] | null>(null);
  const [error, setError] = useState("");
  const [checkedAt, setCheckedAt] = useState<Date | null>(null);
  const load = useCallback(async () => {
    try { const data = await api.request<Worker[]>("/v1/operator/workers"); if (!Array.isArray(data) || data.length !== 4 || new Set(data.map(worker => worker.name)).size !== 4 || data.some(worker => !(worker.name in names) || !(worker.status in statusText))) throw new Error("Invalid worker status"); setWorkers(data); setError(""); setCheckedAt(new Date()); }
    catch { setWorkers(null); setError("Worker status is unavailable. Check the API and Redis connection, then retry."); }
  }, []);
  useEffect(() => { void Promise.resolve().then(load); const timer = setInterval(() => void load(), 30000); return () => clearInterval(timer); }, [load]);
  const issues = workers?.filter(worker => worker.status === "not_reporting" || worker.status === "unavailable") ?? [];
  return <div className={styles.page}>
    <div className={styles.intro}><div><span className={styles.icon}><Activity size={20} /></span><div><h2>Operations & alerts</h2><p>Monitor the services that keep Savoir running.</p></div></div><button type="button" onClick={() => void load()}><RefreshCw size={15} /> Refresh workers</button></div>
    <section className={styles.panel} aria-labelledby="worker-heading"><div className={styles.heading}><div><p className={styles.eyebrow}>LIVE WORKER STATUS</p><h2 id="worker-heading">Background workers</h2><p>Heartbeats check worker connections every 10 seconds; a worker stops reporting after 60 seconds.</p></div><span className={styles.checked}>{checkedAt ? `Checked ${checkedAt.toLocaleTimeString()}` : "Awaiting status"}</span></div>
      {error ? <p role="alert" className={styles.error}>{error}</p> : !workers ? <p role="status">Loading worker status...</p> : <><div className={styles.summary} role="status">{issues.length ? <><AlertTriangle size={17} /> {issues.length} worker{issues.length === 1 ? " needs" : "s need"} attention</> : <><CheckCircle2 size={17} /> No reporting issues for enabled workers</>}</div><div className={styles.grid}>{workers.map(worker => <article className={styles.card} key={worker.name}><div className={styles.cardTop}><strong>{names[worker.name]}</strong><span className={styles[worker.status]}>{statusText[worker.status]}</span></div><p>{help[worker.name]}</p><div className={styles.meta}>{worker.status === "disabled" ? <><PauseCircle size={14} /> Disabled by configuration</> : worker.status === "unavailable" ? <><AlertTriangle size={14} /> Status could not be checked</> : <><Clock3 size={14} /> {worker.lastHeartbeat ? `Last heartbeat ${new Date(worker.lastHeartbeat).toLocaleString()}` : "No heartbeat recorded"}</>}</div>{worker.status === "not_reporting" && <p className={styles.hint}>Check whether this worker is running and can connect to Redis.</p>}{worker.status === "running" && <p className={styles.count}>{worker.instances} reporting instance{worker.instances === 1 ? "" : "s"}</p>}</article>)}</div></>}
    </section>
    <section className={styles.panel} aria-labelledby="backlog-heading"><div className={styles.heading}><div><p className={styles.eyebrow}>DATABASE COUNTS</p><h2 id="backlog-heading">Processing backlog</h2><p>Counts reflect recorded job states, not worker liveness. Failed counts include historical records.</p></div></div>{!queuesAvailable ? <p role="alert" className={styles.error}>Backlog data is unavailable. Use the page refresh to retry.</p> : <div className={styles.grid}>{queues.map(queue => <article className={styles.card} key={queue.queueName}><div className={styles.cardTop}><strong>{queue.queueName}</strong><span className={styles.backlog}>{queue.status === "healthy" ? "Normal backlog" : queue.status === "congested" ? "Backlog elevated" : "Failures elevated"}</span></div><div className={styles.counts}><div><span>Waiting</span><strong>{queue.waiting}</strong></div><div><span>Active</span><strong>{queue.active}</strong></div><div><span>Failed</span><strong>{queue.failed}</strong></div><div><span>{queue.queueName === "email-outbox" ? "Created today & accepted" : "Completed today"}</span><strong>{queue.completedToday}</strong></div></div><p className={styles.count}>{queue.queueName === "email-outbox" ? "Last successful delivery time is not tracked." : queue.lastSuccessAt ? `Last successful completion: ${new Date(queue.lastSuccessAt).toLocaleString()}` : "No successful completion recorded."}</p></article>)}</div>}</section>
  </div>;
}
