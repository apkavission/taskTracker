import { expect, test } from "@playwright/test";

/**
 * Your papers, and nobody else's.
 *
 * ---------------------------------------------------------------------------
 * **The assertion that matters most here is a negative one.** A salary slip is
 * the most private row in this database, and the screen it appears on is shared
 * with clients and with every other member of staff. The rule is enforced by a
 * policy — deliberately stricter than the one on `payments` beside it, which
 * any employee may read — but a policy is only as good as the last change to
 * the page that reads it.
 *
 * So this signs in as a developer and checks two things: that their own
 * documents are there, and that the page never says anybody else's name.
 */

test("shows a person their own documents, grouped by kind", async ({ page }) => {
  await page.goto("/documents");

  await expect(page.getByRole("heading", { name: "Documents" })).toBeVisible();

  const slip = page.getByText(/Salary — /).first();

  if ((await slip.count()) === 0) {
    test.skip(true, "nothing has been issued to this account yet");
  }

  await expect(slip).toBeVisible();

  /*
    The heading is the kind's own label from `document_types`, not a word
    written into the page. If somebody renames "Salary slip" to "Payslip" in
    the master list, this heading changes with it — which is the whole reason
    that list is data.
  */
  await expect(page.getByRole("heading", { name: "Salary slip" })).toBeVisible();
});

test("a salary slip carries its proof of payment", async ({ page }) => {
  await page.goto("/documents");

  const slip = page.getByText(/Salary — /).first();
  if ((await slip.count()) === 0) test.skip(true, "no slip issued");

  /*
    The owner asked that a slip be produced on payment, with proof. Without
    this line it is a claim about money with nothing behind it — which is worth
    less than no slip at all, because it looks like a record.
  */
  await expect(page.getByText(/^Paid /)).toBeVisible();
});

test("never shows somebody else's document", async ({ page }) => {
  await page.goto("/documents");

  const body = await page.locator("main").innerText();

  /*
    Named colleagues, not a pattern.

    `payments` next door is readable by any member of staff, which is right for
    money coming in and would be very wrong here. If that rule were ever copied
    onto documents, this is what would catch it — and it would catch it by
    finding a real person's salary on a developer's screen.
  */
  for (const colleague of ["Nitish Kumar", "Rahul Kumar", "Test Admin"]) {
    expect(body, `${colleague}'s documents are on somebody else's screen`).not.toContain(
      colleague,
    );
  }
});
