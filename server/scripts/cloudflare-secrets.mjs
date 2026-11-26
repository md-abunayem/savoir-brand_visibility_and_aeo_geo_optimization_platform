/* global console */
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { parse } from "dotenv";
import { URL } from "node:url";
import { parseEnvironment } from "../dist/config/env.js";

const raw = parse(readFileSync(new URL("../.env", import.meta.url)));
const source = {
  ...raw,
  NODE_ENV: "production",
  CORS_ORIGIN: "https://savoir-client.sabbirhossainnde.workers.dev",
};
const env = parseEnvironment(source);
if (!env.AUTH_ENABLED) throw new Error("Production deployment requires authentication");
const runtime = Object.fromEntries(
  Object.entries(source).filter(
    ([key]) => key in env && !["DATABASE_URL", "REDIS_URL"].includes(key),
  ),
);
for (const key of ["DATABASE_APP_URL", "S3_ENDPOINT"]) {
  const host = new URL(runtime[key]).hostname;
  if (["localhost", "127.0.0.1", "::1", "[::1]"].includes(host))
    throw new Error(`${key} must point to a hosted service`);
}
mkdirSync(new URL("../.wrangler/", import.meta.url), { recursive: true });
writeFileSync(
  new URL("../.wrangler/runtime-secrets.json", import.meta.url),
  JSON.stringify(runtime),
  { mode: 0o600 },
);
console.log(
  `Prepared ${Object.keys(runtime).length} runtime settings; values were not printed. No database admin credentials included.`,
);
