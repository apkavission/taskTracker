"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireSession } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { fieldErrors, type ActionState } from "@/lib/actions/state";

/**
 * The conversation about a project as a whole.
 *
 * Not about one task, one request or one approval — those each have their own
 * thread, and keeping them separate is what makes them useful later, because the
 * reason for a decision sits next to the decision.
 *
 * This is for everything else: "we're away next week", "the domain is bought",
 * "who is calling them back". It used to happen on WhatsApp, where nobody who
 * joins the project later can read it.
 *
 * **Internal messages are staff-only, and the database is what enforces it.** A
 * client cannot write one (a check constraint) and cannot read one (the policy).
 * This only decides what to offer.
 */

const schema = z.object({
  project_id: z.string().uuid(),
  body: z
    .string()
    .trim()
    .min(2, "Say something.")
    .max(4000, "That is very long for a message — send the detail as a file."),
  internal: z.boolean(),
});

export async function sendProjectMessage(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const session = await requireSession();

  const parsed = schema.safeParse({
    project_id: formData.get("project_id"),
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

  const { error } = await supabase.from("project_messages").insert({
    project_id: parsed.data.project_id,
    staff_id: session.staff?.id ?? null,
    client_user_id: session.clientUser?.id ?? null,
    /* Stored on the message, not looked up through the person: people leave, and
       "Someone: yes, go ahead" a year later is worth nothing. */
    author_name: session.name,
    body: parsed.data.body,
    is_internal: internal,
  });

  if (error) {
    console.error("[project chat] message failed:", error.message);
    return { status: "error", message: "That did not send. Nothing was added." };
  }

  revalidatePath("/", "layout");

  return {
    status: "success",
    message: internal ? "Added, visible to the team only." : "Sent.",
  };
}
