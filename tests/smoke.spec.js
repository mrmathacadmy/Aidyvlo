const { test, expect } = require("@playwright/test");

test("target page opens successfully", async ({ page, baseURL }) => {
  const response = await page.goto(baseURL, { waitUntil: "domcontentloaded" });
  expect(response, "The browser did not receive a page response").not.toBeNull();
  expect(response.status(), "The target returned an HTTP error").toBeLessThan(400);
  await expect(page.locator("body")).toBeVisible();
  const text = (await page.locator("body").innerText()).trim();
  expect(text.length, "The page appears empty").toBeGreaterThan(0);
});

test("page has no uncaught JavaScript errors during initial load", async ({ page, baseURL }) => {
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.goto(baseURL, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(1200);
  expect(errors, errors.join("\n")).toEqual([]);
});

test("mobile viewport renders the page", async ({ page, baseURL }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(baseURL, { waitUntil: "domcontentloaded" });
  await expect(page.locator("body")).toBeVisible();
  const metrics = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    content: document.documentElement.scrollWidth
  }));
  expect(metrics.content, "Horizontal overflow detected on mobile").toBeLessThanOrEqual(metrics.viewport + 12);
});

test("page exposes a title and usable interactive controls", async ({ page, baseURL }) => {
  await page.goto(baseURL, { waitUntil: "domcontentloaded" });
  const title = (await page.title()).trim();
  expect(title.length, "Page title is missing").toBeGreaterThan(0);
  const controls = await page.locator("a[href], button, input, select, textarea").count();
  expect(controls, "No links, buttons, or form controls found").toBeGreaterThan(0);
});
