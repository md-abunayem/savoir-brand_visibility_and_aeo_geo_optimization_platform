"use client";

import { useEffect, useState } from "react";
import { MeterStripeTest } from "./meter-stripe-test";
import { MeterObservations } from "./meter-observations";
import { api } from "../lib/api";
import type { PlanInput, RateCard, Result } from "../lib/meter";
import styles from "./meter-plans.module.css";

type State = "approved" | "draft" | "archived";
type Version = {
  id: string;
  version: number;
  state: State;
  date: string;
  editor: string;
  plan: PlanInput;
  summary: {
    base: string | null;
    stress: string | null;
    fee: string | null;
    margin: string | null;
    complete: boolean;
    capacity: boolean;
    gated: boolean;
  };
};
type Card = { version: number; card: RateCard; reason: string; date: string };
type Workspace = {
  roles: string[];
  featureStatus: Record<keyof PlanInput["features"], string>;
  cards: Card[];
  versions: Version[];
  template: PlanInput;
  events: {
    actor: string;
    action: string;
    created_at: string;
    subject: string | null;
    reason: string | null;
  }[];
};
const root = "/v1/operator/meter/";
const usd = (s: string | null) => (s === null ? "Unpriced" : "$" + s);
const percent = (s: string | null) =>
  s === null ? "—" : (Number(s) * 100).toFixed(2) + "%";
const words = (s: string) =>
  s.replace(/([a-z])([A-Z])/g, "$1 $2").replaceAll("_", " ");
const message = (e: unknown) =>
  e instanceof Error ? e.message : "Request failed.";
const object = (x: unknown): x is Record<string, unknown> =>
  x !== null && typeof x === "object" && !Array.isArray(x);
