"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireMenu } from "@/lib/auth/session";
import { buildLeaveDecisionEmail, sendMail } from "@/lib/email/mailer";
import { asDays, workingDays } from "@/lib/leave";
import { createClient } from "@/lib/supabase/server";
import { fieldErrors, type ActionState } from "@/lib/actions/state";
import type { DayPart } from "@/types/database";

/**
 * Asking for leave, and answering.
 *
 * **Nothing here is the last line of defence.** The database refuses a decline
 * with no reason, refuses a decision with no decider, and refuses anybody to
 * approve their own leave — that last one enforced by a trigger rather than a
 * policy, because the person most able to write straight to the table is exactly
 * the person it stops.
 *
 * What these actions add is the part a database cannot: refusing early, in words
 * that say what to do about it. A constraint violation reaching a screen as
 * "new row violates check constraint leave_decline_is_explained" is a failure of
 * this file, not of the database.
 */

const DATE = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a date.");

const requestSchema = z
  .object({
    /*
      A key in the master list, not one of a fixed five.

      Checked against the list itself further down rather than by an enum here —
      the whole point of the owner's rule is that a type added in the website
      works without this file changing, and `z.enum` would be exactly the second
      list that rule exists to prevent.
    */
    kind: z.string().trim().min(1, "Which kind of leave?"),
    from_date: DATE,
    to_date: DATE,
    day_part: z.enum(["full", "first_half", "second_half"]),
    reason: z.string().trim().max(1000).optional(),
  })
  .refine((value) => value.to_date >= value.from_date, {
    message: "The last day cannot be before the first.",
    path: ["to_date"],
  })
  .refine((value) => value.day_part === "full" || value.from_date === value.to_date, {
    message: "Half a day is one day. Use a full day for a longer stretch.",
    path: ["day_part"],
  });

/**
 * Ask for leave.
 *
 * Two refusals happen here that the database does not make, both because they
 * are about *other rows* rather than about this one:
 *
 *   **A request that costs no working days** — a weekend, or a company holiday.
 *   It would be approved and then count as nothing, so it is caught while
 *   somebody can still fix the dates.
 *
 *   **A request overlapping one already in.** Almost always a double submit or a
 *   forgotten request; occasionally somebody changing their mind, and then the
 *   right move is to cancel the first, which the message says.
 */
export async function requestLeave(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const session = await requireMenu("leave");

  const parsed = requestSchema.safeParse({
    kind: formData.get("kind"),
    from_date: formData.get("from_date"),
    to_date: formData.get("to_date"),
    day_part: formData.get("day_part"),
    reason: formData.get("reason") || undefined,
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: "Check the highlighted fields.",
      fieldErrors: fieldErrors(parsed.error.issues),
    };
  }

  const { kind, from_date, to_date, day_part, reason } = parsed.data;
  const supabase = await createClient();

  /*
    The kind has to be one the company actually offers, right now.

    Checked here rather than trusted from the form: a select is a suggestion, and
    a type switched off in the website while somebody had the page open would
    otherwise still be accepted. Nothing in the database refuses it — there is no
    foreign key across schemas, on purpose — so this is the check.
  */
  const { data: types } = await supabase
    .from("leave_types_master")
    .select("key")
    .eq("is_active", true);

  if (!(types ?? []).some((type) => type.key === kind)) {
    return {
      status: "error",
      message: "That kind of leave is not on the list any more. Pick another one.",
      fieldErrors: { kind: "No longer offered." },
    };
  }

  const { data: holidays } = await supabase
    .from("holidays")
    .select("on_date, is_optional")
    .gte("on_date", from_date)
    .lte("on_date", to_date);

  const closed = new Set(
    (holidays ?? []).filter((day) => !day.is_optional).map((day) => day.on_date),
  );

  const days = workingDays(from_date, to_date, day_part, closed);

  if (days === 0) {
    return {
      status: "error",
      message:
        "Those dates are all weekend or company holiday, so there is nothing to take off.",
    };
  }

  const { data: clashes } = await supabase
    .from("leave_requests")
    .select("from_date, to_date, status")
    .eq("staff_id", session.staff.id)
    .in("status", ["pending", "approved"])
    .lte("from_date", to_date)
    .gte("to_date", from_date);

  if (clashes && clashes.length > 0) {
    const clash = clashes[0];
    return {
      status: "error",
      message:
        clash.status === "approved"
          ? "You already have approved leave over those dates."
          : "You already have a request waiting over those dates. Cancel that one first if you want to change it.",
    };
  }

  const { error } = await supabase.from("leave_requests").insert({
    staff_id: session.staff.id,
    kind_key: kind,
    from_date,
    to_date,
    day_part: day_part as DayPart,
    reason: reason ?? null,
    status: "pending",
  });

  if (error) {
    console.error("[leave] request failed:", error.message);
    return { status: "error", message: "That did not save. Nothing was requested." };
  }

  revalidatePath("/leave");
  revalidatePath("/calendar");

  return {
    status: "success",
    message: `Asked for ${asDays(days)}. You will see the answer here.`,
  };
}

