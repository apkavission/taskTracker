"use client";

import { useTransition } from "react";
import { BrandSpinner } from "@/components/brand/brand-loader";
import { Pin, Star } from "lucide-react";
import { Attachments } from "@/components/chat/attachments";
import { MessageMenu } from "@/components/chat/message-menu";
import { Ticks } from "@/components/chat/ticks";
import { react } from "@/lib/actions/message-actions";
import type { ThreadMessage } from "@/lib/queries/chat";
import { cn } from "@/lib/utils";

/**
 * One message.
 *
 * ---------------------------------------------------------------------------
 * **The name and the timestamp are gone from under the bubble.** They were on
 * every message, which put the same two facts on screen once per message and
 * made a long thread mostly metadata. They are in "Message info" now, one click
 * away, alongside when each person read it — which is what somebody is actually
 * asking when they want the time.
 *
 * What is left under a message is a clock time, and — on your own — the ticks.
 * The author's name stays on messages that are *not* yours, and only when the
 * one before it was by somebody else, so a run of replies from one person is
 * named once rather than five times.
 */
export function MessageBubble({
  message,
  mine,
  isAdmin,
  /** True when the message before this was by the same person. */
  continued,
  onReply,
  onEdit,
  onForward,
  onAdminRemove,
}: {
  message: ThreadMessage;
  mine: boolean;
  isAdmin: boolean;
  continued: boolean;
  onReply: (message: ThreadMessage) => void;
  onEdit: (message: ThreadMessage) => void;
  onForward: (message: ThreadMessage) => void;
  onAdminRemove: (message: ThreadMessage) => void;
}) {
  const [reacting, start] = useTransition();

  function toggle(emoji: string) {
    const data = new FormData();
    data.set("message_id", message.id);
    data.set("emoji", emoji);
    start(async () => {
      await react(undefined as never, data);
    });
  }

  if (message.deleted_at) {
    return (
      <li className={cn("flex flex-col", mine ? "items-end" : "items-start")}>
        {/*
          Two different sentences, because they are two different events.

          "Deleted" is the author taking their words back. "Removed by" is
          somebody else deciding it should not stand — and reading the second
          as the first is exactly the confusion the separate admin door
          exists to prevent.
        */}
        <p className="rounded-2xl border border-dashed border-border px-4 py-2 text-sm italic text-text-subtle">
          {message.removed_by_name
            ? `Removed by ${message.removed_by_name}`
            : "This message was deleted"}
        </p>
      </li>
    );
  }

  return (
    <li
      id={`m-${message.id}`}
      className={cn("group flex flex-col", mine ? "items-end" : "items-start")}
    >
      {!mine && !continued && (
        <p className="mb-0.5 px-1 text-xs font-medium text-text-muted">
          {message.author_name}
        </p>
      )}

      <div className={cn("flex max-w-[85%] items-start gap-1", mine && "flex-row-reverse")}>
        <div
          className={cn(
            "min-w-0 rounded-2xl px-3.5 py-2",
            mine
              ? "bg-accent text-accent-fg"
              : "border border-border bg-surface-2/70 text-text",
          )}
        >
          {/*
            What this replies to.

            Quoted rather than linked, because the message being answered is
            usually a long way up a thread and "scroll and find it" is the
            friction a reply exists to remove.
          */}
          {message.replyTo && (
            <a
              href={`#m-${message.replyTo.id}`}
              className={cn(
                "mb-1.5 block rounded-lg border-l-2 px-2 py-1 text-xs",
                mine
                  ? "border-accent-fg/50 bg-black/15 text-accent-fg/85"
                  : "border-accent bg-surface-3/60 text-text-muted",
              )}
            >
              <span className="block font-medium">{message.replyTo.author}</span>
              <span className="line-clamp-2 block">{message.replyTo.body}</span>
            </a>
          )}

          {/* Empty on a message that is only a picture, which the database
              allows so a screenshot can be sent without a caption. */}
          {message.body.trim().length > 0 && (
            <p className="whitespace-pre-wrap text-sm leading-relaxed">{message.body}</p>
          )}

          <Attachments message={message} />

          <div
            className={cn(
              "mt-1 flex items-center gap-1.5 text-[11px] leading-none",
              mine ? "justify-end text-accent-fg/70" : "justify-end text-text-subtle",
            )}
          >
            {message.pinned_at && <Pin className="size-3" aria-label="Pinned" />}
            {message.starred && <Star className="size-3" aria-label="Saved by you" />}

            {/* Said plainly. An edit nobody can see is the thing the edit rule
                exists to prevent. */}
            {message.edited_at && <span>edited</span>}

            <time dateTime={message.created_at}>{clock(message.created_at)}</time>

            {/* Only on your own. A tick on somebody else's message would be
                telling them whether *you* had read it, which they know. */}
            {mine && (
              <Ticks delivered={message.delivered} read={message.read} onAccent />
            )}
          </div>
        </div>

        <MessageMenu
          message={message}
          mine={mine}
          isAdmin={isAdmin}
          onReply={() => onReply(message)}
          onEdit={() => onEdit(message)}
          onForward={() => onForward(message)}
          onAdminRemove={() => onAdminRemove(message)}
        />
      </div>

      {message.reactions.length > 0 && (
        <ul className={cn("-mt-1 flex flex-wrap gap-1 px-1", mine && "justify-end")}>
          {message.reactions.map((chip) => (
            <li key={chip.emoji}>
              <button
                type="button"
                onClick={() => toggle(chip.emoji)}
                title={chip.people.join(", ")}
                className={cn(
                  "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs transition-transform hover:scale-105",
                  chip.mine
                    ? "border-accent bg-accent-soft text-accent"
                    : "border-border bg-surface text-text-muted",
                )}
              >
                <span>{chip.emoji}</span>
                {/* While it is going. The chip is small, so the count gives way
                    to the spinner rather than the emoji — the emoji is what
                    somebody is looking at. */}
                {reacting ? (
                  <BrandSpinner className="size-3" />
                ) : (
                  chip.people.length > 1 && <span>{chip.people.length}</span>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

/** Just the clock. The full date is in Message info, where it is asked for. */
function clock(iso: string): string {
  return new Date(iso).toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });
}