function flatten(x: unknown, prefix = ""): Record<string, string> {
  if (!object(x)) return { [prefix]: String(x ?? "Unpriced / unset") };
  return Object.assign(
    {},
    ...Object.entries(x).map(([k, v]) =>
      flatten(v, prefix ? prefix + " / " + k : k),
    ),
  );
}
function Choices({
  label,
  value,
  values,
  onChange,
  disabled = false,
}: {
  label: string;
  value: string;
  values: string[];
  onChange: (v: string) => void;
  disabled?: boolean;
}) {
  return (
    <label>
      {label}
      <select
        disabled={disabled}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        {values.map((v) => (
          <option key={v} value={v}>
            {words(v)}
          </option>
        ))}
      </select>
    </label>
  );
}
function Field({
  label,
  value,
  onChange,
  type = "text",
  nullable = false,
  disabled = false,
}: {
  label: string;
  value: string | number | null;
  onChange: (v: string | number | null) => void;
  type?: string;
  nullable?: boolean;
  disabled?: boolean;
}) {
  return (
    <label>
      {label}
      <input
        type={type}
        disabled={disabled}
        value={value ?? ""}
        placeholder={nullable ? "Unknown / unset" : undefined}
        onChange={(e) =>
          onChange(
            nullable && !e.target.value
              ? null
              : typeof value === "number"
                ? Number(e.target.value)
                : e.target.value,
          )
        }
      />
    </label>
  );
}
function Preview({ result: r }: { result: Result }) {
  return (
    <>
      <p>
        Illustrative USD · rate v{r.rateVersion} · {r.asOf} · actual reconciled
        spend unavailable · {r.observations} planned observations ·{" "}
        {r.proposedCredits} proposed weighted credits
      </p>
      <table>
        <thead>
          <tr>
            <th>Per customer</th>
            <th>Baseline</th>
            <th>Stress</th>
          </tr>
        </thead>
        <tbody>
          {(
            [
              ["Provider and infrastructure", "providerInfra"],
              ["Known provider subtotal", "knownCostFloor"],
              ["Stripe estimate", "fee"],
              ["Known subtotal including fees", "knownTotalFloor"],
              ["Total including fees", "total"],
              ["Contribution", "contribution"],
              ["Minimum price at target", "minimumPrice"],
            ] as const
          ).map(([label, k]) => (
            <tr key={k}>
              <th>{label}</th>
              <td>{usd(r.base[k])}</td>
              <td>{usd(r.stress[k])}</td>
            </tr>
          ))}
          {(
            [
              ["Gross margin", "grossMargin"],
              ["Contribution margin", "contributionMargin"],
              ["Effective payment fees", "effectiveFee"],
            ] as const
          ).map(([label, k]) => (
            <tr key={k}>
              <th>{label}</th>
              <td>{percent(r.base[k])}</td>
              <td>{percent(r.stress[k])}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p>
        Minimum USD price = (provider and resource cost + fixed payment fees) /
        [(1 − target margin − variable fee rate) × (1 − discount)], rounded up
        to cents.
      </p>
      {[
        ...new Set([
          ...r.featureWarnings,
          ...r.base.warnings,
          ...r.stress.warnings,
        ]),
      ].map((w) => (
        <p key={w}>{w}</p>
      ))}
      {(["base", "stress"] as const).map((k) => (
        <details key={k}>
          <summary>
            {k === "base" ? "Baseline" : "Stress"} calculation ·{" "}
            {r[k].complete ? "complete model" : "partially priced"}
          </summary>
          {r[k].warnings.map((w) => (
            <p key={w}>{w}</p>
          ))}
          {r[k].missing.length > 0 && (
            <p>Missing rates: {r[k].missing.join(", ")}</p>
          )}
          <table>
            <thead>
              <tr>
                <th>Model or feature</th>
                <th>Unit</th>
                <th>Quantity</th>
                <th>USD per unit</th>
                <th>USD</th>
              </tr>
            </thead>
            <tbody>
              {r[k].lines.map((l) => (
                <tr key={l.group + l.component}>
                  <td>{l.group}</td>
                  <td>{l.component}</td>
                  <td>{l.quantity}</td>
                  <td>{l.unitRate ?? "Unknown"}</td>
                  <td>{usd(l.cost)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      ))}
      <h4>Customer sensitivity and shared capacity</h4>
      <table>
        <thead>
          <tr>
            <th>Customers</th>
            <th>Base contribution</th>
            <th>Stress contribution</th>
            <th>Stress demand / available in period</th>
          </tr>
        </thead>
        <tbody>
          {r.sensitivity.map((s) => (
            <tr key={s.customers}>
              <th>{s.customers}</th>
              <td>{usd(s.baseContribution)}</td>
              <td>{usd(s.stressContribution)}</td>
              <td>
                {s.stressCapacity
                  .filter((e) => e.demand !== "0")
                  .map((e) => (
                    <div key={e.engine}>
                      {e.engine} {e.demand} / {e.available}
                      {!e.feasible ? " · exceeds capacity" : ""}
                    </div>
                  ))}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
function RateEditor({
  latest,
  canSave,
  save,
}: {
  latest: Card;
  canSave: boolean;
  save: (card: RateCard, reason: string) => Promise<void>;
}) {
  const [draft, set] = useState(latest.card),
    [reason, setReason] = useState("");
  function fields(
    obj: Record<string, unknown>,
    path: string[] = [],
  ): React.ReactNode {
    return Object.entries(obj).map(([k, v]) =>
      object(v) ? (
        <fieldset key={k}>
          <legend>{words(k)}</legend>
          {fields(v, [...path, k])}
        </fieldset>
      ) : (
        <Field
          key={k}
          label={words(k)}
          value={v as string | number | null}
          type={
            k.startsWith("effective")
              ? "date"
              : typeof v === "number"
                ? "number"
                : "text"
          }
          nullable={
            k !== "model" &&
            k !== "source" &&
            k !== "effectiveFrom" &&
            typeof v !== "number"
          }
          onChange={(next) => {
            const copy = structuredClone(draft);
            let parent = copy as Record<string, unknown>;
            for (const part of path)
              parent = parent[part] as Record<string, unknown>;
            parent[k] = next;
            set(copy);
          }}
        />
      ),
    );
  }
  return (
    <details>
      <summary>Provider rate cards · latest v{latest.version}</summary>
      <p>
        USD per million tokens, per tool/search/task, per crawl credit, or per
        feature unit. Fee rates are fractions. Empty rates are unknown. Saving
        creates a Finance-reviewed scenario version.
      </p>
      <fieldset disabled={!canSave}>
        {fields(draft)}
        <Field
          label="Rate revision reason"
          value={reason}
          onChange={(v) => setReason(String(v))}
        />
        <button
          disabled={!canSave || reason.trim().length < 4}
          onClick={() => void save(draft, reason)}
        >
          Save new rate version
        </button>
      </fieldset>
    </details>
  );
}
export function MeterPlans() {
  const [data, setData] = useState<Workspace | null>(null),
    [selected, setSelected] = useState<Version | null>(null),
    [plan, setPlan] = useState<PlanInput | null>(null);
  const [clone, setClone] = useState<string | null>(null),
    [compare, setCompare] = useState(""),
    [query, search] = useState(""),
    [segment, setSegment] = useState("all"),
    [workflow, setWorkflow] = useState("all"),
    [cadence, setCadence] = useState("all"),
    [risk, setRisk] = useState("all"),
    [history, setHistory] = useState(false);
  const [reason, setReason] = useState(""),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [busy, setBusy] = useState(false);
  const [quote, setQuote] = useState<{
      input: PlanInput;
      result: Result;
    } | null>(null),
    [problem, setProblem] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    void api
      .request<Workspace>(root + "workspace", { signal: controller.signal })
      .then(setData)
      .catch((e) => {
        if (!controller.signal.aborted) setError(message(e));
      });
    return () => controller.abort();
  }, []);
  useEffect(() => {
    if (!plan) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      void api
        .request<Result>(root + "preview", {
          method: "POST",
          body: plan,
          signal: controller.signal,
        })
        .then((result) => {
          if (!controller.signal.aborted) {
            setQuote({ input: plan, result });
            setProblem("");
          }
        })
        .catch((e) => {
          if (!controller.signal.aborted) setProblem(message(e));
        });
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [plan]);
  if (!data)
    return (
      <p role={error ? "alert" : "status"}>
        {error || "Loading private catalog…"}
      </p>
    );
  const heads = new Map<string, Version>();
  for (const v of data.versions)
    if ((heads.get(v.plan.slug)?.version ?? 0) < v.version)
      heads.set(v.plan.slug, v);
  const editor = data.roles.includes("catalog_editor"),
    finance = data.roles.includes("finance_approver"),
    admin = data.roles.includes("platform_admin");
  const latest = !selected || heads.get(selected.plan.slug)?.id === selected.id;
  const canEdit = editor && latest && selected?.state !== "archived";
  const clean =
    !!selected && JSON.stringify(plan) === JSON.stringify(selected.plan);
  const preview = quote?.input === plan ? quote?.result : null;
  function open(
    v: Version | null,
    p: PlanInput | null,
    origin: string | null = null,
  ) {
    setSelected(v);
    setPlan(p);
    setClone(origin);
    setCompare("");
    setReason("");
    setProblem("");
    setError("");
    setNotice("");
  }
  async function command(path: string, body: unknown) {
    if (busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await api.request<{ id?: string }>(root + path, {
        method: "POST",
        body,
      });
      const next = await api.request<Workspace>(root + "workspace");
      setData(next);
      const v =
        next.versions.find((v) => v.id === (result.id ?? selected?.id)) ?? null;
      open(v, v?.plan ?? null);
      setNotice("Recorded in private catalog history.");
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  function update<K extends keyof PlanInput>(k: K, v: PlanInput[K]) {
    if (plan) {
      setProblem("");
      setPlan({ ...plan, [k]: v });
    }
  }
  function field(
    k: keyof PlanInput,
    label?: string,
    nullable = false,
    type = "text",
  ) {
    const v = plan![k] as string | number | null;
    return (
      <Field
        key={k}
        disabled={!canEdit || busy}
        label={label ?? words(k)}
        value={v}
        type={typeof v === "number" ? "number" : type}
        nullable={nullable}
        onChange={(x) => update(k, x as never)}
      />
    );
  }
  const visible = (history ? data.versions : [...heads.values()]).filter(
    (v) =>
      [v.plan.slug, v.plan.label, v.plan.price, "v" + v.version, v.plan.asOf]
        .join(" ")
        .toLowerCase()
        .includes(query.toLowerCase()) &&
      (segment === "all" || v.plan.segment === segment) &&
      (workflow === "all" || v.state === workflow) &&
      (cadence === "all" || v.plan.cadence === cadence) &&
      (risk === "all" ||
        (risk === "missing rates" && !v.summary.complete) ||
        (risk === "capacity exceeded" && !v.summary.capacity) ||
        (risk === "gated features" && v.summary.gated) ||
        (risk === "negative margin" &&
          v.summary.margin !== null &&
          v.summary.margin.startsWith("-"))),
  );
  const comparison = data.versions.find((v) => v.id === compare);
  const left = flatten(comparison?.plan),
    right = flatten(plan);
  function exportPreview() {
    if (!preview) return;
    const url = URL.createObjectURL(
      new Blob([JSON.stringify({ plan, preview }, null, 2)], {
        type: "application/json",
      }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = "meter-draft-preview.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return (
    <div className={styles.meter}>
      {error && <p role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}
      {data.roles.includes("sandbox_merchant") && (
        <MeterStripeTest
          versions={data.versions
            .filter(
              (v) =>
                v.state !== "archived" && v.plan.cadence !== "free_acquisition",
            )
            .map((v) => ({ id: v.id, label: v.plan.slug + " v" + v.version }))}
        />
      )}
      <div className={styles.panel}>
        <div className={styles.heading}>
          <h2>Plan catalog</h2>
          {editor && (
            <button onClick={() => open(null, structuredClone(data.template))}>
              Create draft
            </button>
          )}
        </div>
        <div className={styles.fields}>
          <Field
            label="Find by name, price, date or version"
            value={query}
            onChange={(v) => search(String(v))}
          />
          <Choices
            label="Segment"
            value={segment}
            values={["all", "individual_brand", "agency_company"]}
            onChange={setSegment}
          />
          <Choices
            label="Approval state"
            value={workflow}
            values={["all", "draft", "approved", "archived"]}
            onChange={setWorkflow}
          />
          <Choices
            label="Cadence"
            value={cadence}
            values={["all", "free_acquisition", "one_time", "monthly"]}
            onChange={setCadence}
          />
          <Choices
            label="Risk"
            value={risk}
            values={[
              "all",
              "missing rates",
              "capacity exceeded",
              "gated features",
              "negative margin",
            ]}
            onChange={setRisk}
          />
        </div>
        <label>
          <input
            type="checkbox"
            checked={history}
            onChange={(e) => setHistory(e.target.checked)}
          />{" "}
          Include earlier versions
        </label>
        <p>
          {visible.length} {history ? "versions" : "plans"} · Shadow catalog · 0
          linked subscriptions
        </p>
        <div className={styles.scroll}>
          <table>
            <thead>
              <tr>
                <th>Plan / version</th>
                <th>Price</th>
                <th>Cycles / pages</th>
                <th>Base / stress</th>
                <th>Fee</th>
                <th>Margin</th>
                <th>Readiness</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((v) => (
                <tr key={v.id}>
                  <td>
                    <button onClick={() => open(v, v.plan)}>
                      {v.plan.slug} · v{v.version}
                    </button>
                  </td>
                  <td>{usd(v.plan.price)}</td>
                  <td>
                    {v.plan.cycles} / {v.plan.pages}
                  </td>
                  <td>
                    {usd(v.summary.base)} / {usd(v.summary.stress)}
                  </td>
                  <td>{usd(v.summary.fee)}</td>
                  <td>{percent(v.summary.margin)}</td>
                  <td>
                    {v.state}
                    {!v.summary.complete ? " · unpriced" : ""}
                    {!v.summary.capacity ? " · capacity" : ""}
                    {v.summary.gated ? " · gated" : ""}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      {plan && (
        <section className={styles.panel} aria-label="Plan editor">
          <div className={styles.heading}>
            <h2>
              {selected
                ? selected.plan.slug
                : clone
                  ? "Clone plan"
                  : "New plan"}{" "}
              {selected && "· v" + selected.version}
            </h2>
            <button onClick={() => open(null, null)}>Close editor</button>
          </div>
          <fieldset disabled={!canEdit || busy}>
            <legend>1. Identity</legend>
            <Choices
              label="Segment"
              disabled={!!selected}
              value={plan.segment}
              values={["individual_brand", "agency_company"]}
              onChange={(v) => {
                const segment = v as PlanInput["segment"];
                setPlan({
                  ...plan,
                  segment,
                  slug: plan.slug.replace(
                    /^(brand|agency)-/,
                    segment === "individual_brand" ? "brand-" : "agency-",
                  ),
                });
              }}
            />
            <Field
              disabled={!!selected}
              label="Stable slug"
              value={plan.slug}
              onChange={(v) => update("slug", String(v))}
            />
            {["label", "description", "audience", "badge"].map((k) =>
              field(k as keyof PlanInput),
            )}
          </fieldset>
          <fieldset disabled={!canEdit || busy}>
            <legend>2. Price and payment</legend>
            {field("price", "USD price per customer")}
            <Choices
              label="Cadence"
              value={plan.cadence}
              values={["free_acquisition", "one_time", "monthly"]}
              onChange={(v) => update("cadence", v as PlanInput["cadence"])}
            />
            {field("discount", "Proposed discount (fraction)")}
            {field("paymentCount", "Transactions per paying customer")}
            <label>
              <input
                type="checkbox"
                checked={plan.billingApplies}
                onChange={(e) => update("billingApplies", e.target.checked)}
              />{" "}
              Include Billing fee
            </label>
            <p>
              USD · private · Stripe mapping pending · tax treatment pending
            </p>
          </fieldset>
          <fieldset disabled={!canEdit || busy}>
            <legend>3. Engine cycles and weights</legend>
            <p>
              Counts are per period before locale and sample multipliers. Input
              includes cached reads and writes. Output excludes separately
              entered thinking tokens.
            </p>
            <Field
              label="Equal four-engine cycles"
              value={plan.cycles}
              type="number"
              onChange={(v) => {
                const n = Number(v);
                setPlan({
                  ...plan,
                  cycles: n,
                  engines: {
                    ...plan.engines,
                    ...Object.fromEntries(
                      Object.entries(plan.engines)
                        .filter(([k]) => k !== "openrouter")
                        .map(([k, w]) => [k, { ...w, responses: n }]),
                    ),
                  },
                });
              }}
            />
            {field("locales")}
            {field("samples")}
            {field("days", "Days in period")}
            {Object.entries(plan.engines).map(([engine, w]) => (
              <details key={engine}>
                <summary>
                  {engine} · {w.responses} observations · weight {w.weight}
                </summary>
                <div className={styles.fields}>
                  {Object.entries(w)
                    .filter(
                      ([k]) =>
                        !["serper", "dataforseo"].includes(engine) ||
                        [
                          "responses",
                          "weight",
                          "capacity",
                          "otherDaily",
                        ].includes(k),
                    )
                    .map(([k, v]) => (
                      <Field
                        key={k}
                        label={words(k)}
                        type="number"
                        value={v}
                        onChange={(next) =>
                          update("engines", {
                            ...plan.engines,
                            [engine]: { ...w, [k]: next },
                          })
                        }
                      />
                    ))}
                </div>
              </details>
            ))}
          </fieldset>
          <fieldset disabled={!canEdit || busy}>
            <legend>4. Features and limits</legend>
            <div>
              Proposed member roles{" "}
              {(["owner", "admin", "analyst", "viewer"] as const).map((k) => (
                <label key={k}>
                  <input
                    type="checkbox"
                    checked={plan.permittedRoles.includes(k)}
                    onChange={(e) =>
                      update(
                        "permittedRoles",
                        e.target.checked
                          ? [...plan.permittedRoles, k]
                          : plan.permittedRoles.filter((r) => r !== k),
                      )
                    }
                  />
                  {k}
                </label>
              ))}
            </div>
            {(
              [
                "pages",
                "documents",
                "scans",
                "reviews",
                "brands",
                "seats",
                "wordLimit",
                "tokenLimit",
                "retentionDays",
              ] as const
            ).map((k) => field(k))}
            {Object.entries(plan.features).map(([k, v]) => {
              const key = k as keyof PlanInput["features"];
              const ready = plan.readiness[key];
              const levels = ["missing", "gated", "implemented"];
              return (
                <div key={k}>
                  <Choices
                    label={words(k) + " readiness"}
                    value={ready}
                    values={levels.slice(
                      0,
                      levels.indexOf(data.featureStatus[key]) + 1,
                    )}
                    onChange={(next) =>
                      setPlan({
                        ...plan,
                        readiness: { ...plan.readiness, [key]: next },
                        features: {
                          ...plan.features,
                          [key]:
                            next !== "implemented" && v === "included"
                              ? "planned"
                              : v,
                        },
                      })
                    }
                  />
                  <Choices
                    label={words(k) + " · " + ready}
                    value={v}
                    values={
                      ready === "implemented"
                        ? ["off", "planned", "included"]
                        : ["off", "planned"]
                    }
                    onChange={(next) =>
                      update("features", { ...plan.features, [k]: next })
                    }
                  />
                </div>
              );
            })}
          </fieldset>
          <fieldset disabled={!canEdit || busy}>
            <legend>5. Cost assumptions</legend>
            <Choices
              label="Pinned rate version"
              value={String(plan.rateVersion)}
              values={data.cards.map((c) => String(c.version))}
              onChange={(v) => update("rateVersion", Number(v))}
            />
            {field("asOf", "Simulation date (UTC)", false, "date")}
            {field("baseAttempts", "Baseline attempts per observation")}
            {field("stressAttempts", "Stress attempts per observation")}
            {(["baseMode", "stressMode"] as const).map((k) => (
              <Choices
                key={k}
                label={words(k) + " · DataForSEO"}
                value={plan[k]}
                values={["standard", "live"]}
                onChange={(v) => update(k, v as "standard" | "live")}
              />
            ))}
            <Choices
              label="Firecrawl cost method"
              value={plan.crawlMode}
              values={["incremental", "pack"]}
              onChange={(v) => update("crawlMode", v as PlanInput["crawlMode"])}
            />
            {field("creditsPerPage")}
            {field("packRemaining", "Account prepaid credits remaining")}
            {field("groundingAllowance", "Account grounding queries remaining")}
            {field("infra", "Allocated infrastructure USD", true)}
            {field("stressInfraFactor")}
            {field("storageGbMonths")}
            {field("computeHours")}
            {field("supportHours")}
          </fieldset>
          <fieldset disabled={!canEdit || busy}>
            <legend>6. Risk guardrails</legend>
            {field("target", "Target margin (fraction)")}
            {field("stressTarget", "Minimum stress margin (fraction)")}
            {field("spendLimit", "Provider spend ceiling USD", true)}
            <Field
              label="Shared daily cap across all engines"
              type="number"
              nullable
              value={plan.globalDaily}
              onChange={(v) =>
                update("globalDaily", v === null ? null : Number(v))
              }
            />
            {field("alertFraction", "Feature budget alert fraction")}
            {Object.entries(plan.budgets).map(([k, v]) => (
              <Field
                key={k}
                label={words(k) + " budget USD"}
                nullable
                value={v}
                onChange={(next) =>
                  update("budgets", { ...plan.budgets, [k]: next })
                }
              />
            ))}
            <p>
              Set shared daily capacity and other booked demand in each engine
              above.
            </p>
          </fieldset>
          <section className={styles.calc}>
            <h3>7. Calculation</h3>
            {preview ? (
              <>
                <Preview result={preview} />
                <button onClick={exportPreview}>Export calculation</button>
              </>
            ) : (
              <p role="status">{problem || "Calculating preview…"}</p>
            )}
          </section>
          <fieldset>
            <legend>8. Approvals and history</legend>
            <p>
              {selected
                ? selected.state +
                  " · " +
                  selected.editor +
                  " · " +
                  selected.date
                : "Unsaved draft"}{" "}
              · Publication requires Finance and payment readiness.
            </p>
            {field("decision", "Decision references")}
            {field(
              "proposedDate",
              "Proposed effective date (UTC)",
              true,
              "date",
            )}
            <label>
              Compare with version
              <select
                value={compare}
                onChange={(e) => setCompare(e.target.value)}
              >
                <option value="">Choose a version</option>
                {data.versions.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.plan.slug} · v{v.version}
                  </option>
                ))}
              </select>
            </label>
            {comparison && (
              <div className={styles.scroll}>
                <p>
                  Compared baseline {usd(comparison.summary.base)} · stress{" "}
                  {usd(comparison.summary.stress)} · fee{" "}
                  {usd(comparison.summary.fee)} · contribution margin{" "}
                  {percent(comparison.summary.margin)}
                </p>
                <table>
                  <thead>
                    <tr>
                      <th>Field</th>
                      <th>Compared version</th>
                      <th>Editor</th>
                    </tr>
                  </thead>
                  <tbody>
                    {Object.keys(right)
                      .filter((k) => right[k] !== left[k])
                      .map((k) => (
                        <tr key={k}>
                          <th>{words(k)}</th>
                          <td>{left[k]}</td>
                          <td>{right[k]}</td>
                        </tr>
                      ))}
                  </tbody>
                </table>
                {JSON.stringify(right) === JSON.stringify(left) && (
                  <p>Identical inputs.</p>
                )}
              </div>
            )}
            <Field
              label="Change or decision reason"
              value={reason}
              onChange={(v) => setReason(String(v))}
            />
            <div className={styles.actions}>
              <button
                disabled={
                  !canEdit || busy || !preview || reason.trim().length < 4
                }
                onClick={() =>
                  void command("drafts", {
                    plan,
                    previous: selected?.id ?? null,
                    expectedState: selected?.state ?? "draft",
                    cloneFrom: clone,
                    reason,
                  })
                }
              >
                Save draft version
              </button>
              {editor && selected && (
                <button
                  onClick={() =>
                    open(
                      null,
                      {
                        ...plan,
                        slug: plan.slug + "-copy",
                        label: plan.label + " copy",
                      },
                      selected.id,
                    )
                  }
                >
                  Clone as new plan
                </button>
              )}
              {selected &&
                (["approve", "archive", "delete"] as const).map((action) => (
                  <button
                    key={action}
                    disabled={
                      busy ||
                      !latest ||
                      !clean ||
                      reason.trim().length < 4 ||
                      selected.state === "archived" ||
                      (action === "approve" &&
                        (!finance ||
                          !preview?.base.complete ||
                          !preview.stress.complete ||
                          selected.state !== "draft")) ||
                      (action === "archive" && !admin) ||
                      (action === "delete" &&
                        (!editor || selected.state !== "draft"))
                    }
                    onClick={() =>
                      void command("decisions", {
                        id: selected.id,
                        action,
                        expectedState: selected.state,
                        reason,
                      })
                    }
                  >
                    {action === "approve"
                      ? "Approve draft"
                      : action === "archive"
                        ? "Archive"
                        : "Delete unused draft"}
                  </button>
                ))}
              <button disabled>Schedule publication</button>
            </div>
          </fieldset>
        </section>
      )}
      <section className={styles.panel}>
        {finance && <MeterObservations />}
        {data.cards[0] && (
          <RateEditor
            key={data.cards[0].version}
            latest={data.cards[0]}
            canSave={finance && !busy}
            save={(card, why) =>
              command("rates", {
                card,
                previous: data.cards[0].version,
                reason: why,
              })
            }
          />
        )}
        <details>
          <summary>Recent catalog audit history</summary>
          <div className={styles.scroll}>
            <table>
              <thead>
                <tr>
                  <th>Time</th>
                  <th>Action</th>
                  <th>Subject</th>
                  <th>Operator</th>
                  <th>Reason</th>
                </tr>
              </thead>
              <tbody>
                {data.events.map((e, i) => (
                  <tr key={i}>
                    <td>{e.created_at}</td>
                    <td>{e.action}</td>
                    <td>{e.subject}</td>
                    <td>{e.actor}</td>
                    <td>{e.reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      </section>
    </div>
  );
}
