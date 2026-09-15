import { expect, test } from "@playwright/test";

/**
 * The screens that only an admin has: people, reports, and deciding leave.
 *
 * Split from `admin.spec.ts` because those are about the board and these are
 * about authority over other people — the two failures mean different things,
 * and a file named for the subject says which one broke.
 *
 * **The session is borrowed and expires.** The admin account is the owner's own,
 * so its password is deliberately nowhere a test can read it. When the saved
 * session has gone stale every test here skips with the command to fix it,
 * rather than failing as though the application were broken.
 */
test.beforeEach(async ({ page }) => {
  await page.goto("/");

  if (page.url().includes("/login")) {
    test.skip(
      true,
      "The saved admin session has expired. Refresh it: node e2e/save-admin-session.mjs",
    );
  }
});

test("has the two screens a developer does not", async ({ page }) => {
  await page.goto("/people");
  await expect(page.getByRole("heading", { name: "People" })).toBeVisible();

  await page.goto("/reports");
  await expect(page.getByRole("heading", { name: "Reports" })).toBeVisible();
});

test("people says where a name and a role are actually set", async ({ page }) => {
  await page.goto("/people");

  /*
    The rule the owner asked for, on the screen: employees are created in the
    company website, and this application does not pretend otherwise. Somebody
    hunting for a name field should find a sentence rather than conclude the
    screen is broken.
  */
  await expect(page.getByText(/set where employees are created/)).toBeVisible();
});

test("can hand one screen to one person without making them an admin", async ({ page }) => {
  await page.goto("/people");

  // The checklist is per person, and it is the whole point of the screen.
  await expect(page.getByRole("group", { name: "Screens" }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Save screens" }).first()).toBeVisible();
});

test("leave allowances are on their own tab, with what is taken beside them", async ({
  page,
}) => {
  await page.goto("/people?tab=leave");

  await expect(page.getByRole("heading", { name: /Allowances for/ })).toBeVisible();

  // A number typed into a box means nothing without the days already spent next
  // to it, which is why they share a row.
  const taken = page.getByText(/taken$/).first();
  const nothingSetUp = page.getByText(/No leave types are set up/);

  const hasAllowances = (await taken.count()) > 0;
  if (!hasAllowances) await expect(nothingSetUp).toBeVisible();
});

test("reports counts three ways and never reconciles two of them", async ({ page }) => {
  await page.goto("/reports");

  await expect(page.getByRole("link", { name: "Who was here" })).toBeVisible();
  await expect(page.getByRole("link", { name: "What was done" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Time off" })).toBeVisible();

  // On the clock and written up are different measurements of the same day. The
  // gap between them is ordinary, and the screen shows both without treating
  // either as a check on the other.
  await expect(page.getByText("On the clock").first()).toBeVisible();
  await expect(page.getByText("Written up").first()).toBeVisible();
});

test("reports can look back a day, a month or a year", async ({ page }) => {
  await page.goto("/reports");

  await page.getByRole("link", { name: "This year" }).click();
  await expect(page).toHaveURL(/range=year/);
});

test("has a fourth leave tab, for what is waiting on them", async ({ page }) => {
  await page.goto("/leave");

  /* The tab strip, not the rail: the rail has a screen of the same name, and
     an unscoped match finds both and fails on the ambiguity. */
  await expect(
    page.getByLabel("Sections of this page").getByRole("link", { name: /Waiting on you/ }),
  ).toBeVisible();
});

test("declining leave demands a reason before the button does anything", async ({ page }) => {
  await page.goto("/leave?tab=waiting");

  const decline = page.getByRole("button", { name: "Decline" }).first();

  if ((await decline.count()) === 0) {
    test.skip(true, "Nothing is waiting for an answer, so there is nothing to decline.");
  }

  await decline.click();

  // The box appears first and the button stays inert until there is a reason in
  // it. The database refuses a decline with no note; this is what stops somebody
  // meeting that refusal as a constraint error.
  await expect(page.getByText("Why is it declined?")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Decline with this reason" }),
  ).toBeDisabled();
});
