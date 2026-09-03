"use client";

import { useActionState, useEffect, useRef } from "react";
import { BrandSpinner } from "@/components/brand/brand-loader";
import { Button } from "@/components/ui/button";
import { Field, FIELD } from "@/components/ui/field";
import { addHoliday } from "@/lib/actions/leave";
import { idleState } from "@/lib/actions/state";
import { cn } from "@/lib/utils";
import { useBusyWhile } from "@/components/forms/use-busy-while";

/**
 * Putting a day on the company calendar.
 *
 * **The optional tick is not a detail.** A day the office is shut is skipped when
 * leave is counted; an optional day is not, because taking it spends a day like
 * any other. Getting that backwards either gives everybody a free day or charges
 * them for one nobody worked, so the checkbox says what it means in full rather
 * than being labelled "Optional" and left to be guessed at.
 */
export function HolidayForm() {
  const [state, action, pending] = useActionState(addHoliday, idleState);
  useBusyWhile(pending, "Adding holiday");
  const form = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state.status === "success") form.current?.reset();
  }, [state]);

  return (
    <form ref={form} action={action} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-[auto_1fr]">
        <Field label="Date" required error={state.fieldErrors?.on_date}>
          {(id, describedBy) => (
            <input
              id={id}
              name="on_date"
              type="date"
              required
              aria-describedby={describedBy}
              className={FIELD}
            />
          )}
        </Field>

        <Field label="What it is" required error={state.fieldErrors?.name}>
          {(id, describedBy) => (
            <input
              id={id}
              name="name"
              type="text"
              required
              maxLength={120}
              placeholder="Diwali"
              aria-describedby={describedBy}
              className={FIELD}
            />
          )}
        </Field>
      </div>

      <Field label="Note" hint="Anything people should know — half day, office closed, and so on.">
        {(id, describedBy) => (
          <input
            id={id}
            name="note"
            type="text"
            maxLength={500}
            aria-describedby={describedBy}
            className={FIELD}
          />
        )}
      </Field>

      <label className="flex items-start gap-3 text-sm">
        <input
          type="checkbox"
          name="is_optional"
          className="mt-0.5 size-4 rounded border-border-strong text-accent focus:ring-2 focus:ring-accent/20"
        />
        <span>
          <span className="font-medium">People may choose to take this one</span>
          <span className="block text-text-subtle">
            An optional day counts against leave if it is taken. Leave this unticked
            for a day the office is shut — those are not counted against anybody.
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

      <Button type="submit" disabled={pending}>
        {pending ? (
          <>
            <BrandSpinner />
            Adding
          </>
        ) : (
          "Add to the calendar"
        )}
      </Button>
    </form>
  );
}
