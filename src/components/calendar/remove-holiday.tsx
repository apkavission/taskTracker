"use client";

import { useActionState } from "react";
import { X } from "lucide-react";
import { removeHoliday } from "@/lib/actions/leave";
import { idleState } from "@/lib/actions/state";

/**
 * Take a day back off the calendar.
 *
 * For one put in wrongly. It does not recount leave already approved against it:
 * those requests keep the days they were counted at, because recounting them
 * afterwards would silently change what somebody was told they had.
 */
export function RemoveHoliday({ holidayId, name }: { holidayId: string; name: string }) {
  const [state, action, pending] = useActionState(removeHoliday, idleState);

  return (
    <form action={action}>
      <input type="hidden" name="holiday_id" value={holidayId} />
      <button
        type="submit"
        disabled={pending}
        aria-label={`Remove ${name}`}
        className="rounded p-1 text-text-subtle transition-colors hover:bg-surface-2 hover:text-danger disabled:opacity-50"
      >
        <X className="size-4" aria-hidden />
      </button>
      {state.status === "error" && state.message && (
        <span role="alert" className="ml-2 text-xs text-danger">
          {state.message}
        </span>
      )}
    </form>
  );
}
