import { z } from "zod";
import { billingEnvelope, billingObjectId, billingRecord as rec } from "./billing-event.js";
import { createHash } from "node:crypto";
import type { Pool } from "pg";
import { ApiError } from "../../utils/ApiError.js";
import type { StripeAdapter } from "./stripe.adapter.js";

export type TestConnection = { account?: string; secret?: string };
const envelope = billingEnvelope.extend({
  type: z.string().min(1).max(128),
  livemode: z.literal(false),
  account: z.string().optional(),
});

const str = (v: unknown) => (typeof v === "string" && v.length <= 200 ? v : null);
const id = (v: unknown) => str(billingObjectId(v));
const cents = (v: unknown) =>
  typeof v === "number" && Number.isSafeInteger(v) && v >= 0 ? v : null;

export function testEvidence(
  raw: string | Buffer,
  signature: string,
  adapter: StripeAdapter,
  connection: TestConnection,
) {
  if (!connection.secret || !connection.account)
    throw new ApiError(503, "Test endpoint connection is unconfirmed", "TEST_CONNECTION_REQUIRED");
  if (!adapter.verifyWebhookSignature(raw, signature, connection.secret))
    throw new ApiError(400, "Invalid test signature", "INVALID_SIGNATURE");
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw.toString());
  } catch {
    throw new ApiError(400, "Invalid test event JSON", "INVALID_PAYLOAD");
  }
  const result = envelope.safeParse(parsed);
  if (!result.success)
    throw new ApiError(400, "Expected a signed Stripe test event", "TEST_MODE_REQUIRED");
  const e = result.data,
    o = e.data.object;
  if (e.account !== connection.account || o.livemode === true)
    throw new ApiError(400, "Test account or mode mismatch", "TEST_ACCOUNT_MISMATCH");
  const invoice = e.type.startsWith("invoice."),
    price = e.type.startsWith("price.");
  const list = rec(invoice ? o.lines : o.line_items);
  const line = rec(
    Array.isArray(list.data) && list.data.length === 1 && list.has_more === false
      ? list.data[0]
      : null,
  );
  const payments = rec(o.payments);
  const allocation = rec(
    Array.isArray(payments.data) && payments.has_more === false && payments.data.length === 1
      ? payments.data[0]
      : null,
  );
  const invoicePayment =
    allocation.status === "paid" &&
    allocation.amount_paid === o.amount_paid &&
    allocation.currency === o.currency &&
    rec(allocation.payment).type === "payment_intent"
      ? id(rec(allocation.payment).payment_intent)
      : null;
  const detail = rec(rec(line.pricing).price_details);
  const meta = rec(o.metadata),
    recurring = rec(o.recurring);
  return {
    account: connection.account,
    event: e.id,
    kind: e.type,
    created: e.created,
    hash: createHash("sha256").update(raw).digest("hex"),
    object: id(o.id),
    customer: id(o.customer),
    subscription: e.type.startsWith("customer.subscription.")
      ? id(o.id)
      : (id(o.subscription) ?? id(rec(rec(o.parent).subscription_details).subscription)),
    payment: id(o.payment_intent) ?? (invoice ? invoicePayment : null),
    charge:
      e.type.startsWith("charge.") && !e.type.startsWith("charge.dispute.")
        ? id(o.id)
        : id(o.charge),
    price: price ? id(o.id) : (id(line.price) ?? id(detail.price)),
    product: price ? id(o.product) : (id(rec(line.price).product) ?? id(detail.product)),
    sku: price ? str(o.lookup_key) : null,
    version: price ? str(meta.savoir_version) : null,
    cadence:
      price && o.type === "recurring" && recurring.interval_count === 1
        ? str(recurring.interval)
        : price && o.type === "one_time"
          ? "one_time"
          : null,
    active:
      price &&
      o.active === true &&
      o.billing_scheme === "per_unit" &&
      o.transform_quantity == null &&
      (!o.recurring || recurring.usage_type === "licensed"),
    amount: cents(
      price
        ? o.unit_amount
        : invoice
          ? o.amount_paid
          : e.type === "charge.refunded"
            ? o.amount_refunded
            : (o.amount_total ?? o.amount),
    ),
    currency: str(o.currency),
    quantity: cents(line.quantity),
    lineAmount: cents(invoice ? line.amount : line.amount_total),
    periodStart: cents(rec(line.period).start),
    periodEnd: cents(rec(line.period).end),
    status: str(o.status),
    paid: invoice ? o.status === "paid" : o.payment_status === "paid",
    mode: str(o.mode),
    reason: str(o.billing_reason),
    tenant: z.uuid().safeParse(meta.tenantId).success ? str(meta.tenantId) : null,
  };
}

