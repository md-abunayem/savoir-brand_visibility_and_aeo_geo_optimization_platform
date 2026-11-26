import { expect, test } from "@playwright/test";

test("published updates appear on the landing page and can be filtered", async ({ page }) => {
  await page.route("**/v1/website-content", route => route.fulfill({ json: { success: true, data: [
    { id: "one", platform: "instagram", title: "Our first update", description: "From Savoir", sourceUrl: "https://www.instagram.com/savoir.software/", imageUrl: null },
    { id: "two", platform: "linkedin", title: "A LinkedIn update", description: "More news", sourceUrl: "https://www.linkedin.com/company/savoir-software/", imageUrl: null },
  ] } }));
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Latest from Savoir" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Our first update" })).toBeVisible();
  await page.getByRole("link", { name: "View all updates" }).click();
  await page.getByLabel("Filter by platform").selectOption("linkedin");
  await expect(page.getByRole("heading", { name: "A LinkedIn update" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Our first update" })).toHaveCount(0);
});

test("landing page hides the section when there are no updates", async ({ page }) => {
  await page.route("**/v1/website-content", route => route.fulfill({ json: { success: true, data: [] } }));
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Latest from Savoir" })).toHaveCount(0);
});
