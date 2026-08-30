"use client";

import { useActionState, useState } from "react";
import { CheckCircle2, Undo2 } from "lucide-react";
import { BrandSpinner } from "@/components/brand/brand-loader";
import { Button } from "@/components/ui/button";
import { FIELD } from "@/components/ui/field";
import { markPartDone, reopenPart } from "@/lib/actions/conversation";
import { idleState } from "@/lib/actions/state";
import { cn } from "@/lib/utils";

/**
 * Your part of the documented work, on this project.
 *
 * **One person, one decision.** Four developers on a project means four of
 * these. One person's "finished" is one person's opinion about their own work,
 * and a project marked delivered on it would be a client invited to inspect
 * something that does not exist yet.
 *
 * **What pressing it does is said before it is pressed**, because it is not
 * small: when the last person marks their part done, the project counts as
 * delivered and the client's agreed change rounds open. Somebody should not
 * discover that afterwards.
 *
 * Taking it back is possible and is not hidden. Work is found to be unfinished
 * all the time, and the alternative is somebody leaving a project marked
 * delivered because there was no way to say otherwise.
 */
export function MyPart({
  projectId,
  completedAt,
  note,
  othersLeft,
}: {
  projectId: string;
  completedAt: string | null;
  note: string | null;
  /** How many colleagues have not marked their part done yet. */
  othersLeft: number;
}) {
  const [doneState, done, saving] = useActionState(markPartDone, idleState);
  const [openState, reopen, reopening] = useActionState(reopenPart, idleState);
  const [confirming, setConfirming] = useState(false);

  const state = completedAt ? openState : doneState;

  if (completedAt) {
    return (
      <div className="rounded-2xl border border-success/40 bg-success-soft p-5">
        <p className="flex items-start gap-2 text-sm">
          <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />
          <span>
            <span className="font-medium">Your part is marked done.</span>{" "}
            {othersLeft > 0
              ? `${othersLeft} other ${othersLeft === 1 ? "person has" : "people have"} still to mark theirs.`
              : "Everybody has, so this project counts as delivered."}
          </span>
        </p>

        {note && <p className="measure mt-2 text-sm text-text-muted">{note}</p>}

        <form action={reopen} className="mt-3">
          <input type="hidden" name="project_id" value={projectId} />
          <Button type="submit" variant="quiet" disabled={reopening} className="py-2 text-sm">
            {reopening ? <BrandSpinner className="size-3" /> : <Undo2 className="size-4" aria-hidden />}
            {reopening ? "Reopening" : "Actually, there is more to do"}
          </Button>
        </form>

        {state.status !== "idle" && state.message ? (
          <p
            role={state.status === "error" ? "alert" : "status"}
            className={cn(
              "mt-2 text-sm",
              state.status === "error" ? "text-danger" : "text-success",
            )}
          >
            {state.message}
          </p>
        ) : null}
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-border bg-surface p-5">
      <h2 className="text-sm font-semibold">Your part of this project</h2>

      {confirming ? (
        <form action={done} className="mt-3 space-y-3">
          <input type="hidden" name="project_id" value={projectId} />

          <p className="measure text-sm text-text-muted">
            Marking your part done says the work you were given is finished.
            {othersLeft > 0
              ? ` ${othersLeft} other ${othersLeft === 1 ? "person" : "people"} still to mark theirs — the project is delivered once everybody has.`
              : " You are the last one, so this project becomes delivered and the client's agreed changes open."}
          </p>

          <label className="sr-only" htmlFor={`note-${projectId}`}>
            Anything worth saying
          </label>
          <textarea
            id={`note-${projectId}`}
            name="note"
            rows={2}
            maxLength={1000}
            placeholder="Anything worth saying — what is done, what was left out and why."
            className={cn(FIELD, "resize-y")}
          />

          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={saving}>
              {saving ? <BrandSpinner /> : <CheckCircle2 className="size-4" aria-hidden />}
              {saving ? "Saving" : "Yes, my part is done"}
            </Button>
            <Button type="button" variant="quiet" onClick={() => setConfirming(false)}>
              Not yet
            </Button>
          </div>
        </form>
      ) : (
        <>
          <p className="measure mt-1 text-sm text-text-muted">
            Say so when the work you were given is finished. The project counts as
            delivered once everybody on it has.
          </p>

          <Button
            type="button"
            variant="secondary"
            className="mt-3"
            onClick={() => setConfirming(true)}
          >
            <CheckCircle2 className="size-4" aria-hidden />
            Mark my part done
          </Button>
        </>
      )}

      {state.status !== "idle" && state.message ? (
        <p
          role={state.status === "error" ? "alert" : "status"}
          className={cn(
            "mt-2 text-sm",
            state.status === "error" ? "text-danger" : "text-success",
          )}
        >
          {state.message}
        </p>
      ) : null}
    </div>
  );
}
