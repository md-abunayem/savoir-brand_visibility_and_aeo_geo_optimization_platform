import type { Pool, PoolClient } from "pg";
import { z } from "zod";
import { ApiError } from "../../utils/ApiError.js";
import { endpoints, units } from "./provider-usage.js";
const ref = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9._:/-]{0,127}$/);
const account = z.string().regex(/^[a-z0-9][a-z0-9_-]{0,63}$/);
const currency = z.string().regex(/^[A-Z]{3}$/);
const amount = z.string().regex(/^(0|[1-9]\d{0,11})(\.\d{1,12})?$/);
const stamp = z.iso.datetime({ offset: true }).transform((s) => new Date(s).toISOString());
const tariff = z
  .strictObject({
    account_scope: account,
    endpoint: z.enum(endpoints),
    model: z.union([ref, z.literal("")]),
    effective_from: stamp,
    effective_until: stamp,
    currency,
    prices: z.partialRecord(z.enum(units), amount),
    evidence_ref: ref,
  })
  .refine(
    (x) =>
      x.effective_until > x.effective_from &&
      Object.keys(x.prices).length > 0 &&
      ["serper.overview", "firecrawl.scrape", "dataforseo.live"].includes(x.endpoint) ===
        (x.model === ""),
  );
const line = z
  .strictObject({
    vendor: account,
    account_scope: account,
    bill_ref: ref,
    line_ref: ref,
    category: z.enum(["provider", "payment", "storage"]),
    currency,
    amount: z.string().regex(/^-?(0|[1-9]\d{0,11})(\.\d{1,12})?$/),
    incurred_at: stamp,
    evidence_ref: ref,
    evidence_class: z.enum(["unverified", "synthetic"]).default("unverified"),
    source_hash: z
      .string()
      .regex(/^[0-9a-f]{64}$/)
      .nullable()
      .default(null),
    billing_unit: z
      .union([z.enum(units), z.literal("attempt")])
      .nullable()
      .default(null),
    invoiced_model: ref.nullable().default(null),
    sku: ref.nullable().default(null),
    corrects_id: z.uuid().nullable().default(null),
    disputed: z.boolean().default(false),
    allocations: z
      .record(z.uuid(), z.string().regex(/^-?(0|[1-9]\d{0,11})(\.\d{1,12})?$/))
      .default({}),
    attempt_id: z.uuid().nullable(),
    tenant_id: z.uuid().nullable().default(null),
  })
  .refine(
    (x) => (x.category === "provider" || x.attempt_id === null) && !(x.attempt_id && x.tenant_id),
  );
const invoice = z.strictObject({ dryRun: z.boolean(), lines: z.array(line).min(1).max(250) });
const bad = () => new ApiError(400, "Invalid shadow accounting input", "METER_INVALID");
const conflict = () =>
  new ApiError(
    409,
    "An immutable source line or rate conflicts with this import",
    "METER_CONFLICT",
  );
