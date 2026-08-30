import { expect, test } from "@playwright/test";

/**
 * The working day, as the person living in it.
 *
 * **Nothing here presses the clock.** These run against the owner's real
 * database, and clocking in would write a genuine attendance row for a real
 * employee on a real date — a test that leaves evidence of a day somebody did
 * not work is worse than no test. What is checked is everything around the
 * press: that the tabs are there, that the state is stated, and that the refusal
 * is announced *before* anybody tries.
 */

test("has the three tabs the owner asked for, and the tab is in the URL", async ({ page }) => {
  await page.goto("/day");

  await expect(page.getByRole("link", { name: "Clock in and out" })).toBeVisible();
  await expect(page.getByRole("link", { name: /What you did today/ })).toBeVisible();
  await expect(page.getByRole("link", { name: "Everything so far" })).toBeVisible();

  await page.getByRole("link", { name: "Everything so far" }).click();

  // In the URL, not in browser state: a refresh has to come back to the same
  // place, and a tab has to be something you can send somebody.
  await expect(page).toHaveURL(/tab=history/);
});

test("says where the day stands", async ({ page }) => {
  await page.goto("/day");

  const states = page.getByText(
    /Not started yet|You are clocked in|Finished for today/,
  );
  await expect(states.first()).toBeVisible();
});

test("warns about the write-up before anybody tries to finish", async ({ page }) => {
  await page.goto("/day");

  /*
    Either the warning is showing (clocked in, nothing written up) or the day has
    not started. Both are correct; what must never happen is a Finish button that
    looks pressable and then refuses.
  */
  const heading = await page
    .getByText(/Not started yet|You are clocked in|Finished for today/)
    .first()
    .innerText();

  if (heading.includes("You are clocked in")) {
    const finish = page.getByRole("button", { name: /Finish for the day/ });
    await expect(finish).toBeVisible();

    // Disabled is fine and expected before anything is written up — but then the
    // reason has to be on the screen, not behind the click.
    if (!(await finish.isEnabled())) {
      await expect(page.getByText("Write up the day first").first()).toBeVisible();
    }
  } else if (heading.includes("Not started yet")) {
    await expect(page.getByRole("button", { name: /Start the day/ })).toBeVisible();
  } else {
    // Already finished: no button at all, and a sentence saying why.
    await expect(page.getByText("Nothing more to do today.")).toBeVisible();
  }
});

test("looks back over a day, a month and a year", async ({ page }) => {
  await page.goto("/day?tab=history");

  await expect(page.getByRole("link", { name: "This month" })).toBeVisible();
  // Exact, because "What you did today" is a tab on the same screen.
  await expect(page.getByRole("link", { name: "Today", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "This year" })).toBeVisible();

  await page.getByRole("link", { name: "This year" }).click();
  await expect(page).toHaveURL(/range=year/);

  // The range must survive the switch, and the tab must survive the range.
  await expect(page).toHaveURL(/tab=history/);
});

test("today's write-up is on its own tab", async ({ page }) => {
  await page.goto("/day?tab=today");

  await expect(page.getByRole("heading", { name: "What you did today" })).toBeVisible();
});
