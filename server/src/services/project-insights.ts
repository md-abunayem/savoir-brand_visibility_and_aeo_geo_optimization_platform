export function isBrandedPrompt(text: string, names: string[]): boolean {
  const normalized = text.toLocaleLowerCase();
  return names.some((name) => {
    const term = name.trim().toLocaleLowerCase();
    if (!term) return false;
    let index = normalized.indexOf(term);
    while (index >= 0) {
      const before = normalized[index - 1];
      const after = normalized[index + term.length];
      if ((!before || !/[\p{L}\p{N}]/u.test(before)) && (!after || !/[\p{L}\p{N}]/u.test(after)))
        return true;
      index = normalized.indexOf(term, index + 1);
    }
    return false;
  });
}
export function setupProgress(input: {
  brandName: string;
  domain: string;
  markets: unknown[];
  activePrompts: number;
  launches: number;
  lifecycle: string;
}) {
  const values = [
    Boolean(input.brandName.trim() && input.domain.trim()),
    input.markets.length > 0,
    input.activePrompts > 0,
    input.launches > 0,
  ];
  return {
    completed: values.filter(Boolean).length,
    total: 4,
    steps: [
      {
        id: "brand",
        status: values[0] ? "complete" : "incomplete",
        complete: values[0],
        summary: values[0] ? "Brand details saved" : "Add brand details",
      },
      {
        id: "markets",
        status: values[1] ? "complete" : "incomplete",
        complete: values[1],
        summary: `${input.markets.length} markets`,
      },
      {
        id: "prompts",
        status: values[2] ? "complete" : "incomplete",
        complete: values[2],
        summary: `${input.activePrompts} active prompts`,
      },
      {
        id: "launch",
        status: values[3] ? "complete" : "incomplete",
        complete: values[3],
        summary: values[3] ? "Analysis launched" : "No analysis launched",
      },
      {
        id: "lifecycle",
        status: input.lifecycle,
        complete: true,
        counted: false,
        summary: input.lifecycle,
      },
    ],
  };
}
