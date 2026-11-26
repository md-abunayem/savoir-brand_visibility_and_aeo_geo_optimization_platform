export type ProviderObservation = { configured: boolean; observationStatus?: "succeeded" | "failed" | "refused" | "uncertain" | null; errorCode?: string | null };
export function providerCounts(providers: ProviderObservation[]) {
  return providers.reduce((counts, provider) => {
    if (!provider.configured) counts.notConfigured++;
    else if (provider.observationStatus === "succeeded") counts.working++;
    else if (provider.observationStatus === "failed" || provider.observationStatus === "uncertain") counts.attention++;
    else counts.configured++;
    return counts;
  }, { working: 0, attention: 0, notConfigured: 0, configured: 0 });
}
export function isBrandedPrompt(text: string, names: string[]) {
  const normalized = text.toLocaleLowerCase();
  return names.some(name => {
    const term = name.trim().toLocaleLowerCase();
    if (!term) return false;
    let index = normalized.indexOf(term);
    while (index >= 0) {
      const before = normalized[index - 1], after = normalized[index + term.length];
      if ((!before || !/[\p{L}\p{N}]/u.test(before)) && (!after || !/[\p{L}\p{N}]/u.test(after))) return true;
      index = normalized.indexOf(term, index + 1);
    }
    return false;
  });
}
export function projectProgress(project: { brandName: string; domain: string; markets: unknown[] }, prompts: { active: boolean }[], schedules: unknown[], runs: unknown[] = []) {
  const steps = [Boolean(project.brandName.trim() && project.domain.trim()), project.markets.length > 0, prompts.some(prompt => prompt.active), schedules.length > 0 || runs.length > 0];
  return { steps, completed: steps.filter(Boolean).length, total: steps.length };
}

export function connectionStatus(provider: ProviderObservation) {
  if (!provider.configured) return { label: "Not configured", order: 3 };
  if (provider.observationStatus === "failed") {
    if (["PROVIDER_HTTP_401", "PROVIDER_API_KEY_INVALID", "PROVIDER_AUTH_TOKEN_UNSUPPORTED", "PROVIDER_API_KEY_RESTRICTED", "PROVIDER_HTTP_403"].includes(provider.errorCode ?? "")) return { label: "Credential rejected", order: 0 };
    if ((provider.errorCode ?? "").includes("QUOTA") || (provider.errorCode ?? "").includes("RATE_LIMIT")) return { label: "Rate limited", order: 1 };
    return { label: "Needs attention", order: 1 };
  }
  if (provider.observationStatus === "uncertain") return { label: "Outcome uncertain", order: 2 };
  if (provider.observationStatus === "succeeded") return { label: "Verified working", order: 5 };
  if (provider.observationStatus === "refused") return { label: "Provider refused", order: 4 };
  return { label: "Configured, not tested", order: 4 };
}
