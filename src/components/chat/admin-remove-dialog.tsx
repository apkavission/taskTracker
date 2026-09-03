"use client";

import { useActionState, useEffect } from "react";
import { ShieldAlert } from "lucide-react";
import { BrandSpinner } from "@/components/brand/brand-loader";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { adminRemoveMessage } from "@/lib/actions/message-actions";
import { idleState } from "@/lib/actions/state";
import type { ThreadMessage } from "@/lib/queries/chat";
import { useBusyWhile } from "@/components/forms/use-busy-while";

/**
 * Taking down somebody else's message.
 *
 * ---------------------------------------------------------------------------
 * **It asks for a reason, and will not proceed without one.** Not for the
 * database's sake — for whoever reads the log in six months and otherwise finds
 * "an admin removed a message" with no way to tell a leaked card number from a
 * disagreement.
 *
 * **It says plainly that this is different from deleting.** An admin using the
 * ordinary delete would be indistinguishable from the author using it, which is
 * precisely what a record must not allow — so the thread will show *who*
 * removed it, and this dialog says so before the button is pressed rather than
 * after.
 */
export function AdminRemoveDialog({
  message,
  onClose,
}: {
  message: ThreadMessage;
  onClose: () => void;
}) {
  const [state, action, pending] = useActionState(adminRemoveMessage, idleState);
  useBusyWhile(pending, "Working");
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
        aria-label="Remove this message"
        className="relative w-full max-w-md rounded-2xl border border-border bg-surface p-5 shadow-lg [animation:emoji-in_160ms_cubic-bezier(0.16,1,0.3,1)_both]"
      >
        <div className="flex items-start gap-3">
          <ShieldAlert className="mt-0.5 size-5 shrink-0 text-danger" aria-hidden />
          <div>
            <h2 className="text-base font-semibold">Remove this message</h2>
            <p className="mt-1 text-xs leading-relaxed text-text-subtle">
              This is the admin door. It works on a message that has already been
              read, which nobody — including its author — can delete. The thread
              will show that you removed it, and the reason is kept in a log only
              admins can read.
            </p>
          </div>
        </div>

        <blockquote className="mt-4 rounded-lg border-l-2 border-border bg-surface-2/60 px-3 py-2 text-sm text-text-muted">
          <span className="block text-xs font-medium text-text">
            {message.author_name}
          </span>
          <span className="line-clamp-3">{message.body}</span>
        </blockquote>

        <form action={action} className="mt-4">
          <input type="hidden" name="message_id" value={message.id} />

          <label htmlFor="remove-reason" className="block text-sm font-medium">
            Why is it being removed?
          </label>
          <input
            id="remove-reason"
            name="reason"
            maxLength={500}
            required
            autoFocus
            placeholder="A card number was posted in a group thread"
            className="mt-1.5 block w-full rounded-lg border border-border bg-surface px-3.5 py-2.5 text-sm focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
          />

          <div className="mt-4 flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="danger" disabled={pending}>
              {pending ? (
                <>
                  <BrandSpinner />
                  Removing
                </>
              ) : (
                "Remove for everyone"
              )}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
