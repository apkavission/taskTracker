"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin, requireClient, requireSession, requireStaff } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { fieldErrors, type ActionState } from "@/lib/actions/state";

/**
 * Asking, and answering.
 *
 * This is the other half of the rule the board enforces by not letting a client
 * drag anything: **a client asking for something does not create work.** It
 * creates a request, which somebody reads and either turns into a task or
 * declines with a reason.
 *
 * Without this file that rule is a wall with no door in it — the client is told
 * to ask and has nowhere to ask. It was the largest gap in this application on
 * 2026-08-30 and it is why these screens exist before assigning or passwords.
 */

const askSchema = z.object({
  project_id: z.string().uuid(),
  title: z
    .string()
    .trim()
    .min(3, "Give it a short title so it can be found again.")
    .max(160, "That title is too long — put the detail below."),
  description: z
    .string()
    .trim()
    .max(4000, "That is very long. Send the detail by email and summarise it here.")
    .optional(),
});

/** A client asks for something. */
export async function submitRequest(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const session = await requireClient();

  const parsed = askSchema.safeParse({
    project_id: formData.get("project_id"),
    title: formData.get("title"),
    description: formData.get("description") || undefined,
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: "Check the highlighted fields.",
      fieldErrors: fieldErrors(parsed.error.issues),
    };
  }

  const supabase = await createClient();

  const { error } = await supabase.from("client_requests").insert({
    project_id: parsed.data.project_id,
    client_user_id: session.clientUser.id,
    title: parsed.data.title,
    description: parsed.data.description ?? null,
    status: "submitted",
  });

  if (error) {
    console.error("[requests] submit failed:", error.message);
    return {
      status: "error",
      message: "That did not send. Nothing was submitted — try again in a moment.",
    };
  }

  revalidatePath("/", "layout");

  return { status: "success", message: "Sent. Somebody will read it and come back to you." };
}

const answerSchema = z
  .object({
    request_id: z.string().uuid(),
    decision: z.enum(["under_review", "accepted", "declined"]),
    review_note: z.string().trim().max(2000).optional(),
    is_scope_change: z.boolean().optional(),
  })
  .refine(
    (value) => value.decision !== "declined" || (value.review_note ?? "").length > 0,
    {
      path: ["review_note"],
      message: "Say why. A client told no with no reason will simply ask again.",
    },
  );

/** The team answers, without building it. */
export async function answerRequest(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const session = await requireStaff();

  const parsed = answerSchema.safeParse({
    request_id: formData.get("request_id"),
    decision: formData.get("decision"),
    review_note: formData.get("review_note") || undefined,
    is_scope_change: formData.get("is_scope_change") === "on",
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: "Check the highlighted fields.",
      fieldErrors: fieldErrors(parsed.error.issues),
    };
  }

  const supabase = await createClient();

  const { error } = await supabase
    .from("client_requests")
    .update({
      status: parsed.data.decision,
      review_note: parsed.data.review_note ?? null,
      is_scope_change: parsed.data.is_scope_change ?? false,
      reviewed_by: session.staff.id,
    })
    .eq("id", parsed.data.request_id);

  if (error) {
    console.error("[requests] answer failed:", error.message);
    return { status: "error", message: "Could not save that. Nothing was changed." };
  }

  revalidatePath("/", "layout");

  return { status: "success", message: "Answered." };
}

const convertSchema = z.object({
  request_id: z.string().uuid(),
  project_id: z.string().uuid(),
  title: z.string().trim().min(3).max(160),
});

/**
 * Turn a request into work.
 *
 * Two writes that must both happen: the task is created, then the request is
 * pointed at it. In that order, so a failure leaves a request still open rather
 * than one marked converted with nothing behind it — a state the table's own
 * constraint refuses, which is what makes the ordering safe rather than tidy.
 */
export async function convertRequest(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const session = await requireStaff();

  const parsed = convertSchema.safeParse({
    request_id: formData.get("request_id"),
    project_id: formData.get("project_id"),
    title: formData.get("title"),
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: "Check the highlighted fields.",
      fieldErrors: fieldErrors(parsed.error.issues),
    };
  }

  const supabase = await createClient();

  const { data: task, error: taskError } = await supabase
    .from("tasks")
    .insert({
      project_id: parsed.data.project_id,
      title: parsed.data.title,
      status: "todo",
      created_by: session.staff.id,
      created_by_type: "client",
      is_client_visible: true,
    })
    .select("id")
    .single();

  if (taskError || !task) {
    console.error("[requests] convert failed at the task:", taskError?.message);
    return {
      status: "error",
      message: taskError?.message.includes("row-level security")
        ? "You are not on this project, so you cannot add work to it."
        : "Could not create the task. Nothing was changed.",
    };
  }

  const { error: linkError } = await supabase
    .from("client_requests")
    .update({
      status: "converted",
      converted_task_id: task.id,
      reviewed_by: session.staff.id,
    })
    .eq("id", parsed.data.request_id);

  if (linkError) {
    /*
      The task exists and the request is still open.

      Said out loud rather than swallowed: somebody has to know a task was made,
      or they convert the request again and end up with two. Deleting the task
      instead would be worse — it may already be assigned by then.
    */
    console.error("[requests] made a task but could not link it:", linkError.message);
    return {
      status: "error",
      message:
        "The task was created but the request could not be marked converted. Check the board before converting it again.",
    };
  }

  revalidatePath("/", "layout");

  return { status: "success", message: "Added to the board." };
}

