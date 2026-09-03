"use server";

import { revalidatePath } from "next/cache";
import { farewell, greeting } from "@/lib/time-of-day";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { requireMenu } from "@/lib/auth/session";
import { checkFence, type Fix } from "@/lib/geo";
import { createClient } from "@/lib/supabase/server";
import { fieldErrors, type ActionState } from "@/lib/actions/state";
import type { Database, FenceVerdictKey } from "@/types/database";

/**
 * The working day: the clock, and what got done.
 *
 * The owner's description, and the rule that shapes this file:
 *
 *   > logout se pehle wo ek task banayega ki kya-kya kiya hai aur kiske liye
 *
 * So **clocking out is refused until the day has been written up**. That is not
 * bureaucracy for its own sake: an attendance system that records only hours
 * tells you somebody was here and nothing about what for, and the answer three
 * weeks later — when a client asks what those hours went on — is a shrug.
 *
 * Asking at the end of the day is the only moment it costs nothing. Asked the
 * next morning it is guesswork; asked at the end of the month it is fiction.
 */

/** Today, in the timezone the company actually works in. */
function today(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
}


/* --------------------------------------------------------------------------
   Where the press happened.

   The owner's rule, 2026-08-30: clocking in and out is checked against the work
   address on the employee's record — which lives in the company website, and
   reaches this application through `portal.staff_workplace`.

   **It fails open when there is no fence, and only then.** Somebody with no work
   address set can clock in from anywhere, recorded honestly as "unchecked"
   rather than dressed up as a pass. That direction is deliberate and it is the
   opposite of the roles rule: a missing role costs you authority, which is safe,
   while a missing address costing you your day is not — it would lock out the
   whole company the moment the master data is late.

   Where a fence **is** set, a reading outside it is refused and nothing is
   written. A clock-in that was refused is not a clock-in.
   -------------------------------------------------------------------------- */

type Client = SupabaseClient<Database, "portal">;

interface Placement {
  ok: boolean;
  /** The sentence to show. Null when there is nothing worth saying. */
  message: string | null;
  columns: Record<string, number | string | null>;
}

function readFix(formData: FormData): Fix | null {
  const raw = formData.get("latitude");
  const latitude = Number(raw);
  const longitude = Number(formData.get("longitude"));
  const accuracyMetres = Number(formData.get("accuracy"));

  if (!raw || Number.isNaN(latitude) || Number.isNaN(longitude)) return null;

  return { latitude, longitude, accuracyMetres };
}

async function place(
  supabase: Client,
  staffId: string,
  formData: FormData,
  prefix: "clock_in" | "clock_out",
): Promise<Placement> {
  const fix = readFix(formData);

  const { data: workplace } = await supabase
    .from("staff_workplace")
    .select("work_latitude, work_longitude, work_radius_metres")
    .eq("staff_id", staffId)
    .maybeSingle();

  const fence =
    workplace?.work_latitude != null && workplace.work_longitude != null
      ? {
          latitude: Number(workplace.work_latitude),
          longitude: Number(workplace.work_longitude),
          radiusMetres: workplace.work_radius_metres ?? 200,
        }
      : null;

  /* Nothing to check against. Recorded as unchecked, with the coordinates if we
     happen to have them — so the day a fence is set, the weeks before it are
     still readable. */
  if (!fence) {
    return {
      ok: true,
      message: null,
      columns: {
        [prefix + "_lat"]: fix?.latitude ?? null,
        [prefix + "_lng"]: fix?.longitude ?? null,
        [prefix + "_accuracy_m"]: fix ? Math.round(fix.accuracyMetres) : null,
        [prefix + "_distance_m"]: null,
        [prefix + "_verdict"]: "unchecked" satisfies FenceVerdictKey,
      },
    };
  }

  /* A fence exists and the browser gave us nothing. Refused — accepting it would
     make the fence optional for anybody who blocks location. */
  if (!fix) {
    return {
      ok: false,
      message:
        "Your location is needed to clock in or out. Allow it for this site and try again — it is only read at these two moments.",
      columns: {},
    };
  }

  const verdict = checkFence(fix, fence);

  if (!verdict.allowed) {
    return { ok: false, message: verdict.message, columns: {} };
  }

  return {
    ok: true,
    message: verdict.borderline ? verdict.message : null,
    columns: {
      [prefix + "_lat"]: fix.latitude,
      [prefix + "_lng"]: fix.longitude,
      [prefix + "_accuracy_m"]: Math.round(fix.accuracyMetres),
      [prefix + "_distance_m"]: verdict.distanceMetres,
      [prefix + "_verdict"]: (verdict.borderline
        ? "borderline"
        : "inside") satisfies FenceVerdictKey,
    },
  };
}

/**
 * Start the day.
 *
 * Idempotent on purpose: pressing it twice, or on a second device, must not
 * create a second row or move the first one later. The unique index on
 * (staff_id, on_date) is what guarantees that; this reports it kindly.
 */
