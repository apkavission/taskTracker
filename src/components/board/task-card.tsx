"use client";

/*
  eslint-disable react-hooks/refs -- dnd-kit's `useSortable` returns a plain
  object of props to spread onto an element: `attributes`, `listeners`,
  `transform` and `transition`. The compiler's ref rule cannot see inside a hook
  it did not compile and treats every property of that object as a ref value
  being read during render.

  This is dnd-kit's documented usage and there is no alternative shape for it —
  the props have to be spread where the element is created. Checked rather than
  assumed: nothing here mutates during render, and the values are read once and
  handed to JSX.

  Narrowed to this file on purpose. If a genuine ref misuse is ever written in
  here, this comment is the thing to reconsider first.
*/

import Link from "next/link";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { AlertTriangle, GripVertical } from "lucide-react";
import { Badge } from "@/components/admin/badge";
import { cn } from "@/lib/utils";
import { formatDate } from "@/lib/utils";
import type { BoardTask } from "@/components/board/board";

/**
 * One card.
 *
 * **The drag handle is a handle, not the whole card.** Making the card itself
 * draggable means a person cannot select its text, and on a phone every attempt
 * to tap through to the task becomes a drag. A grip on the left is the smallest
 * thing that keeps both gestures available.
 *
 * The handle carries a real accessible name and is a button, so a keyboard can
 * reach it, press space, and move the card with the arrows — which is what
 * dnd-kit's keyboard sensor is listening for. A board that can only be used with
 * a mouse is a board half the people cannot use.
 *
 * A client sees this card with no handle at all. Not a disabled one: nothing to
 * grab, because a control that exists and refuses is worse than one that does
 * not exist.
 */
export function TaskCard({
  task,
  canWork,
  dragging,
}: {
  task: BoardTask;
  canWork: boolean;
  dragging?: boolean;
}) {
  const sortable = useSortable({ id: task.id, disabled: !canWork });

  const style = {
    transform: CSS.Translate.toString(sortable.transform),
    transition: sortable.transition,
  };

  return (
    <li
      ref={sortable.setNodeRef}
      style={style}
      className={cn(
        "group rounded-xl border border-border bg-surface p-3",
        "transition-shadow",
        sortable.isDragging && "opacity-40",
        dragging && "rotate-1 shadow-[var(--shadow-3)]",
      )}
    >
      <div className="flex items-start gap-2">
        {canWork && (
          <button
            type="button"
            aria-label={`Move ${task.title}`}
            className={cn(
              "-ml-1 mt-0.5 shrink-0 cursor-grab touch-none rounded p-1 text-text-subtle",
              "hover:bg-surface-2 hover:text-text",
              "focus-visible:bg-surface-2 active:cursor-grabbing",
            )}
            {...sortable.attributes}
            {...sortable.listeners}
          >
            <GripVertical className="size-4" aria-hidden />
          </button>
        )}

        <div className="min-w-0 flex-1">
          <Link
            href={`/task/${task.id}`}
            className="text-sm font-medium underline-offset-2 hover:underline"
          >
            {task.title}
          </Link>

          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            {task.priority === "urgent" && <Badge tone="danger">Urgent</Badge>}
            {task.priority === "high" && <Badge tone="warning">High</Badge>}
            {!task.is_client_visible && <Badge>Internal</Badge>}
            {task.estimate_hours !== null && (
              <span className="font-mono text-[0.65rem] text-text-subtle">
                {task.estimate_hours}h
              </span>
            )}
          </div>

          {task.status === "blocked" && task.blocked_reason && (
            <p className="mt-2 flex items-start gap-1.5 rounded-lg bg-danger-soft px-2 py-1.5 text-xs text-danger">
              <AlertTriangle className="mt-0.5 size-3 shrink-0" aria-hidden />
              <span>{task.blocked_reason}</span>
            </p>
          )}

          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-text-subtle">
            {/*
              Everybody on it, not just the first.

              A task can belong to two people, and naming one of them is how
              the other stops thinking it is theirs. The title comes with the
              name because "Rahul" is ambiguous on a team of eight.
            */}
            <span title={task.assignees.map((p) => p.designation ? p.full_name + " — " + p.designation : p.full_name).join(", ")}>
              {task.assignees.length === 0
                ? "Unassigned"
                : task.assignees.map((person) => person.full_name).join(", ")}
            </span>
            {task.due_date && <span>{formatDate(task.due_date)}</span>}
          </div>
        </div>
      </div>
    </li>
  );
}
