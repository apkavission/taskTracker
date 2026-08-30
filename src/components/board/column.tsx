"use client";

import { useDroppable } from "@dnd-kit/core";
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

  return (
    <section className="min-w-0">
      <h2 className="flex items-center gap-2 px-1 text-sm font-medium text-text-muted">
        {label}
        <span className="font-mono text-xs text-text-subtle">{tasks.length}</span>
      </h2>

      <ul
        ref={setNodeRef}
        className={cn(
          "mt-2 min-h-24 space-y-2 rounded-xl p-1 transition-colors",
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
