"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import {
  Check,
  ChevronDown,
  Download,
  ExternalLink,
  Info,
  LoaderCircle,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  X,
} from "lucide-react";
import { api } from "../lib/api";
import type {
  AnswerItem,
  DataSufficiencyResponse,
  MentionItem,
  Project,
} from "../lib/types";

type AnswerGroup = {
  promptId: string | null;
  promptText: string;
  answers: AnswerItem[];
};

type AnswerListResponse = {
  answers?: AnswerItem[];
  groups?: AnswerGroup[];
  total: number;
  limit: number;
  offset: number;
};

type AnswerFilters = {
  promptId: string;
  search: string;
  engine: string;
  brandMentioned: string;
  competitorMentioned: string;
  sentiment: string;
  citationDomain: string;
  geo: string;
  language: string;
  dateRange: "7d" | "30d" | "all";
  feature: string;
};

type SavedView = {
  name: string;
  filters: AnswerFilters;
  grouped: boolean;
};

type CompareResponse = {
  type: "timeline_diff" | "cross_engine_compare";
  answer1?: AnswerItem;
  answer2?: AnswerItem;
  engines?: AnswerItem[];
  diff?: {
    sharedEntities: string[];
    addedInAnswer2: string[];
    removedInAnswer2: string[];
    lengthChange: number;
    brandMentionedBefore: boolean;
    brandMentionedAfter: boolean;
  };
};

const ENGINE_NAMES: Record<string, string> = {
  openai: "ChatGPT",
  gemini: "Gemini",
  google_ai_overviews: "Google AI Overviews",
  google_ai_mode: "Google AI Mode",
  openrouter: "OpenRouter",
  perplexity: "Perplexity",
};

const FEATURE_OPTIONS = [
  { id: "web_search", label: "Web search" },
  { id: "shopping", label: "Shopping" },
  { id: "product_comparison", label: "Product comparison" },
  { id: "ad", label: "Ad" },
  { id: "map", label: "Map" },
] as const;

const DETAIL_TABS = [
  { id: "answer", label: "Answer" },
  { id: "mentions", label: "Mentions and claims" },
  { id: "citations", label: "Citations" },
  { id: "fanout", label: "Fan-out" },
  { id: "history", label: "Compare and history" },
] as const;

const EMPTY_FILTERS: AnswerFilters = {
  promptId: "",
  search: "",
  engine: "",
  brandMentioned: "",
  competitorMentioned: "",
  sentiment: "",
  citationDomain: "",
  geo: "",
  language: "",
  dateRange: "7d",
  feature: "",
};

function engineName(engine: string) {
  return ENGINE_NAMES[engine] ?? engine.replace(/[_-]+/g, " ");
}

function friendlyFeature(feature: string) {
  return FEATURE_OPTIONS.find((option) => option.id === feature)?.label ?? feature;
}

function formatSentiment(sentiment: number | null | undefined) {
  if (sentiment === 1) return "Positive";
  if (sentiment === -1) return "Negative";
  if (sentiment === 0) return "Neutral";
  return "Not analyzed";
}

function formatSource(sourceType: string) {
  if (sourceType === "official_api") return "Official API";
  if (sourceType === "licensed_serp") return "SERP AI surface";
  return sourceType.replace(/[_-]+/g, " ");
}

function formatDate(value: string) {
  return new Date(value).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  });
}

function getFeatures(features: AnswerItem["features"]): string[] {
  if (Array.isArray(features)) return features.filter(Boolean);
  if (features && typeof features === "object") {
    return Object.entries(features)
      .filter(([, enabled]) => enabled)
      .map(([feature]) => feature);
  }
  return [];
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function renderInlineMarkdown(text: string, keyPrefix: string) {
  const expression =
    /(\*\*[^*]+\*\*|\*[^*]+\*|\[[^\]]+\]\(https?:\/\/[^)\s]+\))/g;
  const nodes: ReactNode[] = [];
  let cursor = 0;
  let match: RegExpExecArray | null;
  let part = 0;

  while ((match = expression.exec(text)) !== null) {
    if (match.index > cursor) {
      nodes.push(text.slice(cursor, match.index));
    }

    const token = match[0];
    if (token.startsWith("**")) {
      nodes.push(
        <strong key={`${keyPrefix}-${part++}`}>{token.slice(2, -2)}</strong>,
      );
    } else if (token.startsWith("*")) {
      nodes.push(
        <em key={`${keyPrefix}-${part++}`}>{token.slice(1, -1)}</em>,
      );
    } else {
      const linkMatch = /^\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)$/.exec(token);
      if (linkMatch) {
        nodes.push(
          <a
            key={`${keyPrefix}-${part++}`}
            href={linkMatch[2]}
            target="_blank"
            rel="noreferrer"
          >
            {linkMatch[1]}
          </a>,
        );
      }
    }
    cursor = match.index + token.length;
  }

  if (cursor < text.length) nodes.push(text.slice(cursor));
  return nodes;
}