export async function clockIn(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const session = await requireMenu("day");
  const supabase = await createClient();

  const { data: existing } = await supabase
    .from("attendance")
    .select("id, clock_out")
    .eq("staff_id", session.staff.id)
    .eq("on_date", today())
    .maybeSingle();

  if (existing) {
    return {
      status: "error",
      message: existing.clock_out
        ? "You have already finished for today. Starting again would overwrite when you began."
        : "You are already clocked in.",
    };
  }

  const placement = await place(supabase, session.staff.id, formData, "clock_in");

  if (!placement.ok) {
    return {
      status: "error",
      message: placement.message ?? "Could not check where you are.",
    };
  }

  const { error } = await supabase.from("attendance").insert({
    staff_id: session.staff.id,
    on_date: today(),
    ...placement.columns,
  });

  if (error) {
    console.error("[day] clock in failed:", error.message);
    return { status: "error", message: "Could not start the day. Nothing was recorded." };
  }

  revalidatePath("/day");

  return {
    status: "success",
    message: placement.message
      ? `${greeting()}. Clocked in. ${placement.message}`
      : `${greeting()}. Clocked in.`,
  };
}

/**
 * End the day — but only once it has been written up.
 *
 * The refusal is the feature. It is worded as what to do rather than what went
 * wrong, because somebody hitting it is trying to leave.
 */
export async function clockOut(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const session = await requireMenu("day");
  const supabase = await createClient();

  const { count } = await supabase
    .from("work_logs")
    .select("*", { count: "exact", head: true })
    .eq("staff_id", session.staff.id)
    .eq("on_date", today());

  if ((count ?? 0) === 0) {
    return {
      status: "error",
      message:
        "Write up the day first — what you did and which project it was for. One line is enough, and it is the only moment it costs nothing.",
    };
  }

  const placement = await place(supabase, session.staff.id, formData, "clock_out");

  if (!placement.ok) {
    return {
      status: "error",
      message: placement.message ?? "Could not check where you are.",
    };
  }

  const { data, error } = await supabase
    .from("attendance")
    .update({ clock_out: new Date().toISOString(), ...placement.columns })
    .eq("staff_id", session.staff.id)
    .eq("on_date", today())
    .is("clock_out", null)
    .select("id");

  if (error) {
    console.error("[day] clock out failed:", error.message);
    return { status: "error", message: "Could not finish the day. Nothing was changed." };
  }

  if (!data || data.length === 0) {
    return {
      status: "error",
      message: "You are not clocked in today, so there is nothing to finish.",
    };
  }

  revalidatePath("/day");

  return {
    status: "success",
    message: placement.message
      ? `Clocked out. ${placement.message}`
      : `Clocked out. ${farewell()}`,
  };
}

const logSchema = z.object({
  project_id: z.string().uuid("Which project was this for?"),
  task_id: z.string().uuid().or(z.literal("")).optional(),
  minutes: z.coerce
    .number()
    .int()
    .min(5, "Round it to at least five minutes.")
    .max(1440, "There are not that many minutes in a day."),
  summary: z
    .string()
    .trim()
    .min(5, "A few words about what you actually did.")
    .max(2000, "That is very long for one day's line."),
});

/**
 * Write up a piece of the day.
 *
 * Several of these per day is the normal case — an hour on one project, three on
 * another. Forcing one row per day would make somebody choose which project to
 * name, and the honest answer is usually both.
 *
 * The task is optional and the project is not. "For whom" is the question this
 * answers, and that is a project; the task is useful when there happens to be
 * one, and there often is not — a call about the work is work.
 */
export async function addWorkLog(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const session = await requireMenu("day");

  const parsed = logSchema.safeParse({
    project_id: formData.get("project_id"),
    task_id: formData.get("task_id") || undefined,
    minutes: formData.get("minutes"),
    summary: formData.get("summary"),
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: "Check the highlighted fields.",
      fieldErrors: fieldErrors(parsed.error.issues),
    };
  }

  const supabase = await createClient();

  const { error } = await supabase.from("work_logs").insert({
    staff_id: session.staff.id,
    project_id: parsed.data.project_id,
    task_id: parsed.data.task_id || null,
    on_date: today(),
    minutes: parsed.data.minutes,
    summary: parsed.data.summary,
  });

  if (error) {
    console.error("[day] work log failed:", error.message);
    return { status: "error", message: "That did not save. Nothing was recorded." };
  }

  revalidatePath("/day");

  return { status: "success", message: "Added." };
}