/**
 * Take back a request nobody has answered yet.
 *
 * Only while it is waiting. Cancelling approved leave is a conversation with
 * whoever approved it and whoever planned around it — not a button, because the
 * button would let somebody quietly un-take leave that is already on a rota.
 */
export async function cancelLeave(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const session = await requireMenu("leave");

  const id = String(formData.get("request_id") ?? "");
  if (!id) return { status: "error", message: "That request did not make sense." };

  const supabase = await createClient();

  const { data, error } = await supabase
    .from("leave_requests")
    .update({ status: "cancelled" })
    .eq("id", id)
    .eq("staff_id", session.staff.id)
    .eq("status", "pending")
    .select("id");

  if (error) {
    console.error("[leave] cancel failed:", error.message);
    return { status: "error", message: "Could not cancel it." };
  }

  if (!data || data.length === 0) {
    return {
      status: "error",
      message: "That one has already been answered, so it cannot be taken back here.",
    };
  }

  revalidatePath("/leave");

  return { status: "success", message: "Cancelled." };
}

const decisionSchema = z.object({
  request_id: z.string().uuid(),
  decision: z.enum(["approved", "declined"]),
  note: z.string().trim().max(1000).optional(),
});

/**
 * Approve or decline somebody's leave.
 *
 * **A decline must say why**, and the check is here as well as in the database
 * because arriving at a screen is the only place it can be said kindly. Being
 * told no, by nobody, for no reason is the thing people remember about a system
 * like this one.
 *
 * Nobody decides their own — the database trigger enforces it, and this reports
 * it as the sentence it is rather than as a raised exception.
 */
