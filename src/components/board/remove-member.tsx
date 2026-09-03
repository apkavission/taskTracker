"use client";

import { useActionState, useState } from "react";
import { BrandSpinner } from "@/components/brand/brand-loader";
import { Button } from "@/components/ui/button";
import { removeProjectMember } from "@/lib/actions/requests";
import { idleState } from "@/lib/actions/state";
import { useBusyWhile } from "@/components/forms/use-busy-while";

/**
 * Take somebody off a project.
 *
 * Behind one confirmation, and the confirmation says what actually happens: the
 * work they were doing stays and becomes unassigned. People expect removal to
 * delete something, and being told it does not is the difference between a
 * confident click and a nervous one.
 */
export function RemoveMember({
  projectId,
  staffId,
  name,
}: {
  projectId: string;
  staffId: string;
  name: string;
}) {
  const [state, action, pending] = useActionState(removeProjectMember, idleState);
  useBusyWhile(pending, "Removing project member");
  const [asking, setAsking] = useState(false);

  if (!asking) {
    return (
      <Button variant="quiet" className="text-xs" onClick={() => setAsking(true)}>
        Remove
      </Button>
    );
  }

  return (
    <form action={action} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="project_id" value={projectId} />
      <input type="hidden" name="staff_id" value={staffId} />

      <span className="text-xs text-text-muted">
        Take {name} off? Their tasks stay and become unassigned.
      </span>

      <Button type="submit" variant="danger" className="px-3 py-1.5 text-xs" disabled={pending}>
        {pending ? <BrandSpinner className="size-3" /> : null}
        {pending ? "Removing" : "Yes"}
      </Button>
      <Button
        type="button"
        variant="quiet"
        className="px-3 py-1.5 text-xs"
        onClick={() => setAsking(false)}
        disabled={pending}
      >
        No
      </Button>

      {state.status === "error" && state.message && (
        <span role="alert" className="text-xs text-danger">
          {state.message}
        </span>
      )}
    </form>
  );
}
