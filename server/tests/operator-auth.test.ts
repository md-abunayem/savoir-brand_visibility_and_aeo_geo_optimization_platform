import { describe, expect, it, vi } from "vitest";
import { SignJWT } from "jose";
import type { Pool } from "pg";
import { createAuthService } from "../src/services/auth.service.js";

const userId = "11111111-1111-4111-8111-111111111111";
const sessionId = "22222222-2222-4222-8222-222222222222";
const secret = "s".repeat(64);
describe("operator allowlist", () => {
  it("assigns the operator role only to configured authenticated user IDs", async () => {
    const query = vi.fn().mockImplementation((sql: string) =>
      Promise.resolve({
        rows: sql.includes("pg_roles")
          ? [{ rolsuper: false, rolbypassrls: false, rolcreaterole: false, rolcreatedb: false }]
          : [{ id: userId, name: "Operator", email: "operator@example.com" }],
      }),
    );
    const pool = { query } as unknown as Pool;
    const token = await new SignJWT({ sid: sessionId })
      .setProtectedHeader({ alg: "HS256" })
      .setIssuer("savoir")
      .setAudience("savoir-web")
      .setSubject(userId)
      .setIssuedAt()
      .setExpirationTime("15m")
      .sign(new TextEncoder().encode(secret));
    expect((await (await createAuthService(pool, secret, [userId])).authenticate(token)).role).toBe(
      "operator",
    );
    expect(
      (await (await createAuthService(pool, secret, [])).authenticate(token)).role,
    ).toBeUndefined();
  });
});
