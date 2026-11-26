import { expect, test } from "@playwright/test";

test("operator dashboard presents the website content section", async ({ page }) => {
  const errors: string[] = [];
  const requestedPaths: string[] = [];
  const project = { id: "11111111-1111-4111-8111-111111111111", tenantId: "22222222-2222-4222-8222-222222222222", tenantName: "Savoir", brandName: "Savoir", domain: "savoir.test", status: "active" };
  page.on("pageerror", (error) => errors.push(error.message));
  await page.route("**/v1/**", async (route) => {
    const url = new URL(route.request().url());
    requestedPaths.push(url.pathname);
    let data: unknown = [];
    if (url.pathname === "/v1/auth/me") data = { user: { id: "u", name: "Admin", email: "admin@example.test", role: "operator" } };
    else if (url.pathname === "/v1/projects") data = { projects: [project], nextCursor: null };
    else if (url.pathname === "/v1/operator/tenants") data = { tenants: [{ id: project.tenantId, name: "Savoir", status: "active", planTier: "growth", subscriptionStatus: "active", availableCredits: 200, availableCrawlCredits: 100, projectCount: 1, memberCount: 1, createdAt: "2026-01-01T00:00:00.000Z" }], totalCount: 1 };
    else if (url.pathname === "/v1/operator/queues") data = [{ queueName: "monitoring", waiting: 1, active: 0, failed: 2, completedToday: 3, status: "healthy" }];
    else if (url.pathname === "/v1/operator/audit-logs") data = [];
    else if (url.pathname === "/v1/operator/marketing-project") data = { projectId: project.id };
    else if (url.pathname.endsWith("/studio")) data = { drafts: [], connections: [], media: [], deliveries: [], publishingEnabled: false };
    await route.fulfill({ json: { success: true, data } });
  });
  await page.goto("/operator");
  await expect(page.getByRole("heading", { name: "Platform overview", exact: true }).first()).toBeVisible();
  await expect(page.getByText("Failed jobs", { exact: true })).toBeVisible();
  expect(requestedPaths).not.toContain("/v1/projects");
  await page.screenshot({ path: "test-results/operator-desktop.png", fullPage: true });
  await page.getByRole("navigation", { name: "Admin navigation" }).getByRole("button", { name: "Website content", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Add a website update" })).toBeVisible();
  expect(errors).toEqual([]);
});

test("operator dashboard remains usable on mobile", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route("**/v1/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    let data: unknown = [];
    if (path === "/v1/auth/me") data = { user: { id: "u", name: "Admin", email: "admin@example.test", role: "operator" } };
    else if (path === "/v1/projects") data = { projects: [{ id: "p", tenantId: "t", tenantName: "Savoir", brandName: "Savoir", domain: "savoir.test", status: "active" }], nextCursor: null };
    else if (path === "/v1/operator/tenants") data = { tenants: [], totalCount: 0 };
    await route.fulfill({ json: { success: true, data } });
  });
  await page.goto("/operator");
  await expect(page.getByRole("heading", { name: "Platform overview", exact: true }).first()).toBeVisible();
  await page.getByRole("button", { name: "Open admin navigation" }).click();
  const navigation = page.getByRole("navigation", { name: "Admin navigation" });
  for (const name of ["Overview", "Organizations", "Operations & alerts", "Audit log", "Website content"]) {
    await expect(navigation.getByRole("button", { name, exact: true })).toBeVisible();
  }
  await page.getByRole("complementary", { name: "Platform administration" }).getByRole("button", { name: "Close admin navigation" }).click();
  await page.screenshot({ path: "test-results/operator-mobile.png", fullPage: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test("admin sign-in returns to the operator dashboard", async ({ page }) => {
  await page.route("**/v1/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    let data: unknown = {};
    if (path === "/v1/auth/csrf") data = { csrfToken: "test-token" };
    else if (path === "/v1/auth/me") data = { user: { id: "u", name: "Admin", email: "admin@example.test", role: "operator" } };
    else if (path === "/v1/operator/tenants") data = { tenants: [], totalCount: 0 };
    else if (path.startsWith("/v1/operator/")) data = [];
    await route.fulfill({ json: { success: true, data } });
  });
  await page.goto("/operator/login");
  await page.getByLabel("Email address").fill("admin@example.test");
  await page.getByLabel("Password").fill("example-password");
  await page.getByRole("button", { name: "Sign in to admin" }).click();
  await expect(page).toHaveURL(/\/operator$/);
  await expect(page.getByRole("heading", { name: "Platform overview", exact: true }).first()).toBeVisible();
});

test("customer accounts cannot open platform administration", async ({ page }) => {
  let operatorRequests = 0;
  await page.route("**/v1/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.startsWith("/v1/operator")) operatorRequests++;
    await route.fulfill({ json: { success: true, data: { user: { id: "customer", name: "Customer", email: "customer@example.test" } } } });
  });
  await page.goto("/operator");
  await expect(page.getByRole("heading", { name: "Platform access required" })).toBeVisible();
  expect(operatorRequests).toBe(0);
  await expect(page.getByRole("navigation", { name: "Admin navigation" })).toHaveCount(0);
});

test("content library filters and publishes drafts, and its section survives reload", async ({ page }) => {
  let published = false;
  const item = { id: "11111111-1111-4111-8111-111111111111", title: "A Savoir update", description: "A useful post", platform: "linkedin", sourceUrl: "https://www.linkedin.com/company/savoir-software/", imageUrl: null };
  await page.route("**/v1/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    let data: unknown = [];
    if (path === "/v1/auth/me") data = { user: { id: "u", name: "Admin", email: "admin@example.test", role: "operator" } };
    else if (path === "/v1/auth/csrf") data = { csrfToken: "test-token" };
    else if (path === "/v1/operator/tenants") data = { tenants: [], totalCount: 0 };
    else if (path === "/v1/operator/website-content") data = [{ ...item, published }];
    else if (path.startsWith("/v1/operator/website-content/")) { published = route.request().postDataJSON().published; data = { id: item.id }; }
    await route.fulfill({ json: { success: true, data } });
  });
  await page.goto("/operator#publishing");
  await expect(page.getByRole("heading", { name: "Website updates", exact: true })).toBeVisible();
  await page.getByLabel("Search updates").fill("missing");
  await expect(page.getByText("No matching updates")).toBeVisible();
  await page.getByLabel("Search updates").fill("Savoir");
  await page.getByRole("button", { name: "Publish", exact: true }).click();
  await expect(page.getByText("Update published on your website.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Unpublish", exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { name: "Website updates", exact: true })).toBeVisible();
});

test("operations distinguishes reporting, disabled, and unavailable workers", async ({ page }) => {
  await page.route("**/v1/**", async route => {
    const path = new URL(route.request().url()).pathname;
    let data: unknown = [];
    if (path === "/v1/auth/me") data = { user: { id: "u", name: "Admin", email: "admin@example.test", role: "operator" } };
    else if (path === "/v1/operator/tenants") data = { tenants: [], totalCount: 0 };
    else if (path === "/v1/operator/workers") data = [
      { name: "monitoring", status: "running", instances: 1, lastHeartbeat: "2026-01-01T00:00:00.000Z" },
      { name: "technical-audit", status: "not_reporting", instances: 0, lastHeartbeat: null },
      { name: "email", status: "disabled", instances: 0, lastHeartbeat: null },
      { name: "publishing", status: "unavailable", instances: null, lastHeartbeat: null },
    ];
    await route.fulfill({ json: { success: true, data } });
  });
  await page.goto("/operator#queues");
  await expect(page.getByRole("heading", { name: "Background workers" })).toBeVisible();
  await expect(page.getByText("2 workers need attention")).toBeVisible();
  await expect(page.getByText("Disabled by configuration")).toBeVisible();
  await expect(page.getByText("Not reporting", { exact: true })).toBeVisible();
  await expect(page.getByText("Status could not be checked")).toBeVisible();
});
