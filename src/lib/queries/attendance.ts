import "server-only";
import type { PageRequest } from "@/lib/pagination";

import { createClient } from "@/lib/supabase/server";

/**
 * Where people clocked in and out, for whoever manages them.
 *
 * ---------------------------------------------------------------------------
 * **All of this was already being recorded and shown nowhere.** Every clock-in
 * writes coordinates, how far off the workplace it was, and a verdict; the
 * check that produced them refuses a clock-in outside the fence. None of it
 * reached a screen, so the one question the feature exists to answer — *did
 * they actually come in* — had no way to be asked.
 *
 * **The fence itself is shown beside the reading.** A distance of 180 metres
 * means nothing without knowing the radius is 200. Showing one without the
 * other is how a number becomes an accusation.
 *
 * ---------------------------------------------------------------------------
 * **No filter here.** The policy on `attendance` decides who sees whose rows,
 * and `staff_workplace` returns your own row or everybody's depending on
 * `portal.is_admin()`. A developer asking this question gets their own days
 * back, which is right — it is their own record.
 */

export interface AttendanceDay {
  id: string;
  staffId: string;
  person: string;
  onDate: string;
  clockIn: string | null;
  clockOut: string | null;

  /** How far from the workplace, and what the check made of it. */
  inDistanceM: number | null;
  inVerdict: string | null;
  outDistanceM: number | null;
  outVerdict: string | null;

  /** The coordinates, for a map link. Null when the browser gave none. */
  inLat: number | null;
  inLng: number | null;
  outLat: number | null;
  outLng: number | null;

  /** What they were being measured against, so a distance means something. */
  site: { address: string | null; radiusM: number | null } | null;
}

/**
 * A page of days.
 *
 * This is the fastest-growing list in the application — a row per person per
 * day, so ten people over a year is two and a half thousand. It was the first
 * one that needed paging rather than the last.
 *
 * The count comes back with the rows from one request, so the total can never
 * describe a different set from the rows beside it.
 */
export async function getAttendance(
  from: string,
  to: string,
  request?: PageRequest,
): Promise<{ rows: AttendanceDay[]; total: number | null }> {
  const supabase = await createClient();

  let builder = supabase
      .from("attendance")
      /*
        The join is named, and it has to be.

        `attendance` has two foreign keys into `staff` — whose day it is, and
        who adjusted it. An unnamed embed comes back as "more than one
        relationship was found", the query returns nothing, and the table draws
        "nobody clocked in" with the failure only in a log. Three browser tests
        passed on that empty table before this line existed.
      */
      .select(
        `id, staff_id, on_date, clock_in, clock_out,
         clock_in_lat, clock_in_lng, clock_in_distance_m, clock_in_verdict,
         clock_out_lat, clock_out_lng, clock_out_distance_m, clock_out_verdict,
         staff:staff!attendance_staff_id_fkey(full_name)`,
        { count: "exact" },
      )
      .gte("on_date", from)
      .lte("on_date", to)
      .order("on_date", { ascending: false });

  if (request) builder = builder.range(request.from, request.to);

  const [days, workplaces] = await Promise.all([
    builder,
    /* The fences, so a distance can be read against its own radius. One call
       for everybody rather than one per row. */
    supabase
      .from("staff_workplace")
      .select("staff_id, address, work_radius_metres"),
  ]);

  if (days.error) {
    console.error("[attendance] read failed:", days.error.message);
    return { rows: [], total: null };
  }

  const sites = new Map(
    (workplaces.data ?? []).map((row) => [
      row.staff_id,
      { address: row.address, radiusM: row.work_radius_metres },
    ]),
  );

  const rows = (days.data ?? []).map((row) => {
    const day = row as unknown as {
      id: string;
      staff_id: string;
      on_date: string;
      clock_in: string | null;
      clock_out: string | null;
      clock_in_lat: number | null;
      clock_in_lng: number | null;
      clock_in_distance_m: number | null;
      clock_in_verdict: string | null;
      clock_out_lat: number | null;
      clock_out_lng: number | null;
      clock_out_distance_m: number | null;
      clock_out_verdict: string | null;
      staff: { full_name: string } | { full_name: string }[] | null;
    };

    const person = Array.isArray(day.staff) ? day.staff[0] : day.staff;

    return {
      id: day.id,
      staffId: day.staff_id,
      person: person?.full_name ?? "Someone",
      onDate: day.on_date,
      clockIn: day.clock_in,
      clockOut: day.clock_out,
      inDistanceM: day.clock_in_distance_m,
      inVerdict: day.clock_in_verdict,
      outDistanceM: day.clock_out_distance_m,
      outVerdict: day.clock_out_verdict,
      inLat: day.clock_in_lat,
      inLng: day.clock_in_lng,
      outLat: day.clock_out_lat,
      outLng: day.clock_out_lng,
      site: sites.get(day.staff_id) ?? null,
    };
  });

  return { rows, total: days.count ?? null };
}

/**
 * How many people have no workplace set.
 *
 * Worth saying out loud on the screen. Every reading currently comes back
 * `unchecked`, and a column of "unchecked" with no explanation reads as broken
 * software rather than as a setting nobody has filled in.
 */
export async function countUnfenced(): Promise<{ without: number; total: number }> {
  const supabase = await createClient();

  const [staff, fences] = await Promise.all([
    supabase.from("staff").select("id").eq("is_active", true),
    supabase
      .from("staff_workplace")
      .select("staff_id")
      .not("work_latitude", "is", null),
  ]);

  const total = (staff.data ?? []).length;
  const fenced = new Set((fences.data ?? []).map((row) => row.staff_id));

  return {
    without: (staff.data ?? []).filter((row) => !fenced.has(row.id)).length,
    total,
  };
}
