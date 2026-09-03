"use server";

import { revalidatePath } from "next/cache";
import type { TaskStatus } from "@/types/database";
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
    "needs_changes",
    "done",
    "cancelled",
  ]),
  /**
   * Why it was moved.
   *
   * Named `reason` rather than `blocked_reason` because it is no longer only
   * about blocking: review, blocked and needs-changes all ask, and the answer
   * is kept on the move itself rather than on the task. Only Blocked also
   * writes it back to `tasks.blocked_reason`, where the card reads it.
   */
  reason: z.string().trim().max(500).optional(),
  /** Who is picking it up. Absent means the person moving it kept it. */
  handed_to: z.string().uuid().optional(),
  /** Every task id in the destination column, in the order they now sit. */
  order: z.array(z.string().uuid()).max(500),
});

/**
 * The columns that ask a question, and whether the answer is required.
 *
 * The same list the dialog draws from, stated again here because this is the
 * side that has to hold: a request sent without going through the dialog is
 * still refused.
 */
const MUST_EXPLAIN = new Set(["in_review", "blocked", "needs_changes"]);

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
    reason: formData.get("reason") || undefined,
    handed_to: formData.get("handed_to") || undefined,
    order: JSON.parse(String(formData.get("order") ?? "[]")),
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: "Check the highlighted fields.",
      fieldErrors: fieldErrors(parsed.error.issues),
    };
  }

  /*
    A reason on every move that asks for one — the owner's rule.

    Checked here as well as in the dialog because the dialog is a courtesy: a
    form posted without it, or a stale tab, must be refused rather than leaving
    a card in Blocked with nothing saying why.
  */
  if (MUST_EXPLAIN.has(parsed.data.status) && !parsed.data.reason) {
    return {
      status: "error",
      message:
        parsed.data.status === "blocked"
          ? "Say what is blocking it — nobody can unblock a task that does not say."
          : "Say why it is moving there. It is what makes the board readable next week.",
      fieldErrors: { reason: "Required for this column." },
    };
  }

  const supabase = await createClient();

  /* Where it was, for the record of the move. Read before the update, because
     afterwards there is no way to know. */
  const { data: before } = await supabase
    .from("tasks")
    .select("status")
    .eq("id", parsed.data.task_id)
    .maybeSingle();

  const { error } = await supabase
    .from("tasks")
    .update({
      status: parsed.data.status,
      // Cleared when it stops being blocked, so an old reason cannot linger and
      // be read as current the next time it is.
      /* Cleared when it stops being blocked, so an old reason cannot linger
         and be read as current the next time it is. The move's own reason is
         kept on `task_events` regardless of the column. */
      blocked_reason:
        parsed.data.status === "blocked" ? (parsed.data.reason ?? null) : null,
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

  /*
    What just happened, kept.

    Written after the move rather than in a transaction with it: a card that
    moved but did not get its note is a smaller problem than a move that was
    refused because the note failed. The note is why; the move is what.
  */
  if (parsed.data.reason || parsed.data.handed_to) {
    await recordMove(supabase, {
      taskId: parsed.data.task_id,
      from: before?.status ?? null,
      to: parsed.data.status,
      reason: parsed.data.reason ?? null,
      handedTo: parsed.data.handed_to ?? null,
    });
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
  /* Only High and Urgent reach the card. Low and Normal are for whoever is
     planning the work — a board covered in labels saying "normal" tells
     nobody anything. */
  priority: z.enum(["low", "normal", "high", "urgent"]),
  is_client_visible: z.boolean(),
  /** Everybody it is being given to. Empty means the person adding it. */
  assignees: z.array(z.string().uuid()).max(20),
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
    /* Absent when the person adding it may not set one — the field is not
       drawn for them. "normal" is then the honest default: it means nobody
       said, and nothing is shown on the card either way. */
    priority: formData.get("priority") || "normal",
    /*
      `=== "on"`, not `!== "off"`.

      An unchecked checkbox sends nothing at all, so `get()` returns null —
      and `null !== "off"` is true. Read the old way, a box the owner asked to
      be unticked by default would still have filed every task as visible to
      the client, silently, with the screen showing the opposite.
    */
    is_client_visible: formData.get("is_client_visible") === "on",
    /* A checkbox list, so several. Empty means "mine", which is what the
       dialog says and the commonest answer. */
    assignees: formData.getAll("assignees").map(String).filter(Boolean),
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: "Check the highlighted fields.",
      fieldErrors: fieldErrors(parsed.error.issues),
    };
  }

  const supabase = await createClient();

  const { data: created, error } = await supabase
    .from("tasks")
    .insert({
      project_id: parsed.data.project_id,
      title: parsed.data.title,
      status: parsed.data.status,
      priority: parsed.data.priority,
      is_client_visible: parsed.data.is_client_visible,
      created_by: session.staff.id,
      created_by_type: "team",
    })
    /*
      The id comes back, because the people on it are a second insert.

      Not one call: `task_assignees` is its own table with its own policy —
      which is what lets a task belong to several people, and what stops a
      client assigning work.
    */
    .select("id")
    .single();

  if (!error && created) {
    /*
      Nobody ticked means it is theirs.

      The alternative — leaving it unassigned — puts a task on a board with
      nobody's name on it, which is how work goes quiet: everybody assumes
      somebody else picked it up.
    */
    const people =
      parsed.data.assignees.length > 0 ? parsed.data.assignees : [session.staff.id];

    const { error: assignError } = await supabase.from("task_assignees").insert(
      people.map((staffId) => ({
        task_id: created.id,
        staff_id: staffId,
        assigned_by: session.staff.id,
        /* Kept as a name as well, so "who assigned this" still reads
           correctly after that person has left. */
        assigned_by_name: session.name,
      })),
    );

    if (assignError) {
      /* The task exists and that was the thing that mattered. Logged rather
         than returned: telling somebody their task failed when it is sitting
         on the board would send them to add it again. */
      console.error("[board] could not assign the new task:", assignError.message);
    }
  }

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

/* -------------------------------------------------------------------------- */

/**
 * The record of one move: where it went, who picked it up, and why.
 *
 * ---------------------------------------------------------------------------
 * **Names as well as references.** `moved_by_name` and `handed_to_name` are
 * written alongside the ids, for the reason every other record in this schema
 * does it: a board read in six months has to still say who, after somebody has
 * left and their row is gone.
 *
 * **Handing it over reassigns it.** A review asked of Rahul that does not put
 * the task on Rahul's list is a question nobody was asked. The old assignees
 * are replaced rather than added to — "who is picking it up" has one answer,
 * and a task accumulating everybody who ever touched it stops meaning anything.
 */
async function recordMove(
  supabase: Awaited<ReturnType<typeof createClient>>,
  move: {
    taskId: string;
    from: TaskStatus | null;
    to: TaskStatus;
    reason: string | null;
    handedTo: string | null;
  },
): Promise<void> {
  const session = await requireSession();

  let handedToName: string | null = null;

  if (move.handedTo) {
    const { data: person } = await supabase
      .from("staff")
      .select("full_name")
      .eq("id", move.handedTo)
      .maybeSingle();

    handedToName = person?.full_name ?? null;

    /* Replaced, not added to. See the note above. */
    await supabase.from("task_assignees").delete().eq("task_id", move.taskId);

    const { error } = await supabase.from("task_assignees").insert({
      task_id: move.taskId,
      staff_id: move.handedTo,
      assigned_by: session.staff?.id ?? null,
      assigned_by_name: session.name,
    });

    if (error) console.error("[board] handover failed:", error.message);
  }

  const { error } = await supabase.from("task_events").insert({
    task_id: move.taskId,
    from_status: move.from,
    to_status: move.to,
    moved_by: session.staff?.id ?? null,
    moved_by_name: session.name,
    handed_to: move.handedTo,
    handed_to_name: handedToName,
    reason: move.reason,
  });

  /* Logged, not returned: the card has already moved and that was the thing
     that mattered. A missing note is worth knowing about in the logs, not
     worth telling somebody their drag failed when it did not. */
  if (error) console.error("[board] could not record the move:", error.message);
}
