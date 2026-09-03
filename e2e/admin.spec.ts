import { expect, test } from "@playwright/test";

const SLUG = "northside-dental";

/**
 * An admin: everything, plus the two things that are about authority rather
 * than work — who is on a project, and whose task is whose.
 *
 * **These need a session that has not expired.** The admin account is the
 * owner's own, so its password is deliberately nowhere a test can read it — the
 * session is borrowed from a real sign-in instead. Sessions expire, and when
 * this one has, every test in this file would fail with something that looks
 * like a broken application.
 *
 * So the first thing each one does is ask whether it is signed in, and skip with
 * the command to fix it if not. A skip that says what to do is honest; five red
 * failures pointing at the wrong thing are not.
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

test("knows it is an admin looking", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText(/You are here as Admin/)).toBeVisible();
});

test("can reach the team screen and it is marked admin only", async ({ page }) => {
  await page.goto(`/p/${SLUG}/team`);

  await expect(page.getByRole("heading", { name: "Team" })).toBeVisible();
  await expect(page.getByText("Admin only")).toBeVisible();
});

test("can assign to anybody on the project", async ({ page }) => {
  await page.goto(`/p/${SLUG}`);
  await page.locator("main a[href^='/task/']").first().click();

  await expect(page.getByLabel("Assigned to")).toBeVisible();
});

test("can move work and add it", async ({ page }) => {
  await page.goto(`/p/${SLUG}`);

  await expect(page.getByRole("button", { name: /^Move / }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Add a task" })).toBeVisible();
});

test("every column is a drop target, including the empty ones", async ({ page }) => {
  await page.goto(`/p/${SLUG}`);

  // An empty column with nothing to aim at cannot be dropped into, and "move
  // this to Done when Done is empty" is the first drop anybody makes.
  //
  /*
    Polled, because `expect(await columns.count())` is asked once and answered
    once. The board arrives after its data does, and on a cold dev server the
    first request for this route is a compile — so the single question landed
    while `main` still held nothing but "Loading", and the count was 0. Every
    other assertion in this file waits, because `toBeVisible` retries by
    itself; this one did not, and failed on a page that was correct a moment
    later. `expect.poll` retries and keeps the "at least five" the comment
    above is about, which `toHaveCount` would have to give up.
  */
  const columns = page.locator("main section ul");
  await expect.poll(() => columns.count()).toBeGreaterThanOrEqual(5);
});
