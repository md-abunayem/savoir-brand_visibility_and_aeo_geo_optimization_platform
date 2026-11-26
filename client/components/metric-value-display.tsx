import type { ReactNode } from "react";

type MetricLabel = "observed" | "modeled" | "estimated";

export interface MetricValueDisplayData {
  value: number | null;
  n: number;
  label: MetricLabel;
  low_confidence: boolean;
}

const LABELS: Record<MetricLabel, string> = {
  observed: "Observed",
  modeled: "Modeled",
  estimated: "Estimated",
};

export function MetricValueDisplay({
  metric,
  children,
}: {
  metric: MetricValueDisplayData;
  children: ReactNode;
}) {
  return (
    <span className="metric-value-display">
      {children}
      <span className={`metric-label-chip metric-label-${metric.label}`}>
        {LABELS[metric.label]}
      </span>
      <span className="metric-sample-size">n = {metric.n}</span>
      {metric.low_confidence && (
        <span className="metric-low-confidence">Low confidence</span>
      )}
    </span>
  );
}
