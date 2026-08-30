"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { FIELD } from "@/components/ui/field";
import { cn } from "@/lib/utils";

/**
 * Dropping a card into Blocked asks why, before it commits.
 *
 * The table refuses a blocked task with no reason — a business rule, not a
 * formality: a blocked task that does not say what is blocking it stops the work
 * and tells nobody anything, and the person who blocked it has forgotten by the
 * time anybody asks.
 *
 * Asking at the moment of the drop is the difference between a rule that helps
 * and a rule that gets in the way. The alternative is the move failing a second
 * later with a message, by which time the person has moved on.
 *
 * Built on the native `<dialog>` with `showModal()`: focus is trapped, Escape
 * closes it, the page behind is inert to a screen reader, and it renders in the
 * browser's top layer so no `z-index` anywhere can cover it.
 */
export function BlockedReasonDialog({
  title,
  onCancel,
  onConfirm,
}: {
  title: string;
  onCancel: () => void;
  onConfirm: (reason: string) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [reason, setReason] = useState("");

  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  return (
    <dialog
      ref={dialog}
      // Escape and the backdrop both mean cancel, and cancel puts the card back.
      onCancel={(event) => {
        event.preventDefault();
        onCancel();
      }}
      className={cn(
        "m-auto w-[min(28rem,calc(100vw-2rem))] rounded-2xl border border-border bg-surface p-0 text-text",
        "backdrop:bg-overlay",
      )}
    >
      <form
        method="dialog"
        className="p-6"
        onSubmit={(event) => {
          event.preventDefault();
          if (reason.trim()) onConfirm(reason.trim());
        }}
      >
        <h2 className="text-base font-semibold">What is blocking it?</h2>
        <p className="measure mt-2 text-sm leading-relaxed text-text-muted">
          &ldquo;{title}&rdquo; is going into Blocked. Say what is stopping it, so
          whoever can unblock it knows what to do.
        </p>

        <label className="sr-only" htmlFor="blocked-reason">
          What is blocking it
        </label>
        <textarea
          id="blocked-reason"
          autoFocus
          rows={3}
          maxLength={500}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          placeholder="Waiting for the client's hosting details"
          className={cn(FIELD, "mt-4 resize-y")}
        />

        <div className="mt-5 flex flex-wrap gap-3">
          <Button type="submit" disabled={!reason.trim()}>
            Block it
          </Button>
          <Button type="button" variant="quiet" onClick={onCancel}>
            Cancel
          </Button>
        </div>
      </form>
    </dialog>
  );
}
