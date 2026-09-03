"use client";

import { useActionState, useState } from "react";
import { BrandSpinner } from "@/components/brand/brand-loader";
import { Button } from "@/components/ui/button";
import { Field, FIELD } from "@/components/ui/field";
import { answerRequest, convertRequest } from "@/lib/actions/requests";
import { idleState, type ActionState } from "@/lib/actions/state";
import { cn } from "@/lib/utils";
import { useBusyWhile } from "@/components/forms/use-busy-while";

/**
 * The team answers one request: build it, or reply without building it.
 *
 * Two forms rather than one with a mode switch, because they do genuinely
 * different things — one creates a task, the other records a decision — and a
 * single form that branches on a hidden field is the kind that eventually
 * declines something it meant to accept.
 *
 * **Nothing is pre-selected.** A default answer here is an answer somebody gives
 * by pressing enter, and the client is the one who finds out.
 */
export function AnswerForm({
  requestId,
  projectId,
  title,
}: {
  requestId: string;
  projectId: string;
  title: string;
}) {
  const [mode, setMode] = useState<"none" | "build" | "reply">("none");

  if (mode === "none") {
    return (
      <div className="mt-5 flex flex-wrap gap-3">
        <Button onClick={() => setMode("build")}>Turn into a task</Button>
        <Button variant="secondary" onClick={() => setMode("reply")}>
          Answer without building it
        </Button>
      </div>
    );
  }

  return mode === "build" ? (
    <BuildForm
      requestId={requestId}
      projectId={projectId}
      title={title}
      onCancel={() => setMode("none")}
    />
  ) : (
    <ReplyForm requestId={requestId} onCancel={() => setMode("none")} />
  );
}

function BuildForm({
  requestId,
  projectId,
  title,
  onCancel,
}: {
  requestId: string;
  projectId: string;
  title: string;
  onCancel: () => void;
}) {
  const [state, action, pending] = useActionState(convertRequest, idleState);
  useBusyWhile(pending, "Working");

  return (
    <form action={action} className="mt-5 space-y-4 border-t border-border pt-5">
      <input type="hidden" name="request_id" value={requestId} />
      <input type="hidden" name="project_id" value={projectId} />

      <Field
        label="Task title"
        required
        hint="Their words by default. Change it to what the work actually is."
        error={state.fieldErrors?.title}
      >
        {(id, describedBy) => (
          <input
            id={id}
            name="title"
            required
            defaultValue={title}
            maxLength={160}
            aria-describedby={describedBy}
            className={FIELD}
          />
        )}
      </Field>

      <Message state={state} />

      <div className="flex flex-wrap gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? (
            <>
              <BrandSpinner />
              Adding
            </>
          ) : (
            "Put it on the board"
          )}
        </Button>
        <Button type="button" variant="quiet" onClick={onCancel} disabled={pending}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

function ReplyForm({ requestId, onCancel }: { requestId: string; onCancel: () => void }) {
  const [state, action, pending] = useActionState(answerRequest, idleState);
  useBusyWhile(pending, "Working");

  return (
    <form action={action} className="mt-5 space-y-4 border-t border-border pt-5">
      <input type="hidden" name="request_id" value={requestId} />

      <Field label="What are you telling them?" required>
        {(id) => (
          <select id={id} name="decision" required defaultValue="" className={FIELD}>
            <option value="" disabled>
              Choose
            </option>
            <option value="under_review">We are looking at it</option>
            <option value="accepted">Yes, but not scheduled yet</option>
            <option value="declined">No</option>
          </select>
        )}
      </Field>

      <Field
        label="Why"
        hint="Required for a no. A client told no with no reason simply asks again."
        error={state.fieldErrors?.review_note}
      >
        {(id, describedBy) => (
          <textarea
            id={id}
            name="review_note"
            rows={3}
            maxLength={2000}
            aria-describedby={describedBy}
            aria-invalid={state.fieldErrors?.review_note ? true : undefined}
            className={cn(FIELD, "resize-y")}
          />
        )}
      </Field>

      <label className="flex items-start gap-3 text-sm">
        <input
          type="checkbox"
          name="is_scope_change"
          className="mt-0.5 size-4 shrink-0 rounded-sm border-border-strong text-accent focus:ring-2 focus:ring-accent/20"
        />
        <span>
          <span className="font-medium">This changes what was agreed</span>
          <span className="mt-1 block text-xs text-text-subtle">
            Marks it as a scope change on their side, so the conversation about
            price happens now rather than at the end.
          </span>
        </span>
      </label>

      <Message state={state} />

      <div className="flex flex-wrap gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? (
            <>
              <BrandSpinner />
              Sending
            </>
          ) : (
            "Send the answer"
          )}
        </Button>
        <Button type="button" variant="quiet" onClick={onCancel} disabled={pending}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

function Message({ state }: { state: ActionState }) {
  if (state.status === "idle" || !state.message || state.fieldErrors) return null;

  return (
    <p
      role={state.status === "error" ? "alert" : "status"}
      className={cn("text-sm", state.status === "error" ? "text-danger" : "text-success")}
    >
      {state.message}
    </p>
  );
}
