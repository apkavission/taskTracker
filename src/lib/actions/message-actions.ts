"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireSession } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { type ActionState } from "@/lib/actions/state";

/**
 * What you can do to a message once it is sent.
 *
 * ---------------------------------------------------------------------------
 * **The rules are not here.** Editing and deleting refuse a message that has
 * already been read, and refuse a message that is not yours — both in the
 * database, in `portal.edit_chat_message` and `portal.delete_chat_message`.
 *
 * This file passes the refusal's own words back to the screen. That matters
 * more than it usually would: "that message has already been read, so it
 * cannot be changed" is the entire feature, and a generic "could not save"
 * would send somebody looking for a fault that is not there.
 *
 * The one thing this must never do is decide for itself whether something is
 * allowed. A disabled button is a courtesy; the answer is the database's.
 */

const messageOnly = z.object({ message_id: z.string().uuid() });

/** Everything here needs the same first two lines. */
async function begin(formData: FormData) {
  await requireSession();

  const parsed = messageOnly.safeParse({ message_id: formData.get("message_id") });
  if (!parsed.success) return null;

  return { id: parsed.data.message_id, supabase: await createClient() };
}

/**
 * A database message, without the database.
 *
 * Postgres prefixes its own context onto a raised exception. The sentence
 * itself is written for a person to read; everything around it is not.
 */
function tidy(message: string): string {
  return (message.split("\n")[0] ?? message).replace(/^ERROR:\s*/i, "").trim();
}

/* -------------------------------------------------------------------------- */

const editSchema = z.object({
  message_id: z.string().uuid(),
  body: z
    .string()
    .trim()
    .min(1, "A message cannot be emptied. Delete it instead.")
    .max(4000, "That is longer than a message."),
});

export async function editMessage(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  await requireSession();

  const parsed = editSchema.safeParse({
    message_id: formData.get("message_id"),
    body: formData.get("body"),
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: parsed.error.issues[0]?.message ?? "Check the message.",
    };
  }

  const supabase = await createClient();

  const { error } = await supabase.rpc("edit_chat_message", {
    p_message_id: parsed.data.message_id,
    p_body: parsed.data.body,
  });

  if (error) {
    /* The refusal, in the database's own words. This is the sentence the owner
       asked to be shown when somebody tries to change something that has
       already been read. */
    return { status: "error", message: tidy(error.message) };
  }

  revalidatePath("/chat");
  return { status: "success", message: "Changed." };
}

export async function deleteMessage(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const start = await begin(formData);
  if (!start) return { status: "error", message: "That request did not make sense." };

  const { error } = await start.supabase.rpc("delete_chat_message", {
    p_message_id: start.id,
  });

  if (error) return { status: "error", message: tidy(error.message) };

  revalidatePath("/chat");
  return { status: "success", message: "Deleted." };
}

/* -------------------------------------------------------------------------- */

const reactSchema = z.object({
  message_id: z.string().uuid(),
  emoji: z.string().min(1).max(16),
});

/**
 * Reacting, and un-reacting.
 *
 * One per person per message, enforced by a unique index — so this removes
 * whatever was there before rather than letting the insert fail. Tapping the
 * same emoji twice takes it back, which is what everybody expects and is the
 * only way to undo one.
 */
export async function react(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const session = await requireSession();

  const parsed = reactSchema.safeParse({
    message_id: formData.get("message_id"),
    emoji: formData.get("emoji"),
  });

  if (!parsed.success) {
    return { status: "error", message: "That request did not make sense." };
  }

  const supabase = await createClient();
  const mine = session.staff?.id ?? null;
  const asClient = session.clientUser?.id ?? null;

  /* What is there now, so tapping the same one again removes it. The policy
     returns only rows this person may see; the match below is on their own. */
  const { data: existing } = await supabase
    .from("chat_message_reactions")
    .select("id, emoji, staff_id, client_user_id")
    .eq("message_id", parsed.data.message_id);

  const ours = (existing ?? []).find(
    (row) =>
      (row.staff_id !== null && row.staff_id === mine) ||
      (row.client_user_id !== null && row.client_user_id === asClient),
  );

  if (ours) {
    await supabase.from("chat_message_reactions").delete().eq("id", ours.id);

    /* The same one again means "take it back". A different one means "change
       it", so the delete above already made room. */
    if (ours.emoji === parsed.data.emoji) {
      revalidatePath("/chat");
      return { status: "success", message: "" };
    }
  }

  const { error } = await supabase.from("chat_message_reactions").insert({
    message_id: parsed.data.message_id,
    staff_id: mine,
    client_user_id: asClient,
    emoji: parsed.data.emoji,
  });

  if (error) {
    console.error("[chat] react failed:", error.message);
    return { status: "error", message: "That did not save." };
  }

  revalidatePath("/chat");
  return { status: "success", message: "" };
}

/**
 * Keeping a message, privately.
 *
 * The policy on `chat_message_stars` returns only your own rows, so "is it
 * starred" is "is there a row" and nothing here compares ids.
 */
export async function toggleStar(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const session = await requireSession();
  const start = await begin(formData);
  if (!start) return { status: "error", message: "That request did not make sense." };

  const { data: existing } = await start.supabase
    .from("chat_message_stars")
    .select("message_id")
    .eq("message_id", start.id);

  if ((existing ?? []).length > 0) {
    await start.supabase.from("chat_message_stars").delete().eq("message_id", start.id);
    revalidatePath("/chat");
    return { status: "success", message: "Removed from your saved messages." };
  }

  const { error } = await start.supabase.from("chat_message_stars").insert({
    message_id: start.id,
    staff_id: session.staff?.id ?? null,
    client_user_id: session.clientUser?.id ?? null,
  });

  if (error) {
    console.error("[chat] star failed:", error.message);
    return { status: "error", message: "That did not save." };
  }

  revalidatePath("/chat");
  return { status: "success", message: "Saved. Only you can see this." };
}

