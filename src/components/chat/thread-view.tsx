"use client";

import { useState } from "react";
import { X } from "lucide-react";
import { MessageBubble } from "@/components/chat/message-bubble";
import { MessageForm } from "@/components/chat/message-form";
import { ScrollToLatest } from "@/components/chat/scroll-to-latest";
import { AdminRemoveDialog } from "@/components/chat/admin-remove-dialog";
import { EditDialog } from "@/components/chat/edit-dialog";
import { ForwardDialog } from "@/components/chat/forward-dialog";
import type { ConversationSummary, ThreadMessage } from "@/lib/queries/chat";

/**
 * The messages, and what somebody is currently doing to one of them.
 *
 * ---------------------------------------------------------------------------
 * **A client component only because replying, editing and forwarding are
 * modes.** Which message you are answering is not in the address bar and should
 * not be — it is a half-finished thought, and a refresh should clear it rather
 * than restore it.
 *
 * Everything it draws comes from the server. This holds three pieces of state
 * and no data.
 */
export function ThreadView({
  conversationId,
  messages,
  me,
  isAdmin,
  conversations,
}: {
  conversationId: string;
  messages: ThreadMessage[];
  /** The signed-in person's name, for telling their own messages apart. */
  me: string;
  /** Whether to draw the admin section of the message menu. */
  isAdmin: boolean;
  /** Where a message can be forwarded to. */
  conversations: ConversationSummary[];
}) {
  const [replyTo, setReplyTo] = useState<ThreadMessage | null>(null);
  const [editing, setEditing] = useState<ThreadMessage | null>(null);
  const [forwarding, setForwarding] = useState<ThreadMessage | null>(null);
  const [removing, setRemoving] = useState<ThreadMessage | null>(null);

  const pinned = messages.filter((message) => message.pinned_at && !message.deleted_at);

  return (
    <>
      {/*
        Pinned messages, at the top where a pin is for.

        A pin says "this is the address" to everybody in the thread; leaving it
        in place three hundred messages up would be a bookmark, which is what a
        star already is.
      */}
      {pinned.length > 0 && (
        <div className="shrink-0 border-b border-border bg-surface-2/60 px-4 py-2">
          {pinned.map((message) => (
            <a
              key={message.id}
              href={`#m-${message.id}`}
              className="block truncate text-xs text-text-muted hover:text-text"
            >
              <span className="font-medium">Pinned · {message.author_name}: </span>
              {message.body}
            </a>
          ))}
        </div>
      )}

      {/*
        The only band that scrolls.

        `min-h-0` is load-bearing: a flex child defaults to `min-height: auto`
        and will not shrink below its content, so without it a long thread makes
        this taller than the screen and the page scrolls instead of the band.
      */}
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-4 py-4">
        {messages.length === 0 ? (
          <p className="mt-auto rounded-xl border border-dashed border-border bg-surface-2/40 p-6 text-sm text-text-muted">
            Nothing said yet. Start it.
          </p>
        ) : (
          /*
            `mt-auto` rests a short thread on the bottom, where a conversation
            belongs. It is on the child rather than `justify-end` on the
            scrolling parent: `justify-end` on an overflow container makes the
            top of long content unreachable in several browsers, so the moment
            a thread got long enough to matter you could not scroll back.
          */
          <ol className="mt-auto space-y-1.5">
            {messages.map((message, index) => (
              <MessageBubble
                key={message.id}
                message={message}
                mine={message.author_name === me}
                isAdmin={isAdmin}
                /* A run of replies from one person is named once rather than
                   five times. */
                continued={messages[index - 1]?.author_name === message.author_name}
                onReply={setReplyTo}
                onEdit={setEditing}
                onForward={setForwarding}
                onAdminRemove={setRemoving}
              />
            ))}
          </ol>
        )}

        <ScrollToLatest key={`${conversationId}-${messages.length}`} />
      </div>

      <div className="shrink-0 border-t border-border p-3">
        {replyTo && (
          <div className="mb-2 flex items-start gap-2 rounded-lg border-l-2 border-accent bg-surface-2/70 px-3 py-2 text-xs">
            <div className="min-w-0 flex-1">
              <p className="font-medium text-text">Replying to {replyTo.author_name}</p>
              <p className="truncate text-text-muted">{replyTo.body}</p>
            </div>
            <button
              type="button"
              onClick={() => setReplyTo(null)}
              aria-label="Cancel the reply"
              className="shrink-0 rounded p-1 text-text-muted hover:bg-surface hover:text-text"
            >
              <X className="size-3.5" aria-hidden />
            </button>
          </div>
        )}

        <MessageForm
          conversationId={conversationId}
          replyToId={replyTo?.id ?? null}
          onSent={() => setReplyTo(null)}
        />
      </div>

      {editing && (
        <EditDialog message={editing} onClose={() => setEditing(null)} />
      )}

      {removing && (
        <AdminRemoveDialog message={removing} onClose={() => setRemoving(null)} />
      )}

      {forwarding && (
        <ForwardDialog
          message={forwarding}
          conversations={conversations.filter((c) => c.id !== conversationId)}
          me={me}
          onClose={() => setForwarding(null)}
        />
      )}
    </>
  );
}
