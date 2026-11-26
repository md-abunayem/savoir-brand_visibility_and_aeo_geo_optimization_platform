import { createHash } from "node:crypto";
import { ApiError } from "../../utils/ApiError.js";

export const encoder = {
  space: "google-gemini:text-embedding-004:768:cosine:retrieval-v1",
  model: "text-embedding-004",
  dimensions: 768,
} as const;
export type Task = "RETRIEVAL_DOCUMENT" | "RETRIEVAL_QUERY";
export function binding(tenantId: string, projectId: string, task: Task, content: string) {
  return {
    space: encoder.space,
    tenantId,
    projectId,
    task,
    revision: createHash("sha256").update(content).digest("hex"),
  };
}
type Binding = ReturnType<typeof binding>;
export function requireBinding(actual: Binding, expected: Binding) {
  if (
    actual.space !== expected.space ||
    actual.task !== expected.task ||
    actual.tenantId !== expected.tenantId ||
    actual.projectId !== expected.projectId ||
    actual.revision !== expected.revision
  ) {
    throw new ApiError(502, "Incompatible memory embedding", "MEMORY_EMBEDDING_INVALID");
  }
}

// The Developer API SDK may drop undeclared envelope fields while converting JSON.
export function returnedEncoder(body: unknown): typeof encoder.model | null {
  if (!body || typeof body !== "object") return null;
  const envelope = body as Record<string, unknown>;
  const records: unknown[] = [
    envelope,
    envelope.embedding,
    envelope.metadata,
    ...(Array.isArray(envelope.embeddings) ? envelope.embeddings : []),
  ];
  let found = false;
  for (const record of records) {
    if (!record || typeof record !== "object") continue;
    for (const key of ["modelVersion", "model"] as const) {
      const value = (record as Record<string, unknown>)[key];
      if (value == null) continue;
      if (value !== encoder.model && value !== "models/" + encoder.model)
        throw new ApiError(502, "Unexpected memory encoder", "MEMORY_EMBEDDING_INVALID");
      found = true;
    }
  }
  return found ? encoder.model : null;
}
