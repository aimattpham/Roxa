import { expect, test } from "@playwright/test";

test("Roxa boots with zero uncaught page errors", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(err.message));

  await page.goto("/", { waitUntil: "domcontentloaded" });
  await expect(page.locator("body")).toBeVisible();
  const bodyText = await page.locator("body").innerText();
  expect(bodyText.length).toBeGreaterThan(20);

  // Enforce Roxa's zero-typing contract: no text inputs or textareas rendered
  const textInputs = await page.locator('input[type="text"], textarea').count();
  expect(textInputs).toBe(0);

  expect(errors).toEqual([]);
});
