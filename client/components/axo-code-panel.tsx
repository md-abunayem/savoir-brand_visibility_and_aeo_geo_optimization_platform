"use client";
import { useState } from "react";
import styles from "./axo.module.css";
export function AxoCodePanel({ text, live }: { text: string; live: string | null }) {
  const [mode, setMode] = useState("full");
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");
  const lines = text.split(/\r?\n/);
  const oldLines = live?.split(/\r?\n/) ?? [];
  let prefix = 0;
  let suffix = 0;
  while (prefix < lines.length && prefix < oldLines.length && lines[prefix] === oldLines[prefix]) prefix++;
  while (suffix < lines.length - prefix && suffix < oldLines.length - prefix && lines[lines.length - suffix - 1] === oldLines[oldLines.length - suffix - 1]) suffix++;
  const rows = mode === "full" ? lines.map((line) => ({ line, kind: "" })) : [
    ...oldLines.slice(prefix, oldLines.length - suffix).map((line) => ({ line, kind: "removed" })),
    ...lines.slice(prefix, lines.length - suffix).map((line) => ({ line, kind: "added" })),
  ];

  return <section className={styles.code} aria-label="Generated robots.txt">
    <header><strong>robots.txt</strong><span>Generated</span><div role="radiogroup" aria-label="Preview mode">{["full", "diff"].map((value) => <button key={value} type="button" role="radio" aria-checked={mode === value} onClick={() => setMode(value)}>{value === "full" ? "Full file" : "Diff vs live"}</button>)}</div>
    <button type="button" onClick={async () => { try { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { setError("Unable to copy. Select and copy the preview text."); } }}>{copied ? "Copied" : "Copy"}</button>
    <button type="button" onClick={() => { const url = URL.createObjectURL(new Blob([text], { type: "text/plain" })); const link = document.createElement("a"); link.href = url; link.download = "robots.txt"; link.click(); URL.revokeObjectURL(url); }}>Download</button></header>
    {error && <p role="alert">{error}</p>}
    <div className={styles.codeBody}>{mode === "diff" && live === null ? <p>Fetch live robots.txt to compare files.</p> : rows.length ? rows.map(({ line, kind }, i) => <div key={i} className={styles[kind] || ""}><span aria-hidden="true" className={styles.lineNumber}>{mode === "full" ? i + 1 : kind === "added" ? "+" : "-"}</span><code className={line.trim().startsWith("#") ? styles.comment : /^Disallow:/i.test(line) ? styles.disallow : styles.source}>{line || " "}</code></div>) : <p>No changed lines.</p>}</div>
    <footer>{lines.length} lines / preview only, Savoir never edits your site</footer>
  </section>;
}