/* -------------------------------------------------------------------------- */
/* Approvals                                                                   */
/* -------------------------------------------------------------------------- */

const respondSchema = z
  .object({
    approval_id: z.string().uuid(),
    decision: z.enum(["approved", "changes_requested"]),
    note: z.string().trim().max(2000).optional(),
  })
  .refine(
    (value) => value.decision !== "changes_requested" || (value.note ?? "").length > 0,
    {
      path: ["note"],
      message: "Say what needs changing, so the work can carry on without a call.",
    },
  );

/**
 * The client answers an approval.
 *
 * Asking for changes requires a note and approving does not, and the asymmetry
 * is deliberate: "no" with no reason sends the work back to a team that cannot
 * act on it, and the next thing that happens is a phone call that could have
 * been a sentence.
 */
export async function respondToApproval(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const session = await requireClient();

  const parsed = respondSchema.safeParse({
    approval_id: formData.get("approval_id"),
    decision: formData.get("decision"),
    note: formData.get("note") || undefined,
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: "Check the highlighted fields.",
      fieldErrors: fieldErrors(parsed.error.issues),
    };
  }

  const supabase = await createClient();

  /*
    `.eq("status", "pending")` is not decoration.

    Two people at the same client can have this open. Without it the second
    answer silently overwrites the first, and the record says the client asked
    for changes when a colleague had already approved it. With it the second
    write matches no row and is reported as already answered.
  */
  const { data, error } = await supabase
    .from("approvals")
    .update({
      status: parsed.data.decision,
      note: parsed.data.note ?? null,
      responded_by: session.clientUser.id,
      responded_by_name: session.clientUser.full_name,
      responded_at: new Date().toISOString(),
    })
    .eq("id", parsed.data.approval_id)
    .eq("status", "pending")
    .select("id");

  if (error) {
    console.error("[approvals] respond failed:", error.message);
    return { status: "error", message: "That did not save. Nothing was changed." };
  }

  if (!data || data.length === 0) {
    return {
      status: "error",
      message:
        "This has already been answered — possibly by a colleague. Reload to see where it stands.",
    };
  }

  revalidatePath("/", "layout");

  return {
    status: "success",
    message:
      parsed.data.decision === "approved" ? "Approved. Thank you." : "Sent back with your note.",
  };
}

/* -------------------------------------------------------------------------- */
/* Putting people on projects — admin only                                     */
/* -------------------------------------------------------------------------- */

const memberSchema = z.object({
  project_id: z.string().uuid(),
  staff_id: z.string().uuid(),
  role: z.enum(["lead", "developer", "designer", "qa", "manager"]),
});

/**
 * Add somebody to a project.
 *
 * The one thing an employee must never be able to do for themselves, and the
 * screen that used to be a line of SQL in the checklist. The policy refuses it
 * for anybody but an admin regardless of this guard.
 */
export async function addProjectMember(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  await requireAdmin();

  const parsed = memberSchema.safeParse({
    project_id: formData.get("project_id"),
    staff_id: formData.get("staff_id"),
    role: formData.get("role") || "developer",
  });

  if (!parsed.success) {
    return { status: "error", message: "Choose somebody and a role." };
  }

  const supabase = await createClient();

  const { error } = await supabase.from("project_members").insert({
    project_id: parsed.data.project_id,
    staff_id: parsed.data.staff_id,
    role: parsed.data.role,
    is_client_visible: true,
  });

  if (error) {
    console.error("[members] add failed:", error.message);
    return {
      status: "error",
      message: error.message.includes("duplicate")
        ? "They are already on this project."
        : "Could not add them.",
    };
  }

  revalidatePath("/", "layout");

  return { status: "success", message: "Added." };
}

/** Take somebody off. Their work stays and becomes unassigned. */
export async function removeProjectMember(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  await requireAdmin();

  const projectId = String(formData.get("project_id") ?? "");
  const staffId = String(formData.get("staff_id") ?? "");
  if (!projectId || !staffId) {
    return { status: "error", message: "That request did not make sense." };
  }

  const supabase = await createClient();

  const { error } = await supabase
    .from("project_members")
    .delete()
    .eq("project_id", projectId)
    .eq("staff_id", staffId);

  if (error) {
    console.error("[members] remove failed:", error.message);
    return { status: "error", message: "Could not remove them." };
  }

  revalidatePath("/", "layout");

  return { status: "success", message: "Removed. Their tasks are still there." };
}

/** Whoever is asking, for the pages that need to know without a full session. */
export async function currentKind(): Promise<"admin" | "employee" | "client"> {
  const session = await requireSession();
  return session.kind;
}
