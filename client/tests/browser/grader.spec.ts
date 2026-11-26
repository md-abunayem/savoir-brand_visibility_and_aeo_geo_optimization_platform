import { test, expect } from "@playwright/test";

const token = "a".repeat(32);

test("failed shared reports display an error instead of rendering incomplete metrics", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.route("**/v1/grader/reports/*", route => route.fulfill({ json: { success: true, data: { status: "failed" } } }));
  await page.goto(`/grader/${token}`);
  await expect(page.getByRole("heading", { name: "Report Not Available" })).toBeVisible();
  await expect(page.getByText("This audit failed.", { exact: false })).toBeVisible();
  expect(errors).toEqual([]);
});

test("submits the chosen market and polls serially until a terminal status", async ({ page }) => {
  let submission: Record<string, unknown> = {};
  let polls = 0;
  let active = 0;
  let peak = 0;
  await page.route("**/v1/**", async route => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/v1/auth/csrf") return route.fulfill({ json: { success: true, data: { csrfToken: "test" } } });
    if (path === "/v1/grader/submit") {
      submission = route.request().postDataJSON();
      return route.fulfill({ json: { success: true, data: { shareToken: token, status: "pending", progress: 5 } } });
    }
    if (path === `/v1/grader/reports/${token}`) {
      polls++; active++; peak = Math.max(peak, active);
      await new Promise(resolve => setTimeout(resolve, 2200));
      active--;
      return route.fulfill({ json: { success: true, data: { shareToken: token, status: polls >= 2 ? "failed" : "running", progress: 60 } } });
    }
    return route.fulfill({ json: { success: true, data: null } });
  });
  await page.goto("/grader");
  await page.getByPlaceholder("e.g. Acme Corp").fill("Acme");
  await page.getByPlaceholder("e.g. acme.com").fill("acme.example");
  await page.getByRole("combobox").selectOption("GB");
  await page.getByRole("button", { name: "Run Free AI Audit" }).click();
  await expect(page.getByText("Audit execution failed.", { exact: false })).toBeVisible({ timeout: 30000 });
  expect(submission.country).toBe("GB");
  expect(peak).toBe(1);
  expect(polls).toBe(2);
});
