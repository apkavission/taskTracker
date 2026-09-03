"use client";

import { useActionState, useEffect, useRef } from "react";
import { BrandSpinner } from "@/components/brand/brand-loader";
import { Button } from "@/components/ui/button";
import { Field, FIELD } from "@/components/ui/field";
import { changePassword } from "@/lib/actions/account";
import { idleState } from "@/lib/actions/state";
import { cn } from "@/lib/utils";
import { useBusyWhile } from "@/components/forms/use-busy-while";

/**
 * A new password, typed twice.
 *
 * Twice because there is no way back from a typo here: the person is signed in
 * now and would only discover it the next time they are not, by which point they
 * cannot get in to fix it.
 *
 * `autoComplete="new-password"` on both, so a password manager offers to
 * generate and store one rather than filling in the old one.
 */
export function PasswordForm() {
  const [state, action, pending] = useActionState(changePassword, idleState);
  useBusyWhile(pending, "Working");
  const form = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state.status === "success") form.current?.reset();
  }, [state]);

  return (
    <form ref={form} action={action} className="mt-5 space-y-5">
      <Field label="New password" required error={state.fieldErrors?.password}>
        {(id, describedBy) => (
          <input
            id={id}
            name="password"
            type="password"
            required
            minLength={12}
            autoComplete="new-password"
            aria-describedby={describedBy}
            aria-invalid={state.fieldErrors?.password ? true : undefined}
            className={FIELD}
          />
        )}
      </Field>

      <Field label="Type it again" required error={state.fieldErrors?.confirm}>
        {(id, describedBy) => (
          <input
            id={id}
            name="confirm"
            type="password"
            required
            autoComplete="new-password"
            aria-describedby={describedBy}
            aria-invalid={state.fieldErrors?.confirm ? true : undefined}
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

      <Button type="submit" disabled={pending}>
        {pending ? (
          <>
            <BrandSpinner />
            Changing
          </>
        ) : (
          "Change password"
        )}
      </Button>
    </form>
  );
}
