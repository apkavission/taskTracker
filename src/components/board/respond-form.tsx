"use client";

import { useActionState, useState } from "react";
import { BrandSpinner } from "@/components/brand/brand-loader";
import { Button } from "@/components/ui/button";
import { Field, FIELD } from "@/components/ui/field";
import { respondToApproval } from "@/lib/actions/requests";
import { idleState } from "@/lib/actions/state";
import { cn } from "@/lib/utils";
import { useBusyWhile } from "@/components/forms/use-busy-while";

/**
 * Approve, or ask for changes.
 *
 * Two buttons rather than a dropdown and a submit, because this is a decision
 * with exactly two outcomes and a select box makes a person choose twice.
 *
 * **The note box only appears once "ask for changes" is chosen.** Showing it
 * beside "approve" would suggest a comment is expected there too, and an
 * approval people feel they must justify is one they put off — which is the
 * expensive outcome, because the work behind it has stopped.
 */
export function RespondForm({ approvalId }: { approvalId: string }) {
  const [state, action, pending] = useActionState(respondToApproval, idleState);
  useBusyWhile(pending, "Working");
  const [asking, setAsking] = useState(false);

  if (state.status === "success") {
    return (
      <p role="status" className="mt-4 rounded-lg bg-success-soft px-3 py-2 text-sm text-success">
        {state.message}
      </p>
    );
  }

  return (
    <form action={action} className="mt-5">
      <input type="hidden" name="approval_id" value={approvalId} />
      <input type="hidden" name="decision" value={asking ? "changes_requested" : "approved"} />

      {asking && (
        <Field
          label="What needs changing?"
          required
          hint="Enough for the work to carry on without a phone call."
          error={state.fieldErrors?.note}
          className="mb-4"
        >
          {(id, describedBy) => (
            <textarea
              id={id}
              name="note"
              rows={3}
              required
              autoFocus
              maxLength={2000}
              aria-describedby={describedBy}
              aria-invalid={state.fieldErrors?.note ? true : undefined}
              className={cn(FIELD, "resize-y")}
            />
          )}
        </Field>
      )}

      {state.status === "error" && state.message && !state.fieldErrors ? (
        <p role="alert" className="mb-4 text-sm text-danger">
          {state.message}
        </p>
      ) : null}

      <div className="flex flex-wrap gap-3">
        {asking ? (
          <>
            <Button type="submit" disabled={pending}>
              {pending ? (
                <>
                  <BrandSpinner />
                  Sending
                </>
              ) : (
                "Send these changes"
              )}
            </Button>
            <Button
              type="button"
              variant="quiet"
              onClick={() => setAsking(false)}
              disabled={pending}
            >
              Cancel
            </Button>
          </>
        ) : (
          <>
            <Button type="submit" disabled={pending}>
              {pending ? (
                <>
                  <BrandSpinner />
                  Saving
                </>
              ) : (
                "Approve"
              )}
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={() => setAsking(true)}
              disabled={pending}
            >
              Ask for changes
            </Button>
          </>
        )}
      </div>
    </form>
  );
}
