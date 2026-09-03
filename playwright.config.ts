import { defineConfig, devices } from "@playwright/test";

/**
 * Three roles, three signed-in states, one suite.
 *
 * The specs are almost entirely about **what each kind of person cannot do**,
 * because that is the half nobody notices breaking. A board that stops working
 * gets reported within the hour; a client who can suddenly see an internal note
 * gets reported never.
 *
 * Each role signs in once in a setup project and the session is reused, rather
 * than every spec signing in again. Three sign-ins per run instead of thirty,
 * and — more usefully — a failure in the sign-in itself is one clearly named
 * failure rather than thirty confusing ones.
 */
export default defineConfig({
  testDir: "./e2e",
  globalSetup: "./e2e/global-setup.ts",
  fullyParallel: true,
  reporter: "line",
  timeout: 30_000,

  /*
    Ten seconds, not the default five.

    The suite runs against a Next dev server, which compiles a route the first
    time it is asked for and serves the rest while it is doing so. Under four
    projects in parallel that lands inside somebody's assertion: the failure
    moved between three different tests across three runs, which is contention
    rather than a defect — every one of them passed alone immediately after.

    Warming the routes in `global-setup.ts` removed most of it; this covers the
    rest. It is not a retry — a retry would let a genuinely broken screen pass on
    the second go, which is the thing worth refusing.
  */
  expect: { timeout: 10_000 },

  /* Three, not "as many as there are cores". The bottleneck is one dev server,
     and more workers past this point only make it slower to answer any of
     them. */
  workers: 3,

  use: {
    baseURL: "http://localhost:3200",
    trace: "retain-on-failure",
  },

  projects: [
    { name: "setup", testMatch: /auth\.setup\.ts/ },
    {
      name: "admin",
      dependencies: ["setup"],
      use: { ...devices["Desktop Chrome"], storageState: "e2e/.auth/admin.json" },
      /* The board, and the screens that are about authority over other people.
         Two files, one signed-in state. */
      testMatch: /(admin|admin-screens|attendance-location)\.spec\.ts/,
    },
    {
      name: "employee",
      dependencies: ["setup"],
      use: { ...devices["Desktop Chrome"], storageState: "e2e/.auth/employee.json" },
      /* The developer's own screens: the board, the day, leave, and chat.
         Grouped because they share one signed-in state, not because they are
         one subject.

         `chat` is here because the developer is the one who gets told. The
         two-person test in it opens its own contexts for both sides — a spec
         that only ever runs as one person cannot tell "they were notified"
         from "I was notified", which is the whole assertion. */
      testMatch: /(employee|day|leave|chat|documents|board-moves)\.spec\.ts/,
    },
    {
      name: "client",
      dependencies: ["setup"],
      use: { ...devices["Desktop Chrome"], storageState: "e2e/.auth/client.json" },
      testMatch: /client\.spec\.ts/,
    },
    {
      // The client is the one most likely to be on a phone.
      name: "client-phone",
      dependencies: ["setup"],
      use: { ...devices["Pixel 7"], storageState: "e2e/.auth/client.json" },
      testMatch: /client\.spec\.ts/,
    },
    {
      name: "responsive",
      dependencies: ["setup"],
      use: { ...devices["Desktop Chrome"], storageState: "e2e/.auth/admin.json" },
      testMatch: /responsive\.spec\.ts/,
    },
  ],

  webServer: {
    command: "npm run dev",
    url: "http://localhost:3200/login",
    reuseExistingServer: true,
    // A cold Next dev server compiles the first route on demand.
    timeout: 180_000,
    stdout: "ignore",
  },
});
