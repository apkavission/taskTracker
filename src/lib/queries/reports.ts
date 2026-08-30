import "server-only";

import { createClient } from "@/lib/supabase/server";
import type { FenceVerdictKey } from "@/types/database";

/**
 * The team's work, across a stretch of days.
 *
 * **Every number here is counted, never read from a stored total.** Minutes on
 * the clock are the difference between two timestamps; minutes accounted for are
 * the sum of the day's lines. There is no column anywhere holding "hours worked
 * this month", because the day it disagreed with the rows underneath is the day
 * somebody would be arguing about their own pay with a number nobody could
 * explain.
 *
 * **The two totals are shown side by side and never reconciled.** Clocked time
 * and written-up time are different measurements of the same day, and the gap
 * between them is ordinary — lunch is a gap. Reporting one as though it
 * validated the other would turn a useful pair of numbers into an accusation.
 */

export interface PersonReport {
  staffId: string;
  name: string;
  days: number;
  clockedMinutes: number;
  loggedMinutes: number;
  /** Days started and never finished. Shown, never guessed at. */
  unfinished: number;
  /** Clock-ins that were outside the fence but inside its margin of error. */
  borderline: number;
  /** Clock-ins nobody could check, because no work address is set. */
  unchecked: number;
}

export interface WorkLine {
  id: string;
  on_date: string;
  minutes: number;
  summary: string;
  person: string;
  project: string | null;
}

export interface Report {
  people: PersonReport[];
  lines: WorkLine[];
  from: string;
  to: string;
  clockedMinutes: number;
  loggedMinutes: number;
}

export async function getReport(from: string, to: string): Promise<Report> {
  const supabase = await createClient();

  const [staffResult, attendanceResult, logsResult] = await Promise.all([
    supabase.from("staff").select("id, full_name").eq("is_active", true).order("full_name"),
    supabase
      .from("attendance")
      .select("staff_id, on_date, clock_in, clock_out, clock_in_verdict")
      .gte("on_date", from)
      .lte("on_date", to),
    supabase
      .from("work_logs")
      .select(
        "id, staff_id, on_date, minutes, summary, staff:staff(full_name), project:client_projects(name)",
      )
      .gte("on_date", from)
      .lte("on_date", to)
      .order("on_date", { ascending: false }),
  ]);

  for (const [what, result] of [
    ["staff", staffResult],
    ["attendance", attendanceResult],
    ["work logs", logsResult],
  ] as const) {
    const failed = (result as { error?: { message: string } }).error;
    if (failed) console.error(`[reports] ${what} failed:`, failed.message);
  }

  const staff = (staffResult.data ?? []) as { id: string; full_name: string }[];

  const byPerson = new Map<string, PersonReport>(
    staff.map((person) => [
      person.id,
      {
        staffId: person.id,
        name: person.full_name,
        days: 0,
        clockedMinutes: 0,
        loggedMinutes: 0,
        unfinished: 0,
        borderline: 0,
        unchecked: 0,
      },
    ]),
  );

  for (const row of (attendanceResult.data ?? []) as {
    staff_id: string;
    clock_in: string;
    clock_out: string | null;
    clock_in_verdict: FenceVerdictKey | null;
  }[]) {
    const person = byPerson.get(row.staff_id);
    if (!person) continue;

    person.days += 1;

    if (row.clock_out) {
      person.clockedMinutes += Math.max(
        0,
        Math.round(
          (new Date(row.clock_out).getTime() - new Date(row.clock_in).getTime()) / 60000,
        ),
      );
    } else {
      /* Started and never finished. Counted as no hours, because there is no end
         to subtract from — inventing one would be inventing a fact about
         somebody's day, and this is the record people are paid against. */
      person.unfinished += 1;
    }

    if (row.clock_in_verdict === "borderline") person.borderline += 1;
    if (row.clock_in_verdict === "unchecked") person.unchecked += 1;
  }

  const lines: WorkLine[] = ((logsResult.data ?? []) as unknown as {
    id: string;
    staff_id: string;
    on_date: string;
    minutes: number;
    summary: string;
    staff: { full_name: string } | null;
    project: { name: string } | null;
  }[]).map((row) => {
    const person = byPerson.get(row.staff_id);
    if (person) person.loggedMinutes += row.minutes;

    return {
      id: row.id,
      on_date: row.on_date,
      minutes: row.minutes,
      summary: row.summary,
      person: row.staff?.full_name ?? "Someone",
      project: row.project?.name ?? null,
    };
  });

  const people = [...byPerson.values()];

  return {
    people,
    lines,
    from,
    to,
    clockedMinutes: people.reduce((sum, person) => sum + person.clockedMinutes, 0),
    loggedMinutes: people.reduce((sum, person) => sum + person.loggedMinutes, 0),
  };
}
