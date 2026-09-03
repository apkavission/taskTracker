"use client";

import { useActionState, useState } from "react";
import { Check, X } from "lucide-react";
import { BrandSpinner } from "@/components/brand/brand-loader";
import { Button } from "@/components/ui/button";
import { FIELD } from "@/components/ui/field";
import { decideLeave } from "@/lib/actions/leave";
import { idleState } from "@/lib/actions/state";
import { cn } from "@/lib/utils";
import { useBusyWhile } from "@/components/forms/use-busy-while";

/**
 * Answering somebody's leave.
 *
 * **Approving is one press; declining opens a box.** That asymmetry is on
 * purpose and it is the point of this component. A decline with no reason is
 * refused by the database, and a form that lets somebody press "Decline" and
 * then hands back a constraint error has wasted their time and told the person
 * waiting nothing.
 *
 * So the box appears first, the reason is typed, and only then does the button
 * do anything. The rule is the same rule; this is the part that makes it
 * survivable.
 */
export function DecideLeave({
  requestId,
  person,
}: {
  requestId: string;
  person: string;
}) {
  const [state, action, pending] = useActionState(decideLeave, idleState);
  useBusyWhile(pending, "Working");
  const [declining, setDeclining] = useState(false);
  const [note, setNote] = useState("");

  if (declining) {
    return (
      <form action={action} className="space-y-3">
        <input type="hidden" name="request_id" value={requestId} />
        <input type="hidden" name="decision" value="declined" />

        <label className="block text-sm font-medium" htmlFor={`note-${requestId}`}>
          Why is it declined?
        </label>
        <textarea
          id={`note-${requestId}`}
          name="note"
          rows={2}
          required
          maxLength={1000}
          value={note}
          onChange={(event) => setNote(event.target.value)}
          placeholder={`${person} will read this.`}
          className={cn(FIELD, "resize-y")}
        />

        {state.status === "error" && state.message && (
          <p role="alert" className="text-sm text-danger">
            {state.message}
          </p>
        )}

        <div className="flex flex-wrap gap-2">
          <Button type="submit" variant="danger" disabled={pending || note.trim().length < 3}>
            {pending ? <BrandSpinner /> : <X className="size-4" aria-hidden />}
            {pending ? "Sending" : "Decline with this reason"}
          </Button>
          <Button
            type="button"
            variant="quiet"
            onClick={() => {
              setDeclining(false);
              setNote("");
            }}
          >
            Back
          </Button>
        </div>
      </form>
    );
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        <form action={action}>
          <input type="hidden" name="request_id" value={requestId} />
          <input type="hidden" name="decision" value="approved" />
          <Button type="submit" disabled={pending}>
            {pending ? <BrandSpinner /> : <Check className="size-4" aria-hidden />}
            {pending ? "Saving" : "Approve"}
          </Button>
        </form>

        <Button type="button" variant="secondary" onClick={() => setDeclining(true)}>
          <X className="size-4" aria-hidden />
          Decline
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
  );
}
