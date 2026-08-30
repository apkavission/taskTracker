import "server-only";

import { createClient } from "@/lib/supabase/server";
import { leaveKindLabel, workingDays, type LeaveType } from "@/lib/leave";
import type { HolidayRow, LeaveRequestRow } from "@/types/database";

/**
 * Leave, and the calendar it is counted against.
 *
 * **A balance is never read — it is worked out.** How many days somebody gets is
 * a decision, so it is stored. How many are left is arithmetic over the approved
 * requests, and storing that would mean two numbers that have to be kept in step.
 * They will not be, and the day they disagree is the day somebody is told they
 * cannot take leave they have.
 *
 * **The kinds of leave come from the company website**, through
 * `portal.leave_types_master`. There is no list of them in this application, by
 * the owner's rule — the same rule as roles. Everything here therefore keys on a
 * text key rather than an enum, and resolves labels through the master.
 *
 * The holidays are fetched before the arithmetic rather than during it, because
 * every request in the list is counted against the same calendar. Asking per
 * request would be the same query twenty times.
 */

export interface LeaveBalance {
  /** A key in the master list. Never one of a fixed five. */
  kind: string;
  label: string;
  /** False for unpaid leave and anything else granted without an allowance. */
  counted: boolean;
  /** What an admin granted for the year. Zero if nothing was set. */
  entitled: number;
  /** Working days across approved requests this year. */
  taken: number;
  /** Entitled minus taken. Can go negative, and is shown as such. */
  left: number;
}

export interface LeaveRequestView extends LeaveRequestRow {
  /** Working days, counted the same way the database counts them. */
  days: number;
  /** The master list's word for this kind, resolved once here. */
  kindLabel: string;
  /** Whose request. Only ever another person's on the admin screen. */
  person: string;
  decidedByName: string | null;
}

export interface LeaveOverview {
  requests: LeaveRequestView[];
  /** The master list, for every form and label on the screen. */
  types: LeaveType[];
  balances: LeaveBalance[];
  /** Dates the office is shut. What the counting skips. */
  closed: string[];
  year: number;
}

/** The year we are counting in — the calendar year, as entitlements are set. */
export function currentYear(): number {
  return Number(
    new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric" }).format(
      new Date(),
    ),
  );
}

/**
 * The kinds of leave, from the master list in the company website.
 *
 * Inactive types are left out: a type switched off should stop being offered,
 * while requests already recorded against it keep working because labels are
 * resolved by key and fall back to the key itself.
 *
 * An empty list is a real state — nobody has run the master migration, or every
 * type has been switched off — and the forms say so rather than showing an empty
 * dropdown that cannot be submitted.
 */
export async function getLeaveTypes(): Promise<LeaveType[]> {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("leave_types_master")
    .select("key, label, description, is_paid, needs_balance")
    .eq("is_active", true)
    .order("sort_order");

  if (error) {
    console.error("[leave] types failed:", error.message);
    return [];
  }

  return (data ?? []) as LeaveType[];
}

/** Company holidays for one year, in date order. Everyone on staff may read them. */
export async function getHolidays(year: number): Promise<HolidayRow[]> {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("holidays")
    .select("*")
    .gte("on_date", `${year}-01-01`)
    .lte("on_date", `${year}-12-31`)
    .order("on_date");

  if (error) console.error("[leave] holidays failed:", error.message);

  return (data ?? []) as HolidayRow[];
}

/*
  Two foreign keys point at `staff` from this table — who asked, and who decided.

  PostgREST cannot choose between them and answers with an error rather than a
  guess, which previously turned into an empty board because the error was
  swallowed. Naming the constraint is what makes the join unambiguous, and every
  query in this file reports its own failure.
*/
const REQUEST_SELECT =
  "*, person:staff!leave_requests_staff_id_fkey(full_name), decider:staff!leave_requests_decided_by_fkey(full_name)";

type RequestJoin = LeaveRequestRow & {
  person: { full_name: string } | null;
  decider: { full_name: string } | null;
};

/** The kind this row is against — the master key, falling back to the old enum. */
function kindOf(row: LeaveRequestRow): string | null {
  return row.kind_key ?? row.kind ?? null;
}

function toView(row: RequestJoin, closed: Set<string>, types: LeaveType[]): LeaveRequestView {
  return {
    ...row,
    days: workingDays(row.from_date, row.to_date, row.day_part, closed),
    kindLabel: leaveKindLabel(kindOf(row), types),
    person: row.person?.full_name ?? "Someone",
    decidedByName: row.decider?.full_name ?? null,
  };
}

/** Dates the office is shut. Optional holidays are not — they are days to spend. */
function closedDates(holidays: HolidayRow[]): Set<string> {
  return new Set(holidays.filter((day) => !day.is_optional).map((day) => day.on_date));
}

/**
 * One person's leave: what they have asked for, and what they have left.
 *
 * Cancelled and declined requests stay in the list. A request that vanishes when
 * it is turned down leaves somebody sure they submitted one, and no way to show
 * that they did.
 */
