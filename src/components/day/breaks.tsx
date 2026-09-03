"use client";

import { useActionState } from "react";
import { Coffee, Play } from "lucide-react";
import { BrandSpinner } from "@/components/brand/brand-loader";
import { Button } from "@/components/ui/button";
import { endBreak, startBreak } from "@/lib/actions/day";
import { idleState } from "@/lib/actions/state";
import { asHours } from "@/lib/hours";
import { cn } from "@/lib/utils";
import type { AttendanceBreakRow } from "@/types/database";
import { useBusyWhile } from "@/components/forms/use-busy-while";

/**
 * Starting and ending a break, and what has been taken today.
 *
 * ---------------------------------------------------------------------------
 * **No location is asked for**, unlike clocking in. Clocking in answers "were
 * you at work"; a break answers "were you working", and those are different
 * questions. Requiring somebody to prove where they are before they can stop
 * for lunch would be surveillance rather than timekeeping — and it would fail
 * for the person who steps outside to take it.
 *
 * **The list is shown, not just the total.** A payslip built on "you worked
 * six hours" is an argument; one built on "in at 9:02, out at 18:04, two
 * breaks of 35 and 20 minutes" is a record. The rows are what somebody will
 * ask to see when the number looks wrong.
 */
export function Breaks({
  breaks,
  breakMinutes,
  started,
  finished,
}: {
  breaks: AttendanceBreakRow[];
  breakMinutes: number;
  started: boolean;
  finished: boolean;
}) {
  const [startState, begin, beginning] = useActionState(startBreak, idleState);
  useBusyWhile(beginning, "Working");
  const [endState, stop, stopping] = useActionState(endBreak, idleState);
  useBusyWhile(stopping, "Working");

  const open = breaks.find((entry) => entry.ended_at === null) ?? null;
  const state = open ? endState : startState;
  const busy = beginning || stopping;

  if (!started) {
    return (
      <p className="text-sm text-text-subtle">
        Breaks appear once you have clocked in.
      </p>
    );
  }

  return (
    <div>
      {!finished && (
        <form action={open ? stop : begin}>
          <Button type="submit" variant={open ? "primary" : "quiet"} disabled={busy}>
            {busy ? (
              <>
                <BrandSpinner />
                {open ? "Ending" : "Starting"}
              </>
            ) : open ? (
              <>
                <Play className="size-4" aria-hidden />
                End the break
              </>
            ) : (
              <>
                <Coffee className="size-4" aria-hidden />
                Start a break
              </>
            )}
          </Button>
        </form>
      )}

      {state.status !== "idle" && (
        <p
          role="status"
          className={cn(
            "mt-3 text-sm",
            state.status === "error" ? "text-danger" : "text-text-muted",
          )}
        >
          {state.message}
        </p>
      )}

      {breaks.length > 0 ? (
        <ul className="mt-4 space-y-1.5 border-t border-border pt-4">
          {breaks.map((entry) => (
            <li key={entry.id} className="flex items-baseline justify-between gap-4 text-sm">
              <span className="text-text-muted">
                {time(entry.started_at)} — {entry.ended_at ? time(entry.ended_at) : "still on it"}
              </span>
              <span className="tabular-nums text-text-subtle">
                {entry.ended_at ? asHours(minutesBetween(entry.started_at, entry.ended_at)) : "—"}
              </span>
            </li>
          ))}

          <li className="flex items-baseline justify-between gap-4 border-t border-border pt-2 text-sm font-medium">
            <span>Off the clock</span>
            <span className="tabular-nums">{asHours(breakMinutes)}</span>
          </li>
        </ul>
      ) : (
        <p className="mt-4 text-sm text-text-subtle">
          No breaks today. That is a normal answer, not a good one.
        </p>
      )}
    </div>
  );
}

/** The clock time, in the reader's own timezone. */
function time(iso: string): string {
  return new Date(iso).toLocaleTimeString(undefined, {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function minutesBetween(from: string, to: string): number {
  return Math.max(0, Math.round((new Date(to).getTime() - new Date(from).getTime()) / 60000));
}
