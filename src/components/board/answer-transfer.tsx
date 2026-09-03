"use client";

import { useActionState, useState } from "react";
import { Check, X } from "lucide-react";
import { BrandSpinner } from "@/components/brand/brand-loader";
import { Button } from "@/components/ui/button";
import { FIELD } from "@/components/ui/field";
import { answerTransfer } from "@/lib/actions/transfer";
import { idleState } from "@/lib/actions/state";
import { cn } from "@/lib/utils";
import { useBusyWhile } from "@/components/forms/use-busy-while";

/**
 * Answering work you have been offered.
 *
 * **Accepting is one press; refusing opens a box.** The same asymmetry as leave,
 * for the same reason: accepting needs no words because the work moving is the
 * message, and refusing sends it back to somebody who now has to plan around it.
 * The database refuses a refusal with no reason, and a form that lets you press
 * the button and then hands back a constraint error has wasted your time and told
 * them nothing.
 *
 * **You answer once.** Said on the screen before the press, not discovered
 * after — a handover that can be reopened leaves a task whose owner depends on
 * who last clicked.
 */
export function AnswerTransfer({
  transferId,
  from,
  reason,
}: {
  transferId: string;
  from: string;
  reason: string;
}) {
  const [state, action, pending] = useActionState(answerTransfer, idleState);
  useBusyWhile(pending, "Working");
  const [refusing, setRefusing] = useState(false);
  const [note, setNote] = useState("");

  return (
    <div className="rounded-2xl border border-info/40 bg-info-soft p-5">
      <h3 className="text-sm font-semibold">{from} wants to hand this to you</h3>
      <p className="measure mt-2 whitespace-pre-line text-sm">{reason}</p>

      <p className="mt-3 text-xs text-text-muted">
        You answer this once. Until you do, it stays with {from}.
      </p>

      {refusing ? (
        <form action={action} className="mt-4 space-y-3">
          <input type="hidden" name="transfer_id" value={transferId} />
          <input type="hidden" name="answer" value="rejected" />

          <label className="block text-sm font-medium" htmlFor={`why-${transferId}`}>
            Why can you not take it?
          </label>
          <textarea
            id={`why-${transferId}`}
            name="reason"
            rows={2}
            required
            maxLength={1000}
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder={`${from} will read this.`}
            className={cn(FIELD, "resize-y")}
          />

          {state.status === "error" && state.message && (
            <p role="alert" className="text-sm text-danger">
              {state.message}
            </p>
          )}

          <div className="flex flex-wrap gap-2">
            <Button
              type="submit"
              variant="danger"
              disabled={pending || note.trim().length < 5}
            >
              {pending ? <BrandSpinner /> : <X className="size-4" aria-hidden />}
              {pending ? "Sending" : "Refuse with this reason"}
            </Button>
            <Button type="button" variant="quiet" onClick={() => setRefusing(false)}>
              Back
            </Button>
          </div>
        </form>
      ) : (
        <div className="mt-4 space-y-2">
          <div className="flex flex-wrap gap-2">
            <form action={action}>
              <input type="hidden" name="transfer_id" value={transferId} />
              <input type="hidden" name="answer" value="accepted" />
              <Button type="submit" disabled={pending}>
                {pending ? <BrandSpinner /> : <Check className="size-4" aria-hidden />}
                {pending ? "Saving" : "Take it on"}
              </Button>
            </form>

            <Button type="button" variant="secondary" onClick={() => setRefusing(true)}>
              <X className="size-4" aria-hidden />
              Refuse
            </Button>
          </div>

          {state.status !== "idle" && state.message ? (
            <p
              role={state.status === "error" ? "alert" : "status"}
              className={cn(
                "text-sm",
                state.status === "error" ? "text-danger" : "text-success",
              )}
            >
              {state.message}
            </p>
          ) : null}
        </div>
      )}
    </div>
  );
}
