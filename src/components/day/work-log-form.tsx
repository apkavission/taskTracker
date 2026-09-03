"use client";

import { useActionState, useEffect, useRef } from "react";
import { BrandSpinner } from "@/components/brand/brand-loader";
import { Button } from "@/components/ui/button";
import { Field, FIELD } from "@/components/ui/field";
import { addWorkLog } from "@/lib/actions/day";
import { idleState } from "@/lib/actions/state";
import { cn } from "@/lib/utils";
import { useBusyWhile } from "@/components/forms/use-busy-while";

/**
 * One line of the day.
 *
 * Several of these is the normal case — an hour on one project, three on
 * another. Forcing one line per day would make somebody choose which project to
 * name, and the honest answer is usually both.
 *
 * **Minutes, in a box, rather than a timer.** A timer sounds better and is worse:
 * it is wrong the moment somebody forgets to stop it, and then the number people
 * are asked to trust came from a machine that was not watching.
 *
 * Only projects this person is on are offered. Logging time against a project
 * nobody put you on is either a mistake or a sign the membership is wrong, and
 * both are better caught here than in a report next month.
 */
export function WorkLogForm({
  projects,
}: {
  projects: { id: string; name: string; slug: string }[];
}) {
  const [state, action, pending] = useActionState(addWorkLog, idleState);
  useBusyWhile(pending, "Adding work log");
  const form = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state.status === "success") form.current?.reset();
  }, [state]);

  if (projects.length === 0) {
    return (
      <p className="measure text-sm leading-relaxed text-text-muted">
        You are not on any project yet, so there is nothing to write time
        against. An admin puts people on projects — ask to be added and this
        fills in.
      </p>
    );
  }

  return (
    <form ref={form} action={action} className="space-y-4">
      <h3 className="text-sm font-medium">Add a line</h3>

      <div className="grid gap-4 sm:grid-cols-[1fr_auto]">
        <Field label="Which project" required error={state.fieldErrors?.project_id}>
          {(id, describedBy) => (
            <select
              id={id}
              name="project_id"
              required
              defaultValue={projects.length === 1 ? projects[0].id : ""}
              aria-describedby={describedBy}
              className={FIELD}
            >
              <option value="" disabled>
                Choose
              </option>
              {projects.map((project) => (
                <option key={project.id} value={project.id}>
                  {project.name}
                </option>
              ))}
            </select>
          )}
        </Field>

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
              className={cn(FIELD, "w-28")}
            />
          )}
        </Field>
      </div>

      <Field
        label="What you did"
        required
        hint="A sentence. Enough that somebody reading it in a month knows what happened."
        error={state.fieldErrors?.summary}
      >
        {(id, describedBy) => (
          <textarea
            id={id}
            name="summary"
            rows={2}
            required
            maxLength={2000}
            aria-describedby={describedBy}
            aria-invalid={state.fieldErrors?.summary ? true : undefined}
            className={cn(FIELD, "resize-y")}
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

      <Button type="submit" disabled={pending}>
        {pending ? (
          <>
            <BrandSpinner />
            Adding
          </>
        ) : (
          "Add to today"
        )}
      </Button>
    </form>
  );
}
