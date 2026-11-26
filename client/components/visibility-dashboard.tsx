"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "../lib/api";
import type { Project, VisibilityOverviewResponse, TrendPointItem, TrendEventItem, MetricValueItem } from "../lib/types";

const pct = (value: number, digits = 1) => `${(value * 100).toFixed(digits)}%`;
const shown = (metric: MetricValueItem) => metric.displayable ? pct(metric.value) : "—";
const grades: Record<string, string> = { A: "Leader", B: "Strong", C: "Moderate", D: "At risk", F: "Low visibility" };

export function VisibilityDashboard({ project }: { project: Project }) {
  const [overview, setOverview] = useState<VisibilityOverviewResponse | null>(null);
  const [points, setPoints] = useState<TrendPointItem[]>([]);
  const [events, setEvents] = useState<TrendEventItem[]>([]);
  const [days, setDays] = useState(7);
  const [engine, setEngine] = useState("all");
  const [series, setSeries] = useState<"composite" | "visibility" | "sov">("composite");
  const [rolling, setRolling] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [trendLoading, setTrendLoading] = useState(true);
  const [trendError, setTrendError] = useState(false);
  const [goalOpen, setGoalOpen] = useState(false);
  const [target, setTarget] = useState("85");
  const [deadline, setDeadline] = useState("");
  const [notice, setNotice] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const base = `/v1/tenants/${project.tenantId}/projects/${project.id}/visibility`;
    const query = new URLSearchParams({ days: String(days), engine });
    void api.request<VisibilityOverviewResponse>(`${base}?${query}`)
      .then(data => { if (!cancelled) { setOverview(data); setError(""); } })
      .catch(err => { if (!cancelled) setError(err instanceof Error ? err.message : "Failed to load visibility analytics"); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [project.id, project.tenantId, days, engine]);

  useEffect(() => {
    let cancelled = false;
    const base = `/v1/tenants/${project.tenantId}/projects/${project.id}/visibility`;
    const query = new URLSearchParams({ days: String(days), engine });
    async function loadTrend() {
    setPoints([]); setEvents([]);
    setTrendLoading(true); setTrendError(false);
    void api.request<{ points: TrendPointItem[]; events: TrendEventItem[] }>(`${base}/trend?${query}`)
      .then(trend => { if (!cancelled) { setPoints(trend.points || []); setEvents(trend.events || []); } })
      .catch(() => { if (!cancelled) setTrendError(true); })
      .finally(() => { if (!cancelled) setTrendLoading(false); });
    }
    void loadTrend();
    return () => { cancelled = true; };
  }, [project.id, project.tenantId, days, engine]);

  async function saveGoal(e: React.FormEvent) {
    e.preventDefault(); setSaving(true); setNotice("");
    try {
      await api.request(`/v1/tenants/${project.tenantId}/projects/${project.id}/visibility/goals`, { method: "POST", body: { metricName: "composite_score", targetValue: Number(target), deadline: deadline || null } });
      setGoalOpen(false); setNotice("Target saved.");
    } catch (err) { setNotice(err instanceof Error ? err.message : "Failed to save target"); }
    finally { setSaving(false); }
  }
  if (!overview) return <div className="panel va-loading" role={error ? "alert" : "status"}>{error || (loading ? "Loading visibility analytics…" : "No visibility data available.")}</div>;
  const m = overview.metrics, sample = overview.sampleSummary;
  const scoreAvailable = m.visibilityRate.displayable;
  const unrun = overview.prompts.filter(p => p.totalRuns === 0).length;
  const metricCards = [
    { title: "Visibility rate", metric: m.visibilityRate, value: shown(m.visibilityRate), note: m.visibilityRate.ciLow != null && m.visibilityRate.ciHigh != null ? `95% CI ${pct(m.visibilityRate.ciLow)} to ${pct(m.visibilityRate.ciHigh)} · ${m.visibilityRate.n} runs` : `${m.visibilityRate.n} valid runs`, status: m.visibilityRate.confidenceLabel },
    { title: "Share of voice", metric: m.shareOfVoice, value: shown(m.shareOfVoice), note: `Fair share ${pct(overview.composite.fairShare, 0)} · ${overview.competitors.length + 1} entities`, status: "Modeled" },
    { title: "Avg position", metric: m.positionScore, value: m.positionScore.displayable && overview.prompts.some(p => p.averageRank != null) ? `#${(overview.prompts.filter(p => p.averageRank != null).reduce((sum, p) => sum + (p.averageRank || 0) * p.mentionedRuns, 0) / Math.max(1, overview.prompts.reduce((sum, p) => sum + (p.averageRank != null ? p.mentionedRuns : 0), 0))).toFixed(1).replace(/\.0$/, "")}` : "—", note: `n = ${m.positionScore.n} mention runs`, status: m.positionScore.confidenceLabel },
    { title: "Sentiment", metric: m.sentimentScore, value: shown(m.sentimentScore), note: `Net sentiment ${pct(m.netSentiment.value, 0)}`, status: m.sentimentScore.confidenceLabel },
    { title: "Citation rate", metric: m.citationRate, value: shown(m.citationRate), note: `${sample.brandCitedRuns} of ${sample.runsWithCitations} citation runs`, status: m.citationRate.confidenceLabel },
    { title: "Recommended rate", metric: m.recommendedRate, value: shown(m.recommendedRate), note: `Rank 1 and positive sentiment · ${m.recommendedRate.n} runs`, status: m.recommendedRate.confidenceLabel },
  ];
  const rows = [
    ["Visibility rate", "45%", shown(m.visibilityRate), m.visibilityRate.value * 45, `n = ${m.visibilityRate.n}`],
    ["Share of voice vs fair share", "20%", `${shown(m.shareOfVoice)} / ${pct(overview.composite.fairShare, 0)}`, Math.min(1, overview.composite.sovRatio) * 20, "Modeled"],
    ["Mention position", "15%", shown(m.positionScore), m.positionScore.value * 15, `n = ${m.positionScore.n}`],
    ["Sentiment", "10%", shown(m.sentimentScore), m.sentimentScore.value * 10, "Estimated"],
    ["Brand citation rate", "10%", shown(m.citationRate), m.citationRate.value * 10, `${sample.brandCitedRuns} of ${sample.runsWithCitations} runs`],
  ] as const;
  const trendReady = points.some(p => p.sampleSize >= 5);
  const graphValue = (p: TrendPointItem) => series === "composite" ? p.compositeScore / 100 : series === "sov" ? p.shareOfVoice : rolling && p.rollingAvg != null ? p.rollingAvg : p.visibilityRate;
  return <div className="visibility-dashboard va">
    {notice && !goalOpen && <div role="status" className="va-notice">{notice}</div>}
    {error && <div className="error-banner" role="alert">{error}</div>}
    {loading && <div role="status" className="va-notice">Updating visibility metrics?</div>}
    <div className="va-filters">
      {[7, 14, 30, 90].map(n => <button key={n} className={`va-pill ${days === n ? "selected" : ""}`} onClick={() => { setLoading(true); setDays(n); }}>{n === 7 ? "Last 7 days" : `${n} days`}</button>)}
      <select aria-label="Filter by engine" className="va-pill" value={engine} onChange={e => { setLoading(true); setEngine(e.target.value); }}><option value="all">All engines</option><option value="openai">ChatGPT</option><option value="gemini">Google Gemini</option><option value="google_ai_overviews">Google AI Overviews</option><option value="google_ai_mode">Google AI Mode</option><option value="openrouter">OpenRouter / GPT-6 Luna</option></select>
      <button className="va-pill va-export" onClick={() => window.open(`${process.env.NEXT_PUBLIC_API_URL || ""}/v1/tenants/${project.tenantId}/projects/${project.id}/visibility/export?days=${days}&engine=${engine}`, "_blank")}>Export CSV</button>
      <button className="button primary va-target" onClick={() => setGoalOpen(true)}>Set target</button>
    </div>
    {sample.totalValidRuns < 5 && <div className="va-warning"><strong>Early data.</strong> This view rests on {sample.totalValidRuns} valid runs over {days} days. Results are provisional until more evidence is collected.</div>}
    <div className="va-score-grid">
      <section className="va-card va-score"><div className="va-ring" style={{ background: `conic-gradient(var(--accent) ${scoreAvailable ? Math.max(0, Math.min(100, overview.composite.score)) * 3.6 : 0}deg, var(--va-track) 0)` }}><div><strong>{scoreAvailable ? overview.composite.score : "—"}</strong><small>of 100</small></div></div><div><div className="va-eyebrow">Composite AI visibility score <span className="va-tag modeled">Modeled</span></div><h2>{scoreAvailable ? `Grade ${overview.composite.grade} · ${grades[overview.composite.grade]}` : "Awaiting evidence"}</h2>{sample.totalValidRuns < 5 && <span className="va-tag low">Provisional</span>}<p>{overview.composite.delta != null ? `${overview.composite.delta >= 0 ? "+" : ""}${overview.composite.delta} points vs previous period.` : "No previous-period score to compare, so no change is shown."}</p><a className="button" href="/overview#methodology">View methodology</a></div></section>
      <section className="va-card va-composition"><h2>What makes up the score</h2><div className="va-table-wrap"><table><thead><tr><th>Component</th><th>Weight</th><th>Value</th><th>Points</th><th>Status</th></tr></thead><tbody>{rows.map(row => <tr key={row[0]}><td>{row[0]}</td><td>{row[1]}</td><td>{row[2]}</td><td><strong>{scoreAvailable ? row[3].toFixed(1) : "—"}</strong></td><td><span className={`va-tag ${row[4] === "Modeled" ? "modeled" : row[4] === "Estimated" ? "estimated" : "low"}`}>{row[4]}</span></td></tr>)}</tbody></table></div></section>
    </div>
    <div className="va-metrics">{metricCards.map(card => <section className="va-card va-metric" key={card.title}><div><strong>{card.title}</strong> <span className={`va-tag ${card.metric.label.toLowerCase()}`}>{card.metric.label === "Observed" ? "Obs" : card.metric.label === "Modeled" ? "Mod" : "Est"}</span></div><b>{card.value}</b><p>{card.note}</p><span className={`va-tag ${card.metric.confidenceTier === "adequate" ? "observed" : "low"}`}>{card.status}</span></section>)}</div>
    <div className="va-middle"><section className="va-card va-trend"><div className="va-section-head"><div><h2>Visibility over time</h2><p>Daily values with an optional 7-day rolling average</p></div><div className="va-chart-controls">{([["composite", "Composite"], ["visibility", "Visibility"], ["sov", "SoV"]] as const).map(([id, label]) => <button key={id} className={`va-pill ${series === id ? "selected" : ""}`} onClick={() => setSeries(id)}>{label}</button>)}<button className={`va-pill ${rolling ? "selected" : ""}`} onClick={() => { setRolling(!rolling); setSeries("visibility"); }}>7-day average</button></div></div><div className="va-chart"><div className="va-axis"><span>100</span><span>75</span><span>50</span><span>25</span><span>0</span></div><div className="va-chart-grid">{trendLoading ? <div className="va-chart-empty" role="status">Loading trend?</div> : trendError ? <div className="va-chart-empty" role="status">Trend unavailable. Refresh to retry.</div> : trendReady ? <svg viewBox="0 0 600 160" preserveAspectRatio="none" aria-label="Visibility trend"><polyline fill="none" stroke="var(--accent)" strokeWidth="3" points={points.map((p, i) => `${i * 600 / Math.max(1, points.length - 1)},${160 - Math.max(0, Math.min(1, graphValue(p))) * 160}`).join(" ")} /></svg> : <div className="va-chart-empty"><strong>Trend appears at 5 valid runs</strong><small>More observations are needed to show a reliable trend.</small></div>}</div></div><div className="va-milestones">MILESTONES · {events.length ? events.map((event, i) => <span key={i}>{event.date} · {event.title}</span>) : "No milestones in this period"}</div></section>
      <section className="va-card va-next"><h2>What to do next <span className="va-tag modeled">Proposed</span></h2>{unrun > 0 && <div><strong>{unrun} {unrun === 1 ? "prompt has" : "prompts have"} never run</strong><p>Run them now to collect more evidence.</p><Link className="button" href="/monitoring">Run prompts</Link></div>}{sample.brandCitedRuns === 0 && <div><strong>No citations to your site</strong><p>See which sources AI engines use instead.</p><Link className="button" href="/citations">Open Citation Intelligence ›</Link></div>}<div><strong>Explore your monitored prompts</strong><p>Review the questions behind your visibility.</p><Link className="button" href="/prompts">Manage prompts</Link></div></section></div>
    <div className="va-breakdowns"><section className="va-card va-share"><div className="va-section-head"><div><h2>Share of voice <span className="va-tag modeled">Modeled</span></h2><p>Your brand against tracked competitors</p></div><Link href="/competitors">Open competitors ›</Link></div>{[{ id: "brand", name: `${overview.project.brandName} (you)`, shareOfVoice: m.shareOfVoice.value, visibilityRate: m.visibilityRate.value, mentionCount: sample.brandMentionedRuns }, ...overview.competitors].map(item => <div className="va-share-row" key={item.id}><div><strong>{item.name}</strong><b>{pct(item.shareOfVoice, 0)}</b></div><div className="va-bar"><span style={{ width: `${Math.max(0, Math.min(100, item.shareOfVoice * 100))}%` }} /></div><div><small>Visibility {pct(item.visibilityRate)}</small><small>{item.mentionCount} mentions</small></div></div>)}</section>
      <section className="va-card va-engines"><div className="va-section-head"><div><h2>Engines</h2><p>Score by AI provider · engines with no runs show no grade</p></div><Link href="/answers">Explore answers ›</Link></div>{overview.engines.map(item => <div className="va-engine" key={item.engine}><div><strong>{item.name}</strong><p>{item.n ? `Visibility ${pct(item.visibilityRate, 0)} · citations ${pct(item.citationRate, 0)} · n = ${item.n}` : "No runs yet"}</p></div><span className={`va-tag ${item.n ? "estimated" : "low"}`}>{item.n ? item.n < 5 ? "Low data" : "Observed" : "No data"}</span><b>{item.n ? item.compositeScore : "—"}</b><span className="va-grade">{item.n ? item.grade : "—"}</span></div>)}</section></div>
    <section className="va-card va-prompts"><div className="va-section-head"><div><h2>Prompt breakdown</h2><p>Performance across monitored prompts</p></div><Link href="/prompts">Manage prompts ›</Link></div><div className="va-table-wrap"><table><thead><tr><th>Prompt</th><th>Priority</th><th>Runs</th><th>Visibility</th><th>Avg rank</th><th /></tr></thead><tbody>{overview.prompts.map(p => <tr key={p.promptId}><td>{p.text}</td><td>P{p.priority}</td><td>{p.mentionedRuns} of {p.totalRuns}</td><td>{p.totalRuns ? pct(p.visibilityRate, 0) : "—"}</td><td>{p.averageRank != null ? `#${p.averageRank}` : "—"}</td><td><Link className="button" href={p.totalRuns ? `/answers?promptId=${p.promptId}` : "/monitoring"}>{p.totalRuns ? "Inspect answers" : "Run now"}</Link></td></tr>)}</tbody></table>{!overview.prompts.length && <p className="va-empty">No monitored prompts yet.</p>}</div></section>
    <div className="va-footer"><span>Official API samples may differ from consumer AI apps.</span><span>Observed refusals count as completed runs. No ranking guarantees.</span></div>
    {goalOpen && <div className="va-modal-backdrop" onClick={() => setGoalOpen(false)}><div className="va-modal va-card" role="dialog" aria-modal="true" aria-labelledby="va-goal-title" onClick={e => e.stopPropagation()}><h2 id="va-goal-title">Set visibility target</h2><p>Define a score milestone for {overview.project.brandName}.</p><form onSubmit={saveGoal}><label>Target score (1–100)<input type="number" min="1" max="100" required value={target} onChange={e => setTarget(e.target.value)} /></label><label>Deadline (optional)<input type="date" value={deadline} onChange={e => setDeadline(e.target.value)} /></label>{notice && <p role="alert">{notice}</p>}<div><button type="button" className="button" onClick={() => setGoalOpen(false)}>Cancel</button><button className="button primary" disabled={saving}>{saving ? "Saving…" : "Save target"}</button></div></form></div></div>}
  </div>;
}
