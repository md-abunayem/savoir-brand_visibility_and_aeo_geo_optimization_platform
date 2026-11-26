/* global console, fetch, process */
import { randomBytes, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { URL } from "node:url";
import { parse } from "dotenv";
import { Pool } from "pg";
import bcrypt from "bcrypt";

const base = process.argv[2];
if (
  process.argv[3] !== "--live" ||
  ![
    "https://savoir-api.sabbirhossainnde.workers.dev",
    "https://savoir-client.sabbirhossainnde.workers.dev",
  ].includes(base)
)
  throw new Error("Use an approved deployment URL followed by --live");
const env = parse(readFileSync(new URL("../.env", import.meta.url)));
const pool = new Pool({
  connectionString: env.DATABASE_URL,
  max: 1,
  connectionTimeoutMillis: 15000,
});
const id = randomUUID();
const email = `worker-smoke-${id}@example.invalid`;
const name = "Temporary Worker deployment check";
const password = `Aa1!${randomBytes(24).toString("hex")}`;
const cookies = new Map();
let csrf;
async function request(path, expected, body) {
  const response = await fetch(base + path, {
    method: body ? "POST" : "GET",
    headers: {
      Origin: "https://savoir-client.sabbirhossainnde.workers.dev",
      Cookie: [...cookies].map(([key, value]) => `${key}=${value}`).join("; "),
      ...(body ? { "Content-Type": "application/json", "X-CSRF-Token": csrf } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
    redirect: "error",
  });
  for (const value of response.headers.getSetCookie()) {
    const pair = value.split(";", 1)[0];
    const separator = pair.indexOf("=");
    cookies.set(pair.slice(0, separator), pair.slice(separator + 1));
  }
  console.log(`${path}: HTTP ${response.status}`);
  if (response.status !== expected) throw new Error(`Unexpected status for ${path}`);
  return response.json();
}
try {
  // A single disposable account, no projects, external provider calls, or email.
  // Native bcrypt fixture verifies that pre-migration hashes work in the Worker.
  await pool.query(
    "INSERT INTO users(id,name,email,password_hash,email_verified_at) VALUES($1,$2,$3,$4,now())",
    [id, name, email, await bcrypt.hash(password, 12)],
  );
  await request("/v1/health/live", 200);
  await request("/v1/health/ready", 200);
  csrf = (await request("/v1/auth/csrf", 200)).data.csrfToken;
  await request("/v1/auth/me", 401);
  await request("/v1/auth/login", 401, { email, password: "deliberately-wrong" });
  const login = await request("/v1/auth/login", 200, { email, password });
  if (login.data.user.id !== id) throw new Error("Unexpected authenticated identity");
  const me = await request("/v1/auth/me", 200);
  if (me.data.user.id !== id) throw new Error("Unexpected session identity");
  await request("/v1/projects", 200);
  await request("/v1/auth/refresh", 200, {});
  await request("/v1/auth/logout", 200, {});
  await request("/v1/auth/me", 401);
  console.log("Authenticated deployment smoke test passed.");
} finally {
  try {
    const result = await pool.query(
      "DELETE FROM users WHERE id=$1 AND email=$2 AND name=$3 RETURNING id",
      [id, email, name],
    );
    console.log(`Disposable account cleanup: ${result.rowCount} removed.`);
  } finally {
    await pool.end();
  }
}
