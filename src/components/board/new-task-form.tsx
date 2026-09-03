"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { Plus } from "lucide-react";
import { BrandSpinner } from "@/components/brand/brand-loader";
import { Button } from "@/components/ui/button";
import { Field, FIELD } from "@/components/ui/field";
import { createTask } from "@/lib/actions/board";
import { idleState } from "@/lib/actions/state";
import { cn } from "@/lib/utils";
import { useBusyWhile } from "@/components/forms/use-busy-while";

/**
 * Add a task, without leaving the board.
 *
 * Collapsed until it is wanted, because the board is the thing people came for
 * and a form sitting open above it pushes the first column below the fold on a
 * phone.
 *
 * **"The client can see this" is ticked by default**, and that default is the
 * argument. A tracker where work is hidden unless somebody remembers to reveal
 * it shows the client a percentage measured against a fraction of the job — and
 * nobody notices, because every individual decision looked reasonable at the
 * time. Hiding is the deliberate act.
 */
export function NewTaskForm({ projectId }: { projectId: string }) {
  const [state, action, pending] = useActionState(createTask, idleState);
  useBusyWhile(pending, "Creating task");
  const [open, setOpen] = useState(false);
  const form = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state.status === "success") form.current?.reset();
  }, [state]);

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-2 rounded-lg border border-dashed border-border px-3.5 py-2 text-sm text-text-muted transition-colors hover:border-border-strong hover:text-text"
      >
        <Plus className="size-4" aria-hidden />
        Add a task
      </button>
    );
  }

  return (
    <form ref={form} action={action} className="space-y-4">
      <input type="hidden" name="project_id" value={projectId} />

      <div className="grid gap-4 sm:grid-cols-[1fr_auto]">
        <Field label="What needs doing?" required error={state.fieldErrors?.title}>
          {(id, describedBy) => (
            <input
              id={id}
              name="title"
              required
              autoFocus
              maxLength={160}
              aria-describedby={describedBy}
              aria-invalid={state.fieldErrors?.title ? true : undefined}
              className={FIELD}
            />
          )}
        </Field>

        <Field label="Starts in">
          {(id) => (
            <select id={id} name="status" defaultValue="todo" className={FIELD}>
              <option value="backlog">Backlog</option>
              <option value="todo">To do</option>
              <option value="in_progress">In progress</option>
            </select>
          )}
        </Field>
      </div>

      <label className="flex items-start gap-3 text-sm">
        <input
          type="checkbox"
          name="is_client_visible"
          defaultChecked
          className="mt-0.5 size-4 shrink-0 rounded-sm border-border-strong text-accent focus:ring-2 focus:ring-accent/20"
        />
        <span>
          <span className="font-medium">The client can see this</span>
          <span className="mt-1 block text-xs text-text-subtle">
            Leave it ticked unless this is an internal chore. Only ticked tasks
            count towards the percentage the client is shown.
          </span>
        </span>
      </label>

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

      <div className="flex flex-wrap gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? (
            <>
              <BrandSpinner />
              Adding
            </>
          ) : (
            "Add task"
          )}
        </Button>
        <Button type="button" variant="quiet" onClick={() => setOpen(false)} disabled={pending}>
          Close
        </Button>
      </div>
    </form>
  );
}