/** Remove a line written by mistake. Your own, and only today's. */
export async function removeWorkLog(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const session = await requireMenu("day");

  const id = String(formData.get("log_id") ?? "");
  if (!id) return { status: "error", message: "That request did not make sense." };

  const supabase = await createClient();

  /*
    Today's only.

    Yesterday's write-up is a record somebody may already have read — a client
    asking where four hours went, a colleague picking the work up. Correcting it
    is a conversation, not a delete button.
  */
  const { data, error } = await supabase
    .from("work_logs")
    .delete()
    .eq("id", id)
    .eq("staff_id", session.staff.id)
    .eq("on_date", today())
    .select("id");

  if (error) {
    console.error("[day] remove log failed:", error.message);
    return { status: "error", message: "Could not remove it." };
  }

  if (!data || data.length === 0) {
    return {
      status: "error",
      message: "That line is not from today, so it stays. Add a correcting line instead.",
    };
  }

  /*
    Deleting the last line takes the day's finish back with it.

    The owner's rule, and it closes a real hole: somebody clocked out, then
    removed every line of what they did, and the day stayed finished with
    nothing accounting for the hours. Finishing requires a write-up, so a day
    with no write-up cannot be a finished day — the two have to move together
    or the rule is only enforced on the way in.

    They are told, and they have to clock out again once they have written
    something down.
  */
  const { count: linesLeft } = await supabase
    .from("work_logs")
    .select("id", { count: "exact", head: true })
    .eq("staff_id", session.staff.id)
    .eq("on_date", today());

  if ((linesLeft ?? 0) === 0) {
    const { data: reopened } = await supabase
      .from("attendance")
      .update({ clock_out: null })
      .eq("staff_id", session.staff.id)
      .eq("on_date", today())
      .not("clock_out", "is", null)
      .select("id");

    if (reopened && reopened.length > 0) {
      /*
        Told twice, on purpose: on the screen they are looking at, and in the
        bell — because the screen they are looking at is the one they are
        about to close.
      */
      await supabase.from("notifications").insert({
        staff_id: session.staff.id,
        kind: "day.reopened",
        title: "Your day was reopened",
        body:
          "You removed the last line of what you did today, so the finish was " +
          "taken back. Write up the day and clock out again.",
        link: "/day",
      });

      revalidatePath("/", "layout");

      return {
        status: "success",
        message:
          "Removed — and that was the last line, so your day is open again. " +
          "Write up what you did and clock out.",
      };
    }
  }

  revalidatePath("/day");

  return { status: "success", message: "Removed." };
}

/* -------------------------------------------------------------------------- */
/* Breaks                                                                      */
/* -------------------------------------------------------------------------- */

/**
 * Start a break.
 *
 * ---------------------------------------------------------------------------
 * **No location check, unlike clocking in.** Clocking in answers "were you at
 * work"; a break answers "were you working", and those are different
 * questions. Asking somebody to prove where they are before they can stop for
 * lunch would be surveillance rather than timekeeping, and it would fail for
 * the person who steps outside to take it.
 *
 * A second break while one is open is refused by a partial unique index rather
 * than by this check — the check is here so a double-tap gets a sentence
 * instead of a constraint violation nobody can read.
 */
export async function startBreak(
  _previous: ActionState,
  _formData: FormData,
): Promise<ActionState> {
  const session = await requireMenu("day");
  const supabase = await createClient();

  const { data: attendance } = await supabase
    .from("attendance")
    .select("id, clock_out")
    .eq("staff_id", session.staff.id)
    .eq("on_date", today())
    .maybeSingle();

  if (!attendance) {
    return { status: "error", message: "Clock in first — a break is time off the clock." };
  }

  if (attendance.clock_out) {
    return { status: "error", message: "The day is finished. There is nothing to break from." };
  }

  const { error } = await supabase
    .from("attendance_breaks")
    .insert({ attendance_id: attendance.id });

  if (error) {
    // The partial unique index is what refuses a second open break.
    if (error.code === "23505") {
      return { status: "error", message: "You are already on a break." };
    }

    console.error("[day] start break failed:", error.message);
    return { status: "error", message: "Could not start the break. Nothing was changed." };
  }

  revalidatePath("/day");
  return { status: "success", message: "On a break. The clock keeps running; this comes off it." };
}

/**
 * End the break that is open.
 *
 * Matched on `ended_at is null` rather than on an id from the form, so a stale
 * page cannot close a break that was already closed — and there can only ever
 * be one open, which the index guarantees.
 */
export async function endBreak(
  _previous: ActionState,
  _formData: FormData,
): Promise<ActionState> {
  const session = await requireMenu("day");
  const supabase = await createClient();

  const { data: attendance } = await supabase
    .from("attendance")
    .select("id")
    .eq("staff_id", session.staff.id)
    .eq("on_date", today())
    .maybeSingle();

  if (!attendance) {
    return { status: "error", message: "There is no day to end a break on." };
  }

  const { data, error } = await supabase
    .from("attendance_breaks")
    .update({ ended_at: new Date().toISOString() })
    .eq("attendance_id", attendance.id)
    .is("ended_at", null)
    .select("id");

  if (error) {
    console.error("[day] end break failed:", error.message);
    return { status: "error", message: "Could not end the break. Nothing was changed." };
  }

  if ((data ?? []).length === 0) {
    return { status: "error", message: "You are not on a break." };
  }

  revalidatePath("/day");
  return { status: "success", message: "Back on." };
}
