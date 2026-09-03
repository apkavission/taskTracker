"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { BrandSpinner } from "@/components/brand/brand-loader";
import { Button } from "@/components/ui/button";
import { Field, FIELD } from "@/components/ui/field";
import { requestLeave } from "@/lib/actions/leave";
import { idleState } from "@/lib/actions/state";
import { asDays, DAY_PARTS, workingDays, type LeaveType } from "@/lib/leave";
import { cn } from "@/lib/utils";
import type { DayPart } from "@/types/database";
import { useBusyWhile } from "@/components/forms/use-busy-while";

/**
 * Asking for time off.
 *
 * **The cost is shown while the dates are being picked**, not after submitting.
 * A fortnight is ten days rather than fourteen, and somebody who does not know
 * that will either over-ask and be surprised, or under-ask and lose days. Saying
 * the number as they type is the whole reason the counting rule exists in
 * TypeScript as well as in SQL.
 *
 * The count here is only ever an estimate on screen. What is granted is counted
 * again by the database, against the same rule — and if the two ever disagree,
 * the database is the one that is right.
 */
export function LeaveForm({
  types,
  closed,
  balances,
}: {
  /** The kinds on offer, from the company website's master list. */
  types: LeaveType[];
  /** Dates the office is shut. Not counted against anybody's leave. */
  closed: string[];
  /** What is left of each kind, for the line under the picker. */
  balances: { kind: string; label: string; left: number; counted: boolean }[];
}) {
  const [state, action, pending] = useActionState(requestLeave, idleState);
  useBusyWhile(pending, "Working");
  const form = useRef<HTMLFormElement>(null);

  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [part, setPart] = useState<DayPart>("full");
  const [kind, setKind] = useState(types[0]?.key ?? "");

  /*
    Clearing the form after it saves, without an effect.

    The dates are controlled — the day count is computed from them as they are
    typed — so `form.reset()` alone would leave the DOM empty and this state
    full. Adjusting state *during render*, when the action state we are looking
    at is new, is the sanctioned way to do this: React re-renders immediately
    with the new values and the intermediate one is never painted. An effect
    doing the same thing renders the stale form first, then blanks it.
  */
  const [handled, setHandled] = useState(state);

  if (handled !== state) {
    setHandled(state);
    if (state.status === "success") {
      setFrom("");
      setTo("");
      setPart("full");
    }
  }

  /* The textarea is uncontrolled, so it is cleared through the DOM. That is a
     side effect on something outside React, which is what an effect is for. */
  useEffect(() => {
    if (state.status === "success") form.current?.reset();
  }, [state]);

  /* Derived while rendering rather than stored in an effect: this is arithmetic
     over what is already on screen, and a second copy of it could be stale. */
  const days = from && to ? workingDays(from, to, part, closed) : 0;
  const balance = balances.find((entry) => entry.kind === kind);
  const selectedKind = types.find((entry) => entry.key === kind);

  if (types.length === 0) {
    return (
      <p className="measure text-sm leading-relaxed text-text-muted">
        No kinds of leave have been set up yet. They are added in the company
        website admin — this form fills in the moment one exists, and until then
        there is nothing here that could be submitted.
      </p>
    );
  }

  return (
    <form ref={form} action={action} className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="First day" required error={state.fieldErrors?.from_date}>
          {(id, describedBy) => (
            <input
              id={id}
              name="from_date"
              type="date"
              required
              value={from}
              onChange={(event) => {
                setFrom(event.target.value);
                /* A first day after the last one is always a typo in the first.
                   Moving the last day with it is what somebody meant. */
                if (to && event.target.value > to) setTo(event.target.value);
              }}
              aria-describedby={describedBy}
              className={FIELD}
            />
          )}
        </Field>

        <Field label="Last day" required error={state.fieldErrors?.to_date}>
          {(id, describedBy) => (
            <input
              id={id}
              name="to_date"
              type="date"
              required
              value={to}
              min={from || undefined}
              onChange={(event) => setTo(event.target.value)}
              aria-describedby={describedBy}
              className={FIELD}
            />
          )}
        </Field>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Kind" required hint={selectedKind?.description ?? undefined}>
          {(id, describedBy) => (
            <select
              id={id}
              name="kind"
              value={kind}
              onChange={(event) => setKind(event.target.value)}
              aria-describedby={describedBy}
              className={FIELD}
            >
              {types.map((entry) => (
                <option key={entry.key} value={entry.key}>
                  {entry.label}
                </option>
              ))}
            </select>
          )}
        </Field>

        <Field label="How much of the day" error={state.fieldErrors?.day_part}>
          {(id, describedBy) => (
            <select
              id={id}
              name="day_part"
              value={part}
              onChange={(event) => {
                const next = event.target.value as DayPart;
                setPart(next);
                /* Half a day is one day, and the database says so. Snapping the
                   last day now beats a refusal after submitting. */
                if (next !== "full" && from) setTo(from);
              }}
              aria-describedby={describedBy}
              className={FIELD}
            >
              {DAY_PARTS.map((entry) => (
                <option key={entry.key} value={entry.key}>
                  {entry.label}
                </option>
              ))}
            </select>
          )}
        </Field>
      </div>

      <Field
        label="Reason"
        hint="Optional, and useful. Whoever answers this is usually deciding around a week they cannot see."
      >
        {(id, describedBy) => (
          <textarea
            id={id}
            name="reason"
            rows={2}
            maxLength={1000}
            aria-describedby={describedBy}
            className={cn(FIELD, "resize-y")}
          />
        )}
      </Field>

      {/*
        The count, and what it leaves. Shown as a fact rather than a warning:
        going over is allowed and is a conversation, not an error, so the screen
        states the position and lets the person decide.
      */}
      {from && to ? (
        <p className="rounded-xl bg-surface-2 px-4 py-3 text-sm">
          That is <strong className="font-semibold">{asDays(days)}</strong>
          {days > 0 && (
            <> — weekends and company holidays are not counted.</>
          )}
          {days > 0 && balance?.counted && (
            <span className="block text-text-muted">
              You have {balance.left} of {balance.label.toLowerCase()} left this year
              {days > balance.left
                ? ", so this goes over. It can still be asked for."
                : "."}
            </span>
          )}
          {days > 0 && selectedKind && !selectedKind.is_paid && (
            <span className="block text-text-muted">
              {selectedKind.label} leave is unpaid.
            </span>
          )}
          {days === 0 && (
            <span className="block text-text-muted">
              Those dates are all weekend or company holiday, so there is nothing to
              take off.
            </span>
          )}
        </p>
      ) : null}

      {state.status !== "idle" && state.message ? (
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

      <Button type="submit" disabled={pending || days === 0}>
        {pending ? (
          <>
            <BrandSpinner />
            Sending
          </>
        ) : (
          "Ask for this"
        )}
      </Button>
    </form>
  );
}
