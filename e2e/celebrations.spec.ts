import { expect, test } from "@playwright/test";

/**
 * Birthdays and work anniversaries on the calendar.
 *
 * ---------------------------------------------------------------------------
 * **Nothing here sends a greeting.** The sending is covered against the
 * database, where it can be rolled back; a browser test that sent one would put
 * a real message in a real colleague's thread on every run, and this codebase's
 * standard — written into `client.spec.ts` — is that a message written by a
 * test is a message somebody has to read and wonder about.
 *
 * What is asserted here is what only a browser can see: that the control is
 * offered for other people and absent on your own row.
 */

test("shows what is coming up, above the holidays", async ({ page }) => {
  await page.goto("/calendar");

  const section = page.locator("section").filter({ hasText: "Coming up" }).first();
  await expect(section).toBeVisible();

  /*
    Above the holidays, which is a decision rather than an accident. A holiday
    is still there next week; a birthday is only useful on the day, so the one
    thing that expires must not be the thing people scroll past.
  */
  const headings = await page.locator("main h2").allInnerTexts();
  const comingUp = headings.findIndex((text) => text.includes("Coming up"));
  const holidays = headings.findIndex((text) => text.includes("Holidays"));

  expect(comingUp).toBeGreaterThanOrEqual(0);
  if (holidays >= 0) expect(comingUp).toBeLessThan(holidays);
});

test("offers nothing to say to yourself", async ({ page }) => {
  await page.goto("/calendar");

  const section = page.locator("section").filter({ hasText: "Coming up" }).first();
  await expect(section).toBeVisible();

  const me = await page.getByTestId("signed-in-name").innerText();

  const mine = section.locator("li").filter({ hasText: me });

  if ((await mine.count()) === 0) {
    test.skip(true, "this account has no date set, so it has no row here");
  }

  /*
    Absent, not disabled. A greyed-out "Say something" on your own birthday is
    a joke that lands once and is then just a broken-looking button.
  */
  await expect(mine.getByRole("button", { name: "Say something" })).toHaveCount(0);
});

test("the greeting is filled in, and editable", async ({ page }) => {
  await page.goto("/calendar");

  const section = page.locator("section").filter({ hasText: "Coming up" }).first();
  const offer = section.getByRole("button", { name: "Say something" }).first();

  if ((await offer.count()) === 0) {
    test.skip(true, "nobody else has a date set");
  }

  await offer.click();

  const box = section.getByRole("textbox").first();
  await expect(box).toBeVisible();

  /*
    A suggestion, not a fixed sentence. A system that sends the same words
    every time teaches people to ignore it; an empty box makes saying the
    obvious thing cost more than it is worth.
  */
  const suggested = await box.inputValue();
  expect(suggested.length).toBeGreaterThan(0);
  await expect(box).toBeEditable();

  // Nothing is sent. Closing the page leaves no trace.
});