export class ShadowAdmin {
  constructor(private pool: Pool) {}
  async checkpoint(actor: string, raw: unknown) {
    const input = z
      .strictObject({
        tenant: z.uuid(),
        category: z.enum(["monitoring", "crawl"]),
        account,
        action: z.enum(["capture", "export"]),
        expectedId: z.uuid().optional(),
        expectedHash: z
          .string()
          .regex(/^[0-9a-f]{64}$/)
          .optional(),
      })
      .safeParse(raw);
    if (!input.success) throw bad();
    const x = input.data;
    if (x.action === "export" && (!x.expectedHash || !x.expectedId)) throw bad();
    for (let attempt = 0; ; attempt++) {
      const db = await this.pool.connect();
      try {
        await db.query("BEGIN ISOLATION LEVEL SERIALIZABLE");
        const result = await db.query(
          "SELECT public.savoir_meter_checkpoint($1,$2,$3,$4,$5) AS report",
          [actor, x.tenant, x.category, x.account, x.action],
        );
        if (
          x.action === "export" &&
          (result.rows[0].report.sourceHash !== x.expectedHash ||
            result.rows[0].report.id !== x.expectedId)
        )
          throw new ApiError(
            409,
            "Sources changed; capture a new checkpoint",
            "METER_CHECKPOINT_STALE",
          );
        await db.query("COMMIT");
        return result.rows[0].report;
      } catch (error) {
        await db.query("ROLLBACK");
        const code = (error as { code?: string }).code;
        if (code === "42501")
          throw new ApiError(403, "Reconciliation scope unavailable", "METER_FORBIDDEN");
        if (code !== "40001" || attempt >= 2) throw error;
      } finally {
        db.release();
      }
    }
  }
  async overview(query: unknown) {
    const input = z
      .strictObject({
        before: z.iso.datetime({ offset: true }).optional(),
        id: z.uuid().optional(),
      })
      .safeParse(query);
    if (!input.success || Boolean(input.data.before) !== Boolean(input.data.id)) throw bad();
    const [events, allocations, rates] = await Promise.all([
      this.pool.query(
        `SELECT a.id,a.root_id,a.parent_id,a.tenant_id,a.purpose,a.endpoint,a.transport,a.account_scope,a.requested_model,a.started_at,to_char(a.started_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS cursor_time,
     o.evidence->>'returnedModel' AS returned_model,o.evidence->'detail' AS usage_detail,o.evidence->'units' AS units,o.evidence->>'referenceHash' AS provider_ref_hash,
     coalesce(o.outcome,'dispatch_unconfirmed') AS outcome,o.http_status,b.outcome AS completion,b.evidence AS completion_metadata,
     c.basis,c.tariff_id,c.currency,c.known_subtotal,c.total,coalesce(c.missing,ARRAY['awaiting_evidence']) AS missing,
     i.invoice_currency,i.invoice_amount, CASE WHEN i.invoice_currency=c.currency THEN i.invoice_amount-c.total END AS difference
     FROM meter_provider_attempts a LEFT JOIN meter_provider_outbox o ON (o.attempt_id,o.phase)=(a.id,'receipt')
     LEFT JOIN meter_provider_outbox b ON (b.attempt_id,b.phase)=(a.id,'completion')
     LEFT JOIN meter_observed_costs c ON c.attempt_id=a.id LEFT JOIN LATERAL
     (SELECT CASE WHEN count(distinct currency)=1 AND count(distinct evidence_class)=1 THEN min(currency) END AS invoice_currency,
      CASE WHEN count(distinct currency)=1 AND count(distinct evidence_class)=1 THEN sum(amount) END AS invoice_amount FROM meter_invoice_lines WHERE attempt_id=a.id) i ON true
     WHERE $1::timestamptz IS NULL OR (a.started_at,a.id)<($1::timestamptz,$2::uuid)
     ORDER BY a.started_at DESC,a.id DESC LIMIT 101`,
        [input.data.before ?? null, input.data.id ?? null],
      ),
      this.pool.query(`WITH portions AS (
 SELECT l.category,l.currency,l.evidence_class,coalesce(l.tenant_id,a.tenant_id) AS tenant_id,
   l.amount-coalesce((SELECT sum(value::numeric) FROM jsonb_each_text(l.allocations)),0) amount
 FROM meter_invoice_lines l LEFT JOIN meter_provider_attempts a ON a.id=l.attempt_id
 UNION ALL SELECT l.category,l.currency,l.evidence_class,s.key::uuid,s.value::numeric
 FROM meter_invoice_lines l CROSS JOIN LATERAL jsonb_each_text(l.allocations) s
 ) SELECT category,currency,evidence_class,tenant_id,tenant_id IS NOT NULL AS matched,sum(amount) AS amount,count(*)::text AS lines
 FROM portions GROUP BY category,currency,evidence_class,tenant_id ORDER BY 1,2,3,4`),
      this.pool.query(
        "SELECT id,endpoint,model,account_scope,effective_from,effective_until,currency,encode(sha256(convert_to(evidence_ref,'UTF8')),'hex') AS evidence_hash,prices FROM meter_observed_tariffs ORDER BY created_at DESC,id DESC LIMIT 100",
      ),
    ]);
    const rows = events.rows.slice(0, 100),
      last = rows.at(-1);
    return {
      observations: rows,
      allocations: allocations.rows,
      tariffs: rates.rows,
      next: events.rows.length > 100 ? { before: last.cursor_time, id: last.id } : null,
    };
  }
  private async transaction<T>(actor: string, run: (db: PoolClient) => Promise<T>) {
    const db = await this.pool.connect();
    try {
      await db.query("BEGIN");
      await db.query("SELECT set_config('savoir.operator_id',$1,true)", [actor]);
      await db.query("SELECT pg_advisory_xact_lock(hashtextextended('shadow-finance-import',0))");
      const result = await run(db);
      await db.query("COMMIT");
      return result;
    } catch (error) {
      await db.query("ROLLBACK");
      if ((error as { code?: string }).code === "23505") throw conflict();
      throw error;
    } finally {
      db.release();
    }
  }
  async register(actor: string, raw: unknown) {
    const input = tariff.safeParse(raw);
    if (!input.success) throw bad();
    const x = input.data;
    return this.transaction(actor, async (db) => {
      const r = await db.query(
        `INSERT INTO meter_observed_tariffs(endpoint,model,account_scope,effective_from,effective_until,currency,prices,evidence_ref,actor)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id`,
        [
          x.endpoint,
          x.model,
          x.account_scope,
          x.effective_from,
          x.effective_until,
          x.currency,
          JSON.stringify(x.prices),
          x.evidence_ref,
          actor,
        ],
      );
      return { id: r.rows[0].id };
    });
  }
  async import(actor: string, raw: unknown) {
    const parsed = invoice.safeParse(raw);
    if (!parsed.success) throw bad();
    const { dryRun, lines } = parsed.data;
    return this.transaction(actor, async (db) => {
      let newLines = 0,
        existing = 0;
      const seen = new Set<string>();
      for (const x of lines) {
        const key = [x.vendor, x.account_scope, x.bill_ref, x.line_ref];
        if (seen.has(JSON.stringify(key))) throw bad();
        seen.add(JSON.stringify(key));
        if (
          x.attempt_id &&
          !(
            await db.query(
              "SELECT id FROM meter_provider_attempts WHERE id=$1 AND account_scope=$2 AND split_part(endpoint,'.',1)=$3",
              [x.attempt_id, x.account_scope, x.vendor],
            )
          ).rowCount
        )
          throw bad();
        if (
          x.tenant_id &&
          !(await db.query("SELECT id FROM tenants WHERE id=$1", [x.tenant_id])).rowCount
        )
          throw bad();
        if (
          x.sku &&
          x.attempt_id &&
          !(
            await db.query("SELECT 1 FROM meter_provider_attempts WHERE id=$1 AND endpoint=$2", [
              x.attempt_id,
              x.sku,
            ])
          ).rowCount
        )
          throw bad();
        if (
          x.corrects_id &&
          !(
            await db.query(
              `SELECT 1 FROM meter_invoice_lines WHERE id=$1 AND
          (vendor,account_scope,currency,attempt_id,tenant_id,category,evidence_class,sku,billing_unit,invoiced_model) IS NOT DISTINCT FROM
          ($2,$3,$4,$5::uuid,$6::uuid,$7,$8,$9,$10,$11)`,
              [
                x.corrects_id,
                x.vendor,
                x.account_scope,
                x.currency,
                x.attempt_id,
                x.tenant_id,
                x.category,
                x.evidence_class,
                x.sku,
                x.billing_unit,
                x.invoiced_model,
              ],
            )
          ).rowCount
        )
          throw bad();
        if (
          Object.keys(x.allocations).length &&
          (x.attempt_id ||
            x.tenant_id ||
            !(
              await db.query(
                `SELECT coalesce(sum(abs(value::numeric)),0)<=abs($2::numeric)
           AND bool_and(sign(value::numeric)=sign($2::numeric) AND EXISTS(SELECT 1 FROM tenants WHERE id=key::uuid)) AS valid
           FROM jsonb_each_text($1::jsonb)`,
                [JSON.stringify(x.allocations), x.amount],
              )
            ).rows[0].valid)
        )
          throw bad();
        const values = [
          ...key,
          x.category,
          x.currency,
          x.amount,
          x.incurred_at,
          x.evidence_ref,
          x.attempt_id,
          x.tenant_id,
          x.evidence_class,
          x.source_hash,
          x.sku,
          x.corrects_id,
          x.disputed,
          JSON.stringify(x.allocations),
          x.billing_unit,
          x.invoiced_model,
        ];
        const prior = await db.query(
          `SELECT (category,currency,amount,incurred_at,evidence_ref,attempt_id,tenant_id,evidence_class,source_hash,sku,corrects_id,disputed,allocations,billing_unit,invoiced_model) IS NOT DISTINCT FROM
        ($5::text,$6::text,$7::numeric,$8::timestamptz,$9::text,$10::uuid,$11::uuid,$12,$13,$14,$15::uuid,$16::boolean,$17::jsonb,$18,$19) AS same FROM meter_invoice_lines
        WHERE (vendor,account_scope,bill_ref,line_ref)=($1,$2,$3,$4)`,
          values,
        );
        if (prior.rowCount) {
          if (!prior.rows[0].same) throw conflict();
          existing++;
          continue;
        }
        newLines++;
        if (!dryRun)
          await db.query(
            `INSERT INTO meter_invoice_lines(vendor,account_scope,bill_ref,line_ref,category,currency,amount,incurred_at,evidence_ref,attempt_id,tenant_id,evidence_class,source_hash,sku,corrects_id,disputed,allocations,billing_unit,invoiced_model,actor)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20)`,
            [...values, actor],
          );
      }
      return { dryRun, newLines, existing };
    });
  }
}
