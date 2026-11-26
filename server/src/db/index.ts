import { Pool } from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import * as schema from "./schema.js";
import { instrumentPgPool } from "../observability/postgres.js";

export function createDatabase(
  connectionString: string,
  options: { max?: number; connectionTimeoutMillis?: number } = {},
) {
  const rawPool = new Pool({
    connectionString,
    max: 10,
    // A cold remote Postgres endpoint can take longer than three seconds to connect.
    connectionTimeoutMillis: 10000,
    statement_timeout: 5000,
    query_timeout: 5000,
    ...options,
  });
  const pool = instrumentPgPool(rawPool);
  const db = drizzle({ client: pool, schema });
  return { pool, db };
}
