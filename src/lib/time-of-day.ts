/**
 * Morning, afternoon or evening — from the actual clock.
 *
 * ---------------------------------------------------------------------------
 * **The bug this fixes.** Clocking out said "Have a good evening" whatever time
 * it was, because it was a fixed string. Somebody finishing at eleven in the
 * morning was wished a good evening, which is the kind of thing that makes
 * software feel like it is not paying attention.
 *
 * ---------------------------------------------------------------------------
 * **In India's time, not the server's.**
 *
 * This runs on a server that could be anywhere. Read in UTC, a greeting at nine
 * in the morning in Delhi is half past three the previous morning — so it would
 * still be wrong, just differently. Every other date in this application is
 * already read in `Asia/Kolkata` for the same reason.
 *
 * The zone is named rather than taken from the browser: this is composed on the
 * server, where there is no browser, and the company is in one place.
 */

const ZONE = "Asia/Kolkata";

/** The hour, 0–23, where the work is. */
export function hourHere(now: Date = new Date()): number {
  const shown = new Intl.DateTimeFormat("en-GB", {
    timeZone: ZONE,
    hour: "2-digit",
    hour12: false,
  }).format(now);

  /* `en-GB` gives "09" — and midnight as "24" in some runtimes, which would
     otherwise land outside every branch below. */
  const hour = Number.parseInt(shown, 10);
  return Number.isFinite(hour) ? hour % 24 : 12;
}

/**
 * "Good morning", and so on.
 *
 * The boundaries are the ordinary ones: morning until noon, afternoon until
 * five, evening after. Deliberately not "Good night" — somebody clocking in at
 * eleven at night is starting work, and being wished good night as they start
 * is worse than the fixed string this replaced.
 */
export function greeting(now: Date = new Date()): string {
  const hour = hourHere(now);

  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

/**
 * What to say to somebody leaving.
 *
 * A separate wording from the greeting, because "Good morning" as somebody
 * finishes for the day reads as a hello. This is the goodbye.
 */
export function farewell(now: Date = new Date()): string {
  const hour = hourHere(now);

  if (hour < 12) return "Have a good rest of your morning.";
  if (hour < 17) return "Have a good afternoon.";
  if (hour < 21) return "Have a good evening.";

  /* Past nine at night somebody has almost certainly worked late, and "have a
     good evening" is most of the way over. */
  return "Get some rest.";
}
