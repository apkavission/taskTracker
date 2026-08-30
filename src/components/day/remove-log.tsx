"use client";

import { useActionState } from "react";
import { X } from "lucide-react";
import { removeWorkLog } from "@/lib/actions/day";
import { idleState } from "@/lib/actions/state";

/**
 * Take back a line written by mistake.
 *
 * Today's only, and the action enforces that. Yesterday's write-up may already
 * have been read by somebody — a client asking where four hours went, a
 * colleague picking the work up — and correcting a record somebody has relied on
 * is a conversation rather than a delete button.
 */
export function RemoveLog({ logId }: { logId: string }) {
  const [state, action, pending] = useActionState(removeWorkLog, idleState);

  return (
    <form action={action}>
      <input type="hidden" name="log_id" value={logId} />
      <button
        type="submit"
        disabled={pending}
        aria-label="Remove this line"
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
