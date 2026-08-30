/**
 * Warm every route once, before the suite starts.
 *
 * A Next dev server compiles a route the first time it is asked for. Under a
 * parallel suite that compile lands inside somebody's assertion, and the test
 * that happens to be first fails on a timeout that has nothing to do with what
 * it was checking.
 *
 * That was not a guess: the first full run here failed one assertion —
 * "an admin can assign to anybody" — and the same test passed on its own
 * immediately afterwards, and the whole suite passed on the next run. A retry
 * would have hidden it; warming the routes removes the cause.
 *
 * The same fix, for the same reason, as the company website's harness. Learned
 * once there rather than twice here.
 *
 * Every request is expected to redirect to the sign-in screen — nothing here is
 * signed in. Compiling is the point; the answer does not matter.
 */
const ROUTES = [
  "/login",
  "/",
  "/account",
  "/p/northside-dental",
  "/p/northside-dental/requests",
  "/p/northside-dental/approvals",
  "/p/northside-dental/team",
  "/task/00000000-0000-0000-0000-000000000000",
  "/request/00000000-0000-0000-0000-000000000000",
  "/day",
  "/day?tab=today",
  "/day?tab=history",
  "/leave",
  "/leave?tab=balance",
  "/leave?tab=ask",
  "/calendar",
  "/people",
  "/reports",
];

export default async function globalSetup() {
  const base = "http://localhost:3200";

  await Promise.all(
    ROUTES.map((route) =>
      fetch(base + route, { redirect: "manual" }).catch(() => {
        // A route that refuses is still a route that compiled.
      }),
    ),
  );
}
