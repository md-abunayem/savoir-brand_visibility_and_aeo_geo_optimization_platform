import { z } from "zod";
import {
  operationSchema,
  allowedOperation,
  type RevisionDocument,
} from "../verification/fixture-revision.js";
export const linkInput = z.strictObject({
  attemptId: z.uuid(),
  includeSynthetic: z.boolean().default(false),
});
export const proposalInput = z.strictObject({
  idempotencyKey: z.uuid(),
  approveModelUsage: z.literal(true),
});
export const decisionInput = z.strictObject({
  proposalId: z.uuid(),
  revisionId: z.uuid(),
  decision: z.enum(["approve", "reject"]),
});
export const applyInput = z.strictObject({ proposalId: z.uuid(), revisionId: z.uuid() });
export const reverifyInput = z.strictObject({
  idempotencyKey: z.uuid(),
  revisionId: z.uuid(),
  approveProviderCredits: z.literal(true),
});
export const rollbackInput = z.strictObject({ revisionId: z.uuid() });
export const agentOutputSchema = z.strictObject({
  operation: operationSchema,
  evidenceRef: z.uuid(),
  cause: z.enum([
    "missing_interaction",
    "missing_destination",
    "missing_content",
    "missing_heading",
    "numerical_mismatch",
    "unrelated_source",
    "previous_correction_failed",
  ]),
  risk: z.literal("low"),
  uncertainty: z.literal("bounded_evidence"),
  humanApproval: z.literal("required"),
});
export type AgentOutput = z.infer<typeof agentOutputSchema>;
export function validateAgentOutput(raw: unknown, document: RevisionDocument, attemptId: string) {
  const value = agentOutputSchema.parse(raw);
  const expected = allowedOperation(document);
  const cause = (
    {
      restore_faq: "missing_interaction",
      restore_navigation: "missing_destination",
      restore_content: "missing_content",
      restore_heading: "missing_heading",
      correct_claim: "numerical_mismatch",
      repair_citation: "missing_destination",
      replace_unrelated_source: "unrelated_source",
      manual_review: "previous_correction_failed",
    } as const
  )[expected];
  if (value.operation !== expected || value.cause !== cause || value.evidenceRef !== attemptId)
    throw new Error("untraceable_proposal");
  return value;
}
export type Eligibility = {
  kind: "confirmed" | "manual_review" | "provider_error" | "successful" | "unverified";
  canPropose: boolean;
  guidance: string;
};
export function remediationEligibility(attempt: {
  status: string;
  evidenceRef?: string | null;
  result?: { citation?: { claimSupport: string; accessibility: string; integrity: string } } | null;
}): Eligibility {
  if (["provider_error", "timed_out", "budget_exceeded"].includes(attempt.status))
    return {
      kind: "provider_error",
      canPropose: false,
      guidance:
        "Investigate provider configuration and diagnostics. A new paid attempt requires approval.",
    };
  if (["queued", "running"].includes(attempt.status))
    return {
      kind: "unverified",
      canPropose: false,
      guidance: "Wait for the approved verification.",
    };
  if (!attempt.evidenceRef || ["inconclusive", "cancelled"].includes(attempt.status))
    return {
      kind: "manual_review",
      canPropose: false,
      guidance: "Obtain current validated evidence or request manual review.",
    };
  const c = attempt.result?.citation;
  if (c) {
    if (
      c.accessibility === "broken_destination" ||
      c.integrity === "unexpected_destination" ||
      ["contradicted", "unsupported"].includes(c.claimSupport)
    )
      return {
        kind: "confirmed",
        canPropose: true,
        guidance: "Review the specific source observation before correction.",
      };
    if (c.claimSupport !== "supported")
      return {
        kind: "manual_review",
        canPropose: false,
        guidance: "The available evidence does not establish a supported correction.",
      };
  }
  if (attempt.status === "issue_detected")
    return {
      kind: "confirmed",
      canPropose: true,
      guidance: "The registered assertion has evidence of failure.",
    };
  if (attempt.status === "verified")
    return {
      kind: "successful",
      canPropose: false,
      guidance: "This check passed. Unrelated static findings remain unchanged.",
    };
  return { kind: "manual_review", canPropose: false, guidance: "Request manual review." };
}
export type VerificationSource =
  | { kind: "technical"; findingId: string; auditId: string }
  | { kind: "citation"; citationId: string; answerId: string | null; runId: string | null }
  | { kind: "citation_demo"; citationDemoId: string };
