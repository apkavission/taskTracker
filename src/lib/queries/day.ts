import "server-only";

import { createClient } from "@/lib/supabase/server";
import { asHours } from "@/lib/hours";
import type { AttendanceBreakRow, ClientProjectRow } from "@/types/database";

/**
 * One person's working day.
 *
 * **Nothing here is stored as a total.** Minutes worked are the difference
 * between two timestamps; the day's logged time is the sum of its lines. A
 * stored total is a second copy of a number, and the day it disagrees with the
 * rows is the day somebody is arguing about their own hours.
 */

/** Today, in the timezone the company works in rather than the server's. */
export function today(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
}

export interface AttendanceRow {
  id: string;
  on_date: string;
  clock_in: string;
  clock_out: string | null;
  adjust_note: string | null;
}

export interface WorkLogRow {
  id: string;
  on_date: string;
  minutes: number;
  summary: string;
  project_id: string;
  task_id: string | null;
  project: { name: string; slug: string } | null;
}

export interface Day {
  attendance: AttendanceRow | null;
  logs: WorkLogRow[];
  /** Minutes on the clock so far, or for the whole day once finished. */
  clockedMinutes: number;
  /** Every break today, oldest first. The last may still be open. */
  breaks: AttendanceBreakRow[];
  /** Their total, counting an open one up to now. */
  breakMinutes: number;
  /** Clocked less breaks — the figure a payslip is built from. */
  workedMinutes: number;
  /** Minutes accounted for in the write-up. */
  loggedMinutes: number;
  /** Projects this person can log against — the ones they are on. */
  projects: Pick<ClientProjectRow, "id" | "name" | "slug">[];
}

export async function getMyDay(staffId: string): Promise<Day> {
  const supabase = await createClient();
  const date = today();

  const [attendanceResult, logsResult, membershipResult] = await Promise.all([
    supabase
      .from("attendance")
      .select("id, on_date, clock_in, clock_out, adjust_note")
      .eq("staff_id", staffId)
      .eq("on_date", date)
      .maybeSingle(),
    supabase
      .from("work_logs")
      .select("*, project:client_projects(name, slug)")
      .eq("staff_id", staffId)
      .eq("on_date", date)
      .order("created_at", { ascending: true }),
    supabase.from("project_members").select("project_id").eq("staff_id", staffId),
  ]);

  for (const [what, result] of [
    ["attendance", attendanceResult],
    ["work logs", logsResult],
    ["memberships", membershipResult],
  ] as const) {
    const failed = (result as { error?: { message: string } }).error;
    if (failed) console.error(`[day] ${what} failed:`, failed.message);
  }

  const attendance = (attendanceResult.data as AttendanceRow | null) ?? null;
  const logs = (logsResult.data ?? []) as unknown as WorkLogRow[];

  const ids = (membershipResult.data ?? []).map((row) => row.project_id);

  /*
    Only the projects they are on.

    Logging four hours against a project nobody put you on is either a mistake or
    a sign the membership is wrong, and both are better caught here than found in
    a report next month.
  */
  const { data: projects } =
    ids.length > 0
      ? await supabase
          .from("client_projects")
          .select("id, name, slug")
          .in("id", ids)
          .is("archived_at", null)
          .order("name")
      : { data: [] };

  /*
    The day's breaks, and the minutes they came to.

    An open break is measured to now, so the figure moves while somebody is on
    one — which is right on this screen, where it is answering "how long have I
    been away". The payroll figure comes from `portal.worked_minutes()` in the
    database, which refuses to answer at all until the day is closed.
  */
  const { data: breakRows } = attendance
    ? await supabase
        .from("attendance_breaks")
        .select("id, started_at, ended_at, note")
        .eq("attendance_id", attendance.id)
        .order("started_at")
    : { data: [] };

  const breaks = (breakRows ?? []) as AttendanceBreakRow[];

  const breakMinutes = breaks.reduce((sum, entry) => {
    const ended = entry.ended_at ? new Date(entry.ended_at) : new Date();
    return (
      sum +
      Math.max(0, Math.round((ended.getTime() - new Date(entry.started_at).getTime()) / 60000))
    );
  }, 0);

  const clockedMinutes = attendance
    ? Math.max(
        0,
        Math.round(
          ((attendance.clock_out ? new Date(attendance.clock_out) : new Date()).getTime() -
            new Date(attendance.clock_in).getTime()) /
            60000,
        ),
      )
    : 0;

  return {
    attendance,
    logs,
    clockedMinutes,
    breaks,
    breakMinutes,

    /* What was actually worked: the clocked span less the breaks. Floored at
       zero rather than allowed negative, which only happens if a break somehow
       outlives the day and is a data problem, not a number to print. */
    workedMinutes: Math.max(0, clockedMinutes - breakMinutes),

    loggedMinutes: logs.reduce((sum, log) => sum + log.minutes, 0),
    projects: (projects ?? []) as Day["projects"],
  };
}

/**
 * Where this person is meant to work, if anybody has said.
 *
 * Read through `portal.staff_workplace`, which is a window onto the employee's
 * record in the company website — where employees are created, and therefore
 * where the address belongs.
 *
 * Null is the ordinary state until somebody sets it, and it means the clock is
 * not checked rather than that clocking in is refused. The alternative would lock
 * the whole company out on the day this ships.
 */
