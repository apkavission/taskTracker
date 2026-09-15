import { test as setup, expect } from "@playwright/test";
import { readFileSync } from "node:fs";

/**
 * Sign each of the three in once, and keep the session.
 *
 * The passwords are read from `.env.test.local`, which is git-ignored — never
 * typed into a spec, never printed. A test account's password in a repository
 * is a real password in a repository.
 */

/*
  The portal's copy is looked for under both names it has been cloned as.

  It was `../portal` alone, which is what the folder is called on the machine
  this was written on. On the second machine every project sits under its
  GitHub name — `clientPortal` — so the file was simply never found, and the
  suite failed on an undefined password rather than on a missing file, which
  reads like a broken sign-in instead of an absent credential.
*/
const env: Record<string, string> = {};
for (const file of [
  ".env.test.local",
  "../portal/.env.test.local",
  "../clientPortal/.env.test.local",
]) {
  try {
    for (const line of readFileSync(file, "utf8").split("\n")) {
      const match = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
      if (match) env[match[1]] = match[2].replace(/^["']|["']$/g, "");
    }
  } catch {
    /* not every machine has both */
  }
}

async function signIn(page: import("@playwright/test").Page, email: string, password: string, file: string) {
  await page.goto("/login");
  await page.getByLabel(/^Email/).fill(email);
  await page.getByLabel(/^Password/).fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();

  /*
    Landing anywhere but the login screen is what "signed in" means here.

    Thirty seconds, not the default five: the redirect after signing in is the
    first request for `/`, and on a cold dev server that is a compile. The suite
    failed here once for exactly that reason and the app was fine — a longer wait
    on the one assertion that is known to sit in front of a compile is honest,
    where a retry would have hidden it.
  */
  await expect(page).not.toHaveURL(/\/login/, { timeout: 30_000 });
  await page.context().storageState({ path: file });
}

setup("sign in as the employee", async ({ page }) => {
  await signIn(
    page,
    env.TRACKER_TEST_EMPLOYEE_EMAIL,
    env.TRACKER_TEST_EMPLOYEE_PASSWORD,
    "e2e/.auth/employee.json",
  );
});

setup("sign in as the client", async ({ page }) => {
  await signIn(
    page,
    env.PORTAL_TEST_CLIENT_EMAIL,
    env.PORTAL_TEST_CLIENT_PASSWORD,
    "e2e/.auth/client.json",
  );
});

/*
  The admin's session is borrowed from the company website's harness rather than
  signed in here: that account's password is the owner's own and is not written
  down anywhere for a test to read. Cookies are scoped to `localhost` without a
  port, so the same session is valid on 3000, 3100 and 3200.
*/
setup("carry the admin session across", async ({ page }) => {
  const source = "../services/e2e/.auth/owner.json";
  const { copyFileSync, mkdirSync } = await import("node:fs");
  mkdirSync("e2e/.auth", { recursive: true });
  copyFileSync(source, "e2e/.auth/admin.json");

  /*
    Spend the borrowed session once, and save what comes back.

    The cookie lasts a year; the access token inside it lasts an hour. The file
    being copied was minted whenever the company website's suite last ran, so
    by the afternoon it is always expired — and then the first request each
    worker makes refreshes it. Supabase rotates the refresh token on every
    refresh, so of three workers starting from the same expired token, one gets
    a new session and the other two are holding a token that has just been
    revoked. They are bounced to `/login`.

    That is what a whole afternoon of "at 1440px, Chat scrolls sideways" was:
    not a layout at all, a signed-out page measured as though it were the
    screen. Ten failures a run, on a different five screens each time, and
    every one of them passing alone — which is the signature of contention and
    was read for a while as the signature of flaky CSS.

    One refresh here, in one browser, before any project starts. Every worker
    then opens with an access token good for the length of the run and never
    refreshes at all.
  */
  await page.context().addCookies(
    JSON.parse(await import("node:fs").then((fs) => fs.readFileSync("e2e/.auth/admin.json", "utf8")))
      .cookies,
  );
  await page.goto("/");
  await expect(page).not.toHaveURL(/\/login/, { timeout: 30_000 });
  await page.context().storageState({ path: "e2e/.auth/admin.json" });
});
