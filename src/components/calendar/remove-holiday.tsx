"use client";

import { useActionState, useRef } from "react";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { BrandSpinner } from "@/components/brand/brand-loader";
import { X } from "lucide-react";
import { removeHoliday } from "@/lib/actions/leave";
import { idleState } from "@/lib/actions/state";
import { useBusyWhile } from "@/components/forms/use-busy-while";

/**
 * Take a day back off the calendar.
 *
 * For one put in wrongly. It does not recount leave already approved against it:
 * those requests keep the days they were counted at, because recounting them
 * afterwards would silently change what somebody was told they had.
 */
export function RemoveHoliday({ holidayId, name }: { holidayId: string; name: string }) {
  const [state, action, pending] = useActionState(removeHoliday, idleState);
  useBusyWhile(pending, "Removing holiday");
  const form = useRef<HTMLFormElement>(null);
  const confirm = useConfirm();

  return (
    <form action={action} ref={form}>
      <input type="hidden" name="holiday_id" value={holidayId} />
      {/*
        Asked before it happens.

        A holiday is a decision about everybody — taking one out changes how
        leave is counted for the whole company — and this control is a small X
        beside a row, which is the easiest kind of button to hit by accident.
      */}
      <button
        type="button"
        onClick={async () => {
          const yes = await confirm({
            title: `Remove ${name}?`,
            body: "It stops being a company holiday, and any leave around it is counted normally again.",
            confirmLabel: "Remove it",
            tone: "danger",
          });
          if (yes) form.current?.requestSubmit();
        }}
        disabled={pending}
        aria-label={`Remove ${name}`}
        className="rounded p-1 text-text-subtle transition-colors hover:bg-surface-2 hover:text-danger disabled:opacity-50"
      >
        {pending ? <BrandSpinner /> : <X className="size-4" aria-hidden />}
      </button>
      {state.status === "error" && state.message && (
        <span role="alert" className="ml-2 text-xs text-danger">
          {state.message}
        </span>
      )}
    </form>
  );
}