export async function getMyWorkplace(staffId: string): Promise<{
  address: string | null;
  radiusMetres: number;
  fenced: boolean;
} | null> {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("staff_workplace")
    .select("address, work_latitude, work_longitude, work_radius_metres")
    .eq("staff_id", staffId)
    .maybeSingle();

  if (error) {
    console.error("[day] workplace failed:", error.message);
    return null;
  }

  if (!data) return null;

  return {
    address: data.address,
    radiusMetres: data.work_radius_metres ?? 200,
    fenced: data.work_latitude != null && data.work_longitude != null,
  };
}

/** The last fortnight, for the strip under today. */
export async function getRecentDays(
  staffId: string,
): Promise<{ on_date: string; minutes: number; logged: number }[]> {
  const supabase = await createClient();

  const since = new Date();
  since.setDate(since.getDate() - 14);
  const from = since.toISOString().slice(0, 10);

  const [attendance, logs] = await Promise.all([
    supabase
      .from("attendance")
      .select("on_date, clock_in, clock_out")
      .eq("staff_id", staffId)
      .gte("on_date", from)
      .order("on_date", { ascending: false }),
    supabase
      .from("work_logs")
      .select("on_date, minutes")
      .eq("staff_id", staffId)
      .gte("on_date", from),
  ]);

  const loggedByDate = new Map<string, number>();
  for (const row of logs.data ?? []) {
    loggedByDate.set(row.on_date, (loggedByDate.get(row.on_date) ?? 0) + row.minutes);
  }

  return (attendance.data ?? []).map((row) => ({
    on_date: row.on_date,
    minutes: row.clock_out
      ? Math.round(
          (new Date(row.clock_out).getTime() - new Date(row.clock_in).getTime()) / 60000,
        )
      : 0,
    logged: loggedByDate.get(row.on_date) ?? 0,
  }));
}

/* --------------------------------------------------------------------------
   Looking back — a day, a month, a year.
   -------------------------------------------------------------------------- */

/* Re-exported so the screens that already import it from here keep working;
   it lives in `lib/hours.ts` because client components need it too. */
export { asHours };

export type HistoryRange = "day" | "month" | "year";

export const HISTORY_RANGES: { key: HistoryRange; label: string }[] = [
  { key: "month", label: "This month" },
  { key: "day", label: "Today" },
  { key: "year", label: "This year" },
];

/**
 * The first date of a range, counted back from today.
 *
 * A month is thirty days and a year is three hundred and sixty-five, rather than
 * the calendar month or the calendar year. "The last month" is what somebody
 * means when they are looking at their own work on the 2nd, and a calendar month
 * would show them two days.
 */
export function rangeStart(range: HistoryRange, from: string = today()): string {
  const days = range === "day" ? 0 : range === "month" ? 30 : 365;
  const at = new Date(`${from}T00:00:00Z`);
  at.setUTCDate(at.getUTCDate() - days);
  return at.toISOString().slice(0, 10);
}

export interface DayHistoryEntry {
  on_date: string;
  clockIn: string | null;
  clockOut: string | null;
  /** Zero for a day that was started and never finished — see below. */
  clockedMinutes: number;
  loggedMinutes: number;

  /**
   * Time on breaks, and how many.
   *
   * Kept apart from the clocked total rather than subtracted from it. Both
   * numbers are facts and they answer different questions — "how long were
   * they here" and "how much of that was a break" — and a single number that
   * quietly means the first minus the second is one nobody can check.
   */
  breakMinutes: number;
  breaks: number;

  /** Time on the clock that no write-up accounts for. Never negative. */
  unaccountedMinutes: number;

  logs: WorkLogEntry[];
}

/** One line of a write-up, with enough around it to be read months later. */
export interface WorkLogEntry {
  id: string;
  minutes: number;
  summary: string;
  /** Which project, and whose. A project name alone is half the answer. */
  project: string | null;
  client: string | null;
  /** The task it was against, when it was against one. */
  task: string | null;
}

export interface DayHistory {
  entries: DayHistoryEntry[];
  clockedMinutes: number;
  loggedMinutes: number;
  breakMinutes: number;
  /** Days with a clock-in that was never closed. Shown, not silently fixed. */
  unfinished: number;
}

/**
 * Everything worked in a stretch of days, newest first.
 *
 * **Days with a write-up but no clock-in still appear.** They happen — somebody
 * adds a line for work done on a day off, or the clock was never started. A
 * history built only from attendance rows would drop that work entirely, and the
 * person looking at their own month would be told they did nothing that day.
 *
 * **A day started and never finished is shown as open, not guessed at.** Its
 * clocked time is zero because there is no end to subtract from; inventing one
 * would be inventing a fact about somebody's day, and this is the record people
 * are paid against.
 */
