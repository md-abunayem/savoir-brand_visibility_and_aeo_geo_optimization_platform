"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Activity, ArrowUpRight, Building2, ClipboardList, LayoutDashboard, LogOut, Menu, Moon, RefreshCw, Send, Sun, X } from "lucide-react";
import { api, ApiError } from "../lib/api";
import { SavoirLogo } from "./savoir-logo";
import { MeterPlans } from "./meter-plans";
import { OperatorDashboard, type OperatorSection } from "./operator-dashboard";
import styles from "./owner-admin.module.css";

type Owner = { id: string; name: string; email: string; role?: string };
const navigation: { id: OperatorSection; label: string; icon: typeof Activity }[] = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "meter", label: "Meter · Plans", icon: ClipboardList },
  { id: "tenants", label: "Organizations", icon: Building2 },
  { id: "publishing", label: "Website content", icon: Send },
  { id: "queues", label: "Operations & alerts", icon: Activity },
  { id: "logs", label: "Audit log", icon: ClipboardList },
];
const descriptions: Record<OperatorSection, string> = {
  meter: "Model plan allowances, compare versions and review draft pricing.",
  overview: "Monitor the health of your platform and the organizations that use it.",
  tenants: "Find organizations and manage their status and credits.",
  publishing: "Manage promotional social content displayed on the Savoir website.",
  queues: "Monitor worker status and investigate processing backlogs.",
  logs: "Review administrative actions across the platform.",
};
const sectionFromHash = (): OperatorSection => {
  const hash = window.location.hash.slice(1);
  return navigation.some(item => item.id === hash) ? hash as OperatorSection : "overview";
};

export function OwnerAdmin() {
  const router = useRouter();
  const [owner, setOwner] = useState<Owner | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "denied" | "error">("loading");
  const [error, setError] = useState("");
  const [section, setSection] = useState<OperatorSection>("overview");
  const [menu, setMenu] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [dark, setDark] = useState(false);
  const navigate = useCallback((next: OperatorSection) => { setSection(next); setMenu(false); if (sectionFromHash() !== next) window.history.pushState(null, "", `#${next}`); }, []);

  useEffect(() => {
    const sync = () => setSection(sectionFromHash());
    window.addEventListener("popstate", sync);
    window.addEventListener("hashchange", sync);
    const timer = window.setTimeout(sync, 0);
    return () => { window.clearTimeout(timer); window.removeEventListener("popstate", sync); window.removeEventListener("hashchange", sync); };
  }, []);

  useEffect(() => {
    let current = true;
    void api.request<{ user: Owner }>("/v1/auth/me").then(({ user }) => {
      if (!current) return;
      setOwner(user);
      setState(user.role === "operator" ? "ready" : "denied");
      setDark(document.documentElement.classList.contains("dark"));
    }).catch((problem) => {
      if (!current) return;
      setState(problem instanceof ApiError && problem.status === 401 ? "denied" : "error");
      setError(problem instanceof Error ? problem.message : "Unable to verify your account.");
    });
    return () => { current = false; };
  }, []);

  async function signOut() {
    try { await api.request("/v1/auth/logout", { method: "POST", auth: false }); router.replace("/operator/login"); router.refresh(); }
    catch (problem) { setError(problem instanceof Error ? problem.message : "Unable to sign out."); }
  }
  function toggleTheme() {
    const next = !dark;
    setDark(next);
    document.documentElement.classList.toggle("dark", next);
    try { localStorage.setItem("savoir-theme", next ? "dark" : "light"); } catch { /* Theme still applies for this session. */ }
  }

  if (state !== "ready") return (
    <main className={styles.access}>
      <SavoirLogo className={styles.accessLogo} />
      {state === "loading" ? <p role="status">Checking platform access...</p> : <><h1>{state === "denied" ? "Platform access required" : "Unable to open administration"}</h1><p>{state === "denied" ? "Sign in with an authorized platform operator account." : error}</p><Link className={styles.accessLink} href="/operator/login">Go to admin sign in</Link></>}
    </main>
  );
  const title = navigation.find((item) => item.id === section)?.label ?? "Overview";
  return (
    <div className={styles.shell}>
      <a className={styles.skip} href="#owner-main">Skip to content</a>
      {menu && <button className={styles.scrim} aria-label="Close admin navigation" onClick={() => setMenu(false)} />}
      <aside className={`${styles.sidebar} ${menu ? styles.sidebarOpen : ""}`} aria-label="Platform administration">
        <div className={styles.brand}><SavoirLogo className={styles.logo} /><span>PLATFORM ADMIN</span><button className={styles.mobileClose} aria-label="Close admin navigation" onClick={() => setMenu(false)}><X size={18} /></button></div>
        <p className={styles.groupLabel}>PLATFORM</p>
        <nav className={styles.nav} aria-label="Admin navigation">
          {navigation.map(({ id, label, icon: Icon }) => <button key={id} type="button" aria-current={section === id ? "page" : undefined} onClick={() => navigate(id)}><Icon size={17} /><span>{label}</span></button>)}
        </nav>
        <div className={styles.sidebarNote}><span>OWNER WORKSPACE</span><p>Manage your platform and the stories you share.</p><a href="/" target="_blank" rel="noopener noreferrer">Visit website <ArrowUpRight size={13} /></a></div>
        <div className={styles.owner}><span className={styles.avatar}>{owner?.name?.slice(0, 1).toUpperCase() || "A"}</span><span className={styles.ownerName}><strong>{owner?.name}</strong><small>Platform operator</small></span><button type="button" onClick={() => void signOut()} aria-label="Sign out"><LogOut size={16} /></button></div>
      </aside>
      <div className={styles.body}>
        <header className={styles.topbar}><div className={styles.breadcrumb}><button className={styles.menuButton} type="button" aria-label="Open admin navigation" onClick={() => setMenu(true)}><Menu size={19} /></button><span>Platform</span><span>/</span><strong>{title}</strong></div><div className={styles.topActions}><span className={styles.secureLabel}>OWNER CONSOLE</span><button type="button" aria-label={dark ? "Switch to light mode" : "Switch to dark mode"} onClick={toggleTheme}>{dark ? <Sun size={18} /> : <Moon size={18} />}</button><span className={styles.avatar}>{owner?.name?.slice(0, 1).toUpperCase() || "A"}</span></div></header>
        <main id="owner-main" className={styles.main}>
          <div className={styles.pageHeading}><div><p className={styles.eyebrow}>SAVOIR PLATFORM</p><h1>{section === "overview" ? "Platform overview" : title}</h1><p>{descriptions[section]}</p></div><button type="button" className={styles.refresh} onClick={() => setRefresh((value) => value + 1)}><RefreshCw size={15} /> Refresh</button></div>
          {error && <p className={styles.error} role="alert">{error}</p>}
          {section === "meter" ? <MeterPlans key={refresh} /> : <OperatorDashboard key={refresh} section={section} onNavigate={navigate} />}
        </main>
      </div>
    </div>
  );
}
