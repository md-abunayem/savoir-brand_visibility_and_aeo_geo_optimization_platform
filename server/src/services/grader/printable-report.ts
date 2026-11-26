import type { GraderReportData } from "./grader.service.js";

function escape(value: unknown): string {
  return String(value ?? "").replace(
    /[&<>"']/g,
    (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]!,
  );
}

export function printableGraderReport(report: GraderReportData): string {
  const list = (values: string[]) =>
    `<ul>${values.map((v) => `<li>${escape(v)}</li>`).join("")}</ul>`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escape(report.brandName)} - AI Search Visibility Grade Report</title>
<style>body{font:16px/1.6 system-ui,sans-serif;color:#18212f;max-width:860px;margin:40px auto;padding:0 24px}h1,h2,h3{line-height:1.25}h2{margin-top:32px}li{margin:8px 0}small{color:#526071}.score{font-size:32px;font-weight:700}article{break-inside:avoid;border-top:1px solid #ddd;padding-top:12px}pre{white-space:pre-wrap;overflow-wrap:anywhere;font:inherit}@page{margin:18mm}@media print{body{margin:0;padding:0;max-width:none;font-size:11pt}.instructions{display:none}}</style></head><body>
<p class="instructions">Use your browser's Print command (Ctrl+P or Command+P), then choose Save as PDF.</p>
<small>Savoir / AI Search Grader</small><h1>${escape(report.brandName)}</h1>
<p>${escape(report.normalizedDomain)} | ${escape(report.country)} / ${escape(report.language)}</p>
<p class="score">Grade ${escape(report.grade)} - ${escape(report.score)}/100</p>
<p>Audited: ${escape(report.createdAt)}<br>Report expires: ${escape(report.expiresAt)}</p>
<p>This report summarizes sampled API answers, which can vary between runs. It does not measure every consumer AI search experience.</p>
<h2>Visibility metrics</h2>${list([
    `Visibility rate: ${Math.round(report.metrics.visibilityRate * 100)}%`,
    `Share of voice: ${Math.round(report.metrics.shareOfVoice * 100)}%`,
    `Average mention position: ${report.metrics.avgPosition || "Not mentioned"}`,
    `Citation rate among answers with citations: ${Math.round(report.metrics.citationScore * 100)}%`,
  ])}
<h2>Recommendations</h2>${report.recommendations.map((r) => `<article><h3>${escape(r.title)}</h3><p>${escape(r.description)}</p><p>${escape(r.actionableStep)}</p></article>`).join("")}
<h2>Technical check</h2>${list([
    `Homepage HTTP status: ${report.technicalAudit.statusCode || "Unavailable"}`,
    `llms.txt found: ${report.technicalAudit.llmsTxt ? "Yes" : "No"}`,
    `Structured data found: ${report.technicalAudit.schemaOrg ? "Yes" : "No"}`,
    ...report.technicalAudit.notes,
  ])}
<h2>Sampled answers</h2>${report.prompts.map((p) => `<article><h3>${escape(p.text)}</h3>${p.sampleAnswers.map((a) => `<p><strong>${escape(a.engine)}</strong></p><pre>${escape(a.textSnippet)}</pre>${list(a.citations)}`).join("")}</article>`).join("")}
</body></html>`;
}
