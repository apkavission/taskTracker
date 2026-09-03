"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { Clock3, X } from "lucide-react";
import { BrandSpinner } from "@/components/brand/brand-loader";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { Field, FIELD } from "@/components/ui/field";
import { logTime, removeTimeEntry } from "@/lib/actions/time";
import { idleState } from "@/lib/actions/state";
import { asHours } from "@/lib/hours";
import { cn, formatDate } from "@/lib/utils";
import { useBusyWhile } from "@/components/forms/use-busy-while";

export interface TimeEntry {
  id: string;
  minutes: number;
  note: string | null;
  logged_on: string;
  person: string;
  mine: boolean;
}

/**
 * How long this task has taken.
 *
 * **Minutes in a box, not a timer.** A timer sounds better and is worse: it is
 * wrong the moment somebody forgets to stop it, and then the number everybody is
 * asked to trust came from a machine that was not watching. A person typing "90"
 * at the end of a piece of work is guessing, and knows they are guessing, which
 * makes it the more honest number.
 *
 * **The date can be moved back**, because the common case is remembering on
 * Thursday what Tuesday went on. Refusing that produces a system where Tuesday
 * is recorded as Thursday, which is worse than a slightly late entry.
 *
 * Only your own entries can be removed — an admin's included. Somebody else's
 * record of their own work is theirs to correct.
 */
export function TimeLog({
  taskId,
  entries,
  today,
}: {
  taskId: string;
  entries: TimeEntry[];
  /** Today in the company's timezone, decided on the server. */
  today: string;
}) {
  const [state, action, pending] = useActionState(logTime, idleState);
  useBusyWhile(pending, "Working");
  const form = useRef<HTMLFormElement>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (state.status === "success") form.current?.reset();
  }, [state]);

  const total = entries.reduce((sum, entry) => sum + entry.minutes, 0);

  return (
    <section className="mt-6 rounded-2xl border border-border bg-surface p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          <Clock3 className="size-4" aria-hidden />
          Time on this task
          {total > 0 && (
            <span className="font-normal text-text-muted">— {asHours(total)}</span>
          )}
        </h2>

        {!open && (
          <Button
            type="button"
            variant="secondary"
            className="py-2 text-sm"
            onClick={() => setOpen(true)}
          >
            Record time
          </Button>
        )}
      </div>

      {entries.length > 0 && (
        <ul className="mt-4 divide-y divide-border">
          {entries.map((entry) => (
            <li key={entry.id} className="flex flex-wrap items-start gap-3 py-2.5">
              <span className="w-16 shrink-0 font-mono text-sm tabular-nums text-text-muted">
                {asHours(entry.minutes)}
              </span>

              <div className="min-w-0 flex-1">
                {entry.note && <p className="text-sm">{entry.note}</p>}
                <p className="text-xs text-text-subtle">
                  {entry.person} · {formatDate(entry.logged_on)}
                </p>
              </div>

              {entry.mine && <RemoveEntry entryId={entry.id} />}
            </li>
          ))}
        </ul>
      )}

      {open && (
        <form ref={form} action={action} className="mt-5 space-y-4 border-t border-border pt-5">
          <input type="hidden" name="task_id" value={taskId} />

          <div className="grid gap-4 sm:grid-cols-[7rem_1fr]">
            <Field label="Minutes" required error={state.fieldErrors?.minutes}>
              {(id, describedBy) => (
                <input
                  id={id}
                  name="minutes"
                  type="number"
                  min={5}
                  max={1440}
                  step={5}
                  required
                  inputMode="numeric"
                  aria-describedby={describedBy}
                  className={cn(FIELD, "w-24")}
                />
              )}
            </Field>

            <Field
              label="Day"
              hint="Today unless you are catching up on one you forgot."
            >
              {(id, describedBy) => (
                <input
                  id={id}
                  name="logged_on"
                  type="date"
                  max={today}
                  defaultValue={today}
                  aria-describedby={describedBy}
                  className={cn(FIELD, "w-44")}
                />
              )}
            </Field>
          </div>

          <Field label="What it went on" hint="Optional. Useful when the number looks surprising later.">
            {(id, describedBy) => (
              <input
                id={id}
                name="note"
                maxLength={500}
                aria-describedby={describedBy}
                className={FIELD}
              />
            )}
          </Field>

          {state.status !== "idle" && state.message && !state.fieldErrors ? (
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

          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={pending}>
              {pending ? <BrandSpinner /> : null}
              {pending ? "Recording" : "Record it"}
            </Button>
            <Button type="button" variant="quiet" onClick={() => setOpen(false)}>
              Done
            </Button>
          </div>
        </form>
      )}

      {entries.length === 0 && !open && (
        <p className="mt-2 text-sm text-text-muted">
          Nothing recorded against this task yet.
        </p>
      )}
    </section>
  );
}

function RemoveEntry({ entryId }: { entryId: string }) {
  const [state, action, pending] = useActionState(removeTimeEntry, idleState);
  useBusyWhile(pending, "Removing time entry");
  const form = useRef<HTMLFormElement>(null);
  const confirm = useConfirm();

  return (
    <form action={action} ref={form}>
      <input type="hidden" name="entry_id" value={entryId} />
      {/*
        Asked before it happens.

        Recorded time is what somebody is paid against and what a project is
        measured by. Losing an entry to a mis-click means retyping a number
        that was already a careful guess — and the second guess is worse than
        the first, because the work is further away.
      */}
      <button
        type="button"
        onClick={async () => {
          const yes = await confirm({
            title: "Remove this entry?",
            body: "The time comes off this task and cannot be brought back. You would have to type it again.",
            confirmLabel: "Remove it",
            tone: "danger",
          });
          if (yes) form.current?.requestSubmit();
        }}
        disabled={pending}
        aria-label="Remove this entry"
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
