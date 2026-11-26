"use client";

import { useState, useCallback, useEffect, useRef } from "react";
import Link from "next/link";
import {
  Sliders,
  Search,
  RefreshCw,
  Pause,
  Play,
  Coins,
  Activity,
  History,
  CheckCircle2,
  CircleAlert,
  X,
  Key,
  LayoutDashboard,
  Send,
} from "lucide-react";
import { api, ApiError } from "../lib/api";
import styles from "./workspace-sections.module.css";
import { WebsiteContentAdmin } from "./website-content-admin";
import { OperatorOperations } from "./operator-operations";
import type {
  OperatorTenantSummary,
  QueueHealthStats,
  OperatorAuditLog,
  CreditCategory,
} from "../lib/types";

export type OperatorSection = "overview" | "tenants" | "queues" | "logs" | "publishing" | "meter";

export function OperatorDashboard({ section, onNavigate }: { section?: OperatorSection; onNavigate?: (section: OperatorSection) => void } = {}) {
  const [isConnected, setIsConnected] = useState<boolean>(false);
  const [localTab, setLocalTab] = useState<OperatorSection>("overview");
  const activeTab = section ?? localTab;
  const started = useRef(false);
  const lastSection = useRef(section);

  // State
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [credentialError, setCredentialError] = useState<string | null>(null);

  // Tab 1: Tenant Directory
  const [tenants, setTenants] = useState<OperatorTenantSummary[]>([]);
  const [totalTenants, setTotalTenants] = useState(0);
  const [tenantOffset, setTenantOffset] = useState(0);
  const [directoryLoading, setDirectoryLoading] = useState(false);
  const tenantRequest = useRef(0);
  const appliedTenantFilters = useRef("");
  const [searchQuery, setSearchQuery] = useState("");
  const [planFilter, setPlanFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");

  // Modals
  const [selectedTenant, setSelectedTenant] = useState<OperatorTenantSummary | null>(null);
  const [showStatusModal, setShowStatusModal] = useState<"pause" | "resume" | null>(null);
  const [statusReason, setStatusReason] = useState("");

  const [showCreditModal, setShowCreditModal] = useState<boolean>(false);
  const [adjustCategory, setAdjustCategory] = useState<CreditCategory>("monitoring");
  const [adjustAmount, setAdjustAmount] = useState<number>(500);
  const [adjustReason, setAdjustReason] = useState<string>("");

  // Tab 2: Queues
  const [queues, setQueues] = useState<QueueHealthStats[]>([]);
  const [queuesAvailable, setQueuesAvailable] = useState(false);

  // Tab 3: Audit Logs
  const [logs, setLogs] = useState<OperatorAuditLog[]>([]);
  const [logsAvailable, setLogsAvailable] = useState(false);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 4500);
  };

  const getHeaders = useCallback(() => ({}), []);

  // Fetch Tenants
  const fetchTenants = useCallback(async (offset = 0) => {
    const request = ++tenantRequest.current;
    setDirectoryLoading(true);
    try {
      const params = new URLSearchParams();
      params.set("limit", "25");
      params.set("offset", String(offset));
      if (searchQuery) params.set("query", searchQuery);
      if (planFilter !== "all") params.set("planTier", planFilter);
      if (statusFilter !== "all") params.set("status", statusFilter);

      const res = await api.request<{ tenants: OperatorTenantSummary[]; totalCount: number }>(
        `/v1/operator/tenants?${params.toString()}`,
        { headers: getHeaders() },
      );
      if (request !== tenantRequest.current) return false;
      appliedTenantFilters.current = JSON.stringify([searchQuery, planFilter, statusFilter]);
      setTenantOffset(offset);
      setTenants(res.tenants);
      setTotalTenants(res.totalCount);
      setIsConnected(true);
      setCredentialError(null);
      return true;
    } catch (err) {
      if (request !== tenantRequest.current) return false;
      if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
        setIsConnected(false);
      }
      setCredentialError(
        err instanceof ApiError && (err.status === 401 || err.status === 403)
          ? "Your account does not have operator access. Contact the platform administrator."
          : err instanceof ApiError
            ? err.message
            : "Could not authenticate with the operator service.",
      );
      return false;
    } finally { if (request === tenantRequest.current) setDirectoryLoading(false); }
  }, [searchQuery, planFilter, statusFilter, getHeaders]);

  useEffect(() => {
    if (activeTab !== "tenants" || !isConnected) return;
    const timer = window.setTimeout(() => {
      if (appliedTenantFilters.current !== JSON.stringify([searchQuery, planFilter, statusFilter])) void fetchTenants();
    }, 250);
    return () => window.clearTimeout(timer);
  }, [activeTab, isConnected, fetchTenants, searchQuery, planFilter, statusFilter]);

  // Fetch Queues
  const fetchQueues = useCallback(async () => {
    try {
      const res = await api.request<QueueHealthStats[]>("/v1/operator/queues", {
        headers: getHeaders(),
      });
      setQueues(res);
      setQueuesAvailable(true);
    } catch (err) {
      setQueuesAvailable(false);
      console.error("Failed to load queue telemetry", err);
    }
  }, [getHeaders]);

  // Fetch Audit Logs
  const fetchLogs = useCallback(async () => {
    try {
      const res = await api.request<OperatorAuditLog[]>("/v1/operator/audit-logs?limit=50", {
        headers: getHeaders(),
      });
      setLogs(res);
      setLogsAvailable(true);
    } catch (err) {
      setLogsAvailable(false);
      console.error("Failed to load operator audit logs", err);
    }
  }, [getHeaders]);

  const handleRefresh = async () => {
    setRefreshing(true);
    if (activeTab === "overview") await Promise.all([fetchTenants(), fetchQueues(), fetchLogs()]);
    if (activeTab === "tenants") await fetchTenants();
    if (activeTab === "queues") await fetchQueues();
    if (activeTab === "logs") await fetchLogs();
    setRefreshing(false);
    showToast("Operator telemetry updated.");
  };

  const handleAuthenticate = useCallback(async () => {
    setLoading(true);
    const authenticated = await fetchTenants();
    if (authenticated) await Promise.all([fetchQueues(), fetchLogs()]);
    setLoading(false);
  }, [fetchTenants, fetchQueues, fetchLogs]);

  useEffect(() => {
    if (!onNavigate || started.current) return;
    started.current = true;
    void handleAuthenticate();
  }, [handleAuthenticate, onNavigate]);

  useEffect(() => {
    if (!onNavigate || !isConnected || !section || section === lastSection.current) return;
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      lastSection.current = section;
      if (section === "overview") void Promise.all([fetchTenants(), fetchQueues(), fetchLogs()]);
      else if (section === "tenants") void fetchTenants();
      else if (section === "queues") void fetchQueues();
      else if (section === "logs") void fetchLogs();
    });
    return () => { cancelled = true; };
  }, [section, isConnected, onNavigate, fetchTenants, fetchQueues, fetchLogs]);

  const handleTabChange = (tab: "overview" | "tenants" | "queues" | "logs" | "publishing") => {
    if (onNavigate) {
      onNavigate(tab);
      return;
    }
    setLocalTab(tab);
    if (tab === "overview") void Promise.all([fetchTenants(), fetchQueues(), fetchLogs()]);
    else if (tab === "tenants") fetchTenants();
    else if (tab === "queues") fetchQueues();
    else if (tab === "logs") fetchLogs();
  };

  const handleUpdateTenantStatus = async () => {
    if (!selectedTenant || !showStatusModal) return;
    const newStatus = showStatusModal === "pause" ? "paused" : "active";
    try {
      await api.request(`/v1/operator/tenants/${selectedTenant.id}/status`, {
        method: "POST",
        headers: getHeaders(),
        body: {
          status: newStatus,
          reason: statusReason.trim() || `Administrative ${newStatus} operation`,
        },
      });

      showToast(`Tenant ${selectedTenant.name} is now ${newStatus}.`);
      setShowStatusModal(null);
      setSelectedTenant(null);
      setStatusReason("");
      fetchTenants();
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : "Failed to update tenant status";
      showToast(msg);
    }
  };

  const handleAdjustCredits = async () => {
    if (!selectedTenant) return;
    try {
      const res = await api.request<{ balanceAfter: number }>(
        `/v1/operator/tenants/${selectedTenant.id}/credits`,
        {
          method: "POST",
          headers: getHeaders(),
          body: {
            category: adjustCategory,
            amount: adjustAmount,
            reason: adjustReason.trim() || "Administrative adjustment",
          },
        },
      );

      showToast(`Adjusted credits for ${selectedTenant.name}. New balance: ${res.balanceAfter.toLocaleString()}`);
      setShowCreditModal(false);
      setSelectedTenant(null);
      setAdjustReason("");
      fetchTenants();
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : "Failed to adjust credits";
      showToast(msg);
    }
  };

  return (
    <div className={`${styles.page} ${styles.reportingPage} ${styles.operatorPage}`}>
      {/* Toast */}
      {toastMessage && (
        <div className="toast-banner">
          <CheckCircle2 size={16} />
          <span>{toastMessage}</span>
        </div>
      )}

      {!onNavigate && <>
      {/* Header */}
      <div className={`reporting-header ${styles.header} ${styles.reportingHeader}`}>
        <div className={styles.headerCopy}>
          <p className={`${styles.eyebrow} ${styles.reportingEyebrow}`}>
            <Sliders size={13} />
            <span>M15 PLATFORM ADMINISTRATION</span>
          </p>
          <h1 className={styles.sectionTitle}>Internal Operator Console</h1>
          <p className={styles.description}>
            Manage organizations, monitor operations, and manage Savoir&apos;s website content.
          </p>
        </div>

        <div className={`${styles.headerActions} ${styles.reportingHeaderActions}`}>
          <button
            onClick={handleRefresh}
            disabled={refreshing}
            className="btn btn-secondary flex items-center gap-2"
          >
            <RefreshCw size={14} className={refreshing ? "animate-spin" : ""} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      <div className={styles.operatorCredentialCard}>
        <div className={styles.operatorCredentialHeading}>
          <span className={styles.operatorCredentialIcon}><Key size={16} /></span>
          <div><h2>Operator access</h2><p>Verify your signed-in account to load platform administration.</p></div>
        </div>
        <button type="button" onClick={() => void handleAuthenticate()} disabled={loading} className="btn btn-primary">
          {loading ? "Verifying..." : isConnected ? "Verify again" : "Verify access"}
        </button>
        <div className={`${styles.operatorAuthStatus} ${isConnected ? styles.operatorAuthConnected : styles.operatorAuthPending}`} role="status">
          <span className={styles.operatorAuthDot} /><span><strong>{isConnected ? "Authenticated" : "Not verified"}</strong></span>
        </div>
      </div>
      {credentialError && (
        <div className={styles.operatorCredentialError} role="alert">
          {credentialError}
        </div>
      )}

      {/* Navigation Tabs */}
      <div className={`reporting-tabs ${styles.reportingTabs}`}>
        <button onClick={() => handleTabChange("overview")} disabled={!isConnected}
          className={`${styles.reportingTab} ${activeTab === "overview" ? styles.activeReportingTab : ""}`}
          aria-pressed={activeTab === "overview"}>
          <LayoutDashboard size={16} /><span>Overview</span>
        </button>
        <button
          onClick={() => handleTabChange("tenants")}
          disabled={!isConnected}
          className={`${styles.reportingTab} ${activeTab === "tenants" ? styles.activeReportingTab : ""}`}
          aria-pressed={activeTab === "tenants"}
        >
          <Search size={16} />
          <span>Tenant Directory ({totalTenants})</span>
        </button>

        <button
          onClick={() => handleTabChange("queues")}
          disabled={!isConnected}
          className={`${styles.reportingTab} ${activeTab === "queues" ? styles.activeReportingTab : ""}`}
          aria-pressed={activeTab === "queues"}
        >
          <Activity size={16} />
          <span>Operations &amp; alerts</span>
        </button>

        <button
          onClick={() => handleTabChange("logs")}
          disabled={!isConnected}
          className={`${styles.reportingTab} ${activeTab === "logs" ? styles.activeReportingTab : ""}`}
          aria-pressed={activeTab === "logs"}
        >
          <History size={16} />
          <span>Operator Audit Trail</span>
        </button>
        <button onClick={() => handleTabChange("publishing")} disabled={!isConnected}
          className={`${styles.reportingTab} ${activeTab === "publishing" ? styles.activeReportingTab : ""}`}
          aria-pressed={activeTab === "publishing"}>
          <Send size={16} /><span>Website content</span>
        </button>
      </div>

      </>}
      {onNavigate && credentialError && (
        <div className={styles.operatorCredentialError} role="alert">{credentialError} <button type="button" onClick={() => void handleAuthenticate()}>Retry</button></div>
      )}
      {loading ? (
        <div className="py-20 flex flex-col items-center justify-center text-gray-400">
          <RefreshCw size={28} className="animate-spin mb-3 text-blue-500" />
          <p className="text-sm font-medium">Querying platform administration database...</p>
        </div>
      ) : !isConnected && activeTab !== "queues" ? (
        <div className={styles.operatorAccessEmpty}>
          <span className={styles.operatorCredentialIcon}>
            <Key size={18} />
          </span>
          <h2>Platform data unavailable</h2>
          <p>Verify access to load the platform overview.</p>
          <button type="button" onClick={() => void handleAuthenticate()} className="button">Retry</button>
        </div>
      ) : (
        <div className="flex flex-col gap-6">
          {activeTab === "overview" && (
            <section className={styles.adminOverview} aria-label="Platform overview">
              <div className={styles.adminOverviewIntro}>
                <div><span className={styles.adminKicker}>PLATFORM SNAPSHOT</span><h2>At a glance</h2><p>Review organizations and operational activity across Savoir.</p></div>
              </div>
              <div className={styles.adminMetrics}>
                <div><LayoutDashboard size={18} /><span>Organizations</span><strong>{totalTenants.toLocaleString()}</strong><small>Matching directory filters</small></div>
                <div><Activity size={18} /><span>Queues</span><strong>{queuesAvailable ? queues.length : "Unavailable"}</strong><small>Reported by queue telemetry</small></div>
                <div><CircleAlert size={18} /><span>Failed jobs</span><strong>{queuesAvailable ? queues.reduce((total, queue) => total + queue.failed, 0).toLocaleString() : "Unavailable"}</strong><small>Across reported queues</small></div>
                <div><History size={18} /><span>Recent audit entries</span><strong>{logsAvailable ? logs.length : "Unavailable"}</strong><small>Up to 50 recent entries</small></div>
              </div>
              <div className={styles.adminOverviewLinks}>
                <button type="button" onClick={() => handleTabChange("tenants")}><Search size={18} /><span><strong>Organizations</strong><small>Find and manage customer workspaces</small></span></button>
                <button type="button" onClick={() => handleTabChange("queues")}><Activity size={18} /><span><strong>Operations & alerts</strong><small>Inspect workers and processing backlogs</small></span></button>
                <button type="button" onClick={() => handleTabChange("publishing")}><Send size={18} /><span><strong>Website content</strong><small>Manage promotional content for the website</small></span></button>
              </div>
              <div className={styles.adminOverviewPanels}>
                <section aria-labelledby="admin-recent-organizations">
                  <div className={styles.adminPanelHeading}><div><h3 id="admin-recent-organizations">Organizations</h3><p>Directory results, newest first</p></div><button type="button" onClick={() => handleTabChange("tenants")}>View directory →</button></div>
                  {tenants.length === 0 ? <p className={styles.adminEmpty}>No organizations found.</p> : tenants.slice(0, 5).map((tenant) => <div className={styles.adminOverviewRow} key={tenant.id}><div><strong>{tenant.name}</strong><small>{tenant.primaryDomain || tenant.planTier}</small></div><span>{tenant.status}</span></div>)}
                </section>
                <section aria-labelledby="admin-queue-health">
                  <div className={styles.adminPanelHeading}><div><h3 id="admin-queue-health">Processing backlog</h3><p>Database counts; not worker status</p></div><button type="button" onClick={() => handleTabChange("queues")}>View operations →</button></div>
                  {!queuesAvailable ? <p className={styles.adminEmpty}>Backlog data is unavailable.</p> : queues.length === 0 ? <p className={styles.adminEmpty}>No queues reported.</p> : queues.map((queue) => <div className={styles.adminOverviewRow} key={queue.queueName}><div><strong>{queue.queueName}</strong><small>{queue.waiting} waiting · {queue.failed} failed</small></div><span>{queue.status === "healthy" ? "Normal backlog" : queue.status === "congested" ? "Backlog elevated" : "Failures elevated"}</span></div>)}
                </section>
              </div>
            </section>
          )}
          {activeTab === "publishing" && (
            <WebsiteContentAdmin />
          )}
          {/* TAB 1: TENANTS */}
          {activeTab === "tenants" && (
            <div className="panel p-5 border rounded-xl bg-white dark:bg-gray-900 shadow-sm flex flex-col gap-4">
              {/* Search & Filter Bar */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b dark:border-gray-800">
                <div className="flex items-center gap-2 flex-1">
                  <div className="relative flex-1 max-w-sm">
                    <Search size={14} className="absolute left-3 top-3 text-gray-400" />
                    <input
                      type="text"
                      placeholder="Search tenant name, ID, or domain..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      onKeyDown={(e) => e.key === "Enter" && fetchTenants()}
                      className="input-field pl-9 w-full text-xs"
                    />
                  </div>
                  <button onClick={() => void fetchTenants()} disabled={directoryLoading} className="btn btn-secondary text-xs">
                    Search
                  </button>
                </div>

                <div className="flex items-center gap-3 text-xs">
                  <div>
                    <span className="text-gray-400 mr-1.5">Plan:</span>
                    <select
                      value={planFilter}
                      onChange={(e) => setPlanFilter(e.target.value)}
                      className="input-field py-1 text-xs"
                    >
                      <option value="all">All Plans</option>
                      <option value="starter">Starter</option>
                      <option value="growth">Growth</option>
                      <option value="enterprise">Enterprise</option>
                    </select>
                  </div>
                  <div>
                    <span className="text-gray-400 mr-1.5">Status:</span>
                    <select
                      value={statusFilter}
                      onChange={(e) => setStatusFilter(e.target.value)}
                      className="input-field py-1 text-xs"
                    >
                      <option value="all">All Statuses</option>
                      <option value="active">Active</option>
                      <option value="paused">Paused</option>
                      <option value="archived">Archived</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Tenants Table */}
              {tenants.length === 0 ? (
                <div className="py-12 text-center text-gray-400 text-xs">
                  No tenants matching criteria.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className={`w-full text-xs text-left ${styles.operatorTable}`}>
                    <thead>
                      <tr className="border-b dark:border-gray-800 text-gray-400 font-semibold">
                        <th className="py-2.5 px-3">Organization</th>
                        <th className="py-2.5 px-3">Status</th>
                        <th className="py-2.5 px-3">Plan</th>
                        <th className="py-2.5 px-3">Monitoring Credits</th>
                        <th className="py-2.5 px-3">Crawl Credits</th>
                        <th className="py-2.5 px-3">Projects</th>
                        <th className="py-2.5 px-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                      {tenants.map((t) => (
                        <tr key={t.id} className="hover:bg-gray-50 dark:hover:bg-gray-800/30">
                          <td className="py-2.5 px-3">
                            <div className="font-bold text-gray-900 dark:text-white">{t.name}</div>
                            <div className="text-[10px] text-gray-400 font-mono">{t.primaryDomain || t.id}</div>
                          </td>
                          <td className="py-2.5 px-3">
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                                t.status === "active"
                                  ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                                  : "bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300"
                              }`}
                            >
                              {t.status}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 capitalize font-semibold text-gray-700 dark:text-gray-300">
                            {t.planTier}
                          </td>
                          <td className="py-2.5 px-3 font-mono font-semibold text-amber-600 dark:text-amber-400">
                            {t.availableCredits.toLocaleString()}
                          </td>
                          <td className="py-2.5 px-3 font-mono font-semibold text-blue-600 dark:text-blue-400">
                            {t.availableCrawlCredits.toLocaleString()}
                          </td>
                          <td className="py-2.5 px-3 text-gray-500">
                            {t.projectCount} ({t.memberCount} members)
                          </td>
                          <td className="py-2.5 px-3 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              <Link className="button secondary" href={`/operator/organizations/${t.id}`}>View details</Link>
                              <button
                                onClick={() => {
                                  setSelectedTenant(t);
                                  setShowCreditModal(true);
                                }}
                                className="px-2 py-1 text-[11px] font-semibold rounded border border-gray-300 dark:border-gray-700 hover:bg-gray-100 dark:hover:bg-gray-800"
                              >
                                Adjust Credits
                              </button>
                              {t.status === "active" ? (
                                <button
                                  onClick={() => {
                                    setSelectedTenant(t);
                                    setShowStatusModal("pause");
                                  }}
                                  className="px-2 py-1 text-[11px] font-semibold rounded border border-rose-300 text-rose-700 bg-rose-50 hover:bg-rose-100 dark:border-rose-800 dark:bg-rose-950/40"
                                >
                                  Pause
                                </button>
                              ) : (
                                <button
                                  onClick={() => {
                                    setSelectedTenant(t);
                                    setShowStatusModal("resume");
                                  }}
                                  className="px-2 py-1 text-[11px] font-semibold rounded border border-emerald-300 text-emerald-700 bg-emerald-50 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/40"
                                >
                                  Resume
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {activeTab === "tenants" && <div className={styles.adminPagination}><span>{totalTenants ? `${tenantOffset + 1}–${tenantOffset + tenants.length} of ${totalTenants} organizations` : "0 organizations"}</span><div><button type="button" disabled={directoryLoading || tenantOffset === 0} onClick={() => void fetchTenants(Math.max(0, tenantOffset - 25))}>Previous</button><button type="button" disabled={directoryLoading || tenantOffset + 25 >= totalTenants} onClick={() => void fetchTenants(tenantOffset + 25)}>Next</button></div></div>}
          {/* TAB 2: QUEUES */}
          {activeTab === "queues" && (
            <OperatorOperations queues={queues} queuesAvailable={queuesAvailable} />
          )}
          {/* TAB 3: AUDIT LOGS */}
          {activeTab === "logs" && (
            <div className="panel p-5 border rounded-xl bg-white dark:bg-gray-900 shadow-sm">
              <div className="pb-3 border-b dark:border-gray-800">
                <h3 className="text-base font-bold text-gray-900 dark:text-white">Operator Audit Log</h3>
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  Immutable security trail of all administrative actions, credit adjustments, and tenant state changes
                </p>
              </div>

              {!logsAvailable ? (
                <p role="alert">Audit logs are unavailable. Refresh to retry.</p>
              ) : logs.length === 0 ? (
                <div className="py-10 text-center text-gray-400 text-xs">
                  No operator actions recorded yet.
                </div>
              ) : (
                <div className="overflow-x-auto mt-2">
                  <table className={`w-full text-xs text-left ${styles.operatorTable}`}>
                    <thead>
                      <tr className="border-b dark:border-gray-800 text-gray-400 font-semibold">
                        <th className="py-2.5 px-3">Date</th>
                        <th className="py-2.5 px-3">Operator</th>
                        <th className="py-2.5 px-3">Action</th>
                        <th className="py-2.5 px-3">Target Tenant</th>
                        <th className="py-2.5 px-3">Details</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                      {logs.map((l) => (
                        <tr key={l.id} className="hover:bg-gray-50 dark:hover:bg-gray-800/30">
                          <td className="py-2.5 px-3 text-gray-500">
                            {new Date(l.createdAt).toLocaleString()}
                          </td>
                          <td className="py-2.5 px-3 font-semibold text-gray-800 dark:text-gray-200">
                            {l.operatorId}
                          </td>
                          <td className="py-2.5 px-3">
                            <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300">
                              {l.action}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-gray-700 dark:text-gray-300">
                            {l.targetTenantName || l.targetTenantId || "System"}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-[11px] text-gray-500 max-w-sm truncate">
                            {JSON.stringify(l.details)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* MODAL: PAUSE / RESUME TENANT */}
      {showStatusModal && selectedTenant && (
        <div className="modal-backdrop">
          <div className="modal-content max-w-md">
            <div className="flex items-center justify-between pb-3 border-b dark:border-gray-800">
              <h3 className="text-sm font-bold flex items-center gap-2">
                {showStatusModal === "pause" ? (
                  <Pause size={16} className="text-rose-500" />
                ) : (
                  <Play size={16} className="text-emerald-500" />
                )}
                <span>
                  {showStatusModal === "pause" ? "Pause Tenant Operations" : "Resume Tenant Operations"}
                </span>
              </h3>
              <button onClick={() => setShowStatusModal(null)} className="text-gray-400 hover:text-black">
                <X size={16} />
              </button>
            </div>

            <div className="my-4 text-xs">
              <p className="text-gray-600 dark:text-gray-300 leading-relaxed mb-3">
                {showStatusModal === "pause"
                  ? `Pausing ${selectedTenant.name} will immediately suspend all scheduled monitoring runs and web crawling jobs. Active runs will complete but no new items will be claimed.`
                  : `Resuming ${selectedTenant.name} will allow scheduled monitoring runs to be queued and claimed again.`}
              </p>

              <label className="font-semibold block mb-1">Administrative Reason (Required for Audit Trail)</label>
              <textarea
                rows={3}
                required
                placeholder="e.g. Requested by customer billing investigation ticket #4021"
                value={statusReason}
                onChange={(e) => setStatusReason(e.target.value)}
                className="input-field w-full"
              />

              <div className="flex justify-end gap-2 mt-4 pt-3 border-t dark:border-gray-800">
                <button
                  type="button"
                  onClick={() => setShowStatusModal(null)}
                  className="btn btn-secondary text-xs"
                >
                  Cancel
                </button>
                <button
                  onClick={handleUpdateTenantStatus}
                  className={`btn text-xs font-bold ${
                    showStatusModal === "pause"
                      ? "btn-primary bg-rose-600 hover:bg-rose-700"
                      : "btn-primary bg-emerald-600 hover:bg-emerald-700"
                  }`}
                >
                  {showStatusModal === "pause" ? "Confirm Pause" : "Confirm Resume"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: ADJUST CREDITS */}
      {showCreditModal && selectedTenant && (
        <div className="modal-backdrop">
          <div className="modal-content max-w-md">
            <div className="flex items-center justify-between pb-3 border-b dark:border-gray-800">
              <h3 className="text-sm font-bold flex items-center gap-2">
                <Coins size={16} className="text-amber-500" />
                <span>Adjust Credits: {selectedTenant.name}</span>
              </h3>
              <button onClick={() => setShowCreditModal(false)} className="text-gray-400 hover:text-black">
                <X size={16} />
              </button>
            </div>

            <div className="my-4 text-xs flex flex-col gap-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold block mb-1">Credit Category</label>
                  <select
                    value={adjustCategory}
                    onChange={(e) => setAdjustCategory(e.target.value as CreditCategory)}
                    className="input-field w-full"
                  >
                    <option value="monitoring">Monitoring Runs</option>
                    <option value="crawl">Crawl Pages</option>
                  </select>
                </div>
                <div>
                  <label className="font-semibold block mb-1">Adjustment Amount (+/-)</label>
                  <input
                    type="number"
                    value={adjustAmount}
                    onChange={(e) => setAdjustAmount(Number(e.target.value))}
                    className="input-field w-full font-mono font-bold"
                  />
                </div>
              </div>

              <div>
                <label className="font-semibold block mb-1">Mandatory Operational Reason</label>
                <textarea
                  rows={3}
                  required
                  placeholder="e.g. VIP onboarding credit grant or service disruption compensation"
                  value={adjustReason}
                  onChange={(e) => setAdjustReason(e.target.value)}
                  className="input-field w-full"
                />
              </div>

              <div className="flex justify-end gap-2 mt-4 pt-3 border-t dark:border-gray-800">
                <button
                  type="button"
                  onClick={() => setShowCreditModal(false)}
                  className="btn btn-secondary text-xs"
                >
                  Cancel
                </button>
                <button
                  onClick={handleAdjustCredits}
                  className="btn btn-primary text-xs"
                >
                  Apply Credit Adjustment
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