export const mappingInput = z.strictObject({
  price: z
    .string()
    .regex(/^price_[a-zA-Z0-9_]+$/)
    .max(128),
  version: z.uuid().nullable(),
});
export class SandboxAdmin {
  constructor(
    private pool: Pool,
    private account?: string,
    private readKey?: string,
  ) {}
  async readLines(actor: string, raw: unknown) {
    const { event } = z
      .strictObject({
        event: z
          .string()
          .regex(/^evt_[A-Za-z0-9_]+$/)
          .max(128),
      })
      .parse(raw);
    if (!this.account || !this.readKey?.match(/^(sk|rk)_test_[A-Za-z0-9]+$/))
      throw new ApiError(409, "Test read access is unconfirmed", "TEST_READ_DISABLED");
    const { rows } = await this.pool.query(
      "SELECT object_id,currency FROM meter_test_reconciliation($1) WHERE event_id=$2 AND kind IN ('checkout.session.completed','checkout.session.async_payment_succeeded') AND EXISTS(SELECT FROM meter_permissions WHERE user_id=$3 AND capability='sandbox_merchant')",
      [this.account, event, actor],
    );
    const record = rows[0];
    if (!record || !/^cs_test_[A-Za-z0-9_]+$/.test(record.object_id))
      throw new ApiError(
        409,
        "A signed test Checkout Session is required",
        "TEST_SESSION_REQUIRED",
      );
    const get = async (path: string) => {
      const response = await fetch("https://api.stripe.com/v1/" + path, {
        method: "GET",
        redirect: "error",
        signal: AbortSignal.timeout(10000),
        headers: { Authorization: "Bearer " + this.readKey, "Stripe-Account": this.account! },
      });
      if (!response.ok)
        throw new ApiError(409, "Stripe test evidence unavailable", "TEST_READ_FAILED");
      return rec(await response.json());
    };
    if ((await get("account")).id !== this.account)
      throw new ApiError(409, "Stripe test account mismatch", "TEST_ACCOUNT_MISMATCH");
    const session = await get("checkout/sessions/" + record.object_id + "?expand%5B%5D=line_items");
    const list = rec(session.line_items),
      line = rec(
        Array.isArray(list.data) && list.data.length === 1 && list.has_more === false
          ? list.data[0]
          : null,
      ),
      price = rec(line.price);
    if (
      session.id !== record.object_id ||
      session.livemode !== false ||
      price.livemode !== false ||
      session.currency !== record.currency ||
      line.currency !== record.currency ||
      price.currency !== record.currency ||
      !id(price.id) ||
      !id(price.product) ||
      line.quantity !== 1 ||
      cents(line.amount_total) === null
    )
      throw new ApiError(409, "Session or line evidence is incomplete", "TEST_LINES_INCOMPLETE");
    const evidence = {
      price: id(price.id),
      product: id(price.product),
      quantity: 1,
      lineAmount: line.amount_total,
    };
    const saved = await this.pool.query(
      "SELECT savoir_attach_test_lines($1,$2,$3,$4::jsonb) AS attached",
      [actor, this.account, event, JSON.stringify(evidence)],
    );
    if (!saved.rows[0]?.attached)
      throw new ApiError(409, "Test evidence conflict", "TEST_LINES_CONFLICT");
    return { attached: true };
  }
  async overview() {
    if (!this.account) return { connected: false, entries: [] };
    const { rows } = await this.pool.query(
      "SELECT event_id,kind,object_id,outcome,currency,amount_minor,test_monitoring_units FROM meter_test_reconciliation($1) ORDER BY created DESC,event_id DESC LIMIT 100",
      [this.account],
    );
    return { connected: true, canReadLines: !!this.readKey, entries: rows };
  }
  async map(actor: string, raw: unknown) {
    const input = mappingInput.parse(raw);
    if (!this.account)
      throw new ApiError(
        409,
        "Confirm the test endpoint connection first",
        "TEST_CONNECTION_REQUIRED",
      );
    const { rows } = await this.pool.query(
      "SELECT public.savoir_map_test_price($1,$2,$3,$4) AS mapped",
      [actor, this.account, input.price, input.version],
    );
    if (!rows[0]?.mapped)
      throw new ApiError(
        409,
        "Requires merchant permission, matching signed active test Price and an unarchived draft version or the existing top-up SKU",
        "TEST_MAPPING_REJECTED",
      );
    return { mapped: true };
  }
}
