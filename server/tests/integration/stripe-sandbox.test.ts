import { createHmac, randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { beforeAll, afterAll, it, expect, vi } from "vitest";
import { createDatabaseFixture } from "./database-fixture.js";
import { BillingService } from "../../src/services/billing/billing.service.js";
import { StripeAdapter } from "../../src/services/billing/stripe.adapter.js";
import { SandboxAdmin } from "../../src/services/billing/stripe-sandbox.js";
import { seedMeterCatalog, catalogSource } from "../../src/scripts/seed-meter-catalog.js";

const tenant = randomUUID(),
  actor = randomUUID(),
  account = "acct_fixture",
  secret = "whsec_fixture_test";
let f: Awaited<ReturnType<typeof createDatabaseFixture>>,
  billing: BillingService,
  admin: SandboxAdmin,
  version: string;
function signed(
  kind: string,
  object: Record<string, unknown>,
  overrides: Record<string, unknown> = {},
) {
  const event = {
    id: "evt_" + randomUUID().replaceAll("-", ""),
    type: kind,
    livemode: false,
    created: 1000,
    account,
    data: { object },
    ...overrides,
  };
  const body = JSON.stringify(event),
    t = Math.floor(Date.now() / 1000);
  const signature =
    "t=" +
    t +
    ",v1=" +
    createHmac("sha256", secret)
      .update(t + "." + body)
      .digest("hex");
  return { id: event.id, body, signature, send: () => billing.handleTestWebhook(body, signature) };
}
async function state(id: string) {
  return (
    await f.database.query("SELECT outcome FROM meter_test_reconciliation($1) WHERE event_id=$2", [
      account,
      id,
    ])
  ).rows[0]?.outcome;
}
const price = (monthly: boolean) => ({
  id: monthly ? "price_month" : "price_pack",
  product: "prod_catalog",
  lookup_key: monthly ? "brand-49" : "topup_1000",
  metadata: { savoir_version: "1" },
  currency: "usd",
  unit_amount: monthly ? 4900 : 5000,
  active: true,
  billing_scheme: "per_unit",
  type: monthly ? "recurring" : "one_time",
  recurring: monthly ? { interval: "month", interval_count: 1, usage_type: "licensed" } : null,
});
const lines = (monthly: boolean) => ({
  has_more: false,
  data: [
    {
      price: price(monthly).id,
      quantity: 1,
      period: { start: 1000, end: 2000 },
      amount: 4900,
      amount_total: 5000,
    },
  ],
});
const checkout = {
  id: "cs_topup",
  mode: "payment",
  payment_intent: "pi_topup",
  customer: "cus_test",
  currency: "usd",
  payment_status: "paid",
  amount_total: 5000,
  metadata: { tenantId: tenant },
  line_items: lines(false),
};
beforeAll(async () => {
  f = await createDatabaseFixture();
  billing = new BillingService(f.runtime, new StripeAdapter({ webhookSecret: "whsec_live" }), {
    account,
    secret,
  });
  admin = new SandboxAdmin(f.database, account);
  await f.database.query(
    "INSERT INTO users(id,name,email,password_hash) VALUES($1,'Merchant','merchant@example.test','test')",
    [actor],
  );
  await f.database.query("INSERT INTO tenants(id,name) VALUES($1,'Subscribed')", [tenant]);
  await f.database.query(
    "INSERT INTO tenant_subscriptions(tenant_id,plan_tier,stripe_subscription_id,monthly_credits) VALUES ($1,'growth','sub_original',8000)",
    [tenant],
  );
  await seedMeterCatalog(f.database, await readFile(catalogSource, "utf8"));
  version = (
    await f.database.query("SELECT id FROM meter_plan_versions WHERE family_slug='brand-49'")
  ).rows[0].id;
  await f.database.query("INSERT INTO meter_permissions VALUES($1,'sandbox_merchant')", [actor]);
}, 120000);
afterAll(async () => {
  await f?.close();
});
it("requires an independent signed test endpoint and rejects mixed accounts, mode and missing credentials", async () => {
  const e = signed("price.created", price(false));
  await expect(billing.handleTestWebhook(e.body, "invalid")).rejects.toMatchObject({
    code: "INVALID_SIGNATURE",
  });
  await expect(
    signed("price.created", price(false), { account: "acct_wrong" }).send(),
  ).rejects.toMatchObject({ code: "TEST_ACCOUNT_MISMATCH" });
  await expect(
    signed("price.created", price(false), { livemode: true }).send(),
  ).rejects.toMatchObject({ code: "TEST_MODE_REQUIRED" });
  await expect(
    new BillingService(f.runtime, new StripeAdapter()).handleTestWebhook(e.body, e.signature),
  ).rejects.toMatchObject({ code: "TEST_CONNECTION_REQUIRED" });
  await expect(
    new BillingService(f.runtime, new StripeAdapter({ webhookSecret: secret })).handleWebhook(
      e.body,
      e.signature,
    ),
  ).rejects.toMatchObject({ code: "TEST_MODE_REQUIRED" });
});
it("checks merchant permission, version approval, cadence, SKU, currency and cents against signed price evidence", async () => {
  for (const [i, patch] of [
    { lookup_key: "other" },
    { currency: "eur" },
    { unit_amount: 4999 },
    { metadata: { savoir_version: "2" } },
    { type: "recurring" },
    { active: false },
  ].entries()) {
    const id = "price_bad" + i;
    await signed("price.created", { ...price(false), ...patch, id }).send();
    await expect(admin.map(actor, { price: id, version: null })).rejects.toMatchObject({
      code: "TEST_MAPPING_REJECTED",
    });
  }
  for (const monthly of [false, true]) await signed("price.created", price(monthly)).send();
  await expect(
    admin.map(randomUUID(), { price: "price_pack", version: null }),
  ).rejects.toMatchObject({ code: "TEST_MAPPING_REJECTED" });
  await admin.map(actor, { price: "price_month", version });
  const pending = signed("invoice.paid", { id: "in_draft", status: "paid", lines: lines(true) });
  await pending.send();
  expect(await state(pending.id)).toBe("awaiting plan approval");
  await f.database.query(
    "INSERT INTO meter_plan_decisions(version_id,decision,actor,reason,calculation) VALUES($1,'approved',$2,'fixture','{}')",
    [version, actor],
  );
  for (const mapped of [
    { price: "price_month", version },
    { price: "price_pack", version: null },
  ]) {
    await expect(admin.map(actor, mapped)).resolves.toEqual({ mapped: true });
    await admin.map(actor, mapped);
  }
});
it("converges across concurrent receipts, duplicate financial objects, unpaid checkout and incomplete lines", async () => {
  const unpaid = signed("checkout.session.completed", { ...checkout, payment_status: "unpaid" });
  await unpaid.send();
  expect(await state(unpaid.id)).toMatch(/unpaid/);
  const events = [
    signed("checkout.session.async_payment_succeeded", checkout),
    signed("checkout.session.completed", checkout),
  ];
  await Promise.all([events[0].send(), events[0].send(), events[1].send()]);
  expect((await Promise.all(events.map((e) => state(e.id)))).sort()).toEqual([
    "duplicate financial object",
    "matched",
  ]);
  for (const patch of [
    { currency: "eur" },
    { line_items: { ...lines(false), has_more: true } },
    { amount_total: 4999 },
    { line_items: undefined },
  ]) {
    const e = signed("checkout.session.completed", { ...checkout, ...patch });
    await e.send();
    expect(await state(e.id)).toMatch(/missing|mismatch|incomplete/);
  }
});
it("attaches only matching test checkout lines using read-only account and session requests", async () => {
  const id = "cs_test_unexpanded";
  const e = signed("checkout.session.completed", {
    ...checkout,
    id,
    payment_intent: "pi_unexpanded",
    line_items: undefined,
  });
  await e.send();
  expect(await state(e.id)).toMatch(/missing/);
  const service = new SandboxAdmin(f.database, account, "rk_test_fixture");
  const line = {
    quantity: 1,
    currency: "usd",
    price: { id: "price_pack", product: "prod_catalog", livemode: false, currency: "usd" },
    amount_total: 5000,
  };
  const fetcher = vi.fn();
  vi.stubGlobal("fetch", fetcher);
  try {
    const response = (body: unknown) => Promise.resolve(Response.json(body));
    fetcher.mockImplementationOnce(() => response({ id: "acct_wrong" }));
    await expect(service.readLines(actor, { event: e.id })).rejects.toMatchObject({
      code: "TEST_ACCOUNT_MISMATCH",
    });
    for (const live of [true, false]) {
      fetcher
        .mockImplementationOnce(() => response({ id: account }))
        .mockImplementationOnce(() =>
          response({
            id,
            livemode: live,
            currency: "usd",
            line_items: { has_more: false, data: [line] },
          }),
        );
      if (live)
        await expect(service.readLines(actor, { event: e.id })).rejects.toMatchObject({
          code: "TEST_LINES_INCOMPLETE",
        });
      else await service.readLines(actor, { event: e.id });
    }
    expect(await state(e.id)).toBe("matched");
    expect(fetcher.mock.calls.every(([, options]) => options.method === "GET")).toBe(true);
    await expect(f.runtime.query("SELECT * FROM meter_test_checkout_lines")).rejects.toMatchObject({
      code: "42501",
    });
  } finally {
    vi.unstubAllGlobals();
  }
});
it("reconciles late subscription links, mismatched customers, cancellation and out-of-order reversals without wallet writes", async () => {
  const invoice = {
    id: "in_cycle",
    status: "paid",
    customer: "cus_test",
    currency: "usd",
    payment_intent: "pi_cycle",
    subscription: "sub_test",
    lines: lines(true),
    amount_paid: 4900,
    billing_reason: "subscription_cycle",
  };
  const inv = signed("invoice.paid", invoice),
    refund = signed("refund.created", {
      id: "re_test",
      payment_intent: "pi_cycle",
      amount: 100,
      currency: "usd",
    });
  await refund.send();
  expect(await state(refund.id)).toMatch(/awaiting/);
  await inv.send();
  expect(await state(inv.id)).toMatch(/awaiting/);
  const link = {
    id: "cs_link",
    mode: "subscription",
    subscription: "sub_test",
    customer: "cus_test",
    metadata: { tenantId: tenant },
  };
  await signed("checkout.session.completed", link).send();
  expect(await state(inv.id)).toBe("matched");
  const multipleLines = signed("invoice.paid", {
    ...invoice,
    id: "in_multiple_lines",
    payment_intent: "pi_multiple_lines",
    lines: { has_more: false, data: [...lines(true).data, ...lines(true).data] },
    amount_paid: 9800,
  });
  await multipleLines.send();
  expect(await state(multipleLines.id)).toMatch(/incomplete|missing|mismatch/);
  expect(await state(refund.id)).toMatch(/linked/);
  const duplicate = signed("invoice.paid", invoice, { created: 1001 });
  await duplicate.send();
  expect(await state(duplicate.id)).toBe("duplicate financial object");
  const noProof = signed("invoice.paid", { ...invoice, payment_intent: null });
  await noProof.send();
  expect(await state(noProof.id)).toMatch(/incomplete/);
  const checkoutSamePayment = signed("checkout.session.completed", {
    ...checkout,
    id: "cs_overlapping",
    payment_intent: "pi_cycle",
  });
  await checkoutSamePayment.send();
  expect(await state(checkoutSamePayment.id)).toBe("duplicate financial object");
  const dispute = signed("charge.dispute.created", {
    id: "dp_test",
    payment_intent: "pi_cycle",
    charge: "ch_test",
    amount: 4900,
    currency: "usd",
  });
  await dispute.send();
  expect(await state(dispute.id)).toMatch(/linked/);
  const bad = signed("invoice.paid", { ...invoice, id: "in_other", customer: "cus_other" });
  await bad.send();
  expect(await state(bad.id)).toMatch(/mismatch/);
  await signed("customer.subscription.deleted", {
    id: "sub_test",
    customer: "cus_test",
    status: "canceled",
  }).send();
  const operator = await f.database.connect();
  try {
    await operator.query("BEGIN");
    await operator.query("SET LOCAL ROLE savoir_operator");
    expect(
      (
        await operator.query(
          "SELECT outcome FROM meter_test_reconciliation($1) WHERE event_id=$2",
          [account, inv.id],
        )
      ).rows[0].outcome,
    ).toMatch(/canceled/);
    await expect(operator.query("DELETE FROM meter_test_receipts")).rejects.toMatchObject({
      code: "42501",
    });
  } finally {
    await operator.query("ROLLBACK");
    operator.release();
  }
  expect(await state(inv.id)).toMatch(/canceled/);
  const replacement = { ...link, id: "cs_replaced", subscription: "sub_replacement" };
  await signed("checkout.session.completed", replacement).send();
  const later = signed("invoice.paid", {
    ...invoice,
    id: "in_replacement",
    subscription: "sub_replacement",
    payment_intent: "pi_replacement",
  });
  await later.send();
  expect(await state(later.id)).toMatch(/replacement review/);
  expect(
    (
      await f.database.query(
        "SELECT stripe_subscription_id FROM tenant_subscriptions WHERE tenant_id=$1",
        [tenant],
      )
    ).rows[0].stripe_subscription_id,
  ).toBe("sub_original");
  for (const table of [
    "billing_credit_grants",
    "billing_webhook_events",
    "credit_ledger_entries",
    "monitoring_credits",
    "crawl_credits",
  ])
    expect((await f.database.query("SELECT count(*) FROM " + table)).rows[0].count).toBe("0");
  await expect(
    f.runtime.query("SELECT * FROM meter_test_reconciliation('acct_fixture')"),
  ).rejects.toMatchObject({
    code: "42501",
  });
  await expect(
    f.database.query("UPDATE meter_test_receipts SET received_at=now()"),
  ).rejects.toThrow(/immutable/);
});
