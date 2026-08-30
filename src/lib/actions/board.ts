"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireStaff, requireSession } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { fieldErrors, type ActionState } from "@/lib/actions/state";

/**
 * Moving work, and talking about it.
 *
 * The three-role model in practice. A client reaches none of the writes here
 * except a comment — and the database refuses the rest of them independently,
 * so an action that forgot its guard would still be refused rather than
 * silently allowed.
 */

const moveSchema = z.object({
  task_id: z.string().uuid(),
  status: z.enum([
    "backlog",
    "todo",
    "in_progress",
    "in_review",
    "blocked",
    "done",
    "cancelled",
  ]),
  blocked_reason: z.string().trim().max(500).optional(),
  /** Every task id in the destination column, in the order they now sit. */
  order: z.array(z.string().uuid()).max(500),
});

/**
 * A task lands in a column, at a position.
 *
 * **The whole column is renumbered**, rather than the moved task being given a
 * clever value between its neighbours. Fractional positions look elegant and
 * drift: after enough drops the gaps run out of precision and two cards claim
 * the same place, which shows up as a board that reorders itself when you
 * reload. Renumbering costs one small update and can never do that.
 *
 * `blocked_reason` is required by the table when the status is blocked, so it is
 * asked for at the moment of dropping rather than refused afterwards.
 */
export async function moveTask(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  await requireStaff();

  const parsed = moveSchema.safeParse({
    task_id: formData.get("task_id"),
    status: formData.get("status"),
    blocked_reason: formData.get("blocked_reason") || undefined,
    order: JSON.parse(String(formData.get("order") ?? "[]")),
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: "Check the highlighted fields.",
      fieldErrors: fieldErrors(parsed.error.issues),
    };
  }

  if (parsed.data.status === "blocked" && !parsed.data.blocked_reason) {
    return {
      status: "error",
      message: "Say what is blocking it — nobody can unblock a task that does not say.",
      fieldErrors: { blocked_reason: "Required when a task is blocked." },
    };
  }

  const supabase = await createClient();

  const { error } = await supabase
    .from("tasks")
    .update({
      status: parsed.data.status,
      // Cleared when it stops being blocked, so an old reason cannot linger and
      // be read as current the next time it is.
      blocked_reason:
        parsed.data.status === "blocked" ? (parsed.data.blocked_reason ?? null) : null,
    })
    .eq("id", parsed.data.task_id);

  if (error) {
    console.error("[board] move failed:", error.message);
    return {
      status: "error",
      message: error.message.includes("row-level security")
        ? "You are not on this project, so you cannot move its work. Ask an admin to add you."
        : "Could not move it. Nothing was changed.",
    };
  }

  // Renumber the destination column. Sequential and cheap.
  await Promise.all(
    parsed.data.order.map((id, index) =>
      supabase.from("tasks").update({ sort_order: index }).eq("id", id),
    ),
  );

  revalidatePath("/", "layout");

  return { status: "success", message: "Moved." };
}

const assignSchema = z.object({
  task_id: z.string().uuid(),
  // An empty string is "nobody", which is a choice rather than a missing value.
  assignee_id: z.string().uuid().or(z.literal("")),
});

/**
 * Give a task to somebody. An admin only.
 *
 * The owner's rule, 2026-08-30: work is given, not claimed. There is no taking a
 * task and no putting one down — deciding who does what is what being an admin
 * is for, and a task that anybody can drop is a task that ends up owned by
 * nobody on the day it matters.
 *
 * A developer who cannot do a piece of work offers it to a named colleague, who
 * answers. That is `offerTransfer` in `actions/transfer.ts`, and the difference
 * is the point: getting work off your plate should need somebody to agree to
 * take it.
 */