export async function decideLeave(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const session = await requireMenu("leave");

  if (session.kind !== "admin") {
    return { status: "error", message: "Leave is decided by an admin." };
  }

  const parsed = decisionSchema.safeParse({
    request_id: formData.get("request_id"),
    decision: formData.get("decision"),
    note: formData.get("note") || undefined,
  });

  if (!parsed.success) {
    return { status: "error", message: "That request did not make sense." };
  }

  const { request_id, decision, note } = parsed.data;

  if (decision === "declined" && !note) {
    return {
      status: "error",
      message: "Say why it is declined. One line is enough, and it is what gets read.",
      fieldErrors: { note: "A reason is needed to decline." },
    };
  }

  const supabase = await createClient();

  const { data: request } = await supabase
    .from("leave_requests")
    .select("staff_id, status, from_date, to_date, person:staff!leave_requests_staff_id_fkey(full_name, email)")
    .eq("id", request_id)
    .maybeSingle();

  if (!request) return { status: "error", message: "That request is no longer there." };

  if (request.status !== "pending") {
    return { status: "error", message: "That one has already been answered." };
  }

  if (request.staff_id === session.staff.id) {
    return {
      status: "error",
      message: "You cannot decide your own leave. Ask another admin.",
    };
  }

  const { error } = await supabase
    .from("leave_requests")
    .update({
      status: decision,
      decided_by: session.staff.id,
      decided_at: new Date().toISOString(),
      decision_note: note ?? null,
    })
    .eq("id", request_id)
    .eq("status", "pending");

  if (error) {
    console.error("[leave] decision failed:", error.message);
    return { status: "error", message: "That did not save. Nothing was decided." };
  }

  /*
    Tell them, after the decision is recorded and never instead of it.

    A refusal carries the reason, because being told no by nobody for no reason
    is the thing people remember about a system like this — and somebody
    planning a week around an answer they have not seen is the reason this email
    exists at all.
  */
  const person = (request as unknown as {
    person: { full_name: string; email: string | null } | null;
  }).person;

  const mailed = person?.email
    ? await buildLeaveDecisionEmail({
        to: person.email,
        name: person.full_name,
        approved: decision === "approved",
        from: request.from_date,
        to_date: request.to_date,
        note: note ?? null,
        decidedBy: session.staff.full_name,
      }).then(sendMail)
    : ({ sent: false, reason: "no-address" } as const);

  revalidatePath("/leave");
  revalidatePath("/calendar");

  const answered = decision === "approved" ? "Approved" : "Declined, with your reason";

  return {
    status: "success",
    message: mailed.sent
      ? `${answered}, and they have been emailed.`
      : `${answered}. They were not emailed, so tell them yourself.`,
  };
}

const holidaySchema = z.object({
  on_date: DATE,
  name: z.string().trim().min(2, "What is the day called?").max(120),
  is_optional: z.boolean(),
  note: z.string().trim().max(500).optional(),
});

/**
 * Put a day on the company calendar.
 *
 * An optional holiday is a different thing from a day the office is shut, and the
 * difference is not cosmetic: a non-optional day is skipped when leave is counted,
 * an optional one is not. Taking an optional holiday spends a day, which is what
 * makes it optional.
 */
export async function addHoliday(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const session = await requireMenu("calendar");

  if (session.kind !== "admin") {
    return { status: "error", message: "The calendar is set by an admin." };
  }

  const parsed = holidaySchema.safeParse({
    on_date: formData.get("on_date"),
    name: formData.get("name"),
    is_optional: formData.get("is_optional") === "on",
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

  const { error } = await supabase.from("holidays").insert({
    on_date: parsed.data.on_date,
    name: parsed.data.name,
    is_optional: parsed.data.is_optional,
    note: parsed.data.note ?? null,
    created_by: session.staff.id,
  });

  if (error) {
    console.error("[calendar] add holiday failed:", error.message);

    /* The unique index on (on_date, name) is the one somebody hits, by adding
       the same day twice. Said as what happened rather than as a code. */
    return {
      status: "error",
      message:
        error.code === "23505"
          ? "That day is already on the calendar."
          : "That did not save. Nothing was added.",
    };
  }

  revalidatePath("/calendar");
  revalidatePath("/leave");

  return { status: "success", message: "Added to the calendar." };
}

/**
 * Take a day off the calendar.
 *
 * Left possible for a day put in wrongly. It does not touch leave already
 * approved against it — those requests keep the days they were counted at, which
 * is the honest behaviour: recounting them later would silently change what
 * somebody was told they had.
 */
export async function removeHoliday(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const session = await requireMenu("calendar");

  if (session.kind !== "admin") {
    return { status: "error", message: "The calendar is set by an admin." };
  }

  const id = String(formData.get("holiday_id") ?? "");
  if (!id) return { status: "error", message: "That request did not make sense." };

  const supabase = await createClient();
  const { error } = await supabase.from("holidays").delete().eq("id", id);

  if (error) {
    console.error("[calendar] remove holiday failed:", error.message);
    return { status: "error", message: "Could not remove it." };
  }

  revalidatePath("/calendar");

  return { status: "success", message: "Removed." };
}