function renderAnswerText(answer: AnswerItem) {
  const mentions = (answer.mentions ?? [])
    .filter((mention) => mention.matchedText.trim())
    .sort((left, right) => right.matchedText.length - left.matchedText.length);
  const expression =
    mentions.length > 0
      ? new RegExp(
          `(${mentions.map((mention) => escapeRegExp(mention.matchedText)).join("|")})`,
          "gi",
        )
      : null;
  const chunks = expression ? answer.text.split(expression) : [answer.text];
  const parts: ReactNode[] = [];

  chunks.forEach((chunk, index) => {
    const mention = mentions.find(
      (item) => item.matchedText.toLowerCase() === chunk.toLowerCase(),
    );
    const inline = renderInlineMarkdown(chunk, `answer-${index}`);
    if (mention) {
      const entityType = mention.entityType === "brand" ? "Brand" : "Competitor";
      parts.push(
        <mark
          key={`mention-${index}`}
          className="answer-mention-highlight"
          aria-label={`${entityType} mention: ${mention.matchedText}`}
          title={`${entityType} mention`}
        >
          {inline}
        </mark>,
      );
    } else {
      parts.push(...inline);
    }
  });

  return parts;
}

function makeAnswerParams(filters: AnswerFilters, grouped: boolean, offset: number) {
  const params = new URLSearchParams({ limit: "100", format: "json" });
  if (offset > 0) params.set("offset", String(offset));
  if (filters.promptId) params.set("promptId", filters.promptId);
  if (filters.search.trim()) params.set("search", filters.search.trim());
  if (filters.engine) params.set("engine", filters.engine);
  if (filters.feature) params.set("feature", filters.feature);
  if (filters.brandMentioned) {
    params.set("brandMentioned", filters.brandMentioned);
  }
  if (filters.competitorMentioned) {
    params.set("competitorMentioned", filters.competitorMentioned);
  }
  if (filters.sentiment) params.set("sentiment", filters.sentiment);
  if (filters.citationDomain.trim()) {
    params.set("citationDomain", filters.citationDomain.trim());
  }
  if (filters.geo.trim()) params.set("geo", filters.geo.trim().toUpperCase());
  if (filters.language.trim()) {
    params.set("language", filters.language.trim().toLowerCase());
  }
  if (filters.dateRange !== "all") {
    const days = filters.dateRange === "7d" ? 7 : 30;
    params.set("dateFrom", new Date(Date.now() - days * 86400000).toISOString());
  }
  if (grouped) params.set("groupBy", "prompt");
  return params;
}

function getGroupKey(group: AnswerGroup, index: number) {
  return group.promptId ?? `unassigned-${index}`;
}

function mergeAnswerGroups(
  current: AnswerGroup[],
  incoming: AnswerGroup[],
): AnswerGroup[] {
  const merged = [...current];
  for (const group of incoming) {
    const existingIndex = group.promptId
      ? merged.findIndex((item) => item.promptId === group.promptId)
      : -1;
    if (existingIndex < 0) {
      merged.push(group);
    } else {
      merged[existingIndex] = {
        ...merged[existingIndex],
        answers: [...merged[existingIndex].answers, ...group.answers],
      };
    }
  }
  return merged;
}

