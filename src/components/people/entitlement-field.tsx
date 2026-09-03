"use client";

import { useActionState } from "react";
import { BrandSpinner } from "@/components/brand/brand-loader";
import { FIELD } from "@/components/ui/field";
import { saveEntitlement } from "@/lib/actions/people";
import { idleState } from "@/lib/actions/state";
import { cn } from "@/lib/utils";
import { useBusyWhile } from "@/components/forms/use-busy-while";

/**
 * One person's allowance of one kind of leave, for one year.
 *
 * A field and a button per cell, rather than one enormous form for the whole
 * grid. Deliberate: an allowance is changed one at a time, usually because of a
 * conversation about that one person, and a single Save covering thirty numbers
 * makes every one of those a chance to change something nobody meant to.
 *
 * **What is stored is only the allowance.** Days left are worked out from the
 * approved requests every time they are shown — a stored balance is a second
 * copy of a number, and the day it disagrees is the day somebody is told they
 * cannot take leave they have.
 */
export function EntitlementField({
  staffId,
  kind,
  label,
  year,
  days,
  taken,
}: {
  staffId: string;
  kind: string;
  label: string;
  year: number;
  days: number;
  taken: number;
}) {
  const [state, action, pending] = useActionState(saveEntitlement, idleState);
  useBusyWhile(pending, "Saving entitlement");

  return (
    <form action={action} className="flex items-center gap-2">
      <input type="hidden" name="staff_id" value={staffId} />
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="year" value={year} />

      <label className="sr-only" htmlFor={`${staffId}-${kind}`}>
        {label} days for this person in {year}
      </label>
      <input
        id={`${staffId}-${kind}`}
        name="days"
        type="number"
        min={0}
        max={365}
        step="any"
        defaultValue={days}
        inputMode="decimal"
        className={cn(FIELD, "w-20 py-1.5 text-sm tabular-nums")}
      />

      <button
        type="submit"
        disabled={pending}
        className="rounded-lg px-2 py-1.5 text-xs text-text-muted transition-colors hover:bg-surface-2 hover:text-text disabled:opacity-50"
      >
        {pending ? <BrandSpinner className="size-3" /> : "Save"}
      </button>

      {/* Taken is shown beside the box because the number being typed is only
          meaningful next to it — "12" means nothing until you know 9 are gone. */}
      <span className="text-xs tabular-nums text-text-subtle">{taken} taken</span>

      {state.status === "error" && state.message && (
        <span role="alert" className="text-xs text-danger">
          {state.message}
        </span>
      )}
    </form>
  );
}
