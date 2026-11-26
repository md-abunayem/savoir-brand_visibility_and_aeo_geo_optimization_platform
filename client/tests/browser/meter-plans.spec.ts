import { test, expect } from "@playwright/test";
import type { PlanInput, Result } from "../../lib/meter";
const demo: PlanInput = {
  slug: "brand-49",
  label: "Brand $49",
  description: "",
  audience: "",
  badge: "",
  segment: "individual_brand",
  cadence: "monthly",
  price: "49.00",
  cycles: 195,
  rateVersion: 1,
  locales: 1,
  samples: 1,
  days: 30,
  engines: Object.fromEntries(
    ["openai", "gemini", "serper", "dataforseo", "openrouter"].map((k) => [
      k,
      {
        responses: 195,
        weight: 2,
        capacity: 100,
        otherDaily: 0,
        inputTokens: 2000,
        cachedTokens: 0,
        cacheWriteTokens: 0,
        outputTokens: 500,
        thinkingTokens: 0,
        baseTools: 1,
        stressTools: 2,
      },
    ]),
  ) as PlanInput["engines"],
  pages: 300,
  documents: 5,
  scans: 1,
  reviews: 3,
  brands: 1,
  seats: 1,
  wordLimit: 0,
  retentionDays: 0,
  readiness: {
    crawl: "implemented",
    studio: "gated",
    grader: "implemented",
    review: "implemented",
    reporting: "implemented",
    integrations: "gated",
    api: "gated",
    exports: "gated",
    retention: "gated",
    prioritySupport: "missing",
    whiteLabel: "missing",
    agencyRoles: "gated",
  },
  features: {
    crawl: "included",
    studio: "planned",
    grader: "included",
    review: "included",
    reporting: "off",
    integrations: "off",
    api: "off",
    exports: "off",
    retention: "off",
    prioritySupport: "off",
    whiteLabel: "off",
    agencyRoles: "off",
  },
  baseMode: "standard",
  stressMode: "live",
  baseAttempts: "1.2",
  stressAttempts: "1.1",
  crawlMode: "incremental",
  creditsPerPage: 1,
  packRemaining: 0,
  groundingAllowance: 0,
  infra: "3",
  stressInfraFactor: "1.4",
  storageGbMonths: "0",
  computeHours: "0",
  supportHours: "0",
  discount: "0",
  tokenLimit: 0,
  permittedRoles: [],
  paymentCount: 1,
  billingApplies: true,
  target: "0.7",
  stressTarget: "0.5",
  spendLimit: null,
  globalDaily: null,
  alertFraction: "0.80",
  budgets: {
    crawl: null,
    studio: null,
    grader: null,
    review: null,
    resources: null,
  },
  asOf: "2026-11-23",
  proposedDate: null,
  decision: "",
};
test("merchant maps an existing test price only after connection setup", async ({
  page,
}) => {
  let connected = false;
  const mappings: unknown[] = [];
  await page.route("**/v1/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    let data: unknown = {};
    if (path.endsWith("/auth/me"))
      data = { user: { id: "merchant", name: "Merchant", role: "operator" } };
    else if (path.endsWith("/csrf")) data = { csrfToken: "fixture" };
    else if (path.endsWith("/workspace"))
      data = {
        versions: [],
        roles: ["sandbox_merchant"],
        featureStatus: demo.readiness,
        template: demo,
        cards: [],
        events: [],
      };
    else if (path.endsWith("/stripe-test")) data = { connected, entries: [] };
    else if (path.endsWith("/mappings")) {
      mappings.push(route.request().postDataJSON());
      data = { mapped: true };
    }
    await route.fulfill({ json: { success: true, data } });
  });
  await page.goto("/operator#meter");
  const button = page.getByRole("button", { name: "Map existing test price" });
  await expect(button).toBeDisabled();
  await expect(
    page.getByText(/Mapping requires a confirmed test account/),
  ).toBeVisible();
  connected = true;
  await page.reload();
  await page.getByLabel("Signed test Price ID").fill("price_fixture");
  await button.click();
  await expect(page.getByText("Test mapping recorded.")).toBeVisible();
  expect(mappings).toEqual([{ price: "price_fixture", version: null }]);
});
test("finance can preview and replay a redacted invoice import", async ({
  page,
}) => {
  const imports: boolean[] = [];
  let reads = 0;
  await page.route("**/v1/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    let data: unknown = {};
    if (path.endsWith("/auth/me"))
      data = { user: { id: "finance", name: "Finance", role: "operator" } };
    else if (path.endsWith("/csrf")) data = { csrfToken: "fixture" };
    else if (path.endsWith("/workspace"))
      data = {
        versions: [],
        roles: ["finance_approver"],
        featureStatus: demo.readiness,
        template: demo,
        cards: [],
        events: [],
      };
    else if (path.endsWith("/observations")) {
      reads++;
      data = { observations: [], allocations: [], tariffs: [], next: null };
    } else if (path.endsWith("/checkpoint")) {
      const request = route.request().postDataJSON();
      expect(request.category).toBe("monitoring");
      data = {
        id: "7130efc0-5810-466c-a101-a24cc526dcf7",
        sourceHash: "a".repeat(64),
        capturedAt: "2026-11-25T00:00:00Z",
        cutoff: "fixture",
        sources: {
          wallet: null,
          openHolds: 0,
          reservedResidual: null,
          usedResidual: null,
          creditExceptions: { missingWallet: true },
          grants: [],
          ledger: [],
          sandboxPayments: [],
          invoiceLines: [],
          attempts: [],
          expenseSummary: [],
          unallocatedByCurrency: [],
          invoiceSummary: [],
        },
      };
      if (request.action === "export") {
        expect(request.expectedId).toBe("7130efc0-5810-466c-a101-a24cc526dcf7");
        expect(request.expectedHash).toBe("a".repeat(64));
      }
    } else if (path.endsWith("/invoices")) {
      const { dryRun } = route.request().postDataJSON();
      imports.push(dryRun);
      data = { newLines: 1, existing: 0 };
    }
    await route.fulfill({ json: { success: true, data } });
  });
  await page.goto("/operator#meter");
  await page
    .getByText("Observed costs and invoice reconciliation", { exact: true })
    .click();
  await expect(page.getByText("No provider attempts recorded.")).toBeVisible();
  const input = page.getByLabel("Redacted source JSON"),
    commit = page.getByRole("button", { name: "Record invoice lines" });
  await input.fill('[{"evidence_ref":"fixture"}]');
  await expect(commit).toBeDisabled();
  await page.getByRole("button", { name: "Preview invoice import" }).click();
  await expect(commit).toBeEnabled();
  await input.fill('[{"evidence_ref":"changed-fixture"}]');
  await expect(commit).toBeDisabled();
  await page.getByRole("button", { name: "Preview invoice import" }).click();
  await commit.click();
  await expect.poll(() => imports).toEqual([true, true, false]);
  await expect.poll(() => reads).toBe(2);
  await page
    .getByLabel("Tenant ID", { exact: true })
    .fill("11111111-1111-4111-8111-111111111111");
  await page.getByLabel("Account alias", { exact: true }).fill("fixture");
  await page.getByRole("button", { name: "Capture checkpoint" }).click();
  await expect(page.getByText("Physical wallet row absent")).toBeVisible();
  const download = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Export redacted checkpoint" })
    .click();
  expect((await download).suggestedFilename()).toBe(
    "synthetic-checkpoint-7130efc0-5810-466c-a101-a24cc526dcf7.json",
  );
});
test("operator edits a private version with a server preview and compares history", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const summary = {
    base: "12.04585",
    stress: "20.4389625",
    fee: "2.064",
    margin: "0.712",
    complete: true,
    capacity: true,
    gated: true,
  };
  const v1 = {
    id: "first",
    version: 1,
    plan: demo,
    date: "2026-11-23",
    editor: "import",
    state: "draft",
    summary,
  };
  const versions = [v1];
  let latestPreview = "",
    writes = 0;
  await page.route("**/v1/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    let data: unknown = {};
    if (path.endsWith("/auth/me"))
      data = { user: { id: "operator", name: "Reviewer", role: "operator" } };
    else if (path.endsWith("/csrf")) data = { csrfToken: "fixture" };
    else if (path.endsWith("/workspace"))
      data = {
        versions,
        roles: ["catalog_editor"],
        featureStatus: demo.readiness,
        template: demo,
        cards: [
          {
            version: 1,
            card: { source: "fixture" },
            date: "2026-11-23",
            reason: "test rate",
          },
        ],
        events: [],
      };
    else if (path.endsWith("/preview")) {
      const p = route.request().postDataJSON() as PlanInput;
      latestPreview = p.price;
      const base: Result["base"] = {
        lines: [],
        capacity: [],
        missing: [],
        warnings: [],
        complete: true,
        knownCostFloor: "12.04585",
        providerInfra: "12.04585",
        fee: "2.064",
        knownTotalFloor: "14.10985",
        total: "14.10985",
        grossMargin: null,
        contribution: "34.89015",
        contributionMargin: null,
        effectiveFee: null,
        minimumPrice: null,
      };
      data = {
        base,
        stress: base,
        asOf: p.asOf,
        rateVersion: 1,
        proposedCredits: "7020",
        observations: "780",
        featureWarnings: [],
        sensitivity: [],
        actualReconciledCost: null,
      };
    } else if (path.endsWith("/drafts")) {
      const body = route.request().postDataJSON();
      expect(body.previous).toBe("first");
      expect(body).not.toHaveProperty("calculation");
      versions.push({ ...v1, id: "second", version: 2, plan: body.plan });
      writes++;
      data = { id: "second" };
    }
    await route.fulfill({ json: { success: true, data } });
  });
  await page.goto("/operator#meter");
  await page.getByRole("button", { name: "brand-49 · v1" }).click();
  await expect(
    page.getByRole("button", { name: "Schedule publication" }),
  ).toBeDisabled();
  await expect(
    page
      .getByRole("combobox", { name: "studio · gated", exact: true })
      .locator("option"),
  ).toHaveCount(2);
  await page.getByLabel("USD price per customer").fill("50.01");
  await expect.poll(() => latestPreview).toBe("50.01");
  await page.getByLabel("Change or decision reason").fill("Adjust draft price");
  await page.getByRole("button", { name: "Save draft version" }).click();
  await expect.poll(() => writes).toBe(1);
  await expect(
    page.getByRole("heading", { name: "brand-49 · v2" }),
  ).toBeVisible();
  await page
    .getByRole("combobox", { name: "Compare with version" })
    .selectOption("first");
  await expect(
    page.getByRole("cell", { name: "50.01", exact: true }),
  ).toBeVisible();
  await page.getByLabel("Include earlier versions").check();
  await expect(
    page.getByRole("button", { name: "brand-49 · v1" }),
  ).toBeVisible();
  expect(errors).toEqual([]);
});
