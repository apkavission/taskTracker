"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireStaff } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { fieldErrors, type ActionState } from "@/lib/actions/state";

/**
 * Time against one task.
 *
 * **Not the same thing as the day's write-up, and both are needed.** The write-up
 * answers "what did today go on" in somebody's own words, against a project —
 * which is the question a client asks and the one a person can actually answer at
 * six in the evening. This answers "how long did *this* take", against a task,
 * which is the question the next estimate depends on.
 *
 * Trying to make one do both jobs is how you get a system where either the days
 * do not add up or nobody fills it in. They are separate tables and separate
 * screens on purpose.
 *
 * **`tasks.logged_hours` is not written here.** A database trigger keeps it equal
 * to the sum of these rows — see `20260830000020_logged_hours_and_notice.sql`. It
 * had been zero on every task in the system until then, because the column
 * existed and nothing ever wrote to it, and a zero is read as a fact rather than
 * as an absence.
 */

const logSchema = z.object({
  task_id: z.string().uuid(),
  minutes: z.coerce
    .number()
    .int()
    .min(5, "Round it to at least five minutes.")
    .max(1440, "There are not that many minutes in a day."),
  note: z.string().trim().max(500).optional(),
  logged_on: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
});

export async function logTime(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const session = await requireStaff();

  const parsed = logSchema.safeParse({
    task_id: formData.get("task_id"),
    minutes: formData.get("minutes"),
    note: formData.get("note") || undefined,
    logged_on: formData.get("logged_on") || undefined,
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: "Check the highlighted fields.",
      fieldErrors: fieldErrors(parsed.error.issues),
    };
  }

  const supabase = await createClient();

  const { error } = await supabase.from("time_entries").insert({
    task_id: parsed.data.task_id,
    staff_id: session.staff.id,
    minutes: parsed.data.minutes,
    note: parsed.data.note ?? null,
    /* Defaults to today in the database. Passed only when somebody is recording
       a day they forgot, which is the honest common case. */
    ...(parsed.data.logged_on ? { logged_on: parsed.data.logged_on } : {}),
  });

  if (error) {
    console.error("[time] log failed:", error.message);
    return { status: "error", message: "That did not save. Nothing was recorded." };
  }

  revalidatePath("/", "layout");

  return { status: "success", message: "Recorded." };
}

/**
 * Take back an entry you added by mistake.
 *
 * **Your own, and only your own** — an admin included. Somebody else's record of
 * how long their work took is theirs to correct; deleting it for them leaves
 * them explaining a number they never wrote.
 */
export async function removeTimeEntry(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const session = await requireStaff();

  const id = String(formData.get("entry_id") ?? "");
  if (!id) return { status: "error", message: "That request did not make sense." };

  const supabase = await createClient();

  const { data, error } = await supabase
    .from("time_entries")
    .delete()
    .eq("id", id)
    .eq("staff_id", session.staff.id)
    .select("id");

  if (error) {
    console.error("[time] remove failed:", error.message);
    return { status: "error", message: "Could not remove it." };
  }

  if (!data || data.length === 0) {
    return { status: "error", message: "That entry is not yours to remove." };
  }

  revalidatePath("/", "layout");

  return { status: "success", message: "Removed." };
}
