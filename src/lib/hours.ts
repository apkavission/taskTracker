/**
 * Minutes, said the way a person says them.
 *
 * In its own file because both sides need it. It began in `queries/day.ts`,
 * which is `server-only` — so the moment a client component wanted to show
 * "1h 30m" the choice was to import a server module into the browser (which
 * fails at build) or to write the same three lines again (which drifts).
 *
 * There is nothing server-side about turning 90 into "1h 30m".
 */
export function asHours(minutes: number): string {
  if (minutes <= 0) return "0h";

  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;

  if (hours === 0) return `${rest}m`;
  if (rest === 0) return `${hours}h`;
  return `${hours}h ${rest}m`;
}
