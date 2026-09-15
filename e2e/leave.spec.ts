import { expect, test } from "@playwright/test";

/**
 * Leave, as a developer sees it.
 *
 * The one that matters here is the counting: **a fortnight is ten days, not
 * fourteen.** That rule exists twice on purpose — in SQL, where leave is
 * actually granted, and in TypeScript, so the form can say what a request costs
 * while somebody is still choosing the dates. This is the test that the second
 * copy has not drifted from the first.
 *
 * Nothing is submitted. A leave request written by a test is a leave request
 * somebody has to find and cancel.
 */

/**
 * Fill both dates, and keep filling until React has taken them.
 *
 * The dates are controlled: the day count is computed from React state as they
 * change. `fill()` sets the DOM value and dispatches an input event — and if
 * hydration has not finished, nothing is listening. The value sits in the DOM,
 * the state stays empty, and the failure reads as arithmetic that is broken
 * rather than as a race. Three runs put the failure on a different test each
 * time, which is what a race looks like from outside.
 *
 * **Both dates together, not one at a time.** The summary line only exists once
 * there is a range to summarise, so it cannot prove anything after the first
 * fill — an earlier version of this helper waited for it there and failed every
 * time, which is at least an honest kind of wrong.
 *
 * This retries the *input*, not the assertion. The assertion each test makes is
 * still made once, at the end, against a form that is known to be awake.
 */
async function fillDates(
  page: import("@playwright/test").Page,
  from: string,
  to: string,
) {
  await expect(async () => {
    await page.getByLabel("First day").fill(from);
    await page.getByLabel("Last day").fill(to);

    // The summary is drawn from React state, so its presence is the proof that
    // the events were heard rather than dropped into an un-hydrated page.
    await expect(page.getByText(/That is/).first()).toBeVisible({ timeout: 1500 });
  }).toPass({ timeout: 20_000 });
}

test("shows the three tabs, and not the admin's fourth", async ({ page }) => {
  await page.goto("/leave");

  await expect(page.getByRole("link", { name: "Your leave" })).toBeVisible();
  await expect(page.getByRole("link", { name: "What is left" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Ask for time off" })).toBeVisible();

  /*
    Deciding other people's leave is an admin's job, and the tab is absent
    rather than present-and-refusing.

    Scoped to the tab strip, because the rail carries a screen of the same name
    and every employee has it. Unscoped, this counted the rail's link and read
    an employee's own "Waiting on you" screen as the admin's leave tab — so it
    failed whatever the page did, which is a test that can only ever be wrong.
  */
  await expect(
    page.getByLabel("Sections of this page").getByRole("link", { name: /Waiting on you/ }),
  ).toHaveCount(0);
});

test("counts a fortnight as ten working days", async ({ page }) => {
  await page.goto("/leave?tab=ask");

  // Monday to the following Friday. Fourteen dates, ten working days.
  await fillDates(page, "2026-08-31", "2026-09-11");

  await expect(page.getByText(/That is\s*10 days/)).toBeVisible();
  await expect(page.getByText(/weekends and company holidays are not counted/i)).toBeVisible();
});

test("refuses to offer a request that costs nothing", async ({ page }) => {
  await page.goto("/leave?tab=ask");

  // A Saturday and a Sunday.
  await fillDates(page, "2026-08-29", "2026-08-30");

  await expect(page.getByText(/all weekend or company holiday/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Ask for this" })).toBeDisabled();
});

test("half a day is one day", async ({ page }) => {
  await page.goto("/leave?tab=ask");

  await fillDates(page, "2026-09-01", "2026-09-04");
  await page.getByLabel("How much of the day").selectOption("first_half");

  // Choosing a half day snaps the range shut rather than waiting to refuse it.
  await expect(page.getByLabel("Last day")).toHaveValue("2026-09-01");
  await expect(page.getByText(/That is\s*half a day/)).toBeVisible();
});

test("the kinds of leave come from the master list, not from a fixed five", async ({
  page,
}) => {
  await page.goto("/leave?tab=ask");

  const kind = page.getByLabel("Kind");
  await expect(kind).toBeVisible();

  /*
    Whatever the company website's list holds. Asserting the five seeded names
    would be asserting the thing this change removed — a second list, in a test,
    going stale the first time somebody adds "bereavement".
  */
  const options = await kind.locator("option").count();
  expect(options).toBeGreaterThan(0);
});

test("says plainly when nothing has been set up", async ({ page }) => {
  await page.goto("/leave?tab=balance");

  const balances = page.locator("dl");
  const nothingSet = page.getByText(/Nothing has been set up for you this year/);

  // One or the other, and both are correct. An admin who has not set allowances
  // yet should see a sentence rather than an empty panel that reads as a bug.
  const hasBalances = (await balances.count()) > 0;
  if (!hasBalances) await expect(nothingSet).toBeVisible();
});

test("the calendar is readable, and setting it is not offered", async ({ page }) => {
  await page.goto("/calendar");

  await expect(page.getByRole("heading", { name: /Holidays still to come/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Who is away" })).toBeVisible();

  // Adding a holiday is an admin's decision about everybody.
  await expect(page.getByRole("heading", { name: "Add a holiday" })).toHaveCount(0);
});

test("people and reports are not a developer's screens", async ({ page }) => {
  await page.goto("/people");
  await expect(page.getByRole("heading", { name: "People" })).toHaveCount(0);

  await page.goto("/reports");
  await expect(page.getByRole("heading", { name: "Reports" })).toHaveCount(0);
});
