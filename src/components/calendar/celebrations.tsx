"use client";

import { useActionState, useState } from "react";
import { Cake, PartyPopper, Send } from "lucide-react";
import { BrandSpinner } from "@/components/brand/brand-loader";
import { Button } from "@/components/ui/button";
import { congratulate } from "@/lib/actions/celebrations";
import { idleState } from "@/lib/actions/state";
import type { Celebration } from "@/lib/queries/celebrations";
import { cn } from "@/lib/utils";
import { useBusyWhile } from "@/components/forms/use-busy-while";

/**
 * Who to say something to, and a way to say it.
 *
 * ---------------------------------------------------------------------------
 * **The greeting goes as a message in their one-to-one thread**, so it lands
 * where they already read things and notifies them the way everything else
 * does. There is no separate greetings inbox to remember to open.
 *
 * **You cannot congratulate yourself**, and the control is absent rather than
 * disabled on your own row — a greyed-out button on your own birthday is a
 * joke that lands once.
 */
export function Celebrations({
  celebrations,
  me,
}: {
  celebrations: Celebration[];
  /** The signed-in person's staff id, so their own row offers nothing. */
  me: string | null;
}) {
  if (celebrations.length === 0) {
    return (
      <p className="mt-3 text-sm text-text-muted">
        Nothing coming up in the next month. Birthdays and joining dates are set
        in the company admin, and nobody has to give one.
      </p>
    );
  }

  return (
    <ul className="mt-4 space-y-3">
      {celebrations.map((celebration) => (
        <li
          key={`${celebration.staffId}-${celebration.kind}`}
          className="rounded-xl border border-border bg-surface-2/40 p-4"
        >
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            {celebration.kind === "birthday" ? (
              <Cake className="size-4 shrink-0 text-accent" aria-hidden />
            ) : (
              <PartyPopper className="size-4 shrink-0 text-accent" aria-hidden />
            )}

            <span className="font-medium text-text">{celebration.name}</span>

            <span className="text-sm text-text-muted">
              {celebration.kind === "birthday"
                ? "birthday"
                : `${celebration.years} year${celebration.years === 1 ? "" : "s"} with us`}
            </span>

            <span
              className={cn(
                "text-sm",
                celebration.inDays === 0
                  ? "font-medium text-accent"
                  : "text-text-subtle",
              )}
            >
              {when(celebration.inDays, celebration.on)}
            </span>
          </div>

          {celebration.staffId !== me && <Greeting celebration={celebration} />}
        </li>
      ))}
    </ul>
  );
}

/* -------------------------------------------------------------------------- */

function Greeting({ celebration }: { celebration: Celebration }) {
  const [state, action, pending] = useActionState(congratulate, idleState);
  useBusyWhile(pending, "Working");
  const [open, setOpen] = useState(false);

  const suggestion =
    celebration.kind === "birthday"
      ? `Happy birthday, ${firstName(celebration.name)}! 🎉`
      : `${celebration.years} year${celebration.years === 1 ? "" : "s"} today, ${firstName(celebration.name)} — thank you. 🎉`;

  if (state.status === "success") {
    return (
      <p role="status" className="mt-2 text-sm text-success">
        Sent. It is in your thread with them.
      </p>
    );
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="mt-2 text-sm font-medium text-accent underline-offset-4 hover:underline"
      >
        Say something
      </button>
    );
  }

  return (
    <form action={action} className="mt-3 flex flex-wrap items-center gap-2">
      <input type="hidden" name="staff_id" value={celebration.staffId} />

      <label htmlFor={`greet-${celebration.staffId}`} className="sr-only">
        Your message to {celebration.name}
      </label>

      {/*
        Filled in, and editable.

        A greeting somebody chose beats one the system wrote, and a system that
        sends the same sentence every time teaches people to ignore it. The
        default is here so that saying the obvious thing costs one click.
      */}
      <input
        id={`greet-${celebration.staffId}`}
        name="message"
        defaultValue={suggestion}
        maxLength={1000}
        required
        className="min-w-0 flex-1 rounded-lg border border-border bg-surface px-3 py-2 text-sm focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
      />

      <Button type="submit" variant="secondary" disabled={pending}>
        {pending ? (
          <>
            <BrandSpinner />
            Sending
          </>
        ) : (
          <>
            <Send className="size-4" aria-hidden />
            Send
          </>
        )}
      </Button>

      {state.status === "error" && (
        <p role="alert" className="w-full text-sm text-danger">
          {state.message}
        </p>
      )}
    </form>
  );
}

/** "Today", "Tomorrow", or the date. Nobody counts in days past two. */
function when(inDays: number, on: string): string {
  if (inDays === 0) return "today";
  if (inDays === 1) return "tomorrow";

  return new Date(`${on}T00:00:00`).toLocaleDateString(undefined, {
    day: "numeric",
    month: "long",
  });
}

/**
 * What somebody is actually called.
 *
 * "Happy birthday, Rahul Kumar" reads like a letter from a bank. Naive on
 * purpose — the first word — because anything cleverer gets somebody's name
 * wrong, and that is worse than being slightly formal.
 */
function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] ?? name;
}
