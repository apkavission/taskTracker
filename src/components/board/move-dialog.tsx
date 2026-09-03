"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { FIELD } from "@/components/ui/field";
import { TASK_STATUS_LABEL } from "@/lib/labels";
import { cn } from "@/lib/utils";
import type { TaskStatus } from "@/types/database";

export interface TeamMember {
  id: string;
  full_name: string;
  /** What they are called — separate from what they may do. */
  designation: string | null;
}

/**
 * Dropping a card somewhere that needs explaining.
 *
 * ---------------------------------------------------------------------------
 * **Which columns ask, and why each one.**
 *
 *   * **In review** — somebody has to look at it. The question is who: a
 *     colleague, or the person moving it. A review nobody was asked for is a
 *     card that sits in that column until somebody notices.
 *   * **Blocked** — what is blocking it. The table refuses a blocked task with
 *     no reason, and rightly: a blocked task that does not say why stops the
 *     work and tells nobody anything.
 *   * **Needs changes** — the same two questions. Work that came back wrong has
 *     to say what was wrong and who is fixing it, or the person who wrote it
 *     finds out by being asked in a meeting.
 *   * **Done** asks nothing. Finishing something is not a thing anybody should
 *     have to justify at the moment they finish it.
 *
 * **The reason is required everywhere it is asked.** The owner's rule — "reason
 * sab me pujhna h". It is the difference between a board somebody can read a
 * week later and a wall of cards in columns.
 *
 * ---------------------------------------------------------------------------
 * **Asked at the moment of the drop, not after the move fails.** The card is
 * already sitting in the new column while this is open; cancelling puts it back.
 * The alternative is the move being refused a second later, by which time the
 * person has moved on to something else.
 *
 * Built on the native `<dialog>` with `showModal()`: focus is trapped, Escape
 * closes it, the page behind is inert to a screen reader, and it renders in the
 * browser's top layer so no `z-index` anywhere can cover it.
 */
export function MoveDialog({
  title,
  to,
  team,
  /** Who has it now, so the dropdown can say "keep it" meaningfully. */
  onCancel,
  onConfirm,
}: {
  title: string;
  to: TaskStatus;
  team: TeamMember[];
  onCancel: () => void;
  onConfirm: (answer: { reason: string; handedTo: string | null }) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [reason, setReason] = useState("");

  /* Empty string is "I am keeping it" — a real answer, and the default,
     because most moves are somebody carrying on with their own work. */
  const [handedTo, setHandedTo] = useState("");

  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  const asking = QUESTION[to];
  if (!asking) return null;

  return (
    <dialog
      ref={dialog}
      /* Escape and the backdrop both mean cancel, and cancel puts the card
         back where it came from. */
      onCancel={(event) => {
        event.preventDefault();
        onCancel();
      }}
      className={cn(
        "m-auto w-[min(30rem,calc(100vw-2rem))] rounded-2xl border border-border bg-surface p-0 text-text",
        "backdrop:bg-overlay",
      )}
    >
      <form
        method="dialog"
        className="p-6"
        onSubmit={(event) => {
          event.preventDefault();
          if (!reason.trim()) return;
          onConfirm({ reason: reason.trim(), handedTo: handedTo || null });
        }}
      >
        <h2 className="text-base font-semibold">
          Moving to {TASK_STATUS_LABEL[to]}
        </h2>
        <p className="mt-1 line-clamp-2 text-sm text-text-muted">{title}</p>

        {asking.who && (
          <div className="mt-5">
            <label htmlFor="move-who" className="block text-sm font-medium">
              {asking.who}
            </label>

            <select
              id="move-who"
              value={handedTo}
              onChange={(event) => setHandedTo(event.target.value)}
              className={cn(FIELD, "mt-1.5")}
            >
              {/* First, and the default. Most moves are somebody carrying on
                  with their own work, and making them choose themselves out of
                  a list every time is a question with an obvious answer. */}
              <option value="">I am keeping it</option>

              {team.map((person) => (
                <option key={person.id} value={person.id}>
                  {/* Name and title together — the owner's rule. "Rahul" is
                      ambiguous on a team of eight; "Rahul — Senior Software
                      Developer" is not. */}
                  {person.designation
                    ? `${person.full_name} — ${person.designation}`
                    : person.full_name}
                </option>
              ))}
            </select>

            {team.length === 0 && (
              <p className="mt-1.5 text-xs text-text-subtle">
                Nobody else is on this project yet, so there is nobody to hand it
                to.
              </p>
            )}
          </div>
        )}

        <div className="mt-4">
          <label htmlFor="move-reason" className="block text-sm font-medium">
            {asking.reason}
          </label>
          <textarea
            id="move-reason"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            rows={3}
            maxLength={500}
            required
            autoFocus={!asking.who}
            placeholder={asking.placeholder}
            className={cn(FIELD, "mt-1.5 resize-y")}
          />
          <p className="mt-1.5 text-xs text-text-subtle">
            Kept with the card, so this still answers itself next week.
          </p>
        </div>

        <div className="mt-6 flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onCancel}>
            Cancel
          </Button>
          {/* Disabled until there is a reason. The rule is the feature, so the
              button says so rather than the form failing on submit. */}
          <Button type="submit" disabled={!reason.trim()}>
            Move it
          </Button>
        </div>
      </form>
    </dialog>
  );
}

/* -------------------------------------------------------------------------- */

/**
 * What each column asks.
 *
 * Data rather than a switch, so "does this column ask anything" is one lookup
 * that the board and this dialog both use — and adding a column that asks is a
 * line here rather than a branch in two files.
 */
export const QUESTION: Partial<
  Record<TaskStatus, { who: string | null; reason: string; placeholder: string }>
> = {
  in_review: {
    who: "Who is reviewing it?",
    reason: "What should they look at?",
    placeholder: "The booking form validation, mainly the phone field.",
  },
  blocked: {
    who: "Who is picking it up when it unblocks?",
    reason: "What is blocking it?",
    placeholder: "Waiting on the clinic to send their opening hours.",
  },
  needs_changes: {
    who: "Who is making the changes?",
    reason: "What needs changing?",
    placeholder: "Validation is missing on the phone field, and the spacing is off on mobile.",
  },
};

/** Whether dropping into this column asks anything at all. */
export function asks(status: TaskStatus): boolean {
  return QUESTION[status] !== undefined;
}