export async function getMyLeave(staffId: string): Promise<LeaveOverview> {
  const supabase = await createClient();
  const year = currentYear();

  const [holidays, types] = await Promise.all([getHolidays(year), getLeaveTypes()]);
  const closed = closedDates(holidays);

  const [requestsResult, entitlementsResult] = await Promise.all([
    supabase
      .from("leave_requests")
      .select(REQUEST_SELECT)
      .eq("staff_id", staffId)
      .gte("from_date", `${year}-01-01`)
      .order("from_date", { ascending: false }),
    supabase.from("leave_entitlements").select("*").eq("staff_id", staffId).eq("year", year),
  ]);

  if (requestsResult.error)
    console.error("[leave] my requests failed:", requestsResult.error.message);
  if (entitlementsResult.error)
    console.error("[leave] entitlements failed:", entitlementsResult.error.message);

  const requests = ((requestsResult.data ?? []) as unknown as RequestJoin[]).map((row) =>
    toView(row, closed, types),
  );

  const entitled = new Map<string, number>();
  for (const row of entitlementsResult.data ?? []) {
    const key = row.kind_key ?? row.kind;
    if (key) entitled.set(key, Number(row.days));
  }

  const taken = new Map<string, number>();
  for (const request of requests) {
    if (request.status !== "approved") continue;
    const key = kindOf(request);
    if (key) taken.set(key, (taken.get(key) ?? 0) + request.days);
  }

  /*
    Every type in the master list appears, including the ones with nothing
    granted, plus anything already used that is no longer in the list.

    A person with no earned leave set should see "0 of 0" rather than nothing at
    all — an absent row and a zero look identical on screen, and one of them
    means somebody forgot to set it up. And leave already taken against a type
    that has since been switched off still has to be counted somewhere, or the
    year's total quietly shrinks.
  */
  const kinds = new Set<string>([
    ...types.filter((type) => type.needs_balance).map((type) => type.key),
    ...entitled.keys(),
    ...taken.keys(),
  ]);

  const balances: LeaveBalance[] = [...kinds].map((kind) => {
    const given = entitled.get(kind) ?? 0;
    const used = taken.get(kind) ?? 0;
    const type = types.find((entry) => entry.key === kind);

    return {
      kind,
      label: leaveKindLabel(kind, types),
      counted: type?.needs_balance ?? true,
      entitled: given,
      taken: used,
      left: given - used,
    };
  });

  return { requests, types, balances, closed: [...closed], year };
}

/** Everything waiting on somebody, oldest first. The admin screen's list. */
export async function getPendingLeave(): Promise<LeaveRequestView[]> {
  const supabase = await createClient();
  const [holidays, types] = await Promise.all([
    getHolidays(currentYear()),
    getLeaveTypes(),
  ]);

  const { data, error } = await supabase
    .from("leave_requests")
    .select(REQUEST_SELECT)
    .eq("status", "pending")
    .order("from_date");

  if (error) {
    console.error("[leave] pending failed:", error.message);
    return [];
  }

  return ((data ?? []) as unknown as RequestJoin[]).map((row) =>
    toView(row, closedDates(holidays), types),
  );
}

/**
 * Leave already decided, most recent first. The admin's record of what was said.
 *
 * Kept short on purpose — this is "what did we agree recently", not an archive.
 */
export async function getDecidedLeave(limit = 25): Promise<LeaveRequestView[]> {
  const supabase = await createClient();
  const [holidays, types] = await Promise.all([
    getHolidays(currentYear()),
    getLeaveTypes(),
  ]);

  const { data, error } = await supabase
    .from("leave_requests")
    .select(REQUEST_SELECT)
    .neq("status", "pending")
    .order("decided_at", { ascending: false, nullsFirst: false })
    .limit(limit);

  if (error) {
    console.error("[leave] decided failed:", error.message);
    return [];
  }

  return ((data ?? []) as unknown as RequestJoin[]).map((row) =>
    toView(row, closedDates(holidays), types),
  );
}

/**
 * Who is away on a given day, for the calendar.
 *
 * Approved only. A pending request is not an absence yet, and showing it as one
 * makes somebody plan around leave that never happened.
 */
export async function getApprovedLeaveIn(
  from: string,
  to: string,
): Promise<{ on_date: string; person: string; kindLabel: string }[]> {
  const supabase = await createClient();
  const types = await getLeaveTypes();

  const { data, error } = await supabase
    .from("leave_requests")
    .select(
      "from_date, to_date, kind, kind_key, person:staff!leave_requests_staff_id_fkey(full_name)",
    )
    .eq("status", "approved")
    .lte("from_date", to)
    .gte("to_date", from);

  if (error) {
    console.error("[leave] approved range failed:", error.message);
    return [];
  }

  const rows = (data ?? []) as unknown as {
    from_date: string;
    to_date: string;
    kind: string | null;
    kind_key: string | null;
    person: { full_name: string } | null;
  }[];

  const spread: { on_date: string; person: string; kindLabel: string }[] = [];

  for (const row of rows) {
    let at = row.from_date < from ? from : row.from_date;
    const end = row.to_date > to ? to : row.to_date;
    const label = leaveKindLabel(row.kind_key ?? row.kind, types);

    /* Walked a day at a time so a request spanning the edge of the month shows
       on the days it actually covers rather than only on the day it starts. */
    while (at <= end) {
      spread.push({
        on_date: at,
        person: row.person?.full_name ?? "Someone",
        kindLabel: label,
      });

      const next = new Date(`${at}T00:00:00Z`);
      next.setUTCDate(next.getUTCDate() + 1);
      at = next.toISOString().slice(0, 10);
    }
  }

  return spread;
}
