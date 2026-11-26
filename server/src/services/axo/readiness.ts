import { LlmsValidator } from "./llms-validator.js";
export const readinessWeights = [25, 25, 20, 15, 15] as const;
/** Versioned, deterministic homepage checks; scores describe observed artifacts, not rankings. */
export function scoreReadiness(
  html: string | null,
  robotsAllowed: number | null,
  llms: string | null,
) {
  const text = html
    ?.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const words = text ? text.split(/\s+/).length : 0;
  const schemas: unknown[] = [];
  let invalidSchemas = 0;
  if (html !== null)
    for (const match of html.matchAll(
      /<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi,
    )) {
      try {
        schemas.push(JSON.parse(match[1]!));
      } catch {
        invalidSchemas++;
      }
    }
  const serialized = JSON.stringify(schemas);
  const values = [
    robotsAllowed === null ? null : Math.round(robotsAllowed * 100),
    html === null
      ? null
      : Math.round(
          Math.min(1, words / 400) * 60 +
            (/<h1\b/i.test(html) ? 20 : 0) +
            (/<title\b[^>]*>[^<]+<\/title>/i.test(html) ? 20 : 0),
        ),
    html === null
      ? null
      : schemas.length
        ? Math.round((100 * schemas.length) / (schemas.length + invalidSchemas))
        : 0,
    llms === null ? null : new LlmsValidator().validate(llms).score,
    html === null
      ? null
      : /"@type"\s*:\s*"(?:\w*Action)"/.test(serialized) || /rel=["'][^"']*service-desc/i.test(html)
        ? 100
        : 0,
  ];
  return {
    version: "homepage-v1",
    scope:
      "Homepage HTML and root discovery files; JavaScript is not executed. No ranking guarantees.",
    score: values.some((value) => value === null)
      ? null
      : Math.round(
          values.reduce<number>(
            (sum, value, i) => sum + ((value ?? 0) * readinessWeights[i]!) / 100,
            0,
          ),
        ),
    areas: [
      "Robots policy",
      "Agent-readable content",
      "Schema",
      "llms.txt",
      "Actions and tools",
    ].map((name, i) => ({ name, weight: readinessWeights[i], score: values[i] })),
    evidence: { words, validJsonLdBlocks: schemas.length, invalidJsonLdBlocks: invalidSchemas },
    methodology:
      "Robots: share of monitored search/user agents with no root block. Content: 60 points for 400 words, 20 each for H1 and title. Schema: valid JSON-LD share (zero if absent). llms.txt: structure validator. Actions: JSON-LD Action or service-desc link present (100) or absent (0). Fetch failures remain unavailable.",
  };
}
