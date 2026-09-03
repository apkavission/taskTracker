"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { BrandSpinner } from "@/components/brand/brand-loader";
import { Button } from "@/components/ui/button";
import { Field, FIELD } from "@/components/ui/field";
import { submitRequest } from "@/lib/actions/requests";
import { idleState } from "@/lib/actions/state";
import { cn } from "@/lib/utils";
import { useBusyWhile } from "@/components/forms/use-busy-while";

/**
 * A client asks for something.
 *
 * Two fields, because a form asking for six is a form people put off filling in
 * — and a request that never gets sent is worse for us than a vague one we have
 * to ask about.
 *
 * **It clears itself on success.** Leaving the words in the box after a
 * successful send is how the same request gets sent twice: the person cannot
 * tell whether the first one went.
 */
export function AskForm({ projectId }: { projectId: string }) {
  const [state, action, pending] = useActionState(submitRequest, idleState);
  useBusyWhile(pending, "Sending request");
  const [seen, setSeen] = useState(state);
  const form = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state.status === "success") form.current?.reset();
  }, [state]);

  // Kept so the success line clears the moment something new is typed.
  if (seen !== state) setSeen(state);

  return (
    <form ref={form} action={action} className="mt-4 space-y-5">
      <input type="hidden" name="project_id" value={projectId} />

      <Field
        label="What do you need?"
        required
        hint="A short title. The detail goes below."
        error={state.fieldErrors?.title}
      >
        {(id, describedBy) => (
          <input
            id={id}
            name="title"
            required
            maxLength={160}
            aria-describedby={describedBy}
            aria-invalid={state.fieldErrors?.title ? true : undefined}
            className={FIELD}
          />
        )}
      </Field>

      <Field
        label="Anything else we should know"
        hint="Optional. What it is for matters more than how you think it should be built."
        error={state.fieldErrors?.description}
      >
        {(id, describedBy) => (
          <textarea
            id={id}
            name="description"
            rows={4}
            maxLength={4000}
            aria-describedby={describedBy}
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
            Sending
          </>
        ) : (
          "Send request"
        )}
      </Button>
    </form>
  );
}
