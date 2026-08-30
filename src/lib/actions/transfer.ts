"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireStaff } from "@/lib/auth/session";
import { buildHandoverEmail, sendMail } from "@/lib/email/mailer";
import { createClient } from "@/lib/supabase/server";
import { fieldErrors, type ActionState } from "@/lib/actions/state";

/**
 * Handing work to another developer.
 *
 * The owner's rule, 2026-08-30, and the shape of everything in this file:
 *
 *   An admin's assignment is **not** answerable. It arrives, and it is yours.
 *   A developer may **offer** their own task to a colleague, with a reason.
 *   The colleague answers **once** — accept, or refuse with a reason.
 *   Until they answer, the task has not moved.
 *
 * That last line is the one worth stating plainly, because the obvious
 * implementation gets it wrong: moving the task at the moment of offering and
 * moving it back on refusal would leave the work owned by somebody who never
 * agreed to it, and every board in between would have been lying.
 */

const offerSchema = z.object({
  task_id: z.string().uuid(),
  to_staff_id: z.string().uuid("Who are you handing it to?"),
  reason: z
    .string()
    .trim()
    .min(5, "Say why — the person picking this up has to plan around it.")
    .max(1000),
});

/**
 * Offer your task to somebody else.
 *
 * Refused unless it is actually yours. Handing on work that was never yours is
 * not a handover, it is a reassignment, and that is a decision about somebody
 * else's week — which is an admin's job.
 */
export async function offerTransfer(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const session = await requireStaff();

  const parsed = offerSchema.safeParse({
    task_id: formData.get("task_id"),
    to_staff_id: formData.get("to_staff_id"),
    reason: formData.get("reason"),
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: "Check the highlighted fields.",
      fieldErrors: fieldErrors(parsed.error.issues),
    };
  }

  const { task_id, to_staff_id, reason } = parsed.data;

  if (to_staff_id === session.staff.id) {
    return { status: "error", message: "That is you. Pick somebody else." };
  }

  const supabase = await createClient();

  const { data: task } = await supabase
    .from("tasks")
    .select("id, assignee_id, title")
    .eq("id", task_id)
    .maybeSingle();

  if (!task) return { status: "error", message: "That task is no longer there." };

  if (task.assignee_id !== session.staff.id) {
    return {
      status: "error",
      message:
        "This is not assigned to you, so it is not yours to hand on. An admin can move it.",
    };
  }

  const { data: open } = await supabase
    .from("task_transfers")
    .select("id, to_staff_id")
    .eq("task_id", task_id)
    .eq("status", "pending")
    .maybeSingle();

  if (open) {
    return {
      status: "error",
      message: "This is already offered to somebody and waiting for their answer.",
    };
  }

  const { error } = await supabase.from("task_transfers").insert({
    task_id,
    from_staff_id: session.staff.id,
    to_staff_id,
    reason,
    status: "pending",
  });

  if (error) {
    console.error("[transfer] offer failed:", error.message);
    return { status: "error", message: "That did not save. Nothing was handed over." };
  }

  /*
    Tell them, and say honestly whether it went.

    **After the write, and never allowed to undo it.** The offer is recorded; a
    refused SMTP connection must not make a correctly recorded handover look
    like a failure. But an offer nobody sees is the whole problem this feature
    has — the task sits with somebody expecting to be rid of it — so a failed
    send is reported as what it is: somebody to tell by hand.
  */
  const { data: recipient } = await supabase
    .from("staff")
    .select("full_name, email")
    .eq("id", to_staff_id)
    .maybeSingle();

  const mailed = recipient?.email
    ? await buildHandoverEmail({
        to: recipient.email,
        toName: recipient.full_name,
        fromName: session.staff.full_name,
        taskTitle: task.title,
        taskId: task_id,
        reason,
      }).then(sendMail)
    : ({ sent: false, reason: "no-address" } as const);

  revalidatePath("/", "layout");

  if (!mailed.sent) {
    return {
      status: "success",
      message:
        "Offered — it stays yours until they accept. They were not emailed, so tell them yourself.",
    };
  }

  return {
    status: "success",
    message: "Offered, and they have been emailed. It stays yours until they accept.",
  };
}

const answerSchema = z.object({
  transfer_id: z.string().uuid(),
  answer: z.enum(["accepted", "rejected"]),
  reason: z.string().trim().max(1000).optional(),
});

/**
 * Accept or refuse work you have been offered.
 *
 * **Once.** The database refuses a second answer, and this refuses it first with
 * a sentence rather than an exception. A handover that can be reopened leaves a
 * task whose owner depends on who last clicked, and nobody able to say who was
 * responsible on Tuesday.
 *
 * **A refusal must say why.** Accepting needs no words — the work moving is the
 * message. Refusing sends it back to somebody who now has to plan around it, and
 * "no" on its own tells them nothing they can act on.
 *
 * The move itself is a database trigger, not code here: an accepted transfer
 * whose task never moved would be a record claiming work changed hands when it
 * did not, and the two writes have to succeed or fail together.
 */
export async function answerTransfer(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const session = await requireStaff();

  const parsed = answerSchema.safeParse({
    transfer_id: formData.get("transfer_id"),
    answer: formData.get("answer"),
    reason: formData.get("reason") || undefined,
  });

  if (!parsed.success) {
    return { status: "error", message: "That request did not make sense." };
  }

  const { transfer_id, answer, reason } = parsed.data;

  if (answer === "rejected" && (!reason || reason.length < 5)) {
    return {
      status: "error",
      message: "Say why you cannot take it. One line is enough.",
      fieldErrors: { reason: "A reason is needed to refuse." },
    };
  }

  const supabase = await createClient();

  const { data: transfer } = await supabase
    .from("task_transfers")
    .select("id, to_staff_id, status")
    .eq("id", transfer_id)
    .maybeSingle();

  if (!transfer) return { status: "error", message: "That handover is no longer there." };

  if (transfer.to_staff_id !== session.staff.id) {
    return { status: "error", message: "This one was not offered to you." };
  }

  if (transfer.status !== "pending") {
    return {
      status: "error",
      message: "You have already answered this one. Ask an admin if it needs to change.",
    };
  }

  const { error } = await supabase
    .from("task_transfers")
    .update({
      status: answer,
      responded_at: new Date().toISOString(),
      response_reason: reason ?? null,
    })
    .eq("id", transfer_id)
    .eq("status", "pending");

  if (error) {
    console.error("[transfer] answer failed:", error.message);
    return { status: "error", message: "That did not save. Nothing was changed." };
  }

  revalidatePath("/", "layout");

  return {
    status: "success",
    message:
      answer === "accepted"
        ? "Taken on. It is on your board now."
        : "Refused, with your reason. It stays with them.",
  };
}
