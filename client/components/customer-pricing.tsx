"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { api } from "../lib/api";
import styles from "./customer-meter.module.css";

type Plan = {
  slug: string;
  segment: string;
  version: number;
  label: string;
  price: string;
  currency: string;
  cadence: "monthly" | "one_time" | "free_acquisition";
  cycles: number;
  credits: number;
  responses: number;
  pages: number;
  documents: number;
  scans: number;
  reviews: number;
  brands: number;
  seats: number;
  features: { key: string; access: string; readiness: string }[];
};
const segments = [
  ["individual_brand", "Individual Brands"],
  ["agency_company", "Agencies & Companies"],
] as const;
const cadence = {
  monthly: "per month",
  one_time: "one-time pass",
  free_acquisition: "free acquisition",
};
export function PublishedPricing() {
  const [active, setActive] = useState(0),
    [plans, setPlans] = useState<Plan[] | null>(null),
    [error, setError] = useState(false),
    [retry, setRetry] = useState(0);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  useEffect(() => {
    const controller = new AbortController();
    api
      .request<Plan[]>("/v1/billing/meter/catalog", {
        signal: controller.signal,
        auth: false,
      })
      .then(setPlans)
      .catch(() => {
        if (!controller.signal.aborted) setError(true);
      });
    return () => controller.abort();
  }, [retry]);
  const visible = plans?.filter((p) => p.segment === segments[active][0]);
  return (
    <main className={styles.pricing}>
      <nav>
        <Link href="/">Savoir</Link>
        <Link href="/billing">My billing</Link>
      </nav>
      <h1>Plans and pricing</h1>
      <div role="tablist" aria-label="Customer type" className={styles.tabs}>
        {segments.map(([segment, label], i) => (
          <button
            key={segment}
            ref={(n) => {
              tabs.current[i] = n;
            }}
            role="tab"
            id={"tab-" + segment}
            aria-controls={"plans-" + segment}
            aria-selected={active === i}
            tabIndex={active === i ? 0 : -1}
            onClick={() => setActive(i)}
            onKeyDown={(e) => {
              if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key))
                return;
              e.preventDefault();
              const target = e.key === "Home" ? 0 : e.key === "End" ? 1 : 1 - i;
              setActive(target);
              tabs.current[target]?.focus();
            }}
          >
            {label}
          </button>
        ))}
      </div>
      {segments.map(([segment, label], i) => (
        <section
          key={segment}
          role="tabpanel"
          id={"plans-" + segment}
          aria-labelledby={"tab-" + segment}
          hidden={active !== i}
          tabIndex={0}
        >
          {active === i &&
            (error ? (
              <div role="alert">
                Pricing could not be loaded.{" "}
                <button
                  onClick={() => {
                    setError(false);
                    setRetry((n) => n + 1);
                  }}
                >
                  Retry
                </button>
              </div>
            ) : !visible ? (
              <p role="status">Loading published plans…</p>
            ) : !visible.length ? (
              <p role="status">No Meter plans are published for {label}.</p>
            ) : (
              <div className={styles.cards}>
                {visible.map((p) => (
                  <article key={p.slug}>
                    <h2>{p.label}</h2>
                    <strong>
                      {new Intl.NumberFormat(undefined, {
                        style: "currency",
                        currency: p.currency,
                        currencyDisplay: "code",
                      }).format(Number(p.price))}
                    </strong>{" "}
                    {cadence[p.cadence]}
                    <p>
                      {p.credits.toLocaleString()} monitoring credits · version{" "}
                      {p.version}
                    </p>
                    <p>
                      Example coverage with an equal engine mix: {p.cycles}{" "}
                      four-engine cycles, {p.responses} responses.
                    </p>
                    <dl>
                      {Object.entries({
                        "Crawl pages": p.pages,
                        "Studio documents": p.documents,
                        "Grader scans": p.scans,
                        "Explicit reviews": p.reviews,
                        Brands: p.brands,
                        Seats: p.seats,
                      }).map(([k, v]) => (
                        <div key={k}>
                          <dt>{k}</dt>
                          <dd>{v}</dd>
                        </div>
                      ))}
                    </dl>
                    <ul>
                      {p.features.map((f) => (
                        <li key={f.key}>
                          {f.key.replace(/([A-Z])/g, " $1")} ·{" "}
                          {f.access === "off"
                            ? "Excluded"
                            : f.access === "included"
                              ? "Included"
                              : "Planned"}{" "}
                          · {f.readiness}
                        </li>
                      ))}
                    </ul>
                  </article>
                ))}
              </div>
            ))}
        </section>
      ))}
    </main>
  );
}
