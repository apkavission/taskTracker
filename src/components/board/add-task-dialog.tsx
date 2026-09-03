"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { Plus } from "lucide-react";
import { BrandSpinner } from "@/components/brand/brand-loader";
import { Button } from "@/components/ui/button";
import { FIELD } from "@/components/ui/field";
import { createTask } from "@/lib/actions/board";
import { idleState } from "@/lib/actions/state";
import type { TeamMember } from "@/components/board/move-dialog";
import { cn } from "@/lib/utils";
import { useBusyWhile } from "@/components/forms/use-busy-while";

/**
 * Adding a task, and saying who is doing it.
 *
 * ---------------------------------------------------------------------------
 * **A modal, opened from a button at the top right.** It was a form that
 * unfolded in place under the board, which pushed the first column below the
 * fold on a phone and put a five-field form between somebody and the work they
 * came to look at.
 *
 * **It asks who, and it allows more than one.** The owner's rule: a task can be
 * one person's, or handed to somebody, or shared. Ticking nobody means it is
 * yours — the commonest case, and the default, because making somebody find
 * their own name in a list of eight to say "I am doing this" is a question with
 * an obvious answer.
 *
 * **Priority is the admin's decision and it is required.** Not because every
 * task is urgent, but because the answer decides whether anybody is told: only
 * High and Urgent are shown on a card. Low and Normal are drawn as nothing at
 * all, so a board is not a wall of labels saying "normal".
 */
