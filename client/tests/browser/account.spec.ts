import { expect, test } from "@playwright/test";

test("account details and sign out work without a project", async ({ page }) => {
  let signedOut = false;
  await page.route("**/v1/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    let data: unknown = {};
    if (path === "/v1/auth/me") data = { user: { id: "user-1", name: "Test Person", email: "person@example.test" } };
    else if (path === "/v1/projects") data = { projects: [], nextCursor: null };
    else if (path === "/v1/auth/csrf") data = { csrfToken: "test-csrf" };
    else if (path === "/v1/auth/logout") signedOut = true;
    await route.fulfill({ json: { success: true, data } });
  });
  await page.goto("/account");
  await expect(page.getByRole("heading", { name: "Your account, at a glance." })).toBeVisible();
  await expect(page.getByRole("main").getByText("person@example.test").first()).toBeVisible();
  await expect(page.getByRole("link", { name: "Reset password" })).toHaveAttribute("href", "/forgot-password");
  await expect(page.getByRole("main").getByRole("link", { name: "Billing & credits" })).toHaveCount(0);
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/login$/);
  expect(signedOut).toBe(true);
});
