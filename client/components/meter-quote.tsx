"use client";
import { useEffect, useState } from "react";
import { api } from "../lib/api";
import styles from "./customer-meter.module.css";
export type Selection = {
  engines: string[];
  markets: { country: string; language: string }[];
  samples: number;
  prompts: number;
  features: Partial<
    Record<"pages" | "documents" | "scans" | "reviews", number>
  >;
};
type Quote = {
  rows: {
    engine: string;
    model: string | null;
    configured: boolean;
    country: string;
    language: string;
    prompts: number;
    samples: number;
    credits: number;
  }[];
  credits: number;
  features: Selection["features"];
  expiresAt: string;
};
const labels = {
  pages: "crawl pages (maximum)",
  documents: "Studio documents",
  scans: "grader scans",
  reviews: "explicit reviews",
};
export function FeatureQuote({
  features,
}: {
  features: Selection["features"];
}) {
  return (
    <MeterQuote
      selection={{
        engines: [],
        prompts: 0,
        samples: 1,
        markets: [{ country: "US", language: "en" }],
        features,
      }}
    />
  );
}
export function MeterQuote({
  selection,
  available,
  publicGrader = false,
  cycles,
}: {
  selection: Selection | null;
  available?: number | null;
  publicGrader?: boolean;
  cycles?: number;
}) {
  const key = selection ? JSON.stringify(selection) : "";
  const [answer, setAnswer] = useState<{
    key: string;
    quote?: Quote;
    error?: string;
  } | null>(null);
  const [revision, refresh] = useState(0);
  useEffect(() => {
    if (!key) return;
    const controller = new AbortController();
    let expiry: ReturnType<typeof setTimeout>;
    const timer = setTimeout(() => {
      api
        .request<Quote>(
          publicGrader
            ? "/v1/billing/meter/grader-estimate"
            : "/v1/billing/meter/quote",
          publicGrader
            ? { auth: false, signal: controller.signal }
            : {
                method: "POST",
                body: JSON.parse(key),
                signal: controller.signal,
              },
        )
        .then((quote) => {
          if (controller.signal.aborted) return;
          if (
            !Array.isArray(quote?.rows) ||
            !quote.features ||
            !Number.isFinite(Date.parse(quote.expiresAt))
          )
            throw new Error("Invalid estimate");
          setAnswer({ key, quote });
          expiry = setTimeout(
            () => {
              setAnswer(null);
              refresh((v) => v + 1);
            },
            Math.max(1000, Date.parse(quote.expiresAt) - Date.now()),
          );
        })
        .catch(() => {
          if (!controller.signal.aborted)
            setAnswer({ key, error: "The estimate is unavailable." });
        });
    }, 250);
    return () => {
      clearTimeout(timer);
      clearTimeout(expiry);
      controller.abort();
    };
  }, [key, revision, publicGrader]);
  if (!key) return null;
  const current = answer?.key === key ? answer : null;
  return (
    <section aria-label="Pre-run quote" className={styles.quote}>
      <strong>Pre-run estimate</strong>
      <div aria-live="polite">
        {current?.error ? (
          <p>
            {current.error}{" "}
            <button type="button" onClick={() => refresh((n) => n + 1)}>
              Retry estimate
            </button>
          </p>
        ) : !current?.quote ? (
          <p>Calculating estimate…</p>
        ) : (
          <>
            {!!current.quote.rows.length && (
              <>
                <p>
                  {current.quote.credits} monitoring credits per collection
                  {available != null && " · " + available + " available"}.
                </p>
                <ul>
                  {current.quote.rows.map((r) => (
                    <li key={[r.engine, r.country, r.language].join("-")}>
                      {r.engine} · {r.country}/{r.language} · {r.prompts}{" "}
                      prompts × {r.samples} samples = {r.credits} credits
                      {r.model && " · configured model " + r.model}
                      {!r.configured && " · unavailable"}
                    </li>
                  ))}
                </ul>
              </>
            )}
            {!!cycles && current.quote.rows.length > 0 && (
              <p>
                {current.quote.credits * cycles} credits for {cycles} scheduled
                collections in a 30-day example.
              </p>
            )}
            {available != null && current.quote.credits > available && (
              <p>Insufficient monitoring credits for this selection.</p>
            )}
            {Object.entries(current.quote.features)
              .filter(([, n]) => n > 0)
              .map(([k, n]) => (
                <p key={k}>
                  {n} {labels[k as keyof typeof labels]} · final feature usage
                  and charge are unconfirmed.
                </p>
              ))}
            <small>
              Estimate valid until{" "}
              {new Date(current.quote.expiresAt).toLocaleTimeString()}.
              Availability is checked again at submission.
            </small>
          </>
        )}
      </div>
    </section>
  );
}
