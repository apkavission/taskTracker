"use client";

import { useActionState } from "react";
import { BrandSpinner } from "@/components/brand/brand-loader";
import { Button } from "@/components/ui/button";
import { FIELD } from "@/components/ui/field";
import { assignTask } from "@/lib/actions/board";
import { idleState } from "@/lib/actions/state";
import { cn } from "@/lib/utils";
import { useBusyWhile } from "@/components/forms/use-busy-while";

/**
 * Who is doing this. An admin's control, and nobody else's.
 *
 * The owner's rule, 2026-08-30: work is **given**, not claimed. There is no
 * "take this" and no "put this down" — an assignment arrives and it is yours,
 * and if it is the wrong person then the person who decided that changes it.
 *
 * A developer who cannot do a piece of work hands it to a named colleague
 * instead, with a reason, and that colleague answers. That is `TransferForm`,
 * and it is a different thing on purpose: taking work off your own plate should
 * require somebody else to agree, not a button that leaves it ownerless.
 *
 * The action refuses a non-admin regardless, so this is about not offering
 * something that would fail rather than about security.
 */
export function AssignForm({
  taskId,
  team,
  assigneeId,
}: {
  taskId: string;
  team: { id: string; full_name: string }[];
  assigneeId: string | null;
}) {
  const [state, action, pending] = useActionState(assignTask, idleState);
  useBusyWhile(pending, "Working");

  return (
    <form action={action} className="flex flex-wrap items-end gap-2">
      <input type="hidden" name="task_id" value={taskId} />

      <div>
        <label htmlFor={`assign-${taskId}`} className="text-xs text-text-subtle">
          Assigned to
        </label>
        <select
          id={`assign-${taskId}`}
          name="assignee_id"
          defaultValue={assigneeId ?? ""}
          className={cn(FIELD, "mt-1 w-auto py-1.5 text-sm")}
        >
          <option value="">Nobody</option>
          {team.map((person) => (
            <option key={person.id} value={person.id}>
              {person.full_name}
            </option>
          ))}
        </select>
      </div>

      <Button type="submit" variant="secondary" disabled={pending} className="py-2 text-sm">
        {pending ? <BrandSpinner className="size-3" /> : null}
        {pending ? "Saving" : "Save"}
      </Button>

      {state.status !== "idle" && state.message ? (
        <p
          role={state.status === "error" ? "alert" : "status"}
          className={cn(
            "mt-2 w-full text-sm",
            state.status === "error" ? "text-danger" : "text-success",
          )}
        >
          {state.message}
        </p>
      ) : null}
    </form>
  );
}