/**
 * Pinning, which unlike a star is for everybody in the thread.
 *
 * A pin says "this is the address" to the whole conversation, so anybody in it
 * may set or clear one. The update policy allows exactly that; the body is
 * changed only through `edit_chat_message`, where the read check lives.
 */
export async function togglePin(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const session = await requireSession();
  const start = await begin(formData);
  if (!start) return { status: "error", message: "That request did not make sense." };

  const { data: message } = await start.supabase
    .from("chat_messages")
    .select("pinned_at")
    .eq("id", start.id)
    .maybeSingle();

  if (!message) return { status: "error", message: "That message is no longer there." };

  const pinning = message.pinned_at === null;

  const { error } = await start.supabase
    .from("chat_messages")
    .update({
      pinned_at: pinning ? new Date().toISOString() : null,
      pinned_by: pinning ? (session.staff?.id ?? null) : null,
    })
    .eq("id", start.id);

  if (error) {
    console.error("[chat] pin failed:", error.message);
    return { status: "error", message: "That did not save." };
  }

  revalidatePath("/chat");
  return {
    status: "success",
    message: pinning ? "Pinned for everybody in this thread." : "Unpinned.",
  };
}

/* -------------------------------------------------------------------------- */

const forwardSchema = z.object({
  message_id: z.string().uuid(),
  conversation_id: z.string().uuid(),
});

/**
 * Sending somebody else's message on.
 *
 * ---------------------------------------------------------------------------
 * **It is sent as a new message from you, quoting who said it.** Not as a copy
 * attributed to the original author: that would put words in somebody's mouth
 * in a thread they are not in, and it is exactly how a forwarded message gets
 * mistaken for something said directly.
 *
 * The text is read back through the policy first, so a message you cannot see
 * cannot be forwarded — which is what stops this becoming a way to move a
 * client's words into a developer's thread.
 */
export async function forwardMessage(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  await requireSession();

  const parsed = forwardSchema.safeParse({
    message_id: formData.get("message_id"),
    conversation_id: formData.get("conversation_id"),
  });

  if (!parsed.success) {
    return { status: "error", message: "Choose where to send it." };
  }

  const supabase = await createClient();

  const { data: original } = await supabase
    .from("chat_messages")
    .select("body, author_name, deleted_at")
    .eq("id", parsed.data.message_id)
    .maybeSingle();

  if (!original || original.deleted_at !== null) {
    return { status: "error", message: "That message is no longer there." };
  }

  const { error } = await supabase.rpc("send_chat_message", {
    p_conversation_id: parsed.data.conversation_id,
    p_body: `Forwarded from ${original.author_name}:\n${original.body}`,
    p_attachments: [],
    p_reply_to_id: null,
  });

  if (error) {
    console.error("[chat] forward failed:", error.message);
    return { status: "error", message: "That did not send." };
  }

  revalidatePath("/chat");
  return { status: "success", message: "Forwarded." };
}

/* -------------------------------------------------------------------------- */

export interface ReadReceipt {
  person: string;
  readAt: string | null;
  hasRead: boolean;
}

/** Who has read a message, and when — for the info panel. */
export async function readReceipts(messageId: string): Promise<ReadReceipt[]> {
  await requireSession();

  const supabase = await createClient();

  const { data, error } = await supabase.rpc("message_read_by", {
    p_message_id: messageId,
  });

  if (error) {
    console.error("[chat] receipts failed:", error.message);
    return [];
  }

  return (data ?? []).map((row) => ({
    person: row.person,
    readAt: row.read_at,
    hasRead: row.has_read,
  }));
}

/* -------------------------------------------------------------------------- */

const removeSchema = z.object({
  message_id: z.string().uuid(),
  reason: z
    .string()
    .trim()
    .min(3, "Say why it is being removed.")
    .max(500, "Keep the reason short."),
});

/**
 * An admin taking down somebody else's message.
 *
 * ---------------------------------------------------------------------------
 * **A second door, not a loosening of the first.** The ordinary delete refuses
 * a message that has been read, for everybody including an admin — that rule is
 * what makes a thread worth anything as a record.
 *
 * This is for the case that rule cannot cover: a card number in a group, a rate
 * a client should not have seen. It takes a reason, it is written to a log only
 * admins can read, and what it leaves behind says *an admin removed this*
 * rather than "this message was deleted" — so nobody reads it as the author
 * taking their words back.
 *
 * There is deliberately no admin *edit*. Rewriting somebody else's words under
 * their own name is not moderation.
 */
export async function adminRemoveMessage(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  await requireSession();

  const parsed = removeSchema.safeParse({
    message_id: formData.get("message_id"),
    reason: formData.get("reason"),
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: parsed.error.issues[0]?.message ?? "Check the form.",
    };
  }

  const supabase = await createClient();

  const { error } = await supabase.rpc("admin_remove_chat_message", {
    p_message_id: parsed.data.message_id,
    p_reason: parsed.data.reason,
  });

  /* The database decides whether this person is an admin, not the screen —
     so its refusal is what gets shown. */
  if (error) return { status: "error", message: tidy(error.message) };

  revalidatePath("/chat");
  return { status: "success", message: "Removed, and written to the log." };
}
