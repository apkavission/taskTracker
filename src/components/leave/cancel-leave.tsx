"use client";

import { useActionState } from "react";
import { BrandSpinner } from "@/components/brand/brand-loader";
import { cancelLeave } from "@/lib/actions/leave";
import { idleState } from "@/lib/actions/state";
import { useBusyWhile } from "@/components/forms/use-busy-while";

/**
 * Take back a request nobody has answered yet.
 *
 * Only offered while it is waiting. Cancelling approved leave is a conversation
 * with whoever approved it and whoever planned around it — a button here would
 * let somebody quietly un-take leave that is already on a rota.
 */
export function CancelLeave({ requestId }: { requestId: string }) {
  const [state, action, pending] = useActionState(cancelLeave, idleState);
  useBusyWhile(pending, "Working");

  return (
    <form action={action} className="text-right">
      <input type="hidden" name="request_id" value={requestId} />
      <button
        type="submit"
        disabled={pending}
        className="rounded-lg px-3 py-1.5 text-sm text-text-muted transition-colors hover:bg-surface-2 hover:text-danger disabled:opacity-50"
      >
        {pending ? (
          <>
            <BrandSpinner />
            Cancelling
          </>
        ) : (
          "Cancel"
        )}
      </button>
      {state.status === "error" && state.message && (
        <p role="alert" className="mt-1 text-xs text-danger">
          {state.message}
        </p>
      )}
    </form>
  );
}
