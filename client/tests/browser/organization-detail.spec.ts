import { expect, test } from "@playwright/test";
const id = "11111111-1111-4111-8111-111111111111";

test("organization details refresh after an audited status change", async ({ page }) => {
  let status = "active";
  await page.route("**/v1/**", async route => {
    const path = new URL(route.request().url()).pathname;
    let data: unknown = [];
    if (path === "/v1/auth/csrf") data = { csrfToken: "test" };
    else if (path.endsWith("/status")) { expect(route.request().postDataJSON().reason).toBe("Customer requested pause"); status = route.request().postDataJSON().status; data = { status }; }
    else if (path === `/v1/operator/tenants/${id}`) data = { tenant: { id, name: "Example organization", region: "us", status, created_at: "2026-01-01T00:00:00Z" }, projects: [{ id: "p", brand_name: "Example brand", domain: "example.test", status: "active" }], subscription: null, balances: { monitoring: { available: 100, reserved: 2, used: 5 }, crawl: { available: 50, used: 10 } }, ledger: [] };
    await route.fulfill({ json: { success: true, data } });
  });
  await page.goto(`/operator/organizations/${id}`);
  await expect(page.getByRole("heading", { name: "Example organization" })).toBeVisible();
  await expect(page.getByText("Example brand", { exact: true })).toBeVisible();
  await page.getByLabel("Reason").fill("Customer requested pause");
  await page.getByRole("button", { name: "Apply change" }).click();
  await expect(page.getByRole("status")).toContainText("recorded in the audit log");
  await expect(page.getByText("paused", { exact: true })).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("organization directory loads the next page", async ({ page }) => {
  await page.route("**/v1/**", async route => {
    const url = new URL(route.request().url()); let data: unknown = [];
    if (url.pathname === "/v1/auth/me") data = { user: { id: "u", name: "Admin", role: "operator" } };
    else if (url.pathname === "/v1/operator/tenants") data = { tenants: [{ id, name: url.searchParams.get("offset") === "25" ? "Second page organization" : "First page organization", status: "active", planTier: "starter", availableCredits: 0, availableCrawlCredits: 0, projectCount: 0, memberCount: 1 }], totalCount: 26 };
    await route.fulfill({ json: { success: true, data } });
  });
  await page.goto("/operator#tenants");
  await expect(page.getByRole("link", { name: "View details" })).toHaveAttribute("href", `/operator/organizations/${id}`);
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(page.getByText("Second page organization", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Next", exact: true })).toBeDisabled();
});
