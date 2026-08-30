import { expect, test } from "@playwright/test";

const SLUG = "northside-dental";

/**
 * What a client sees, and — mostly — what they must not.
 *
 * Every assertion here is about a boundary rather than a feature. A board that
 * stops working is reported within the hour; a client who can suddenly see an
 * internal note is reported never.
 */

test("knows it is a client looking", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText(/You are here as Client/)).toBeVisible();
});

test("cannot drag anything on the board", async ({ page }) => {
  await page.goto(`/p/${SLUG}`);

  // Not a disabled handle — no handle at all. A control that exists and refuses
  // is worse than one that does not exist.
  await expect(page.getByRole("button", { name: /^Move / })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Add a task" })).toHaveCount(0);
});

test("is told why the board is read-only", async ({ page }) => {
  await page.goto(`/p/${SLUG}`);

  // The commonest wrong conclusion a permission produces is "this is broken".
  await expect(page.getByText(/read-only for you/)).toBeVisible();
});

test("sees no internal work", async ({ page }) => {
  await page.goto(`/p/${SLUG}`);

  // The rows never arrive — the policy on portal.tasks filters them, not a
  // condition in a component.
  await expect(page.getByText("Internal", { exact: true })).toHaveCount(0);
});

test("cannot reach the team screen", async ({ page }) => {
  await page.goto(`/p/${SLUG}/team`);

  // Answers as though the address does not exist. A refusal that explains
  // itself would tell them the screen is there.
  await expect(page.getByRole("heading", { name: "Team" })).toHaveCount(0);
});

test("can ask for something", async ({ page }) => {
  await page.goto(`/p/${SLUG}/requests`);

  // The other half of not being able to drag a card: the rule needs a door.
  await expect(page.getByRole("heading", { name: "Ask for something" })).toBeVisible();
});

test("is not offered an internal note", async ({ page }) => {
  await page.goto(`/p/${SLUG}`);
  await page.locator("main a[href^='/task/']").first().click();

  await expect(page.getByText(/Internal note/)).toHaveCount(0);
  await expect(page.getByText("Estimate")).toHaveCount(0);
});

test("the board does not scroll sideways on a phone", async ({ page }) => {
  await page.goto(`/p/${SLUG}`);

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(1);
});

test("is told where the project stands before it is told about changes", async ({ page }) => {
  await page.goto(`/p/${SLUG}/requests`);

  /*
    The delivery banner. Either the project is still being built — in which case
    nothing counts against the change allowance and it says so — or it has been
    delivered and the count is stated.

    Both are correct; what must never happen is silence. A client who does not
    know they have three changes will either not use them or be surprised by the
    fourth.
  */
  await expect(
    page.getByText(/Delivered — changes are open|Still being built/),
  ).toBeVisible();
});

test("can open a request as a conversation and say something", async ({ page }) => {
  await page.goto(`/p/${SLUG}/requests`);

  const open = page.getByRole("link", { name: "Open the conversation" }).first();

  if ((await open.count()) === 0) {
    test.skip(true, "This client has no requests yet, so there is no thread to open.");
  }

  await open.click();

  await expect(page.getByRole("heading", { name: /Conversation/ })).toBeVisible();
  await expect(page.getByPlaceholder(/help us understand/)).toBeVisible();

  // Nothing is sent. A message written by a test is a message somebody has to
  // read and wonder about.
});

test("is never offered the team-only tick on a thread", async ({ page }) => {
  await page.goto(`/p/${SLUG}/requests`);

  const open = page.getByRole("link", { name: "Open the conversation" }).first();
  if ((await open.count()) === 0) test.skip(true, "No thread to open.");

  await open.click();

  // Absent, not disabled: a greyed-out "only the team sees this" tells a client
  // that a private channel exists, which is information they did not have.
  await expect(page.getByText("Only the team sees this")).toHaveCount(0);
});

test("can talk about the project, and is never offered the team-only tick", async ({
  page,
}) => {
  await page.goto(`/p/${SLUG}`);

  await expect(page.getByRole("heading", { name: "About this project" })).toBeVisible();

  // Absent, not disabled: a greyed-out "only the team sees this" tells a client
  // that a private channel exists, which is information they did not have.
  await expect(page.getByText("Only the team sees this")).toHaveCount(0);

  // And no way to attach anything — files come from the panel.
  await expect(page.getByRole("button", { name: "Attach something" })).toHaveCount(0);
});

