import { z } from "zod";
import { createHash } from "node:crypto";
import { pilotExcerpt } from "./citation-contract.js";
export const revisionDocumentSchema = z
  .strictObject({
    scenario: z.enum([
      "faq",
      "navigation",
      "render",
      "heading",
      "numerical",
      "broken",
      "unrelated",
    ]),
    repaired: z.boolean(),
    claim: z.union([
      z.literal("The product reduces operational costs by 40%."),
      z.literal(pilotExcerpt),
      z.null(),
    ]),
  })
  .superRefine((d, c) => {
    const citation = ["numerical", "broken", "unrelated"].includes(d.scenario);
    if (
      (!citation && d.claim !== null) ||
      (citation &&
        d.claim !==
          (d.scenario === "numerical" && !d.repaired
            ? "The product reduces operational costs by 40%."
            : pilotExcerpt))
    )
      c.addIssue({ code: "custom", message: "Invalid registered claim revision" });
  });
export type RevisionDocument = z.infer<typeof revisionDocumentSchema>;
export const fixtureRevisionSchema = z.strictObject({
  id: z.uuid(),
  hash: z.string().regex(/^[a-f0-9]{64}$/),
  document: revisionDocumentSchema,
});
export type FixtureRevision = z.infer<typeof fixtureRevisionSchema>;
export function revisionHash(document: unknown) {
  return createHash("sha256")
    .update(
      (() => {
        const d = revisionDocumentSchema.parse(document);
        return [d.scenario, String(d.repaired), d.claim ?? ""].join("\n");
      })(),
    )
    .digest("hex");
}
export function baselineRevision(target: string): RevisionDocument | null {
  if (target.includes("-fixed-") || target.includes("-corrected-")) return null;
  const scenario = target
    .replace("savoir:fixture/", "")
    .replace(/^citation-/, "")
    .replace(/-broken-v1$|-v1$/, "");
  const parsed = revisionDocumentSchema.safeParse({
    scenario,
    repaired: false,
    claim: ["numerical", "broken", "unrelated"].includes(scenario)
      ? scenario === "numerical"
        ? "The product reduces operational costs by 40%."
        : pilotExcerpt
      : null,
  });
  return parsed.success ? parsed.data : null;
}
export function validateRevision(target: string, input: unknown): FixtureRevision {
  const value = fixtureRevisionSchema.parse(input);
  if (
    baselineRevision(target)?.scenario !== value.document.scenario ||
    revisionHash(value.document) !== value.hash
  )
    throw new Error("invalid_fixture_revision");
  return value;
}
export const operationSchema = z.enum([
  "restore_faq",
  "restore_navigation",
  "restore_content",
  "restore_heading",
  "correct_claim",
  "repair_citation",
  "replace_unrelated_source",
  "manual_review",
]);
export type PatchOperation = z.infer<typeof operationSchema>;
export function allowedOperation(document: RevisionDocument): PatchOperation {
  if (document.repaired) return "manual_review";
  return (
    {
      faq: "restore_faq",
      navigation: "restore_navigation",
      render: "restore_content",
      heading: "restore_heading",
      numerical: "correct_claim",
      broken: "repair_citation",
      unrelated: "replace_unrelated_source",
    } as const
  )[document.scenario];
}
export function applyOperation(document: unknown, operation: unknown): RevisionDocument {
  const d = revisionDocumentSchema.parse(document),
    op = operationSchema.parse(operation);
  if (op === "manual_review" || op !== allowedOperation(d))
    throw new Error("operation_not_permitted");
  return revisionDocumentSchema.parse({
    ...d,
    repaired: true,
    claim: d.claim === null ? null : pilotExcerpt,
  });
}
