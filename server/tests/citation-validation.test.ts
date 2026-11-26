import { describe, expect, it } from "vitest";
import {
  citationGapQuerySchema,
  listDomainsQuerySchema,
  listPagesQuerySchema,
} from "../src/validations/citation.validation.js";

describe("citation query filters", () => {
  it.each([listDomainsQuerySchema, listPagesQuerySchema, citationGapQuerySchema])(
    "accepts dashboard period and engine filters",
    (schema) => {
      expect(schema.parse({ days: "30", engine: "gemini" })).toMatchObject({
        days: 30,
        engine: "gemini",
      });
      expect(() => schema.parse({ days: "0" })).toThrow();
    },
  );
});
