import { calculateWilsonInterval } from "./statistics.js";

export type MetricLabel = "observed" | "modeled" | "estimated";

export interface MetricValue {
  value: number | null;
  n: number;
  ci_low: number | null;
  ci_high: number | null;
  label: MetricLabel;
  low_confidence: boolean;
}

export type HeadToHeadOutcome = "win" | "loss" | "tie" | "neither";

export interface PromptVisibility {
  promptId: string;
  brandVisibility: number;
  competitorVisibility: number;
  n: number;
}

export interface PromptHeadToHead extends PromptVisibility {
  outcome: HeadToHeadOutcome;
}

export interface HeadToHeadRecord {
  prompts: PromptHeadToHead[];
  wins: number;
  losses: number;
  ties: number;
  neither: number;
  qualifyingPrompts: number;
  winRate: MetricValue;
}

export function metricValue(
  value: number | null,
  n: number,
  label: MetricLabel,
  options: {
    successes?: number;
    trials?: number;
    minimumSample?: number;
  } = {},
): MetricValue {
  const minimumSample = options.minimumSample ?? 3;
  const displayable = n >= minimumSample && value !== null && Number.isFinite(value);
  const interval =
    displayable &&
    options.successes !== undefined &&
    options.trials !== undefined &&
    options.trials > 0
      ? calculateWilsonInterval(options.successes, options.trials)
      : null;

  return {
    value: displayable ? value : null,
    n,
    ci_low: interval?.low ?? null,
    ci_high: interval?.high ?? null,
    label,
    low_confidence: n < 5,
  };
}

export function calculateShareOfVoice(
  visibilityByEntity: ReadonlyMap<string, number>,
  entityId: string,
  n: number,
): MetricValue {
  const totalVisibility = Array.from(visibilityByEntity.values()).reduce(
    (total, visibility) => total + visibility,
    0,
  );
  const visibility = visibilityByEntity.get(entityId) ?? 0;
  return metricValue(totalVisibility > 0 ? visibility / totalVisibility : 0, n, "modeled");
}

export function calculateFairShare(competitorCount: number, n: number): MetricValue {
  return metricValue(1 / (competitorCount + 1), n, "modeled");
}

export function calculateHeadToHead(
  promptVisibility: readonly PromptVisibility[],
  tieBand = 0.1,
): HeadToHeadRecord {
  if (!Number.isFinite(tieBand) || tieBand < 0 || tieBand > 1) {
    throw new RangeError("Head-to-head tie band must be between 0 and 1");
  }

  let wins = 0;
  let losses = 0;
  let ties = 0;
  let neither = 0;
  const prompts = promptVisibility.map((prompt): PromptHeadToHead => {
    let outcome: HeadToHeadOutcome;
    if (prompt.brandVisibility === 0 && prompt.competitorVisibility === 0) {
      outcome = "neither";
      neither++;
    } else if (Math.abs(prompt.brandVisibility - prompt.competitorVisibility) <= tieBand) {
      outcome = "tie";
      ties++;
    } else if (prompt.brandVisibility > prompt.competitorVisibility) {
      outcome = "win";
      wins++;
    } else {
      outcome = "loss";
      losses++;
    }
    return { ...prompt, outcome };
  });

  const qualifyingPrompts = wins + losses + ties;
  const winRate = qualifyingPrompts >= 5 ? wins / qualifyingPrompts : null;

  return {
    prompts,
    wins,
    losses,
    ties,
    neither,
    qualifyingPrompts,
    winRate: metricValue(winRate, qualifyingPrompts, "observed", {
      successes: wins,
      trials: qualifyingPrompts,
      minimumSample: 5,
    }),
  };
}

export function brandedPromptPattern(terms: readonly string[]): RegExp | null {
  const normalized = Array.from(new Set(terms.map((term) => term.trim()).filter(Boolean)));
  if (normalized.length === 0) return null;
  const alternatives = normalized.map((term) => term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  return new RegExp(`(^|[^\\p{L}\\p{N}])(?:${alternatives.join("|")})(?=$|[^\\p{L}\\p{N}])`, "iu");
}

export function isBrandedPrompt(prompt: string, terms: readonly string[]): boolean {
  return brandedPromptPattern(terms)?.test(prompt) ?? false;
}
