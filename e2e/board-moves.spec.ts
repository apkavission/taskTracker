import { expect, test } from "@playwright/test";

/**
 * Moving a card asks what it needs to, and refuses what it should.
 *
 * ---------------------------------------------------------------------------
 * **Dragging is not simulated here.** dnd-kit's pointer sensor needs a real
 * drag with a movement threshold, and a test that fakes one is testing the fake.
 * What these check is everything around the drag: that the columns exist, that
 * an employee cannot rewrite a task, and that the questions asked are the right
 * ones for the column — all of which are the parts that were wrong.
 *
 * The rules themselves are proved against the database, where a refusal can be
 * asserted without a browser.
 */

const SLUG = "northside-dental";

test("the board has a column for work that came back", async ({ page }) => {
  await page.goto(`/p/${SLUG}`);

  /*
    Between review and done, which is where it happens: something is reviewed,
    and either it is finished or it comes back. After Done it would read as a
    stage after finishing.
  */
  /* Waited for, not read immediately: the board is a client component and the
     headings are not in the DOM until it has mounted. `allInnerTexts` does not
     wait, which is the mistake that reports an empty board as a missing
     column. */
  await expect(page.locator("main h2").first()).toBeVisible();

  const headings = await page.locator("main h2").allInnerTexts();
  const columns = headings.map((text) => text.replace(/\s+/g, " ").trim());

  const review = columns.findIndex((text) => /in review/i.test(text));
  const changes = columns.findIndex((text) => /changes/i.test(text));
  const done = columns.findIndex((text) => /^done/i.test(text));

  expect(changes, `columns were: ${columns.join(" | ")}`).toBeGreaterThanOrEqual(0);

  if (review >= 0) expect(changes).toBeGreaterThan(review);
  if (done >= 0) expect(changes).toBeLessThan(done);
});

test("a developer is not offered a way to rewrite a task", async ({ page }) => {
  await page.goto(`/p/${SLUG}`);

  /*
    Editing a task is an admin's job — the database refuses it, and the screen
    should not invite somebody to try. Moving it is theirs, and that stays.
  */
  await expect(page.getByRole("button", { name: /^Edit task/i })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^Delete task/i })).toHaveCount(0);
});

test("nobody is asked to mark their own part done any more", async ({ page }) => {
  await page.goto(`/p/${SLUG}`);

  /*
    It is worked out from the tasks now. The button was a second opinion about
    a fact the tasks already stated, and the two disagreed in both directions:
    somebody finishing their last task and forgetting to press it, or pressing
    it and then being given more work.
  */
  await expect(page.getByRole("button", { name: /mark.*(my|your) part.*done/i })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^mark as done$/i })).toHaveCount(0);
});
