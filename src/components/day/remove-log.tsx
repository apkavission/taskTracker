"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { BrandSpinner } from "@/components/brand/brand-loader";
import { Button } from "@/components/ui/button";
import { removeWorkLog } from "@/lib/actions/day";
import { idleState } from "@/lib/actions/state";
import { cn } from "@/lib/utils";
import { useBusyWhile } from "@/components/forms/use-busy-while";

/**
 * Take back a line written by mistake.
 *
 * ---------------------------------------------------------------------------
 * **It asks first, and the question is not a formality.**
 *
 * Removing the last line of the day takes the day's *finish* back with it —
 * finishing requires a write-up, so a day with no write-up cannot be a finished
 * day. Somebody who deletes a line without knowing that finds their day open
 * again with no idea why.
 *
 * So the confirmation says what will happen, and says it differently when this
 * is the last line. A dialog that only says "are you sure?" is a click somebody
 * learns to make without reading.
 *
 * **Today's only**, and the action enforces that rather than this. Yesterday's
 * write-up may already have been read by somebody — a client asking where four
 * hours went, a colleague picking the work up — and correcting a record somebody
 * has relied on is a conversation rather than a delete button.
 */
export function RemoveLog({
  logId,
  summary,
  /** True when this is the only line written today. */
  isLast,
}: {
  logId: string;
  summary: string;
  isLast: boolean;
}) {
  const [state, action, pending] = useActionState(removeWorkLog, idleState);
  useBusyWhile(pending, "Removing work log");
  const [asking, setAsking] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if (asking) dialog.current?.showModal();
    else dialog.current?.close();
  }, [asking]);

  /* Closed once it has gone. Adjusted during render rather than in an effect:
     an effect runs after the paint, so the dialog would flash empty first. */
  const [closedFor, setClosedFor] = useState<typeof state | null>(null);
  if (state.status === "success" && closedFor !== state) {
    setClosedFor(state);
    setAsking(false);
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setAsking(true)}
        aria-label={`Remove “${summary}”`}
        className="rounded p-1 text-text-subtle transition-colors hover:bg-surface-2 hover:text-danger"
      >
        <X className="size-4" aria-hidden />
      </button>

      {state.status === "error" && state.message && (
        <span role="alert" className="ml-2 text-xs text-danger">
          {state.message}
        </span>
      )}

      <dialog
        ref={dialog}
        onCancel={(event) => {
          event.preventDefault();
          setAsking(false);
        }}
        className={cn(
          "m-auto w-[min(26rem,calc(100vw-2rem))] rounded-2xl border border-border bg-surface p-0 text-text",
          "backdrop:bg-overlay",
        )}
      >
        <form action={action} className="p-6">
          <input type="hidden" name="log_id" value={logId} />

          <h2 className="text-base font-semibold">Remove this line?</h2>

          <blockquote className="mt-2 rounded-lg border-l-2 border-border bg-surface-2/60 px-3 py-2 text-sm text-text-muted">
            {summary}
          </blockquote>

          {/*
            The consequence, only when there is one.

            Saying "this will reopen your day" on every delete would train
            people to ignore it, and it would be untrue most of the time.
          */}
          {isLast && (
            <p className="mt-3 rounded-lg border border-warning/40 bg-warning-soft px-3 py-2 text-sm text-warning">
              This is the only line you have written today. Removing it reopens
              your day — you will need to write something up and clock out
              again.
            </p>
          )}

          <div className="mt-5 flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setAsking(false)}>
              Keep it
            </Button>
            <Button type="submit" variant="danger" disabled={pending}>
              {pending ? (
                <>
                  <BrandSpinner />
                  Removing
                </>
              ) : (
                "Remove it"
              )}
            </Button>
          </div>
        </form>
      </dialog>
    </>
  );
}
