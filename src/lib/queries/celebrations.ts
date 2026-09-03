import "server-only";

import { createClient } from "@/lib/supabase/server";

/**
 * Birthdays and work anniversaries.
 *
 * ---------------------------------------------------------------------------
 * **Worked out here rather than in SQL.** A recurring date is awkward to ask a
 * database for — "the next thirty days" has to wrap past December, and the
 * expression that does it is unreadable and cannot use an index anyway. The
 * whole staff list is a few dozen rows; reading it and sorting in TypeScript is
 * clearer and no slower.
 *
 * **Only staff see these.** The policy on `portal.staff` is `is_staff()`, so a
 * client's session returns nothing at all — which is right: a colleague's date
 * of birth is not a client's business, and nothing here has to remember that.
 *
 * **Nobody is required to give a date.** Both columns are nullable and stay
 * that way. Somebody who would rather not have their birthday announced simply
 * has no row here, and no screen asks them why.
 */

export interface Celebration {
  staffId: string;
  name: string;
  kind: "birthday" | "anniversary";
  /** The day it falls on this time round, as YYYY-MM-DD. */
  on: string;
  /** Days from today. 0 is today. */
  inDays: number;
  /** How many years, for an anniversary. Null for a birthday. */
  years: number | null;
}

/** How far ahead to look. Far enough to plan, near enough to still be news. */
const WINDOW_DAYS = 30;

export async function getCelebrations(): Promise<Celebration[]> {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("staff")
    .select("id, full_name, date_of_birth, joined_on")
    .eq("is_active", true);

  if (error) {
    console.error("[celebrations] read failed:", error.message);
    return [];
  }

  /*
    Today in India, not in whatever timezone the server happens to run in.

    A birthday is a date rather than an instant. Read as UTC on a machine in
    another timezone it lands a day out, which for the one thing this feature
    does — telling people on the right morning — is the whole failure.
  */
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(
    new Date(),
  );

  const celebrations: Celebration[] = [];

  for (const person of data ?? []) {
    const row = person as unknown as {
      id: string;
      full_name: string;
      date_of_birth: string | null;
      joined_on: string | null;
    };

    if (row.date_of_birth) {
      const next = nextOccurrence(row.date_of_birth, today);
      if (next.inDays <= WINDOW_DAYS) {
        celebrations.push({
          staffId: row.id,
          name: row.full_name,
          kind: "birthday",
          on: next.on,
          inDays: next.inDays,
          years: null,
        });
      }
    }

    if (row.joined_on) {
      const next = nextOccurrence(row.joined_on, today);

      /*
        The day they joined is not an anniversary of anything.

        Without this, somebody's first day shows as "0 years with us" and the
        team is invited to congratulate them on having arrived that morning.
      */
      const years = Number(next.on.slice(0, 4)) - Number(row.joined_on.slice(0, 4));

      if (next.inDays <= WINDOW_DAYS && years >= 1) {
        celebrations.push({
          staffId: row.id,
          name: row.full_name,
          kind: "anniversary",
          on: next.on,
          inDays: next.inDays,
          years,
        });
      }
    }
  }

  return celebrations.sort((a, b) => a.inDays - b.inDays || a.name.localeCompare(b.name));
}

/* -------------------------------------------------------------------------- */

/**
 * When a recurring date next comes round, counting today as today.
 *
 * ---------------------------------------------------------------------------
 * **29 February is handled by letting the date roll.** `new Date(2027, 1, 29)`
 * is 1 March, which is where a leap-year birthday is marked in a non-leap year
 * by most people who have one. The alternative — 28 February — needs an
 * explicit branch to be no more correct.
 */
function nextOccurrence(date: string, today: string): { on: string; inDays: number } {
  const [, month, day] = date.split("-").map(Number);
  const [thisYear] = today.split("-").map(Number);

  for (const year of [thisYear, thisYear + 1]) {
    const on = iso(new Date(year, month - 1, day));
    if (on >= today) return { on, inDays: daysBetween(today, on) };
  }

  /* Unreachable: one of the two years is always ahead of today. Returned
     rather than thrown, because a birthday is not worth a 500. */
  return { on: date, inDays: Number.MAX_SAFE_INTEGER };
}

/** A local date as YYYY-MM-DD, without going through UTC and losing a day. */
function iso(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

function daysBetween(from: string, to: string): number {
  /* Both parsed as UTC midnight, so the subtraction is whole days and no
     daylight-saving shift can make it 0.958 of one. */
  const a = Date.parse(`${from}T00:00:00Z`);
  const b = Date.parse(`${to}T00:00:00Z`);
  return Math.round((b - a) / 86_400_000);
}
