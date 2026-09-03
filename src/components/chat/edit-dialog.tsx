"use client";

import { useActionState, useEffect } from "react";
import { BrandSpinner } from "@/components/brand/brand-loader";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { editMessage } from "@/lib/actions/message-actions";
import { idleState } from "@/lib/actions/state";
import type { ThreadMessage } from "@/lib/queries/chat";
import { useBusyWhile } from "@/components/forms/use-busy-while";

/**
 * Changing what you said.
 *
 * ---------------------------------------------------------------------------
 * **The refusal is the interesting case, and it is not decided here.** Once the
 * other side has read it, the database refuses — and it says why, in a sentence
 * written to be shown: "that message has already been read, so it cannot be
 * changed." That sentence goes straight to a toast.
 *
 * The box is offered anyway rather than the control being hidden, because
 * somebody who wrote a typo a minute ago goes looking for the edit button, and
 * finding nothing teaches them nothing. Being told why is the feature.
 *
 * **An edit is never silent.** `edited_at` is set, and the bubble says "edited"
 * from then on.
 */
export function EditDialog({
  message,
  onClose,
}: {
  message: ThreadMessage;
  onClose: () => void;
}) {
  const [state, action, pending] = useActionState(editMessage, idleState);
  useBusyWhile(pending, "Working");
  const toast = useToast();

  useEffect(() => {
    if (state.status === "success") {
      toast("ok", state.message ?? "");
      onClose();
    } else if (state.status === "error") {
      /* Shown as a toast rather than inline, and the dialog stays open — the
         text they typed is still there, and closing it would throw away an
         edit they may want to send as a new message instead. */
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
        aria-label="Edit your message"
        className="relative w-full max-w-md rounded-2xl border border-border bg-surface p-5 shadow-lg [animation:emoji-in_160ms_cubic-bezier(0.16,1,0.3,1)_both]"
      >
        <h2 className="text-base font-semibold">Edit your message</h2>
        <p className="mt-1 text-xs text-text-subtle">
          The thread will show that it was edited. Once somebody has read a
          message it can no longer be changed.
        </p>

        <form action={action} className="mt-4">
          <input type="hidden" name="message_id" value={message.id} />

          <label htmlFor="edit-body" className="sr-only">
            Your message
          </label>
          <textarea
            id="edit-body"
            name="body"
            rows={4}
            maxLength={4000}
            defaultValue={message.body}
            autoFocus
            required
            className="block w-full resize-y rounded-lg border border-border bg-surface px-3.5 py-2.5 text-sm focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
          />

          <div className="mt-4 flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? (
                <>
                  <BrandSpinner />
                  Saving
                </>
              ) : (
                "Save"
              )}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
