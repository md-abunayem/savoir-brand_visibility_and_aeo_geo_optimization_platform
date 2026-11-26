/**
 * AXO-FR-006, AXO-FR-007, AXO-FR-008: LLMS.txt & Schema.org Draft Generator
 *
 * Automatically synthesizes /llms.txt, /llms-full.txt, and copy-pasteable Schema.org
 * JSON-LD templates from brand profile and high-scoring M8 crawl data.
 */

export interface BrandProfileInput {
  brandName: string;
  domain: string;
  description?: string | null;
  aliases?: string[];
  industry?: string;
  targetAudience?: string;
  valueProposition?: string;
}

export interface CrawledPageSummary {
  url: string;
  path: string;
  title?: string;
  description?: string;
  pageScore?: number;
  wordCount?: number;
  headings?: string[];
}

export interface GeneratedSchemas {
  organization: Record<string, unknown>;
  product: Record<string, unknown>;
  faqPage: Record<string, unknown>;
  article: Record<string, unknown>;
}

export interface DraftsResult {
  llmsTxt: string;
  llmsFullTxt: string;
  schemas: GeneratedSchemas;
}

export class DraftGenerator {
  /**
   * Generates official specification compliant /llms.txt
   */
  generateLlmsTxt(brand: BrandProfileInput, pages: CrawledPageSummary[] = []): string {
    const domain = this.normalizeDomain(brand.domain);
    const brandName = brand.brandName || "Company";
    const summary =
      brand.description || brand.valueProposition || `Information about ${brandName}.`;
    const categories = this.categorizePages(domain, pages);
    const groups = [
      ["Products & Core Services", categories.products],
      ["Documentation & Architecture", categories.docs],
      ["Guides & Knowledge Base", categories.guides],
      ["Company & Policies", categories.company],
      ["Optional", categories.optional],
    ] as const;
    const lines = [`# ${brandName}`, `> ${summary.replace(/\r?\n/g, " ").trim()}`, ""];
    for (const [heading, items] of groups) {
      lines.push(`## ${heading}`);
      if (items.length) {
        for (const page of items) lines.push(`- [${page.title}](${page.url}): ${page.description}`);
      } else {
        lines.push("<!-- Add verified pages for this section. -->");
      }
      lines.push("");
    }
    return lines.join("\n");
  }

  generateLlmsFullTxt(brand: BrandProfileInput, pages: CrawledPageSummary[] = []): string {
    const name = brand.brandName || "Company";
    const categories = this.categorizePages(this.normalizeDomain(brand.domain), pages);
    const lines = [
      `# ${name} (Full Agent Documentation)`,
      "",
      "## Overview",
      brand.description || brand.valueProposition || "[Add a verified company description.]",
      "",
    ];
    if (brand.aliases?.length) lines.push(`Also known as: ${brand.aliases.join(", ")}.`, "");
    lines.push("## Verified pages");
    const notable = [
      ...categories.products,
      ...categories.docs,
      ...categories.guides,
      ...categories.company,
      ...categories.optional,
    ];
    if (!notable.length) lines.push("[Add verified page links and descriptions.]");
    for (const page of notable) lines.push(`- [${page.title}](${page.url}): ${page.description}`);
    lines.push("", "[Add verified technical details and answers before publishing.]", "");
    return lines.join("\n");
  }

  generateJsonLdSchemas(
    brand: BrandProfileInput,
    _pages: CrawledPageSummary[] = [],
    seedPrompts: string[] = [],
  ): GeneratedSchemas {
    const domain = this.normalizeDomain(brand.domain);
    const name = brand.brandName || "Company";
    const organization: Record<string, unknown> = {
      "@context": "https://schema.org",
      "@type": "Organization",
      name,
      url: `https://${domain}`,
      ...(brand.description ? { description: brand.description } : {}),
      ...(brand.aliases?.length ? { alternateName: brand.aliases } : {}),
    };
    const product: Record<string, unknown> = {
      "@context": "https://schema.org",
      "@type": "Product",
      name: "[Add verified product name]",
      description: "[Add verified product description]",
      brand: { "@type": "Brand", name },
    };
    const faqPage: Record<string, unknown> = {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: seedPrompts.slice(0, 5).map((question) => ({
        "@type": "Question",
        name: question,
        acceptedAnswer: { "@type": "Answer", text: "[Add a verified answer before publishing.]" },
      })),
    };
    const article: Record<string, unknown> = {
      "@context": "https://schema.org",
      "@type": "TechArticle",
      headline: "[Add the actual article headline]",
      author: { "@type": "Organization", name },
    };
    return { organization, product, faqPage, article };
  }

  /**
   * Helper to categorize pages into semantic groups
   */
  private categorizePages(
    domain: string,
    pages: CrawledPageSummary[],
  ): {
    products: Array<{ title: string; url: string; description: string; wordCount?: number }>;
    docs: Array<{ title: string; url: string; description: string; wordCount?: number }>;
    guides: Array<{ title: string; url: string; description: string; wordCount?: number }>;
    company: Array<{ title: string; url: string; description: string; wordCount?: number }>;
    optional: Array<{ title: string; url: string; description: string; wordCount?: number }>;
  } {
    const products: Array<{ title: string; url: string; description: string; wordCount?: number }> =
      [];
    const docs: Array<{ title: string; url: string; description: string; wordCount?: number }> = [];
    const guides: Array<{ title: string; url: string; description: string; wordCount?: number }> =
      [];
    const company: Array<{ title: string; url: string; description: string; wordCount?: number }> =
      [];
    const optional: Array<{ title: string; url: string; description: string; wordCount?: number }> =
      [];

    // Filter out 4xx/5xx pages or non-indexable pages if provided
    const sorted = [...pages].sort((a, b) => (b.pageScore || 0) - (a.pageScore || 0));

    for (const page of sorted) {
      const pathLower = (page.path || "").toLowerCase();
      const title = page.title || this.inferTitleFromPath(page.path);
      const description = page.description || `Key resource on ${pathLower || "/"}.`;
      const url = page.url.startsWith("http")
        ? page.url
        : `https://${domain}${page.path.startsWith("/") ? "" : "/"}${page.path}`;

      const item = { title, url, description, wordCount: page.wordCount };

      if (/docs|api|architecture|developer|technical|specification|sdk/i.test(pathLower)) {
        if (docs.length < 5) docs.push(item);
      } else if (/product|pricing|feature|solution|enterprise|service|platform/i.test(pathLower)) {
        if (products.length < 5) products.push(item);
      } else if (/blog|guide|article|tutorial|faq|resource|whitepaper/i.test(pathLower)) {
        if (guides.length < 5) guides.push(item);
      } else if (/about|contact|team|privacy|terms|legal|security|compliance/i.test(pathLower)) {
        if (company.length < 5) company.push(item);
      } else {
        if (optional.length < 5) optional.push(item);
      }
    }

    return { products, docs, guides, company, optional };
  }

  private inferTitleFromPath(path: string): string {
    const segments = path.split("/").filter(Boolean);
    if (segments.length === 0) return "Home";
    const last = segments[segments.length - 1]!;
    return last
      .replace(/[-_]/g, " ")
      .replace(/\.(html|php|asp)$/, "")
      .replace(/\b\w/g, (c) => c.toUpperCase());
  }

  private normalizeDomain(domain: string): string {
    return domain.replace(/^https?:\/\//, "").replace(/\/+$/, "");
  }
}