export function AnswerExplorer({ project }: { project: Project }) {
  const searchParams = useSearchParams();
  const basePath = `/v1/tenants/${encodeURIComponent(project.tenantId)}/projects/${encodeURIComponent(project.id)}/answers`;
  const [filters, setFilters] = useState<AnswerFilters>(() => ({
    ...EMPTY_FILTERS,
    promptId: searchParams.get("promptId") ?? "",
    engine: searchParams.get("engine") ?? "",
    brandMentioned: searchParams.get("brandMentioned") ?? "",
    search: searchParams.get("search") ?? "",
  }));
  const [searchText, setSearchText] = useState(searchParams.get("search") ?? "");
  const [grouped, setGrouped] = useState(true);
  const [answers, setAnswers] = useState<AnswerItem[]>([]);
  const [groups, setGroups] = useState<AnswerGroup[]>([]);
  const [total, setTotal] = useState(0);
  const [offset, setOffset] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mobileDetailOpen, setMobileDetailOpen] = useState(false);
  const [detailResult, setDetailResult] = useState<{
    id: string;
    answer: AnswerItem;
  } | null>(null);
  const [detailError, setDetailError] = useState<{
    id: string;
    message: string;
  } | null>(null);
  const [loadedListKey, setLoadedListKey] = useState<string | null>(null);
  const [listError, setListError] = useState<{
    key: string;
    message: string;
  } | null>(null);
  const [sufficiencyResult, setSufficiencyResult] = useState<{
    key: string;
    data: DataSufficiencyResponse;
  } | null>(null);
  const [sufficiencyFailure, setSufficiencyFailure] = useState<{
    key: string;
    message: string;
  } | null>(null);
  const [activeTab, setActiveTab] =
    useState<(typeof DETAIL_TABS)[number]["id"]>("answer");
  const [compareState, setCompareState] = useState<{
    key: string;
    result: CompareResponse;
  } | null>(null);
  const [compareFailure, setCompareFailure] = useState<{
    key: string;
    message: string;
  } | null>(null);
  const [loadedCompareKey, setLoadedCompareKey] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [savedViews, setSavedViews] = useState<SavedView[]>([]);
  const [savedViewSelection, setSavedViewSelection] = useState("");
  const [showSaveView, setShowSaveView] = useState(false);
  const [newViewName, setNewViewName] = useState("");
  const [flagOpen, setFlagOpen] = useState(false);
  const [flagReason, setFlagReason] = useState("");
  const [flagNote, setFlagNote] = useState("");
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const queryParams = useMemo(
    () => makeAnswerParams(filters, grouped, offset),
    [filters, grouped, offset],
  );
  const listRequestKey = `${basePath}?${queryParams.toString()}#${refreshKey}`;
  const loading = loadedListKey !== listRequestKey;
  const error = listError?.key === listRequestKey ? listError.message : null;
  const selectedAnswer =
    detailResult?.id === selectedId ? detailResult.answer : null;
  const detailLoading =
    selectedId !== null &&
    selectedAnswer === null &&
    detailError?.id !== selectedId;
  const sufficiency =
    sufficiencyResult?.key === basePath ? sufficiencyResult.data : null;
  const sufficiencyError =
    sufficiencyFailure?.key === basePath ? sufficiencyFailure.message : null;
  const previousAnswer = selectedAnswer
    ? answers.find(
        (answer) =>
          answer.id !== selectedAnswer.id &&
          answer.engine === selectedAnswer.engine &&
          answer.promptText === selectedAnswer.promptText,
      )
    : undefined;
  const compareParams =
    activeTab === "history" && selectedAnswer
      ? selectedAnswer.promptId
        ? `promptId=${encodeURIComponent(selectedAnswer.promptId)}`
        : previousAnswer
          ? `answerId1=${encodeURIComponent(previousAnswer.id)}&answerId2=${encodeURIComponent(selectedAnswer.id)}`
          : null
      : null;
  const compareRequestKey = compareParams
    ? `${basePath}/compare?${compareParams}`
    : null;
  const compareResult =
    compareState?.key === compareRequestKey ? compareState.result : null;
  const compareError =
    compareFailure?.key === compareRequestKey ? compareFailure.message : null;
  const compareLoading =
    compareRequestKey !== null && loadedCompareKey !== compareRequestKey;

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setFilters((current) =>
        current.search === searchText
          ? current
          : { ...current, search: searchText },
      );
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchText]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const rawViews = window.localStorage.getItem(
          `savoir-answer-views-${project.id}`,
        );
        if (rawViews) {
          const parsed: unknown = JSON.parse(rawViews);
          if (Array.isArray(parsed)) setSavedViews(parsed as SavedView[]);
        }
      } catch (err) {
        console.error("Could not load saved answer views.", err);
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [project.id]);

  useEffect(() => {
    let ignore = false;
    void api
      .request<AnswerListResponse>(`${basePath}?${queryParams.toString()}`)
      .then((result) => {
        if (ignore) return;
        const items =
          result.answers ?? result.groups?.flatMap((group) => group.answers) ?? [];
        setAnswers((current) =>
          offset === 0
            ? items
            : [
                ...current,
                ...items.filter(
                  (item) => !current.some((existing) => existing.id === item.id),
                ),
              ],
        );
        setGroups((current) =>
          offset === 0
            ? (result.groups ?? [])
            : mergeAnswerGroups(current, result.groups ?? []),
        );
        setTotal(result.total);
        if (offset === 0) {
          setSelectedId((current) =>
            current && items.some((item) => item.id === current)
              ? current
              : (items[0]?.id ?? null),
          );
        } else {
          setSelectedId((current) => current ?? items[0]?.id ?? null);
        }
        setListError(null);
        setLoadedListKey(listRequestKey);
      })
      .catch((err: unknown) => {
        if (!ignore) {
          if (offset === 0) {
            setAnswers([]);
            setGroups([]);
            setTotal(0);
          }
          setListError({
            key: listRequestKey,
            message:
              err instanceof Error
                ? err.message
                : "Could not load captured answers.",
          });
          setLoadedListKey(listRequestKey);
        }
      })

    return () => {
      ignore = true;
    };
  }, [basePath, listRequestKey, offset, queryParams]);

  useEffect(() => {
    if (total !== 0 || loading || error) return;
    let ignore = false;
    void api
      .request<DataSufficiencyResponse>(`${basePath}/data-sufficiency?module=answers`)
      .then((result) => {
        if (!ignore) setSufficiencyResult({ key: basePath, data: result });
      })
      .catch((err: unknown) => {
        if (!ignore) {
          setSufficiencyFailure({
            key: basePath,
            message:
              err instanceof Error
                ? err.message
                : "Could not check answer collection progress.",
          });
        }
      });
    return () => {
      ignore = true;
    };
  }, [basePath, error, loading, total]);

  useEffect(() => {
    if (!selectedId) return;

    let ignore = false;
    void api
      .request<AnswerItem>(`${basePath}/${encodeURIComponent(selectedId)}`)
      .then((result) => {
        if (!ignore) setDetailResult({ id: selectedId, answer: result });
      })
      .catch((err: unknown) => {
        if (!ignore) {
          setDetailError({
            id: selectedId,
            message:
              err instanceof Error ? err.message : "Could not load answer details.",
          });
        }
      })

    return () => {
      ignore = true;
    };
  }, [basePath, selectedId, refreshKey]);

  useEffect(() => {
    if (!compareRequestKey) return;
    let ignore = false;
    void api
      .request<CompareResponse>(compareRequestKey)
      .then((result) => {
        if (!ignore) setCompareState({ key: compareRequestKey, result });
      })
      .catch((err: unknown) => {
        if (!ignore) {
          setCompareFailure({
            key: compareRequestKey,
            message:
              err instanceof Error ? err.message : "Could not load answer history.",
          });
        }
      })
      .finally(() => {
        if (!ignore) setLoadedCompareKey(compareRequestKey);
      });

    return () => {
      ignore = true;
    };
  }, [compareRequestKey]);

  const updateFilters = useCallback((update: Partial<AnswerFilters>) => {
    setOffset(0);
    setFilters((current) => ({ ...current, ...update }));
  }, []);

  const visibleAnswers = answers;
  const visibleGroups = groups;

  const filterActiveCount = [
    filters.promptId,
    filters.search,
    filters.engine,
    filters.brandMentioned,
    filters.competitorMentioned,
    filters.sentiment,
    filters.citationDomain,
    filters.geo,
    filters.language,
    filters.dateRange !== "7d",
    filters.feature,
  ].filter(Boolean).length;

  function getAnswerUrl(format: "csv" | "json") {
    const params = new URLSearchParams(queryParams);
    if (format === "csv") params.set("format", "csv");
    params.delete("groupBy");
    return `${basePath}?${params.toString()}`;
  }

  function exportJson() {
    const blob = new Blob([JSON.stringify(answers, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `savoir-answers-${project.id}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  function saveCurrentView() {
    const name = newViewName.trim();
    if (!name) return;
    const nextViews = [...savedViews, { name, filters: { ...filters }, grouped }];
    try {
      window.localStorage.setItem(
        `savoir-answer-views-${project.id}`,
        JSON.stringify(nextViews),
      );
      setSavedViews(nextViews);
      setSavedViewSelection(name);
      setNewViewName("");
      setShowSaveView(false);
      setNotice(`Saved view “${name}”.`);
      setActionError(null);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Could not save this view.",
      );
    }
  }

  function loadSavedView(name: string) {
    setSavedViewSelection(name);
    const view = savedViews.find((item) => item.name === name);
    if (!view) return;
    setFilters(view.filters);
    setSearchText(view.filters.search);
    setGrouped(view.grouped);
    setOffset(0);
  }

  async function reviewMention(
    mention: MentionItem,
    reviewStatus: "verified" | "false_positive",
  ) {
    if (!selectedAnswer) return;
    setActionError(null);
    try {
      await api.request(
        `${basePath}/${encodeURIComponent(selectedAnswer.id)}/mentions/${encodeURIComponent(mention.id)}`,
        { method: "PATCH", body: { reviewStatus } },
      );
      setNotice(
        reviewStatus === "verified"
          ? "Mention marked as verified."
          : "Mention marked as a false positive.",
      );
      setRefreshKey((current) => current + 1);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Could not update the mention review.",
      );
    }
  }

  async function flagAnswer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedAnswer || !flagReason) return;
    setActionError(null);
    try {
      await api.request(
        `${basePath}/${encodeURIComponent(selectedAnswer.id)}/flag`,
        {
          method: "POST",
          body: { reason: flagReason, note: flagNote },
        },
      );
      setFlagOpen(false);
      setFlagReason("");
      setFlagNote("");
      setNotice("Answer flagged for review.");
      setRefreshKey((current) => current + 1);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Could not flag this answer.");
    }
  }

  function renderAnswerCard(answer: AnswerItem) {
    const selected = answer.id === selectedId;
    const features = getFeatures(answer.features);
    return (
      <button
        key={answer.id}
        type="button"
        className={`answer-result-card${selected ? " is-selected" : ""}`}
        aria-label={`Open ${engineName(answer.engine)} answer for ${answer.promptText || "prompt"}`}
        aria-pressed={selected}
        onClick={() => {
          setSelectedId(answer.id);
          setMobileDetailOpen(true);
        }}
      >
        <span className="answer-card-topline">
          <span className="answer-card-meta">
            <span className="answer-engine-chip">{engineName(answer.engine)}</span>
            <span className="answer-source-chip">{formatSource(answer.sourceType)}</span>
            <span className="answer-date">
              {formatDate(answer.createdAt)} · {answer.geo} / {answer.language}
            </span>
          </span>
          <span className="answer-observation">
            {(answer.label ?? "observed").replace(/^./, (letter) => letter.toUpperCase())}
            {" · n="}{answer.n ?? 1}
          </span>
        </span>
        <span className="answer-card-prompt">{answer.promptText || "Prompt text unavailable"}</span>
        <span className="answer-card-excerpt">{renderAnswerText(answer)}</span>
        <span className="answer-card-tags">
          <span className={answer.brandMentioned ? "answer-status-chip is-branded" : "answer-status-chip"}>
            {answer.brandMentioned ? <><Check size={12} aria-hidden="true" /> Branded</> : "No brand mention"}
          </span>
          <span className={`answer-status-chip sentiment-${answer.brandSentiment ?? "unknown"}`}>
            {formatSentiment(answer.brandSentiment)}
          </span>
          <span className="answer-status-chip">
            {answer.citationsCount} {answer.citationsCount === 1 ? "citation" : "citations"}
          </span>
          {features.map((feature) => (
            <span className="answer-feature-chip" key={`${answer.id}-${feature}`}>
              {friendlyFeature(feature)}
            </span>
          ))}
        </span>
      </button>
    );
  }

  return (
    <section className="answer-explorer" aria-labelledby="answer-explorer-title">
      <header className="answer-explorer-heading">
        <div>
          <p className="eyebrow">ANSWER INTELLIGENCE &amp; CITATIONS</p>
          <h1 id="answer-explorer-title">Explore what AI engines tell the world.</h1>
          <p className="subtitle">
            Read captured answers, see how your brand is described, and trace claims to their sources.
          </p>
        </div>
        <div className="answer-explorer-actions">
          <button
            className="button"
            type="button"
            onClick={() => setRefreshKey((current) => current + 1)}
            disabled={loading || detailLoading}
          >
            <RefreshCw size={15} className={loading ? "spin" : ""} aria-hidden="true" />
            Refresh
          </button>
          <Link className="button primary" href={`/prompts?project=${encodeURIComponent(project.id)}`}>
            <Plus size={16} aria-hidden="true" />
            Add prompt
          </Link>
        </div>
      </header>

      {error && (
        <div className="error-banner" role="alert">
          <span>{error}</span>
          <button className="text-button" type="button" onClick={() => setRefreshKey((current) => current + 1)}>
            Try again
          </button>
        </div>
      )}
      {actionError && <p className="answer-action-error" role="alert">{actionError}</p>}
      {notice && (
        <p className="notice" role="status">
          <Check size={16} aria-hidden="true" />
          {notice}
        </p>
      )}

      <section className="answer-filter-panel" aria-label="Answer filters">
        <div className="answer-filter-row">
          <label className="answer-search-field">
            <Search size={15} aria-hidden="true" />
            <input
              aria-label="Search answers and claims"
              placeholder="Search answers and claims"
              value={searchText}
              onChange={(event) => {
                setOffset(0);
                setSearchText(event.target.value);
              }}
            />
          </label>
          <label>
            <span className="visually-hidden">Brand mention</span>
            <select
              aria-label="Brand mention filter"
              value={filters.brandMentioned}
              onChange={(event) => updateFilters({ brandMentioned: event.target.value })}
            >
              <option value="">Brand: all</option>
              <option value="true">Brand mentioned</option>
              <option value="false">No brand mention</option>
            </select>
          </label>
          <label>
            <span className="visually-hidden">Engine</span>
            <select
              aria-label="Filter by engine"
              value={filters.engine}
              onChange={(event) => updateFilters({ engine: event.target.value })}
            >
              <option value="">All engines</option>
              {Object.entries(ENGINE_NAMES).map(([id, name]) => (
                <option key={id} value={id}>{name}</option>
              ))}
            </select>
          </label>
          <label>
            <span className="visually-hidden">Sentiment</span>
            <select
              aria-label="Filter by sentiment"
              value={filters.sentiment}
              onChange={(event) => updateFilters({ sentiment: event.target.value })}
            >
              <option value="">Sentiment: all</option>
              <option value="1">Positive</option>
              <option value="0">Neutral</option>
              <option value="-1">Negative</option>
            </select>
          </label>
          <label>
            <span className="visually-hidden">Date range</span>
            <select
              aria-label="Filter by date range"
              value={filters.dateRange}
              onChange={(event) =>
                updateFilters({ dateRange: event.target.value as AnswerFilters["dateRange"] })
              }
            >
              <option value="7d">Last 7 days</option>
              <option value="30d">Last 30 days</option>
              <option value="all">All time</option>
            </select>
          </label>
        </div>

        <div className="answer-filter-row answer-filter-row-secondary">
          <label>
            <span className="visually-hidden">Cited domain</span>
            <input
              aria-label="Filter by cited domain"
              placeholder="Cited domain"
              value={filters.citationDomain}
              onChange={(event) => updateFilters({ citationDomain: event.target.value })}
            />
          </label>
          <label>
            <span className="visually-hidden">Competitor mention</span>
            <select
              aria-label="Filter by competitor mention"
              value={filters.competitorMentioned}
              onChange={(event) =>
                updateFilters({ competitorMentioned: event.target.value })
              }
            >
              <option value="">Competitor mentioned: all</option>
              <option value="true">Competitor mentioned</option>
              <option value="false">No competitor mention</option>
            </select>
          </label>
          <label>
            <span className="visually-hidden">Country or region</span>
            <input
              aria-label="Filter by country or region"
              placeholder="Country (e.g. US)"
              value={filters.geo}
              onChange={(event) => updateFilters({ geo: event.target.value })}
            />
          </label>
          <label>
            <span className="visually-hidden">Language</span>
            <input
              aria-label="Filter by language"
              placeholder="Language (e.g. en)"
              value={filters.language}
              onChange={(event) => updateFilters({ language: event.target.value })}
            />
          </label>
          <div className="answer-saved-views">
            <label>
              <span className="visually-hidden">Saved views</span>
              <select
                aria-label="Saved views"
                value={savedViewSelection}
                onChange={(event) => loadSavedView(event.target.value)}
              >
                <option value="">Saved views</option>
                {savedViews.map((view) => <option key={view.name} value={view.name}>{view.name}</option>)}
              </select>
            </label>
            <button type="button" className="button" onClick={() => setShowSaveView((open) => !open)}>
              Save view
            </button>
          </div>
          <div className="answer-export-actions">
            <a className="button" href={getAnswerUrl("csv")} aria-label="Export answers as CSV">
              <Download size={14} aria-hidden="true" />
              Export CSV
            </a>
            <button className="button" type="button" onClick={exportJson} aria-label="Export loaded answers as JSON">
              <Download size={14} aria-hidden="true" />
              JSON
            </button>
          </div>
        </div>

        {showSaveView && (
          <form
            className="answer-save-view-form"
            onSubmit={(event) => {
              event.preventDefault();
              saveCurrentView();
            }}
          >
            <label>
              <span>View name</span>
              <input
                aria-label="New saved view name"
                value={newViewName}
                onChange={(event) => setNewViewName(event.target.value)}
                maxLength={60}
                required
              />
            </label>
            <button className="button primary" type="submit">Save filters</button>
          </form>
        )}

        <div className="answer-feature-filters" aria-label="Filter by answer feature">
          {FEATURE_OPTIONS.map((feature) => (
            <button
              key={feature.id}
              type="button"
              className={filters.feature === feature.id ? "answer-filter-chip is-active" : "answer-filter-chip"}
              aria-pressed={filters.feature === feature.id}
              onClick={() =>
                updateFilters({ feature: filters.feature === feature.id ? "" : feature.id })
              }
            >
              {feature.label}
            </button>
          ))}
          {filterActiveCount > 0 && (
            <button
              type="button"
              className="answer-clear-filters"
              onClick={() => {
                setFilters(EMPTY_FILTERS);
                setSearchText("");
                setOffset(0);
                setSavedViewSelection("");
              }}
            >
              Clear {filterActiveCount} filters
            </button>
          )}
        </div>
      </section>

      <div className="answer-explorer-toolbar">
        <div>
          <strong>{loading ? "Loading answers…" : `${total.toLocaleString()} captured answers`}</strong>
          {filters.feature && (
            <span className="answer-filter-context">Filtered by {friendlyFeature(filters.feature)}</span>
          )}
        </div>
        <div className="answer-toolbar-actions">
          <button
            type="button"
            className={grouped ? "button is-selected" : "button"}
            aria-pressed={grouped}
            onClick={() => {
              setOffset(0);
              setGrouped((current) => !current);
            }}
          >
            {grouped ? "Grouped by prompt" : "Ungrouped"}
            <ChevronDown size={14} aria-hidden="true" />
          </button>
          <span className="answer-total-caption">Showing {visibleAnswers.length} of {total}</span>
        </div>
      </div>

      <div className="answer-explorer-layout">
        <section className="answer-results" aria-label="Captured answers" aria-busy={loading}>
          {loading && answers.length === 0 ? (
            <div className="answer-empty-state" role="status">
              <LoaderCircle className="spin" size={22} aria-hidden="true" />
              Loading answers from your workspace…
            </div>
          ) : error ? null : total === 0 ? (
            <div className="answer-empty-state">
              <Info size={22} aria-hidden="true" />
              {sufficiencyError ? (
                <div>
                  <strong>Could not check collection progress.</strong>
                  <p>{sufficiencyError}</p>
                </div>
              ) : sufficiency && sufficiency.runs_collected < sufficiency.runs_required ? (
                <div>
                  <strong>Not enough data yet</strong>
                  <p>
                    {sufficiency.runs_collected} of {sufficiency.runs_required} required monitoring runs collected.
                  </p>
                  <progress value={sufficiency.runs_collected} max={sufficiency.runs_required} />
                </div>
              ) : !sufficiency ? (
                <div>
                  <strong>Checking collection progress…</strong>
                  <p>Your monitoring run progress is being checked.</p>
                </div>
              ) : (
                <div>
                  <strong>No results</strong>
                  <p>No captured answers match the current filters.</p>
                </div>
              )}
            </div>
          ) : visibleAnswers.length === 0 ? (
            <div className="answer-empty-state">
              <Info size={22} aria-hidden="true" />
              <div>
                <strong>No results for this feature</strong>
                <p>Try clearing the feature filter to see all captured answers.</p>
              </div>
            </div>
          ) : grouped ? (
            visibleGroups.map((group, index) => (
              <section className="answer-prompt-group" key={getGroupKey(group, index)}>
                <h2>{group.promptText || "Prompt text unavailable"}</h2>
                {group.answers.map(renderAnswerCard)}
              </section>
            ))
          ) : (
            visibleAnswers.map(renderAnswerCard)
          )}
          {!loading && !error && answers.length < total && (
            <button
              className="button answer-load-more"
              type="button"
              onClick={() => setOffset((current) => current + 100)}
            >
              Load more answers
            </button>
          )}
        </section>

        <aside
          className={`answer-detail-panel${mobileDetailOpen ? " is-open" : ""}`}
          aria-label="Answer details"
        >
          {!selectedId ? (
            <div className="answer-empty-detail">Select an answer to inspect its details.</div>
          ) : (
            <>
              <header className="answer-detail-header">
                <div>
                  <span className="answer-engine-chip">
                    {selectedAnswer ? engineName(selectedAnswer.engine) : "Loading answer"}
                  </span>
                  {selectedAnswer && (
                    <span className="answer-source-description">
                      {formatSource(selectedAnswer.sourceType)}
                      {selectedAnswer.groundingStatus === "grounded" ? " · Search grounded" : ""}
                    </span>
                  )}
                </div>
                {selectedAnswer && (
                  <button
                    className="button"
                    type="button"
                    aria-label="Flag answer as inaccurate"
                    onClick={() => setFlagOpen((open) => !open)}
                  >
                    <ShieldAlert size={14} aria-hidden="true" />
                    Flag
                  </button>
                )}
                <button
                  className="button answer-mobile-detail-close"
                  type="button"
                  aria-label="Close answer details"
                  onClick={() => setMobileDetailOpen(false)}
                >
                  <X size={14} aria-hidden="true" />
                </button>
              </header>

              {flagOpen && (
                <form className="answer-flag-form" onSubmit={(event) => void flagAnswer(event)}>
                  <label>
                    <span>Reason</span>
                    <select
                      aria-label="Flag reason"
                      value={flagReason}
                      onChange={(event) => setFlagReason(event.target.value)}
                      required
                    >
                      <option value="">Select a reason</option>
                      <option value="inaccurate">Inaccurate</option>
                      <option value="misleading">Misleading</option>
                      <option value="outdated">Outdated</option>
                      <option value="other">Other</option>
                    </select>
                  </label>
                  <label>
                    <span>Note (optional)</span>
                    <textarea
                      aria-label="Flag note"
                      value={flagNote}
                      onChange={(event) => setFlagNote(event.target.value)}
                      maxLength={1000}
                    />
                  </label>
                  <button className="button primary" type="submit">Submit flag</button>
                </form>
              )}

              <div className="answer-detail-tabs" role="tablist" aria-label="Answer detail sections">
                {DETAIL_TABS.map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={activeTab === tab.id}
                    className={activeTab === tab.id ? "is-active" : ""}
                    onClick={() => setActiveTab(tab.id)}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="answer-detail-content" aria-live="polite">
                {detailLoading ? (
                  <div className="answer-empty-detail" role="status">
                    <LoaderCircle className="spin" size={18} aria-hidden="true" />
                    Loading answer details…
                  </div>
                ) : !selectedAnswer ? (
                  <div className="answer-empty-detail" role={detailError?.id === selectedId ? "alert" : undefined}>
                    {detailError?.id === selectedId
                      ? detailError.message
                      : "Answer details are unavailable."}
                  </div>
                ) : activeTab === "answer" ? (
                  <div className="answer-full-text">
                    <div className="answer-content-heading">Answer</div>
                    <article>{renderAnswerText(selectedAnswer)}</article>
                    {selectedAnswer.sourceDisclosure && (
                      <p className="answer-source-disclosure">
                        {selectedAnswer.sourceDisclosure.disclosureNote}
                      </p>
                    )}
                  </div>
                ) : activeTab === "mentions" ? (
                  <div className="answer-detail-section">
                    <div className="answer-content-heading">Mentions</div>
                    {(selectedAnswer.mentions ?? []).length === 0 ? (
                      <p className="answer-secondary-text">No brand or competitor mentions were identified.</p>
                    ) : (
                      <div className="answer-mention-list">
                        {(selectedAnswer.mentions ?? []).map((mention) => (
                          <article className="answer-mention-row" key={mention.id}>
                            <div>
                              <strong>{mention.entityName}</strong>
                              <p>
                                {mention.entityType === "brand" ? "Your brand" : "Competitor"}
                                {" · "}
                                Position {mention.positionIndex + 1}
                                {" · "}
                                {formatSentiment(mention.sentiment)}
                              </p>
                              <blockquote>{mention.snippet || mention.matchedText}</blockquote>
                              <span className="answer-observation">
                                {(mention.label ?? "Observed").toString()}
                                {" · n=1"}
                              </span>
                            </div>
                            <div className="answer-mention-actions">
                              <button
                                type="button"
                                className="button"
                                disabled={mention.reviewStatus === "verified"}
                                onClick={() => void reviewMention(mention, "verified")}
                              >
                                <Check size={13} aria-hidden="true" />
                                Verify
                              </button>
                              <button
                                type="button"
                                className="text-button"
                                disabled={mention.reviewStatus === "false_positive"}
                                onClick={() => void reviewMention(mention, "false_positive")}
                              >
                                False positive
                              </button>
                            </div>
                          </article>
                        ))}
                      </div>
                    )}
                    <div className="answer-content-heading answer-claims-heading">Claims</div>
                    {(selectedAnswer.claims ?? []).length === 0 ? (
                      <p className="answer-secondary-text">No extracted claims are available for this answer.</p>
                    ) : (
                      <div className="answer-claim-list">
                        {(selectedAnswer.claims ?? []).map((claim) => (
                          <article key={claim.id}>
                            <strong>{claim.entityName}</strong>
                            <p>{claim.claimText}</p>
                            <span>{claim.theme} · {formatSentiment(claim.sentiment)}</span>
                          </article>
                        ))}
                      </div>
                    )}
                  </div>
                ) : activeTab === "citations" ? (
                  <div className="answer-detail-section">
                    <div className="answer-content-heading">Citations</div>
                    {(selectedAnswer.citations ?? []).length === 0 ? (
                      <p className="answer-secondary-text">No citations were returned for this answer.</p>
                    ) : (
                      <div className="answer-citation-list">
                        {(selectedAnswer.citations ?? []).map((citation, index) => (
                          <article key={`${citation.url ?? citation.domain}-${index}`}>
                            <div>
                              <strong>{citation.domain}</strong>
                              <span>{citation.sourceTypeLabel || citation.sourceType}</span>
                            </div>
                            <p>{citation.anchorText || citation.url || citation.domain}</p>
                            {citation.url && (
                              <a href={citation.url} target="_blank" rel="noreferrer">
                                Open source <ExternalLink size={13} aria-hidden="true" />
                              </a>
                            )}
                          </article>
                        ))}
                      </div>
                    )}
                  </div>
                ) : activeTab === "fanout" ? (
                  <div className="answer-detail-section">
                    <div className="answer-content-heading">Query fan-out</div>
                    {(selectedAnswer.fanOutQueries ?? []).length > 0 ? (
                      <ul className="answer-query-list">
                        {selectedAnswer.fanOutQueries?.map((query) => <li key={query}>{query}</li>)}
                      </ul>
                    ) : (selectedAnswer.searchQueries ?? []).length > 0 ? (
                      <>
                        <p className="answer-secondary-text">Search queries returned for this answer.</p>
                        <ul className="answer-query-list">
                          {selectedAnswer.searchQueries?.map((query) => <li key={query}>{query}</li>)}
                        </ul>
                      </>
                    ) : (
                      <p className="answer-secondary-text">Fan-out queries were not returned for this run.</p>
                    )}
                  </div>
                ) : (
                  <div className="answer-detail-section">
                    <div className="answer-content-heading">Compare and history</div>
                    {compareLoading ? (
                      <p className="answer-secondary-text" role="status">Loading comparison…</p>
                    ) : compareError ? (
                      <p className="answer-action-error" role="alert">{compareError}</p>
                    ) : compareResult?.type === "cross_engine_compare" ? (
                      <div className="answer-compare-list">
                        {(compareResult.engines ?? []).map((item) => (
                          <article key={item.id}>
                            <span className="answer-engine-chip">{engineName(item.engine)}</span>
                            <p>{item.brandMentioned ? "Brand mentioned" : "No brand mention"} · {formatSentiment(item.brandSentiment)}</p>
                            <p>{item.text.slice(0, 320)}</p>
                          </article>
                        ))}
                      </div>
                    ) : compareResult?.answer1 && compareResult.answer2 ? (
                      <article className="answer-history-diff">
                        <p>
                          Brand mention: {compareResult.diff?.brandMentionedBefore ? "Yes" : "No"}
                          {" → "}
                          {compareResult.diff?.brandMentionedAfter ? "Yes" : "No"}
                        </p>
                        <p>Answer length change: {compareResult.diff?.lengthChange ?? "—"} characters</p>
                        <p>Entities added: {compareResult.diff?.addedInAnswer2.join(", ") || "None"}</p>
                        <p>Entities removed: {compareResult.diff?.removedInAnswer2.join(", ") || "None"}</p>
                      </article>
                    ) : (
                      <p className="answer-secondary-text">
                        Compare history is not available for this answer.
                      </p>
                    )}
                  </div>
                )}
              </div>
            </>
          )}
        </aside>
      </div>

      <footer className="answer-explorer-footnote">
        <span><Info size={14} aria-hidden="true" /> {project.brandName} · Observed results are collected samples.</span>
        <span>Retrieved results are as-computed. No ranking guarantees.</span>
      </footer>
    </section>
  );
}
