import { publicHttpsRequest } from "../publishing/public-http.js";
import { ApiError } from "../../utils/ApiError.js";

export function websiteOrigin(domain: string): string {
  const url = new URL(/^https?:\/\//i.test(domain) ? domain : `https://${domain}`);
  url.protocol = "https:";
  if (url.username || url.password || (url.port && url.port !== "443"))
    throw new ApiError(400, "A public HTTPS website is required", "INVALID_URL");
  return url.origin;
}

/** Each redirect goes through DNS validation and address pinning again. */
export async function fetchWebsite(url: URL, timeoutMs: number, method = "GET") {
  const deadline = Date.now() + timeoutMs;
  const visited = new Set<string>();
  for (let hop = 0; hop <= 5; hop++) {
    if (
      url.protocol !== "https:" ||
      url.username ||
      url.password ||
      (url.port && url.port !== "443")
    )
      throw new Error("Redirect requires a public HTTPS URL");
    if (visited.has(url.href) || Date.now() >= deadline)
      throw new Error("Website redirect loop or timeout");
    visited.add(url.href);
    const response = await publicHttpsRequest(url, {
      timeoutMs: Math.max(1, deadline - Date.now()),
      method,
      headers: {
        "User-Agent": "AEO-GEO-AgentExperienceOptimizer/1.0",
        Accept: "text/plain, text/markdown, text/html;q=0.8",
      },
    });
    if (![301, 302, 303, 307, 308].includes(response.status)) return response;
    const location = response.headers.get("location");
    if (!location) throw new Error("Website redirect has no location");
    url = new URL(location, url);
  }
  throw new Error("Too many website redirects");
}

export async function readTextFile(response: Response): Promise<string> {
  const text = await response.text();
  if (
    /text\/html/i.test(response.headers.get("content-type") || "") ||
    /^\s*(?:<!doctype html|<html[\s>])/i.test(text)
  )
    throw new Error("The website returned an HTML page instead of a text file");
  return text;
}
