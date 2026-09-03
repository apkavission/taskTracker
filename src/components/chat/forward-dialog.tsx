"use client";

import { useActionState, useEffect, useState } from "react";
import { BrandSpinner } from "@/components/brand/brand-loader";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { forwardMessage } from "@/lib/actions/message-actions";
import { idleState } from "@/lib/actions/state";
import type { ConversationSummary, ThreadMessage } from "@/lib/queries/chat";
import { cn } from "@/lib/utils";
import { useBusyWhile } from "@/components/forms/use-busy-while";

/**
 * Sending somebody else's message on.
 *
 * ---------------------------------------------------------------------------
 * **It arrives as a message from you, saying who said it.** Not as a copy under
 * the original author's name — that would put words in somebody's mouth in a
 * thread they are not in, and it is exactly how a forwarded line gets mistaken
 * for something said directly to the person reading it.
 *
 * **Only threads this person is already in are offered.** The list comes from
 * the same policy-backed query as the sidebar, so a conversation somebody
 * cannot see is not somewhere they can send to — which is what stops this
 * becoming a route for a client's words into a developer's thread.
 */
export function ForwardDialog({
  message,
  conversations,
  me,
  onClose,
}: {
  message: ThreadMessage;
  conversations: ConversationSummary[];
  me: string;
  onClose: () => void;
}) {
  const [state, action, pending] = useActionState(forwardMessage, idleState);
  useBusyWhile(pending, "Working");
  const [chosen, setChosen] = useState<string | null>(null);
  const toast = useToast();

  useEffect(() => {
    if (state.status === "success") {
      toast("ok", state.message ?? "");
      onClose();
    } else if (state.status === "error") {
      toast("no", state.message ?? "That did not work.");
    }
  }, [state, toast, onClose]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-[55] grid place-items-center p-4">
      <button
        type="button"
        aria-label="Cancel"
        onClick={onClose}
        className="absolute inset-0 bg-overlay"
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-label="Forward this message"
        className="relative w-full max-w-md rounded-2xl border border-border bg-surface p-5 shadow-lg [animation:emoji-in_160ms_cubic-bezier(0.16,1,0.3,1)_both]"
      >
        <h2 className="text-base font-semibold">Forward this message</h2>
        <p className="mt-1 line-clamp-2 text-xs text-text-subtle">
          “{message.body}”
        </p>

        <form action={action} className="mt-4">
          <input type="hidden" name="message_id" value={message.id} />
          <input type="hidden" name="conversation_id" value={chosen ?? ""} />

          {conversations.length === 0 ? (
            <p className="rounded-lg border border-dashed border-border p-4 text-sm text-text-muted">
              There is nowhere else to send this — you are only in this
              conversation.
            </p>
          ) : (
            <ul className="max-h-64 space-y-1 overflow-y-auto">
              {conversations.map((conversation) => (
                <li key={conversation.id}>
                  <button
                    type="button"
                    onClick={() => setChosen(conversation.id)}
                    aria-pressed={chosen === conversation.id}
                    className={cn(
                      "w-full truncate rounded-lg px-3 py-2 text-left text-sm transition-colors",
                      chosen === conversation.id
                        ? "bg-accent-soft font-medium text-accent"
                        : "hover:bg-surface-2",
                    )}
                  >
                    {name(conversation, me)}
                  </button>
                </li>
              ))}
            </ul>
          )}

          <div className="mt-4 flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={pending || chosen === null}>
              {pending ? (
                <>
                  <BrandSpinner />
                  Sending
                </>
              ) : (
                "Forward"
              )}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}

/** A group has a title; a project thread is the project; a direct one is them. */
function name(
  conversation: Pick<ConversationSummary, "kind" | "title" | "projectName" | "people">,
  me: string,
): string {
  if (conversation.title) return conversation.title;
  if (conversation.kind === "project" && conversation.projectName) {
    return conversation.projectName;
  }

  const others = conversation.people.filter((person) => person !== me);
  return others.length > 0 ? others.join(", ") : "Just you, so far";
}
