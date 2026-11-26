import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { parse } from "dotenv";
import {
  checkDataForSeoCredential,
  createDataForSeoProvider,
} from "../services/monitoring/dataforseo.adapter.js";
import { MonitoringProviderError } from "../services/monitoring/types.js";

// Read only the chosen runtime file; never print credentials or account responses.
const args = process.argv.slice(2);
const index = args.indexOf("--env-file");
const file =
  index >= 0 ? args[index + 1] : existsSync(resolve(".env.docker")) ? ".env.docker" : undefined;
try {
  if ((index >= 0 && !file) || file?.startsWith("--")) throw new Error("ENV_FILE_REQUIRED");
  const env = file ? parse(readFileSync(resolve(file))) : process.env;
  const config = {
    login: env.DATAFORSEO_API_LOGIN ?? "",
    password: env.DATAFORSEO_API_PASSWORD ?? "",
    baseUrl: env.DATAFORSEO_BASE_URL || "https://api.dataforseo.com/v3",
  };
  if (
    !config.login ||
    !config.password ||
    /^(your_|placeholder)/i.test(config.login) ||
    /^(your_|placeholder)/i.test(config.password)
  )
    throw new Error("DATAFORSEO_CREDENTIALS_REQUIRED");
  const checked = await checkDataForSeoCredential(config);
  console.log(
    JSON.stringify({ authentication: checked.ok ? "verified" : "failed", code: checked.code }),
  );
  if (!checked.ok) process.exitCode = 1;
  else if (args.includes("--live")) {
    // Exactly one billable search; no automatic retries or background schedules.
    const result = await createDataForSeoProvider(config).execute({
      engine: "google_ai_mode",
      model: "google-ai-mode-surface",
      promptId: "00000000-0000-4000-8000-000000000001",
      promptVersion: 1,
      prompt: "Name one landmark in Paris.",
      persona: "",
      geo: "US",
      language: "en",
      sample: 1,
      simulationMethod: "prompt_context",
      collectionMethod: "licensed_serp",
      policyVersion: "dataforseo-check-v1",
    });
    console.log(
      JSON.stringify({
        status: result.status,
        model: result.modelVersion,
        answerCharacters: result.text.length,
        citations: result.citations.length,
        grounded: result.grounded,
        costUsd: result.estimatedCostUsd,
      }),
    );
  }
} catch (error) {
  console.error(
    JSON.stringify({
      status: "failed",
      code: error instanceof MonitoringProviderError ? error.code : "DATAFORSEO_CHECK_FAILED",
    }),
  );
  process.exitCode = 1;
}