export async function getDayHistory(
  staffId: string,
  from: string,
  to: string = today(),
): Promise<DayHistory> {
  const supabase = await createClient();

  const [attendanceResult, logsResult] = await Promise.all([
    supabase
      .from("attendance")
      /* The breaks come with the day rather than as a second round trip keyed
         by attendance id — they are part of what the day was. */
      .select("id, on_date, clock_in, clock_out, adjust_note, breaks:attendance_breaks(started_at, ended_at)")
      .eq("staff_id", staffId)
      .gte("on_date", from)
      .lte("on_date", to)
      .order("on_date", { ascending: false }),
    supabase
      .from("work_logs")
      /* The client as well as the project. "Three hours on Clinic website" is
         half an answer when there are two clinics. */
      .select("*, project:client_projects(name, slug, client:clients(name)), task:tasks(title)")
      .eq("staff_id", staffId)
      .gte("on_date", from)
      .lte("on_date", to)
      .order("created_at", { ascending: true }),
  ]);

  if (attendanceResult.error)
    console.error("[day] history attendance failed:", attendanceResult.error.message);
  if (logsResult.error)
    console.error("[day] history logs failed:", logsResult.error.message);

  const logsByDate = new Map<string, HistoryLog[]>();
  for (const log of (logsResult.data ?? []) as unknown as HistoryLog[]) {
    const list = logsByDate.get(log.on_date) ?? [];
    list.push(log);
    logsByDate.set(log.on_date, list);
  }

  /*
    Widened where the embeds are.

    `AttendanceRow` and `WorkLogRow` describe the tables; these two reads ask
    for joined rows as well, and the row types cannot know about them. Named
    here rather than cast at each use, so the shape is stated once.
  */
  type HistoryAttendance = AttendanceRow & {
    breaks?: { started_at: string; ended_at: string | null }[];
  };

  type HistoryLog = WorkLogRow & {
    project?: { name: string; slug: string; client?: { name: string } | null } | null;
    task?: { title: string } | null;
  };

  const attendance = (attendanceResult.data ?? []) as unknown as HistoryAttendance[];
  const dates = new Set<string>([...attendance.map((row) => row.on_date), ...logsByDate.keys()]);

  const entries: DayHistoryEntry[] = [...dates]
    .sort((a, b) => b.localeCompare(a))
    .map((date) => {
      const row = attendance.find((entry) => entry.on_date === date) ?? null;
      const logs = logsByDate.get(date) ?? [];

      return {
        on_date: date,
        clockIn: row?.clock_in ?? null,
        clockOut: row?.clock_out ?? null,
        clockedMinutes: clocked(row),
        loggedMinutes: logs.reduce((sum, log) => sum + log.minutes, 0),

        /* Only breaks that ended. One still running has no length yet, and
           counting "now minus when it started" would make yesterday's forgotten
           break grow overnight. */
        breakMinutes: breakTotal(row),
        breaks: (row?.breaks ?? []).filter((entry) => entry.ended_at).length,

        unaccountedMinutes: Math.max(
          0,
          clocked(row) - breakTotal(row) - logs.reduce((sum, log) => sum + log.minutes, 0),
        ),

        logs: logs.map((log) => {
          const project = one(log.project);
          return {
            id: log.id,
            minutes: log.minutes,
            summary: log.summary,
            project: project?.name ?? null,
            client: one(project?.client)?.name ?? null,
            task: one(log.task)?.title ?? null,
          };
        }),
      };
    });

  return {
    entries,
    clockedMinutes: entries.reduce((sum, entry) => sum + entry.clockedMinutes, 0),
    loggedMinutes: entries.reduce((sum, entry) => sum + entry.loggedMinutes, 0),
    breakMinutes: entries.reduce((sum, entry) => sum + entry.breakMinutes, 0),
    unfinished: entries.filter((entry) => entry.clockIn && !entry.clockOut).length,
  };
}

/* -------------------------------------------------------------------------- */

/**
 * Minutes on the clock for one day.
 *
 * Zero for a day started and never finished. Its end is unknown, and
 * inventing one would be inventing a fact about somebody's day — this is the
 * record people are paid against.
 */
function clocked(row: { clock_in?: string | null; clock_out?: string | null } | null): number {
  if (!row?.clock_in || !row.clock_out) return 0;

  return Math.max(
    0,
    Math.round(
      (new Date(row.clock_out).getTime() - new Date(row.clock_in).getTime()) / 60000,
    ),
  );
}

/** Minutes on breaks that have actually ended. See the note at the call site. */
function breakTotal(
  row: { breaks?: { started_at: string; ended_at: string | null }[] } | null,
): number {
  return (row?.breaks ?? [])
    .filter((entry) => entry.ended_at)
    .reduce(
      (sum, entry) =>
        sum +
        Math.max(
          0,
          Math.round(
            (new Date(entry.ended_at as string).getTime() -
              new Date(entry.started_at).getTime()) /
              60000,
          ),
        ),
      0,
    );
}

/**
 * PostgREST types an embedded row as an array; it is one row or none.
 *
 * Written once because getting it wrong reads as "the join returned nothing"
 * rather than as a shape mistake, and that is an hour every time.
 */
function one<T>(value: T | T[] | null | undefined): T | null {
  if (Array.isArray(value)) return value[0] ?? null;
  return value ?? null;
}
