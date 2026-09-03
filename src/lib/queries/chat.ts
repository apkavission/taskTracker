import "server-only";

import { requireSession } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import type {
  ChatMessageRow,
  ConversationKind,
  ConversationRow,
  NotificationRow,
} from "@/types/database";

/**
 * Chat, read as whoever is asking.
 *
 * ---------------------------------------------------------------------------
 * **Nothing here filters by person.** Row-level security does it: a
 * conversation, its members and its messages are visible if and only if you
 * are in it. That rule is written once, in the database, and this file would
 * return the same rows whether or not it tried to be careful.
 *
 * It matters because a client and a developer must never share a thread — the
 * owner's rule — and a filter in a query is something a later query can forget
 * to repeat.
 */

export interface ConversationSummary {
  id: string;
  kind: ConversationKind;
  title: string | null;
  projectName: string | null;
  /** Everybody in it, for naming a direct thread by who is in it. */
  people: string[];
  lastMessage: string | null;
  lastAt: string | null;
  unread: number;
}

/**
 * Every conversation this person is in, most recently spoken in first.
 *
 * The unread count is measured against `last_read_at` on their own membership
 * row, rather than a read receipt per message: a receipt table would be one
 * row per person per message, and the only question anybody asks of it is
 * "how many since I last looked".
 */
export async function getConversations(): Promise<ConversationSummary[]> {
  const supabase = await createClient();
  const session = await requireSession();

  const { data, error } = await supabase
    .from("conversations")
    .select(
      `id, kind, title, project_id,
       project:client_projects(name),
       members:conversation_members(staff_id, client_user_id, last_read_at,
         staff:staff(full_name), client_user:client_users(full_name)),
       messages:chat_messages(body, created_at, author_name)`,
    )
    .order("updated_at", { ascending: false });

  if (error) {
    console.error("[chat] conversations failed:", error.message);
    return [];
  }

  return (data ?? []).map((row) => {
    const conversation = row as unknown as {
      id: string;
      kind: ConversationKind;
      title: string | null;
      project: { name: string } | { name: string }[] | null;
      members: {
        staff_id: string | null;
        client_user_id: string | null;
        last_read_at: string | null;
        staff: { full_name: string } | { full_name: string }[] | null;
        client_user: { full_name: string } | { full_name: string }[] | null;
      }[];
      messages: { body: string; created_at: string; author_name: string }[];
    };

    const messages = [...(conversation.messages ?? [])].sort((a, b) =>
      a.created_at < b.created_at ? 1 : -1,
    );

    const mine = conversation.members.find(
      (member) =>
        (member.staff_id !== null && member.staff_id === session.staff?.id) ||
        (member.client_user_id !== null && member.client_user_id === session.clientUser?.id),
    );

    const since = mine?.last_read_at;

    return {
      id: conversation.id,
      kind: conversation.kind,
      title: conversation.title,
      projectName: one(conversation.project)?.name ?? null,
      people: conversation.members
        .map((member) => one(member.staff)?.full_name ?? one(member.client_user)?.full_name)
        .filter((name): name is string => Boolean(name)),
      lastMessage: messages[0]?.body ?? null,
      lastAt: messages[0]?.created_at ?? null,
      unread: since
        ? messages.filter((message) => message.created_at > since).length
        : messages.length,
    };
  });
}

/**
 * A message as the thread draws it.
 *
 * The attachment's `storage_key` is deliberately not selected. It is the one
 * field that would be useful to somebody who should not have it, and a field
 * that never leaves the server cannot leak into a page's serialised props.
 * Everything the thread needs to draw a picture is here; the picture itself
 * comes from `/api/chat-files/[id]`, which asks the database first.
 */
export interface ThreadMessage extends ChatMessageRow {
  attachments: {
    id: string;
    filename: string;
    mime_type: string | null;
    size_bytes: number | null;
    width: number | null;
    height: number | null;
  }[];

  /** Everybody's reactions, grouped so the bubble draws one chip per emoji. */
  reactions: { emoji: string; people: string[]; mine: boolean }[];

  /** Whether this person has kept it. Private — see the policy on the table. */
  starred: boolean;

  /**
   * The message this replies to, as much of it as the quote needs.
   *
   * Resolved here rather than by a join in the select, because PostgREST
   * cannot embed a table into itself. The thread is already in memory, so it
   * costs a lookup rather than a query.
   */
  replyTo: { id: string; author: string; body: string } | null;

  /**
   * The ticks, for your own messages.
   *
   * `delivered` is "somebody else has been online since this was written";
   * `read` is "somebody else has opened the thread since". Two different
   * questions, and the reason there are two ticks rather than one.
   */
  delivered: boolean;
  read: boolean;
}

export interface Thread {
  conversation: ConversationRow & { projectName: string | null };
  messages: ThreadMessage[];
  people: string[];
}

