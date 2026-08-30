"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireSession, requireStaff } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { fieldErrors, type ActionState } from "@/lib/actions/state";

/**
 * Talking about a request, and saying your part of a project is done.
 *
 * Two small actions that together carry the owner's rule from 2026-08-30: a
 * client's request is a conversation until somebody approves it, and the change
 * allowance opens only once everybody on the project has finished.
 */

const messageSchema = z.object({
  request_id: z.string().uuid(),
  body: z
    .string()
    .trim()
    .min(2, "Say something.")
    .max(4000, "That is very long — send the detail by email and summarise here."),
  internal: z.boolean(),
});

/**
 * Add a message to a request's thread.
 *
 * **The author's name is stored on the message**, not looked up through the
 * person. People leave, and a thread that reads "Someone: yes, we agreed to
 * this" a year later is worth nothing at exactly the moment it matters.
 *
 * **An internal note is staff-only**, and the database enforces both halves: a
 * client cannot write one (a check constraint) and cannot read one (the policy).
 * This function only decides what to offer.
 */
export async function sendMessage(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const session = await requireSession();

  const parsed = messageSchema.safeParse({
    request_id: formData.get("request_id"),
    body: formData.get("body"),
    internal: formData.get("internal") === "on",
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: "Check the highlighted fields.",
      fieldErrors: fieldErrors(parsed.error.issues),
    };
  }

  const internal = parsed.data.internal && Boolean(session.staff);
  const supabase = await createClient();

  const { error } = await supabase.from("request_messages").insert({
    request_id: parsed.data.request_id,
    staff_id: session.staff?.id ?? null,
    client_user_id: session.clientUser?.id ?? null,
    author_name: session.name,
    body: parsed.data.body,
    is_internal: internal,
  });

  if (error) {
    console.error("[conversation] message failed:", error.message);
    return { status: "error", message: "That did not send. Nothing was added." };
  }

  revalidatePath("/", "layout");

  return {
    status: "success",
    message: internal ? "Added, visible to the team only." : "Sent.",
  };
}

const partSchema = z.object({
  project_id: z.string().uuid(),
  note: z.string().trim().max(1000).optional(),
});

/**
 * Say your part of the documented work is done.
 *
 * **Your own row, and nobody else's.** Four developers on a project means four
 * of these — one person's "finished" is one person's opinion about their own
 * work. The project counts as delivered when nobody is left unfinished, and a
 * trigger does that arithmetic so nobody can set the moment by hand.
 *
 * What follows from it is not small: delivery opens the client's agreed change
 * rounds. So the note is asked for, and the screen says what pressing this
 * means.
 */
export async function markPartDone(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const session = await requireStaff();

  const parsed = partSchema.safeParse({
    project_id: formData.get("project_id"),
    note: formData.get("note") || undefined,
  });

  if (!parsed.success) {
    return { status: "error", message: "That request did not make sense." };
  }

  const supabase = await createClient();

  const { data, error } = await supabase
    .from("project_members")
    .update({
      completed_at: new Date().toISOString(),
      completion_note: parsed.data.note ?? null,
    })
    .eq("project_id", parsed.data.project_id)
    .eq("staff_id", session.staff.id)
    .is("completed_at", null)
    .select("id");

  if (error) {
    console.error("[conversation] mark done failed:", error.message);
    return { status: "error", message: "That did not save. Nothing was changed." };
  }

  if (!data || data.length === 0) {
    return {
      status: "error",
      message: "You are either not on this project, or your part is already marked done.",
    };
  }

  revalidatePath("/", "layout");

  return {
    status: "success",
    message: "Marked done. If everybody on the project has, it now counts as delivered.",
  };
}

/**
 * Take it back.
 *
 * Left possible on purpose, and honestly: work is found to be unfinished all the
 * time, and the alternative is somebody quietly leaving a project marked
 * delivered because there was no way to say otherwise.
 *
 * It closes the change allowance again — the trigger clears the delivery — which
 * is the correct reading. A client asking for changes to something still being
 * built is asking about the build, and that was never what the allowance was
 * for.
 */
export async function reopenPart(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const session = await requireStaff();

  const projectId = String(formData.get("project_id") ?? "");
  if (!projectId) return { status: "error", message: "That request did not make sense." };

  const supabase = await createClient();

  const { error } = await supabase
    .from("project_members")
    .update({ completed_at: null, completion_note: null })
    .eq("project_id", projectId)
    .eq("staff_id", session.staff.id);

  if (error) {
    console.error("[conversation] reopen failed:", error.message);
    return { status: "error", message: "Could not change it." };
  }

  revalidatePath("/", "layout");

  return {
    status: "success",
    message: "Reopened. The project is no longer marked delivered.",
  };
}
