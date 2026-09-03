"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { Lock } from "lucide-react";
import { BrandSpinner } from "@/components/brand/brand-loader";
import { Button } from "@/components/ui/button";
import { FIELD } from "@/components/ui/field";
import { addComment } from "@/lib/actions/board";
import { idleState } from "@/lib/actions/state";
import { cn } from "@/lib/utils";
import { useBusyWhile } from "@/components/forms/use-busy-while";

/**
 * Say something on a task.
 *
 * The one write a client is allowed, and the place where getting it wrong would
 * matter most.
 *
 * **The internal switch is not rendered for a client at all.** Not disabled —
 * absent. A greyed-out control that says "internal" tells a client the feature
 * exists and that things are being said about their project they cannot see,
 * which is true and is not this form's job to announce.
 *
 * When it is on, the box changes colour and says so above the text. Somebody
 * typing a frank note about a client and posting it publicly is the mistake this
 * whole feature exists to prevent, and a checkbox alone three inches away is not
 * enough warning at the moment of typing.
 */
export function CommentForm({
  taskId,
  canWriteInternal,
}: {
  taskId: string;
  canWriteInternal: boolean;
}) {
  const [state, action, pending] = useActionState(addComment, idleState);
  useBusyWhile(pending, "Adding comment");
  const [internal, setInternal] = useState(false);
  const [seen, setSeen] = useState(state);
  const form = useRef<HTMLFormElement>(null);

  /*
    Clear the internal switch once a note has posted.

    Adjusted during render rather than in an effect: setState in an effect runs
    after paint, so the switch would stay lit for a frame after the note went —
    and the next thing typed would look like it was about to be internal when it
    was not. The compiler rules refuse it for that reason.
  */
  if (seen !== state) {
    setSeen(state);
    if (state.status === "success") setInternal(false);
  }

  // Emptying the box is a DOM effect, not state, and belongs after paint.
  useEffect(() => {
    if (state.status === "success") form.current?.reset();
  }, [state]);

  return (
    <form ref={form} action={action} className="space-y-4">
      <input type="hidden" name="task_id" value={taskId} />

      {internal && (
        <p className="flex items-center gap-2 text-xs font-medium text-warning">
          <Lock className="size-3.5" aria-hidden />
          This note is internal. The client will not see it.
        </p>
      )}

      <label className="sr-only" htmlFor={`comment-${taskId}`}>
        Your message
      </label>
      <textarea
        id={`comment-${taskId}`}
        name="body"
        rows={3}
        required
        maxLength={4000}
        placeholder={internal ? "A note for the team" : "Write something"}
        aria-invalid={state.fieldErrors?.body ? true : undefined}
        className={cn(
          FIELD,
          "resize-y",
          internal && "border-warning/50 bg-warning-soft focus:border-warning",
        )}
      />

      {state.fieldErrors?.body && (
        <p className="text-sm text-danger">{state.fieldErrors.body}</p>
      )}

      {canWriteInternal && (
        <label className="flex items-center gap-3 text-sm">
          <input
            type="checkbox"
            name="is_internal"
            checked={internal}
            onChange={(event) => setInternal(event.target.checked)}
            className="size-4 shrink-0 rounded-sm border-border-strong text-accent focus:ring-2 focus:ring-accent/20"
          />
          Internal note — the client never sees this
        </label>
      )}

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
            Posting
          </>
        ) : internal ? (
          "Post internal note"
        ) : (
          "Post"
        )}
      </Button>
    </form>
  );
}
