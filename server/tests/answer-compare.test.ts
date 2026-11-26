import { describe, expect, it, vi } from "vitest";
import type { Pool } from "pg";
import { AnswerService } from "../src/services/answer/answer.service.js";

const context = { tenantId: "tenant-1", userId: "user-1" };
const projectId = "project-1";

function answerRow(id: string, engine: string) {
  return {
    id,
    text: `${engine} answer`,
    engine,
    providerGrounded: true,
    providerCitations: [{ url: "https://example.com" }],
    sourceType: "official_api",
    mentions: [{ entityName: "Savoir", entityType: "brand" }],
    citations: [{ url: "https://example.com", orderIndex: 0 }],
    claims: [],
    flags: [],
  };
}

describe("AnswerService.compareAnswers", () => {
  it("loads cross-engine answer details in a bounded number of database calls", async () => {
    const query = vi.fn(async (sql: string, _values?: unknown[]) => {
      if (sql.includes("JOIN public.memberships")) {
        return { rows: [{ role: "owner" }], rowCount: 1 };
      }
      if (sql.includes("SELECT DISTINCT ON (a.engine)")) {
        return { rows: [{ id: "answer-1" }, { id: "answer-2" }], rowCount: 2 };
      }
      if (sql.includes("FROM public.answers a")) {
        return {
          rows: [answerRow("answer-1", "gemini"), answerRow("answer-2", "openai")],
          rowCount: 2,
        };
      }
      throw new Error(`Unexpected query: ${sql}`);
    });
    const service = new AnswerService({ query } as unknown as Pool);

    const result = await service.compareAnswers(context, projectId, { promptId: "prompt-1" });

    expect(result.type).toBe("cross_engine_compare");
    if (result.type !== "cross_engine_compare") throw new Error("Expected engine comparison");
    const engines = result.engines ?? [];
    expect(engines.map((answer) => answer.id)).toEqual(["answer-1", "answer-2"]);
    expect(engines[0]?.mentions).toEqual([{ entityName: "Savoir", entityType: "brand" }]);
    expect(query).toHaveBeenCalledTimes(3);
    expect(query.mock.calls[2][0]).toContain("ANY($1::uuid[])");
    expect(query.mock.calls[2][0]).toContain("FROM public.answer_flags af");
  });

  it("loads a timeline pair with one batched answer-details query", async () => {
    const query = vi.fn(async (sql: string, _values?: unknown[]) => {
      if (sql.includes("JOIN public.memberships")) {
        return { rows: [{ role: "owner" }], rowCount: 1 };
      }
      if (sql.includes("FROM public.answers a")) {
        return {
          rows: [answerRow("answer-1", "gemini"), answerRow("answer-2", "gemini")],
          rowCount: 2,
        };
      }
      throw new Error(`Unexpected query: ${sql}`);
    });
    const service = new AnswerService({ query } as unknown as Pool);

    const result = await service.compareAnswers(context, projectId, {
      answerId1: "answer-1",
      answerId2: "answer-2",
    });

    expect(result.type).toBe("timeline_diff");
    expect(query).toHaveBeenCalledTimes(2);
    expect(query.mock.calls[1]?.[1]?.[0]).toEqual(["answer-1", "answer-2"]);
  });
});
