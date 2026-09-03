"use client";

import { useActionState, useState } from "react";
import { ArrowRightLeft } from "lucide-react";
import { BrandSpinner } from "@/components/brand/brand-loader";
import { Button } from "@/components/ui/button";
import { Field, FIELD } from "@/components/ui/field";
import { offerTransfer } from "@/lib/actions/transfer";
import { idleState } from "@/lib/actions/state";
import { cn } from "@/lib/utils";
import { useBusyWhile } from "@/components/forms/use-busy-while";

/**
 * Handing your task to a colleague.
 *
 * **It is an offer, not a move.** The task stays yours — and says so — until the
 * other person accepts. Anything else would let somebody put work on a colleague
 * who never agreed to it, which is the difference between a handover and a
 * dumping.
 *
 * **The reason is required**, and the form says who is going to read it. "Passing
 * this to you" is not a handover; it is the start of a conversation that then
 * happens on the phone and never reaches the record.
 *
 * Folded behind one button because it is rare. A control that is used twice a
 * month should not take up the same room as one used twice a day.
 */
export function TransferForm({
  taskId,
  colleagues,
}: {
  taskId: string;
  colleagues: { id: string; full_name: string }[];
}) {
  const [state, action, pending] = useActionState(offerTransfer, idleState);
  useBusyWhile(pending, "Working");
  const [open, setOpen] = useState(false);

  if (colleagues.length === 0) {
    return (
      <p className="text-sm text-text-muted">
        There is nobody else on the team to hand this to yet.
      </p>
    );
  }

  if (!open) {
    return (
      <div>
        <Button type="button" variant="secondary" onClick={() => setOpen(true)}>
          <ArrowRightLeft className="size-4" aria-hidden />
          Hand this to somebody
        </Button>

        {state.status === "success" && state.message && (
          <p role="status" className="mt-2 text-sm text-success">
            {state.message}
          </p>
        )}
      </div>
    );
  }

  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="task_id" value={taskId} />

      <Field label="Hand it to" required error={state.fieldErrors?.to_staff_id}>
        {(id, describedBy) => (
          <select
            id={id}
            name="to_staff_id"
            required
            defaultValue=""
            aria-describedby={describedBy}
            className={FIELD}
          >
            <option value="" disabled>
              Choose somebody
            </option>
            {colleagues.map((person) => (
              <option key={person.id} value={person.id}>
                {person.full_name}
              </option>
            ))}
          </select>
        )}
      </Field>

      <Field
        label="Why"
        required
        hint="They will read this before deciding. Say what is left to do and why it is moving."
        error={state.fieldErrors?.reason}
      >
        {(id, describedBy) => (
          <textarea
            id={id}
            name="reason"
            rows={3}
            required
            maxLength={1000}
            aria-describedby={describedBy}
            aria-invalid={state.fieldErrors?.reason ? true : undefined}
            className={cn(FIELD, "resize-y")}
          />
        )}
      </Field>

      <p className="rounded-xl bg-surface-2 px-4 py-3 text-sm text-text-muted">
        It stays assigned to you until they accept. If they refuse, it stays with
        you and you will see their reason here.
      </p>

      {state.status === "error" && state.message && !state.fieldErrors && (
        <p role="alert" className="text-sm text-danger">
          {state.message}
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={pending}>
          {pending ? <BrandSpinner /> : <ArrowRightLeft className="size-4" aria-hidden />}
          {pending ? "Offering" : "Offer it"}
        </Button>
        <Button type="button" variant="quiet" onClick={() => setOpen(false)}>
          Never mind
        </Button>
      </div>
    </form>
  );
}
