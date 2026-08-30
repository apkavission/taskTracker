import type { DayPart, LeaveStatus } from "@/types/database";

/**
 * Counting a leave request in days.
 *
 * **The same rule as `portal.leave_days()` in the database, on purpose.** Two
 * implementations of one rule is normally the thing to avoid, and here it is the
 * lesser evil: the database needs it to answer "what is left" without a round
 * trip, and a screen needs it to say "that is three days" *while somebody is
 * still typing the dates*. Asking the server on every keystroke to do arithmetic
 * is worse than writing the arithmetic twice.
 *
 * So the pair is kept honest deliberately: the rule is stated once in words here,
 * the SQL carries the same words, and this file has tests. If they ever disagree,
 * **the database is right** — it is the one that decides whether leave is
 * granted, and this one only decides what a form says while it is being filled
 * in.
 *
 * The rule itself:
 *
 *   **Weekends do not count.** Saturday and Sunday are not leave.
 *   **Company holidays do not count** — unless they are optional, which is a day
 *   somebody may choose to take and therefore a day they may spend.
 *   **A half day is half a day**, and can only be one day.
 *
 * Getting this wrong in the ordinary direction — counting every date between the
 * two — makes a fortnight off cost fourteen days instead of ten, and the first
 * person it happens to is right to be angry about it.
 */

/**
 * A leave type, as the company website's master list describes it.
 *
 * **There is no list of leave types in this file, and there must not be one.**
 * The owner's rule on 2026-08-30: they are master data, added in the website's
 * admin panel, the same as roles. A copy here would be the second list, and the
 * second list is always the stale one — a company that adds "bereavement" would
 * find the tracker still offering five options and nobody would know why.
 *
 * So every screen that shows types is handed them, fetched once on the server.
 */
export interface LeaveType {
  key: string;
  label: string;
  description: string | null;
  is_paid: boolean;
  /** Whether this kind is counted against an allowance. Off for unpaid leave. */
  needs_balance: boolean;
}

/**
 * The label for a key, given the master list.
 *
 * Falls back to the key itself, which is deliberate: a request recorded against
 * a type somebody later removed should read "study" rather than vanish or say
 * "unknown". The record of what somebody took does not stop being true because
 * the list changed.
 */
export function leaveKindLabel(kind: string | null, types: LeaveType[]): string {
  if (!kind) return "Leave";
  return types.find((type) => type.key === kind)?.label ?? kind;
}

export const DAY_PARTS: { key: DayPart; label: string }[] = [
  { key: "full", label: "Full day" },
  { key: "first_half", label: "First half" },
  { key: "second_half", label: "Second half" },
];

export function dayPartLabel(part: DayPart): string {
  return DAY_PARTS.find((entry) => entry.key === part)?.label ?? part;
}

export const LEAVE_STATUS: Record<LeaveStatus, { label: string; tone: string }> = {
  pending: { label: "Waiting", tone: "bg-warning-soft text-warning" },
  approved: { label: "Approved", tone: "bg-success-soft text-success" },
  declined: { label: "Declined", tone: "bg-danger-soft text-danger" },
  cancelled: { label: "Cancelled", tone: "bg-surface-2 text-text-muted" },
};

/**
 * Every date from one to the other, inclusive, as `YYYY-MM-DD`.
 *
 * Built in UTC and formatted by hand rather than through local `Date` parsing. A
 * plain `new Date("2026-08-30")` is midnight UTC, which is still the 29th in half
 * the world — and this arithmetic decides how many days of somebody's leave get
 * counted, so an off-by-one here is somebody's day off.
 *
 * Returns nothing at all if the range is backwards. A negative span is a typo,
 * and the honest answer to "how many days is that" is none.
 */
export function datesBetween(from: string, to: string): string[] {
  const start = Date.parse(`${from}T00:00:00Z`);
  const end = Date.parse(`${to}T00:00:00Z`);

  if (Number.isNaN(start) || Number.isNaN(end) || end < start) return [];

  const dates: string[] = [];
  const DAY = 86_400_000;

  /* A fortnight is normal, a year is not. The cap stops a mistyped year turning
     into three hundred loops; it is a guard, not a policy about leave. */
  for (let at = start; at <= end && dates.length < 400; at += DAY) {
    dates.push(new Date(at).toISOString().slice(0, 10));
  }

  return dates;
}

/** Saturday or Sunday, in UTC, matching the SQL's `extract(dow …) in (0, 6)`. */
export function isWeekend(date: string): boolean {
  const day = new Date(`${date}T00:00:00Z`).getUTCDay();
  return day === 0 || day === 6;
}

/**
 * How many days of leave a request actually costs.
 *
 * `closed` is the set of dates the office is shut — non-optional holidays only.
 * An optional holiday is a day somebody may choose to take, so taking it spends
 * a day like any other.
 */
export function workingDays(
  from: string,
  to: string,
  dayPart: DayPart,
  closed: Iterable<string> = [],
): number {
  if (dayPart !== "full") return from === to ? 0.5 : 0;

  const shut = closed instanceof Set ? closed : new Set(closed);

  return datesBetween(from, to).filter((date) => !isWeekend(date) && !shut.has(date))
    .length;
}

/** "3 days", "half a day" — the number as somebody would say it. */
export function asDays(days: number): string {
  if (days === 0) return "no working days";
  if (days === 0.5) return "half a day";
  if (days === 1) return "1 day";
  return `${days % 1 === 0 ? days : days.toFixed(1)} days`;
}
