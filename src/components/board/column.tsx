"use client";

import { useDroppable } from "@dnd-kit/core";
import { AlertTriangle } from "lucide-react";
import { cn } from "@/lib/utils";
import type { TaskStatus } from "@/types/database";
import type { BoardTask } from "@/components/board/board";
import { TaskCard } from "@/components/board/task-card";

/**
 * One column.
 *
 * Registered as a drop target in its own right, not only through the cards in
 * it. Without that an empty column cannot be dropped into — there is nothing to
 * aim at — and "move this to Done when Done is empty" is exactly the drop
 * somebody makes first.
 *
 * The count sits beside the heading rather than under it, because the number is
 * how a person reads a board at a glance: five in progress and nothing in review
 * is a different day from the reverse.
 */
export function Column({
  status,
  label,
  tasks,
  canWork,
}: {
  status: TaskStatus;
  label: string;
  tasks: BoardTask[];
  canWork: boolean;
  canAssign: boolean;
  team: { id: string; full_name: string }[];
}) {
  const { setNodeRef, isOver } = useDroppable({ id: status });

  /*
    Work that came back is the one column somebody has to act on.

    The owner's instruction: it has to stand out. Everything else on this board
    is a state work passes through; this one is a state it should not stay in,
    and a column that looks like the others is one nobody looks at.

    Marked when it holds something, not when it is empty — an empty Changes
    column is good news, and colouring it red would make a healthy board look
    like it is on fire.
  */
  const needsAttention = status === "needs_changes" && tasks.length > 0;

  return (
    <section className="min-w-0">
      <h2
        className={cn(
          "flex items-center gap-2 px-1 text-sm font-medium",
          needsAttention ? "text-danger" : "text-text-muted",
        )}
      >
        {needsAttention && <AlertTriangle className="size-4 shrink-0" aria-hidden />}
        {label}
        <span
          className={cn(
            "font-mono text-xs",
            needsAttention
              ? "rounded-full bg-danger px-1.5 text-white"
              : "text-text-subtle",
          )}
        >
          {tasks.length}
        </span>
      </h2>

      <ul
        ref={setNodeRef}
        className={cn(
          "mt-2 min-h-24 space-y-2 rounded-xl p-1 transition-colors",
          /* A tinted well behind the cards, so the column reads as one thing
             that needs attention rather than as a red heading above some
             ordinary cards. */
          needsAttention && "bg-danger-soft/60 outline outline-1 outline-danger/25",
          isOver && canWork && "bg-accent-soft/60 outline outline-2 outline-accent/30",
        )}
      >
        {tasks.map((task) => (
          <TaskCard key={task.id} task={task} canWork={canWork} />
        ))}

        {tasks.length === 0 && (
          <li className="rounded-lg border border-dashed border-border px-3 py-6 text-center text-xs text-text-subtle">
            Nothing here
          </li>
        )}
      </ul>
    </section>
  );
}