export async function assignTask(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const session = await requireStaff();

  const parsed = assignSchema.safeParse({
    task_id: formData.get("task_id"),
    assignee_id: formData.get("assignee_id") ?? "",
  });

  if (!parsed.success) {
    return { status: "error", message: "That request did not make sense." };
  }

  const target = parsed.data.assignee_id || null;

  if (session.kind !== "admin") {
    return {
      status: "error",
      message:
        "Only an admin assigns work. If you cannot do this one, hand it to a colleague — they will be asked to accept it.",
    };
  }

  const supabase = await createClient();

  const { error } = await supabase
    .from("tasks")
    .update({ assignee_id: target })
    .eq("id", parsed.data.task_id);

  if (error) {
    console.error("[board] assign failed:", error.message);
    return { status: "error", message: "Could not assign it." };
  }

  revalidatePath("/", "layout");

  return { status: "success", message: target ? "Assigned." : "Unassigned." };
}

const createSchema = z.object({
  project_id: z.string().uuid(),
  title: z.string().trim().min(3, "Give it a title.").max(160, "That title is too long."),
  status: z.enum(["backlog", "todo", "in_progress", "in_review", "blocked", "done"]),
  is_client_visible: z.boolean(),
});

/**
 * Add a task.
 *
 * `is_client_visible` defaults to true and that default is the important part. A
 * tracker where work is hidden unless somebody remembers to reveal it shows the
 * client a percentage measured against a fraction of the job, and nobody
 * notices, because every individual decision looked reasonable.
 */
export async function createTask(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const session = await requireStaff();

  const parsed = createSchema.safeParse({
    project_id: formData.get("project_id"),
    title: formData.get("title"),
    status: formData.get("status") || "todo",
    is_client_visible: formData.get("is_client_visible") !== "off",
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: "Check the highlighted fields.",
      fieldErrors: fieldErrors(parsed.error.issues),
    };
  }

  const supabase = await createClient();

  const { error } = await supabase.from("tasks").insert({
    project_id: parsed.data.project_id,
    title: parsed.data.title,
    status: parsed.data.status,
    is_client_visible: parsed.data.is_client_visible,
    created_by: session.staff.id,
    created_by_type: "team",
  });

  if (error) {
    console.error("[board] create failed:", error.message);
    return {
      status: "error",
      message: error.message.includes("row-level security")
        ? "You are not on this project, so you cannot add work to it."
        : "Could not add it.",
    };
  }

  revalidatePath("/", "layout");

  return { status: "success", message: "Added." };
}

const commentSchema = z.object({
  task_id: z.string().uuid(),
  body: z.string().trim().min(1, "Say something.").max(4000),
  is_internal: z.boolean(),
});

/**
 * Say something on a task.
 *
 * The one write a client is allowed, and the one place the three roles meet.
 *
 * **A client's comment can never be internal.** Refused here, refused by the
 * policy, and refused by a check constraint on the table — three times, because
 * an internal note leaking to the client it is about is the worst thing this
 * application could do, and the phrase "internal comment by the client" is a
 * contradiction rather than a permission.
 */
export async function addComment(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const session = await requireSession();

  const parsed = commentSchema.safeParse({
    task_id: formData.get("task_id"),
    body: formData.get("body"),
    is_internal: formData.get("is_internal") === "on",
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: "Check the highlighted fields.",
      fieldErrors: fieldErrors(parsed.error.issues),
    };
  }

  if (session.kind === "client" && parsed.data.is_internal) {
    return {
      status: "error",
      message: "An internal note is not something a client account can write.",
    };
  }

  const supabase = await createClient();

  const { error } = await supabase.from("task_comments").insert(
    session.staff
      ? {
          task_id: parsed.data.task_id,
          author_type: "team",
          author_staff_id: session.staff.id,
          body: parsed.data.body,
          is_internal: parsed.data.is_internal,
        }
      : {
          task_id: parsed.data.task_id,
          author_type: "client",
          author_client_id: session.clientUser!.id,
          body: parsed.data.body,
          is_internal: false,
        },
  );

  if (error) {
    console.error("[board] comment failed:", error.message);
    return { status: "error", message: "That did not save. Nothing was posted." };
  }

  revalidatePath("/", "layout");

  return { status: "success", message: "Posted." };
}
