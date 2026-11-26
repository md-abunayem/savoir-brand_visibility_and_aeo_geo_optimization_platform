"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { CheckCircle2, CircleHelp, ExternalLink, FileText, Globe2, Pencil, Search, Send, Trash2, X } from "lucide-react";
import { api } from "../lib/api";
import styles from "./website-content.module.css";

type Item = { id: string; platform: string; title: string; description: string; sourceUrl: string; imageUrl: string | null; published: boolean };
const empty = { platform: "instagram", title: "", description: "", sourceUrl: "", imageUrl: "", published: false };
const names: Record<string, string> = { instagram: "Instagram", linkedin: "LinkedIn", facebook: "Facebook", youtube: "YouTube", other: "Other" };

export function WebsiteContentAdmin() {
  const [items, setItems] = useState<Item[]>([]);
  const [form, setForm] = useState(empty);
  const [editing, setEditing] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    try { setItems(await api.request<Item[]>("/v1/operator/website-content")); setError(""); }
    catch (e) { setError(e instanceof Error ? e.message : "Unable to load website content."); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void Promise.resolve().then(load); }, [load]);
  const visible = useMemo(() => items.filter(item => (filter === "all" || (filter === "published" ? item.published : !item.published)) && `${item.title} ${item.description} ${item.platform}`.toLowerCase().includes(query.trim().toLowerCase())), [items, filter, query]);
  const published = items.filter(item => item.published).length;
  function reset() { setForm(empty); setEditing(null); }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(""); setNotice("");
    try {
      await api.request(editing ? `/v1/operator/website-content/${editing}` : "/v1/operator/website-content", { method: editing ? "PUT" : "POST", body: { ...form, imageUrl: form.imageUrl || null } });
      setNotice(form.published ? "Update published on your website." : "Draft saved.");
      reset(); await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to save content."); }
    finally { setBusy(false); }
  }
  async function toggle(item: Item) {
    setBusy(true); setError(""); setNotice("");
    try {
      const { platform, title, description, sourceUrl, imageUrl } = item;
      await api.request(`/v1/operator/website-content/${item.id}`, { method: "PUT", body: { platform, title, description, sourceUrl, imageUrl, published: !item.published } });
      if (editing === item.id) setForm(current => ({ ...current, published: !item.published }));
      setNotice(item.published ? "Update moved to drafts." : "Update published on your website."); await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to update publication status."); }
    finally { setBusy(false); }
  }
  async function remove(item: Item) {
    if (!window.confirm(`Delete “${item.title}”?`)) return;
    setBusy(true); setError(""); setNotice("");
    try { await api.request(`/v1/operator/website-content/${item.id}`, { method: "DELETE" }); if (editing === item.id) reset(); setNotice("Update deleted."); await load(); }
    catch (e) { setError(e instanceof Error ? e.message : "Unable to delete content."); }
    finally { setBusy(false); }
  }
  return <div className={styles.admin}>
    <div className={styles.intro}><div><span className={styles.introIcon}><Globe2 size={20} /></span><div><strong>Your website, in your hands</strong><p>Curate Savoir’s updates and choose what visitors see.</p></div></div><a href="/updates" target="_blank" rel="noopener noreferrer">View updates page <ExternalLink size={14} /></a></div>
    {error && <div className={styles.error} role="alert">{error} <button type="button" onClick={() => void load()}>Retry</button></div>}
    {notice && <div className={styles.notice} role="status"><CheckCircle2 size={16} /> {notice}<button type="button" aria-label="Dismiss message" onClick={() => setNotice("")}><X size={15} /></button></div>}
    <div className={styles.metrics}><div><FileText size={18} /><span>Loaded updates<strong>{loading ? "—" : items.length}</strong></span></div><div><Globe2 size={18} /><span>Published<strong>{loading ? "—" : published}</strong></span></div><div><Pencil size={18} /><span>Drafts<strong>{loading ? "—" : items.length - published}</strong></span></div></div>
    <div className={styles.layout}>
      <section className={styles.panel}>
        <div className={styles.panelHeading}><div><p className={styles.eyebrow}>CONTENT LIBRARY</p><h2>Website updates</h2><p>Showing up to 200 most recently updated posts.</p></div></div>
        <div className={styles.filters}><label><Search size={16} /><span className={styles.srOnly}>Search updates</span><input type="search" placeholder="Search updates..." value={query} onChange={e => setQuery(e.target.value)} /></label><label><span className={styles.srOnly}>Filter by status</span><select value={filter} onChange={e => setFilter(e.target.value)}><option value="all">All statuses</option><option value="published">Published</option><option value="draft">Drafts</option></select></label></div>
        {loading ? <p className={styles.empty} role="status">Loading updates...</p> : visible.length === 0 ? <div className={styles.empty}><FileText size={23} /><strong>{items.length ? "No matching updates" : "Your library is empty"}</strong><span>{items.length ? "Try another search or status." : "Add your first update using the form."}</span></div> : <ul className={styles.list}>{visible.map(item => <li key={item.id}><div className={styles.itemMain}><div className={styles.itemTop}><span className={styles.platform}>{names[item.platform] ?? item.platform}</span><span className={item.published ? styles.published : styles.draft}>{item.published ? "Published" : "Draft"}</span></div><strong>{item.title}</strong>{item.description && <p>{item.description}</p>}<a href={item.sourceUrl} target="_blank" rel="noopener noreferrer">Original post <ExternalLink size={12} /></a></div><div className={styles.itemActions}><button type="button" disabled={busy} onClick={() => void toggle(item)}>{item.published ? "Unpublish" : "Publish"}</button><button type="button" aria-label={`Edit ${item.title}`} onClick={() => { setEditing(item.id); setForm({ platform: item.platform, title: item.title, description: item.description, sourceUrl: item.sourceUrl, imageUrl: item.imageUrl || "", published: item.published }); document.getElementById("content-editor")?.scrollIntoView({ behavior: "smooth", block: "start" }); }}><Pencil size={15} /></button><button type="button" aria-label={`Delete ${item.title}`} disabled={busy} onClick={() => void remove(item)}><Trash2 size={15} /></button></div></li>)}</ul>}
      </section>
      <div className={styles.side}>
        <section className={styles.panel} id="content-editor">
          <div className={styles.panelHeading}><div><p className={styles.eyebrow}>{editing ? "EDIT UPDATE" : "CREATE UPDATE"}</p><h2>{editing ? "Edit website update" : "Add a website update"}</h2><p>Share a post from your social channels.</p></div>{editing && <button type="button" aria-label="Cancel edit" className={styles.iconButton} onClick={reset}><X size={17} /></button>}</div>
          <form onSubmit={save} className={styles.form}>
            <label>Platform<select value={form.platform} onChange={e => setForm({ ...form, platform: e.target.value })}>{Object.entries(names).map(([value, name]) => <option key={value} value={value}>{name}</option>)}</select></label>
            <label>Title<input required maxLength={180} placeholder="Give your update a title" value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} /></label>
            <label>Description <span>(optional)</span><textarea maxLength={1000} rows={3} placeholder="Tell visitors a little more..." value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} /></label>
            <label>Original post URL<input type="url" required placeholder="https://" value={form.sourceUrl} onChange={e => setForm({ ...form, sourceUrl: e.target.value })} /></label>
            <label>Image URL <span>(optional, HTTPS)</span><input type="url" placeholder="https://" value={form.imageUrl} onChange={e => setForm({ ...form, imageUrl: e.target.value })} /></label>
            <div className={styles.preview}><span>PREVIEW</span><small>{names[form.platform]}</small><strong>{form.title || "Your update title"}</strong><p>{form.description || "Your description will appear here."}</p></div>
            <label className={styles.check}><input type="checkbox" checked={form.published} onChange={e => setForm({ ...form, published: e.target.checked })} /><span>Publish on Savoir’s website<small>Leave unchecked to save as a draft.</small></span></label>
            <div className={styles.actions}><button className="button primary" disabled={busy}><Send size={15} /> {busy ? "Saving..." : editing ? "Save changes" : "Add update"}</button>{editing && <button type="button" className="button secondary" onClick={reset}>Cancel</button>}</div>
          </form>
        </section>
        <section className={`${styles.panel} ${styles.integration}`}><CircleHelp size={18} /><div><h2>Social imports</h2><p>Automatic imports are not connected yet. Add posts manually while account integrations are set up.</p><span>Instagram · LinkedIn · Facebook</span></div></section>
      </div>
    </div>
  </div>;
}