export function AddTaskDialog({
  projectId,
  team,
  /** Whether this person may set a priority. See the note above. */
  canPrioritise,
  me,
}: {
  projectId: string;
  team: TeamMember[];
  canPrioritise: boolean;
  /** The signed-in person's staff id, so "just me" needs no lookup. */
  me: string | null;
}) {
  const [state, action, pending] = useActionState(createTask, idleState);
  useBusyWhile(pending, "Creating task");
  const [open, setOpen] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if (open) dialog.current?.showModal();
    else dialog.current?.close();
  }, [open]);

  /*
    Closed on success, adjusted during render rather than in an effect.

    An effect that calls setState runs *after* the browser has painted, so the
    dialog stays up for a frame with the task already added and then vanishes —
    and the compiler rules refuse it for exactly that reason. Comparing the
    incoming state to the one already acted on is the pattern React documents
    for "react to a value changing", and the board next door uses the same one.
  */
  const [closedFor, setClosedFor] = useState<typeof state | null>(null);

  if (state.status === "success" && closedFor !== state) {
    setClosedFor(state);
    setOpen(false);
  }

  return (
    <>
      <Button type="button" onClick={() => setOpen(true)}>
        <Plus className="size-4" aria-hidden />
        Add a task
      </Button>

      <dialog
        ref={dialog}
        onCancel={(event) => {
          event.preventDefault();
          setOpen(false);
        }}
        className={cn(
          "m-auto w-[min(34rem,calc(100vw-2rem))] rounded-2xl border border-border bg-surface p-0 text-text",
          "backdrop:bg-overlay",
        )}
      >
        {/* Remounted each time it opens, so a cancelled draft is not still
            sitting there the next time somebody adds a task. */}
        {open && (
          <form action={action} className="space-y-4 p-6">
            <h2 className="text-base font-semibold">Add a task</h2>

            <input type="hidden" name="project_id" value={projectId} />

            <div>
              <label htmlFor="task-title" className="block text-sm font-medium">
                What needs doing?
              </label>
              <input
                id="task-title"
                name="title"
                required
                autoFocus
                maxLength={160}
                aria-invalid={state.fieldErrors?.title ? true : undefined}
                className={cn(FIELD, "mt-1.5")}
              />
              {state.fieldErrors?.title && (
                <p className="mt-1 text-sm text-danger">{state.fieldErrors.title}</p>
              )}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="task-status" className="block text-sm font-medium">
                  Starts in
                </label>
                <select
                  id="task-status"
                  name="status"
                  defaultValue="todo"
                  className={cn(FIELD, "mt-1.5")}
                >
                  <option value="backlog">Backlog</option>
                  <option value="todo">To do</option>
                  <option value="in_progress">In progress</option>
                </select>
              </div>

              {/*
                Only for somebody who may set one.

                It is not an admin-only field by role — it is granted, so a
                manager or a lead can be given it without being made an admin.
                Drawn as nothing when they do not have it, rather than as a
                disabled box that invites the question.
              */}
              {canPrioritise && (
                <div>
                  <label htmlFor="task-priority" className="block text-sm font-medium">
                    Priority
                  </label>
                  <select
                    id="task-priority"
                    name="priority"
                    defaultValue="normal"
                    required
                    className={cn(FIELD, "mt-1.5")}
                  >
                    <option value="low">Low</option>
                    <option value="normal">Normal</option>
                    <option value="high">High</option>
                    <option value="urgent">Urgent</option>
                  </select>
                  <p className="mt-1 text-xs text-text-subtle">
                    Only High and Urgent are shown on the card. The other two are
                    for you.
                  </p>
                </div>
              )}
            </div>

            <fieldset>
              <legend className="text-sm font-medium">Who is doing it?</legend>
              <p className="mt-0.5 text-xs text-text-subtle">
                Leave everything unticked and it is yours. Tick more than one and
                they share it.
              </p>

              {team.length === 0 ? (
                <p className="mt-2 text-sm text-text-muted">
                  Nobody else is on this project yet.
                </p>
              ) : (
                <ul className="mt-2 max-h-48 space-y-1 overflow-y-auto rounded-lg border border-border p-2">
                  {team.map((person) => (
                    <li key={person.id}>
                      <label className="flex items-center gap-2.5 rounded-md px-2 py-1.5 text-sm hover:bg-surface-2">
                        <input
                          type="checkbox"
                          name="assignees"
                          value={person.id}
                          defaultChecked={person.id === me}
                          className="size-4 rounded border-border"
                        />
                        <span className="min-w-0">
                          {person.full_name}
                          {/* Name and title together — the owner's rule. A name
                              alone is ambiguous on a team of eight. */}
                          {person.designation && (
                            <span className="ml-1.5 text-xs text-text-subtle">
                              {person.designation}
                            </span>
                          )}
                        </span>
                      </label>
                    </li>
                  ))}
                </ul>
              )}
            </fieldset>

            <label className="flex items-start gap-2.5 text-sm">
              {/*
                Unticked by default — the owner's decision, 2026-09-02.

                The opposite was argued here before: a tracker where work is
                hidden unless somebody remembers to reveal it shows the client a
                percentage measured against a fraction of the job. That risk is
                real and has not gone away.

                It is outweighed by the one it replaces. Most work added from
                this board is internal, and a default that publishes it means
                deciding *not* to show the client something on every single
                task — and the cost of forgetting once is a client reading a
                card that was never meant for them.
              */}
              <input
                type="checkbox"
                name="is_client_visible"
                className="mt-0.5 size-4 rounded border-border"
              />
              <span>
                <span className="font-medium">The client can see this</span>
                <span className="mt-0.5 block text-text-muted">
                  Off by default. Tick it for work the client should follow —
                  hidden tasks still count towards progress either way.
                </span>
              </span>
            </label>

            {state.status === "error" && state.message && !state.fieldErrors && (
              <p role="alert" className="text-sm text-danger">
                {state.message}
              </p>
            )}

            <div className="flex justify-end gap-2">
              <Button type="button" variant="secondary" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={pending}>
                {pending ? (
                  <>
                    <BrandSpinner />
                    Adding
                  </>
                ) : (
                  "Add it"
                )}
              </Button>
            </div>
          </form>
        )}
      </dialog>
    </>
  );
}
