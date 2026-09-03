import { expect, test } from "@playwright/test";

/**
 * Where people clocked in, shown to whoever manages them.
 *
 * ---------------------------------------------------------------------------
 * All of this was already being recorded — coordinates, distance from the
 * workplace, a verdict — and reached no screen. The check that produced it
 * refuses a clock-in outside the fence, so it was doing real work and reporting
 * it nowhere.
 *
 * These run as the admin, because Reports is an admin's screen.
 */

test("the attendance tab lists every day, not just a count", async ({ page }) => {
  await page.goto("/reports");

  await expect(page.getByRole("heading", { name: "Reports" })).toBeVisible();

  /* The per-person summary was there before; this is the detail under it. */
  await expect(
    page.getByRole("heading", { name: "Every day, and where" }),
  ).toBeVisible();

  /*
    And it has rows.

    Without this the whole file passed on an empty table: the query had an
    ambiguous join, returned nothing, drew "nobody clocked in", and three tests
    agreed with it. A test that cannot tell "no data" from "the query is
    broken" is worse than no test.
  */
  const rows = page.locator("table").last().locator("tbody tr");
  await expect(rows.first()).toBeVisible();
});

test("a distance is never shown without the radius it was measured against", async ({
  page,
}) => {
  await page.goto("/reports");

  const table = page.locator("table").last();
  await expect(table).toBeVisible();

  const body = await table.innerText();

  /*
    "180 m" alone is a number somebody can read as anything; "180 m of 200" is
    a fact. If a reading ever appears without its fence, this is what catches
    it — and it catches it before somebody uses the number in a conversation.
  */
  const readings = body.match(/\d+ m(?! of)/g) ?? [];
  expect(readings, `a distance with no radius beside it: ${readings.join(", ")}`).toEqual(
    [],
  );
});

test("an unset workplace is explained, not drawn as a failure", async ({ page }) => {
  await page.goto("/reports");

  const table = page.locator("table").last();
  await expect(table).toBeVisible();

  const body = await table.innerText();

  /*
    Nothing was measured because nothing was configured. Reporting that as
    "Away" would turn a missing setting into somebody's misconduct — which is
    the whole reason the verdict has an `unchecked` value at all.
  */
  if (body.includes("No workplace set")) {
    await expect(
      page.getByText(/have no work address set/),
      "the count is not explained at the top",
    ).toBeVisible();
  }
});