/** One conversation and everything said in it. Null if it is not yours. */
export async function getThread(id: string): Promise<Thread | null> {
  const supabase = await createClient();
  const session = await requireSession();

  const { data, error } = await supabase
    .from("conversations")
    .select(
      `*, project:client_projects(name),
       members:conversation_members(staff:staff(full_name), client_user:client_users(full_name))`,
    )
    .eq("id", id)
    .maybeSingle();

  if (error || !data) {
    if (error) console.error("[chat] thread failed:", error.message);
    return null;
  }

  const { data: messages } = await supabase
    .from("chat_messages")
    .select(
      `*,
       attachments:chat_attachments(id, filename, mime_type, size_bytes, width, height),
       reactions:chat_message_reactions(emoji, staff_id, client_user_id,
         staff:staff(full_name), client_user:client_users(full_name)),
       stars:chat_message_stars(staff_id, client_user_id)`,
    )
    .eq("conversation_id", id)
    .order("created_at", { ascending: true });

  const row = data as unknown as ConversationRow & {
    project: { name: string } | { name: string }[] | null;
    members: {
      staff: { full_name: string } | { full_name: string }[] | null;
      client_user: { full_name: string } | { full_name: string }[] | null;
    }[];
  };

  /*
    The ticks, for the whole thread in one call.

    Asking per message would be two function calls per message to draw one
    column — four hundred on a thread of two hundred.
  */
  const { data: receipts } = await supabase.rpc("thread_receipts", {
    p_conversation_id: id,
  });

  const ticks = new Map(
    ((receipts ?? []) as { message_id: string; delivered: boolean; read: boolean }[]).map(
      (receipt) => [receipt.message_id, receipt],
    ),
  );

  /* Cast through `unknown` like every other embedded read in this file:
     `Relationships` is `[]` for every table in `database.ts`, so the client
     cannot know what hangs off a message and types the embed as an error. The
     shape is asserted here instead. */
  const raw = (messages ?? []) as unknown as (ThreadMessage & {
    reactions?: {
      emoji: string;
      staff_id: string | null;
      client_user_id: string | null;
      staff: { full_name: string } | { full_name: string }[] | null;
      client_user: { full_name: string } | { full_name: string }[] | null;
    }[];
    stars?: { staff_id: string | null; client_user_id: string | null }[];
  })[];

  const byId = new Map(raw.map((message) => [message.id, message]));

  return {
    conversation: { ...row, projectName: one(row.project)?.name ?? null },
    messages: raw.map((message) => {
      /* Grouped by emoji, so three people saying 🎉 is one chip with a count
         rather than three identical chips. */
      const grouped = new Map<string, { emoji: string; people: string[]; mine: boolean }>();

      for (const reaction of message.reactions ?? []) {
        const chip = grouped.get(reaction.emoji) ?? {
          emoji: reaction.emoji,
          people: [],
          mine: false,
        };

        const who =
          one(reaction.staff)?.full_name ?? one(reaction.client_user)?.full_name;
        if (who) chip.people.push(who);

        if (
          (reaction.staff_id !== null && reaction.staff_id === session.staff?.id) ||
          (reaction.client_user_id !== null &&
            reaction.client_user_id === session.clientUser?.id)
        ) {
          chip.mine = true;
        }

        grouped.set(reaction.emoji, chip);
      }

      const quoted = message.reply_to_id ? byId.get(message.reply_to_id) : undefined;
      const receipt = ticks.get(message.id);

      return {
        ...message,
        /* PostgREST returns an embedded set as an array; a message with none
           comes back as `[]` rather than null, but not on every client
           version — so this is defended rather than assumed. */
        attachments: message.attachments ?? [],
        reactions: [...grouped.values()],
        /* The policy on stars returns only your own rows, so any row here is
           yours. Nothing needs to compare ids. */
        starred: (message.stars ?? []).length > 0,
        replyTo: quoted
          ? {
              id: quoted.id,
              author: quoted.author_name,
              body: quoted.deleted_at ? "This message was deleted" : quoted.body,
            }
          : null,
        delivered: receipt?.delivered ?? false,
        read: receipt?.read ?? false,
      };
    }),
    people: (row.members ?? [])
      .map((member) => one(member.staff)?.full_name ?? one(member.client_user)?.full_name)
      .filter((name): name is string => Boolean(name)),
  };
}

/** Unread notifications, newest first. */
export async function getNotifications(): Promise<NotificationRow[]> {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("notifications")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(50);

  if (error) {
    console.error("[chat] notifications failed:", error.message);
    return [];
  }

  return (data ?? []) as NotificationRow[];
}

/* -------------------------------------------------------------------------- */

/**
 * PostgREST types an embedded row as an array; it is one row or none.
 *
 * Written once because getting it wrong reads as "the join returned nothing"
 * rather than as a shape mistake, and that is an hour every time.
 */
function one<T>(value: T | T[] | null): T | null {
  if (Array.isArray(value)) return value[0] ?? null;
  return value;
}
