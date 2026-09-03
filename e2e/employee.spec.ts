import { expect, test } from "@playwright/test";

const SLUG = "northside-dental";

/**
 * A developer on the project: can do the work, cannot decide who does it.
 */

test("knows it is a developer looking", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText(/You are here as Developer/)).toBeVisible();
});

test("can move work on a project they are on", async ({ page }) => {
  await page.goto(`/p/${SLUG}`);
  await expect(page.getByRole("button", { name: /^Move / }).first()).toBeVisible();
});

test("sees internal work, because they are staff", async ({ page }) => {
  await page.goto(`/p/${SLUG}`);
  await expect(page.getByText("Internal", { exact: true }).first()).toBeVisible();
});

test("cannot reach the team screen", async ({ page }) => {
  await page.goto(`/p/${SLUG}/team`);

  // Putting people on projects is the one thing an employee must never do for
  // themselves — everything else about least privilege follows from it.
  await expect(page.getByRole("heading", { name: "Team" })).toHaveCount(0);
});

test("cannot take work, drop it, or assign it", async ({ page }) => {
  await page.goto(`/p/${SLUG}`);
  await page.locator("main a[href^='/task/']").first().click();

  /*
    The owner's rule from 2026-08-30: work is given, not claimed.

    All three are absent rather than disabled. A disabled control is an
    advertisement for something you cannot have, and "take this" was the one
    that let a task end up owned by nobody on the day it mattered.
  */
  await expect(page.getByRole("button", { name: /Take this|Put this down/ })).toHaveCount(0);
  await expect(page.getByLabel("Assigned to")).toHaveCount(0);
});

test("can hand their own work to a colleague, and it does not move until accepted", async ({
  page,
}) => {
  await page.goto(`/p/${SLUG}`);

  /*
    A card that is actually theirs.

    The handover control only exists on work assigned to you, which is the whole
    point of it — so picking the first card on the board tests nothing except
    which task happens to sort first. The card carries the assignee's name, so
    that is what is matched on.
  */
  // Wait for the board before counting anything. `count()` does not wait, so
  // asking too early reports zero and the test skips itself on a board that was
  // about to render perfectly well — which is how a suite quietly stops testing.
  await expect(page.locator("main a[href^='/task/']").first()).toBeVisible();

  /*
    Whoever is signed in, read from the header rather than written down here.

    This matched "Rahul Kumar" — the person who happened to hold the test
    account when it was written. The day the suite ran as a different developer
    it found somebody else's card, clicked it, and failed looking for a
    handover button that correctly was not there: a broken test reported as a
    broken feature.
  */
  const who = await page.getByTestId("signed-in-name").innerText();

  const mine = page
    .locator("main li", { hasText: who })
    .locator("a[href^='/task/']")
    .first();

  if ((await mine.count()) === 0) {
    // Said out loud rather than passing quietly: a test that skips itself in
    // silence is a test nobody knows stopped running.
    test.skip(true, "No task is assigned to this developer, so there is none to hand over.");
  }

  await mine.click();

  const hand = page.getByRole("button", { name: "Hand this to somebody" });
  await hand.click();

  await expect(page.getByLabel("Hand it to")).toBeVisible();
  await expect(page.getByText(/stays assigned to you until they accept/)).toBeVisible();
});

test("can write an internal note", async ({ page }) => {
  await page.goto(`/p/${SLUG}`);
  await page.locator("main a[href^='/task/']").first().click();

  await expect(page.getByText(/Internal note/)).toBeVisible();
});

test("can record time against a task, and the form says minutes not a timer", async ({
  page,
}) => {
  await page.goto(`/p/${SLUG}`);
  await expect(page.locator("main a[href^='/task/']").first()).toBeVisible();
  await page.locator("main a[href^='/task/']").first().click();

  await expect(page.getByRole("heading", { name: /Time on this task/ })).toBeVisible();

  await page.getByRole("button", { name: "Record time" }).click();
  await expect(page.getByLabel("Minutes")).toBeVisible();

  // The day can be moved back, because the common case is remembering on
  // Thursday what Tuesday went on.
  await expect(page.getByLabel("Day")).toBeVisible();
});

test("can attach a file and talk about the project", async ({ page }) => {
  await page.goto(`/p/${SLUG}`);

  await expect(page.getByRole("heading", { name: "Files" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Attach something" })).toBeVisible();

  await expect(page.getByRole("heading", { name: "About this project" })).toBeVisible();
  await expect(page.getByText("Only the team sees this")).toBeVisible();
});

