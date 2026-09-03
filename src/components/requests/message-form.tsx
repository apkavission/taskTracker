"use client";

import { useActionState, useEffect, useRef } from "react";
import { Send } from "lucide-react";
import { BrandSpinner } from "@/components/brand/brand-loader";
import { Button } from "@/components/ui/button";
import { FIELD } from "@/components/ui/field";
import { sendMessage } from "@/lib/actions/conversation";
import { idleState } from "@/lib/actions/state";
import { cn } from "@/lib/utils";
import { useBusyWhile } from "@/components/forms/use-busy-while";

/**
 * Saying something on a request.
 *
 * **Staff get one extra tick: keep it internal.** That is the same idea as an
 * internal comment on a task — somewhere to say "this is a fortnight's work, not
 * an afternoon's" without saying it to the client. A client never sees the tick
 * and could not use it if they did: the database refuses an internal message
 * from a client outright.
 *
 * The tick is off by default and it is labelled with who will read it rather
 * than with the word "internal", because that is the question somebody is
 * actually asking as they type.
 */
export function MessageForm({
  requestId,
  canBeInternal,
  placeholder,
}: {
  requestId: string;
  canBeInternal: boolean;
  placeholder?: string;
}) {
  const [state, action, pending] = useActionState(sendMessage, idleState);
  useBusyWhile(pending, "Sending message");
  const form = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state.status === "success") form.current?.reset();
  }, [state]);

  return (
    <form ref={form} action={action} className="space-y-3">
      <input type="hidden" name="request_id" value={requestId} />

      <label className="sr-only" htmlFor={`say-${requestId}`}>
        Your message
      </label>
      <textarea
        id={`say-${requestId}`}
        name="body"
        rows={3}
        required
        maxLength={4000}
        placeholder={placeholder ?? "Write a message…"}
        aria-invalid={state.fieldErrors?.body ? true : undefined}
        className={cn(FIELD, "resize-y")}
      />

      {state.fieldErrors?.body && (
        <p role="alert" className="text-sm text-danger">
          {state.fieldErrors.body}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        {canBeInternal ? (
          <label className="flex items-center gap-2 text-sm text-text-muted">
            <input
              type="checkbox"
              name="internal"
              className="size-4 rounded border-border-strong text-accent focus:ring-2 focus:ring-accent/20"
            />
            Only the team sees this
          </label>
        ) : (
          <span />
        )}

        <Button type="submit" disabled={pending}>
          {pending ? <BrandSpinner /> : <Send className="size-4" aria-hidden />}
          {pending ? "Sending" : "Send"}
        </Button>
      </div>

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
    </form>
  );
}
