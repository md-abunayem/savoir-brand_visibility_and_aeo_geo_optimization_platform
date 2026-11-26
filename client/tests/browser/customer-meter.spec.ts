import { test, expect } from "@playwright/test";
const plan = {
  slug: "example-brand",
  segment: "individual_brand",
  version: 2,
  label: "Evaluation",
  price: "5.00",
  currency: "GBP",
  cadence: "one_time",
  credits: 288,
  cycles: 8,
  responses: 32,
  pages: 10,
  documents: 0,
  scans: 0,
  reviews: 0,
  brands: 1,
  seats: 1,
  features: [{ key: "studio", access: "planned", readiness: "gated" }],
};
test("mobile price comparison supports keyboard tabs, currency, cadence and explicit readiness", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.route("**/v1/billing/meter/catalog", (r) =>
    r.fulfill({
      json: {
        success: true,
        data: [
          plan,
          {
            ...plan,
            slug: "agency-example",
            segment: "agency_company",
            label: "Agency example",
            price: "1499",
            currency: "JPY",
            cadence: "monthly",
          },
        ],
      },
    }),
  );
  await page.goto("/pricing");
  await expect(page.getByText(/GBP.*5\.00/)).toBeVisible();
  await expect(page.getByText(/one-time pass/)).toBeVisible();
  await expect(page.getByText(/studio.*Planned.*gated/)).toBeVisible();
  const brands = page.getByRole("tab", { name: "Individual Brands" });
  await brands.focus();
  await page.keyboard.press("ArrowRight");
  const agency = page.getByRole("tab", { name: "Agencies & Companies" });
  await expect(agency).toBeFocused();
  await expect(agency).toHaveAttribute("aria-selected", "true");
  await expect(
    page.getByRole("tabpanel", { name: "Agencies & Companies" }),
  ).toContainText(/JPY.*1,499.*per month/);
  await expect(page.getByRole("heading", { name: "Evaluation" })).toHaveCount(
    0,
  );
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.keyboard.press("Home");
  await expect(brands).toBeFocused();
  if (process.env.METER_QA_CAPTURE)
    await page.screenshot({
      path: "../output/stage4-pricing-mobile-fixture.png",
      fullPage: true,
    });
});
test("an unpublished catalog displays an empty state for each audience", async ({
  page,
}) => {
  await page.route("**/v1/billing/meter/catalog", (r) =>
    r.fulfill({ json: { success: true, data: [] } }),
  );
  await page.goto("/pricing");
  await expect(page.getByRole("status")).toContainText(
    "No Meter plans are published for Individual Brands",
  );
  await page.getByRole("tab", { name: "Agencies & Companies" }).click();
  await expect(page.getByRole("status")).toContainText(
    "No Meter plans are published for Agencies & Companies",
  );
});
test("billing reads show exhaustion, pending work and uncertainty without invoking checkout or initializing billing", async ({
  page,
}) => {
  const tenantId = "22222222-2222-4222-8222-222222222222",
    id = "11111111-1111-4111-8111-111111111111";
  const calls: string[] = [];
  const usage = {
    tenantId,
    asOf: "2026-11-24T00:00:00Z",
    windowStart: "2026-10-25T00:00:00Z",
    planVersion: null,
    subscription: null,
    balance: { available: 0, reserved: 1, used: 1 },
    crawl: null,
    projects: 1,
    seats: 2,
    daysRemaining: 0,
    lowBalance: true,
    usage: [
      {
        project_id: id,
        project: "Client A",
        engine: "gemini",
        queued: 1,
        processing: 0,
        used: 1,
      },
    ],
  };
  await page.route("**/v1/**", async (r) => {
    const path = new URL(r.request().url()).pathname;
    calls.push(path);
    if (path.endsWith("/meter/export")) {
      await r.fulfill({
        headers: {
          "Content-Disposition":
            "attachment; filename=savoir-usage-2026-11-24.json",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ schemaVersion: 1, ...usage }),
      });
      return;
    }
    let data: unknown = [];
    if (path.endsWith("/auth/me"))
      data = { user: { id: "owner", name: "Owner" } };
    else if (path === "/v1/projects")
      data = {
        projects: [
          {
            id,
            tenantId,
            brandName: "Client A",
            status: "active",
            domain: "a.example",
          },
        ],
        nextCursor: null,
      };
    else if (path.endsWith("/meter")) data = usage;
    else if (path.endsWith("/health")) data = { credits: usage.balance };
    else if (path.endsWith("/csrf")) data = { csrfToken: "fixture" };
    else if (path.endsWith("/quote"))
      data = {
        rows: [],
        credits: 0,
        features: { pages: 4 },
        featureCharge: null,
        expiresAt: new Date(Date.now() + 300000).toISOString(),
      };
    await r.fulfill({ json: { success: true, data } });
  });
  await page.goto("/billing");
  await expect(page.getByText("Monitoring credits exhausted.")).toBeVisible();
  await expect(
    page.getByRole("table", { name: "Monitoring usage and pending jobs" }),
  ).toContainText(/Client A.*gemini.*110/);
  await expect(
    page.getByText(/Effective Meter plan version.*Unassigned/),
  ).toBeVisible();
  await page.getByText("Estimate feature usage").click();
  await page.getByRole("spinbutton", { name: "Crawl pages" }).fill("4");
  await expect(
    page.getByRole("region", { name: "Pre-run quote" }),
  ).toContainText("final feature usage and charge are unconfirmed");
  if (process.env.METER_QA_CAPTURE)
    await page.screenshot({
      path: "../output/stage4-usage-fixture.png",
      fullPage: true,
    });
  const download = page.waitForEvent("download");
  await page
    .getByRole("link", { name: "Export usage snapshot (JSON)" })
    .click();
  expect((await download).suggestedFilename()).toBe(
    "savoir-usage-2026-11-24.json",
  );
  expect(
    calls.some((s) => /billing.*\/(overview|checkout|portal)$/.test(s)),
  ).toBe(false);
});
