"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { api } from "../lib/api";
import styles from "./website-updates.module.css";

type Item = { id: string; platform: string; title: string; description: string; sourceUrl: string; imageUrl: string | null };
export function WebsiteUpdates({ full = false }: { full?: boolean }) {
  const [items, setItems] = useState<Item[]>([]);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [filter, setFilter] = useState("all");
  useEffect(() => { let active = true; void api.request<Item[]>("/v1/website-content", { auth: false }).then(data => { if (active) { setItems(data); setStatus("ready"); } }).catch(() => { if (active) setStatus("error"); }); return () => { active = false; }; }, []);
  if (!full && (!items.length || status !== "ready")) return null;
  const visible = (filter === "all" ? items : items.filter(item => item.platform === filter)).slice(0, full ? 100 : 3);
  return <section className={styles.section} aria-labelledby="updates-heading"><div className={styles.inner}>
    <p className={styles.eyebrow}>FROM THE SAVOIR TEAM</p><div className={styles.heading}><div><h2 id="updates-heading">Latest from Savoir</h2><p>News, ideas and updates from our social channels.</p></div>{!full && <Link href="/updates">View all updates →</Link>}</div>
    {full && <label className={styles.filter}>Filter by platform <select value={filter} onChange={e => setFilter(e.target.value)}><option value="all">All platforms</option>{["instagram", "linkedin", "facebook", "youtube", "other"].map(p => <option key={p} value={p}>{p[0].toUpperCase() + p.slice(1)}</option>)}</select></label>}
    {status === "loading" && <p role="status">Loading updates...</p>}
    {status === "error" && <p role="alert">Updates are unavailable right now. Please try again later.</p>}
    {status === "ready" && visible.length === 0 && <p>No updates to show yet.</p>}
    <div className={styles.grid}>{visible.map(item => <article className={styles.card} key={item.id}>
      {item.imageUrl && <Image src={item.imageUrl} width={640} height={400} unoptimized alt="" className={styles.image} />}
      <div className={styles.body}><span className={styles.platform}>{item.platform}</span><h3>{item.title}</h3>{item.description && <p>{item.description}</p>}<a href={item.sourceUrl} target="_blank" rel="noopener noreferrer">View original post ↗</a></div>
    </article>)}</div>
  </div></section>;
}
