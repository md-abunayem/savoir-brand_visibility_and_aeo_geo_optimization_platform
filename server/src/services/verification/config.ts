import { z } from "zod";

const flag = z
  .enum(["true", "false"])
  .default("false")
  .transform((v) => v === "true");
const limit = (max: number, fallback: number) =>
  z.coerce.number().int().positive().max(max).default(fallback);

// Parsed only at the verification boundary. An invalid provider setting cannot break the API.
const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  VERIFICATION_ENABLED: flag,
  VERIFICATION_DEV_FIXTURE: flag,
  VERIFICATION_KANE_ENTRY: z.string().optional(),
  VERIFICATION_KANE_AUTH_DIR: z.string().optional(),
  VERIFICATION_EVIDENCE_KEY: z
    .string()
    .regex(/^[A-Za-z0-9+/]{43}=$/)
    .optional(),
  VERIFICATION_TIMEOUT_SECONDS: limit(300, 90),
  VERIFICATION_CONCURRENCY: limit(8, 1),
  VERIFICATION_CREDIT_BUDGET: z.coerce.number().int().min(0).max(1000000).default(0),
  VERIFICATION_CREDIT_RESERVATION: limit(1000000, 50),
  VERIFICATION_RETENTION_DAYS: limit(30, 7),
});
export const verificationConfig = (env: NodeJS.ProcessEnv) => schema.parse(env);
export type VerificationConfig = ReturnType<typeof verificationConfig>;
export const fixtureEnabled = (c: VerificationConfig) =>
  c.VERIFICATION_ENABLED && c.VERIFICATION_DEV_FIXTURE && c.NODE_ENV === "development";
