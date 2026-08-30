"use client";

import { useMemo, useState, useTransition } from "react";
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  closestCorners,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { moveTask } from "@/lib/actions/board";
import { BOARD_COLUMNS, TASK_STATUS_LABEL } from "@/lib/labels";
import { cn } from "@/lib/utils";
import type { TaskStatus } from "@/types/database";
import { BlockedReasonDialog } from "@/components/board/blocked-reason-dialog";
import { Column } from "@/components/board/column";
import { TaskCard } from "@/components/board/task-card";

export interface BoardTask {
  id: string;
  title: string;
  status: TaskStatus;
  priority: string;
  is_client_visible: boolean;
  blocked_reason: string | null;
  due_date: string | null;
  estimate_hours: number | null;
  assignee: { id: string; full_name: string } | null;
}

/**
 * The board.
 *
 * **Drag and drop that a keyboard and a thumb can both do.** dnd-kit rather than
 * the HTML5 drag API, and that is the whole reason for the dependency: the
 * native one does not fire on touch at all, and gives a keyboard nothing. Here
 * the same interaction has three ways in — pointer, touch, and space-then-arrows
 * — and a person on a phone on the way to a meeting is the one who most needs a
 * board that works.
 *
 * **The move is optimistic, and it tells the truth when it fails.** The card
 * lands where it was dropped immediately, because a board that waits for a round
 * trip before it moves feels broken. If the server refuses — an employee who is
 * not on that project, most often — the card goes back and says why, rather than
 * sitting in a column it never reached.
 *
 * **Dropping into Blocked asks why.** The table refuses a blocked task with no
 * reason, so the question is asked at the moment of the drop instead of the move
 * failing afterwards. Cancel puts the card back.
 *
 * A client sees the same board and cannot drag anything: `canWork` is false and
 * no drag handle is rendered. Not a disabled control that fails on use — nothing
 * to grab in the first place.
 */
export function Board({
  tasks: initial,
  canWork,
  canAssign,
  team,
}: {
  tasks: BoardTask[];
  canWork: boolean;
  canAssign: boolean;
  team: { id: string; full_name: string }[];
}) {
  const [tasks, setTasks] = useState(initial);
  const [seed, setSeed] = useState(initial);
  const [dragging, setDragging] = useState<BoardTask | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pendingBlock, setPendingBlock] = useState<{
    task: BoardTask;
    order: string[];
    previous: BoardTask[];
  } | null>(null);
  const [, startTransition] = useTransition();

  /*
    The server is the source of truth; a revalidate re-seeds the board.

    Adjusted during render rather than in an effect. An effect that calls
    setState runs *after* the browser has painted, so the board shows the stale
    order for a frame and then jumps — and the compiler rules refuse it for
    exactly that reason. Comparing the incoming prop to the one this state was
    built from is the pattern React documents for "reset state when a prop
    changes", and it settles before anything is painted.
  */
  if (seed !== initial) {
    setSeed(initial);
    setTasks(initial);
  }

  const sensors = useSensors(
    /*
      Eight pixels before a drag starts.

      Without it every tap on a card is a one-pixel drag, and opening a task on a
      phone becomes a game. Eight is enough to tell a tap from a drag and small
      enough that a deliberate drag still feels immediate.
    */
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const byColumn = useMemo(() => {
    const map = new Map<TaskStatus, BoardTask[]>();
    for (const column of BOARD_COLUMNS) map.set(column, []);
    for (const task of tasks) {
      if (map.has(task.status)) map.get(task.status)!.push(task);
    }
    return map;
  }, [tasks]);

  function columnOf(id: string): TaskStatus | null {
    const task = tasks.find((entry) => entry.id === id);
    if (task) return task.status;
    return BOARD_COLUMNS.includes(id as TaskStatus) ? (id as TaskStatus) : null;
  }

  function commit(taskId: string, status: TaskStatus, order: string[], reason?: string) {
    const form = new FormData();
    form.set("task_id", taskId);
    form.set("status", status);
    form.set("order", JSON.stringify(order));
    if (reason) form.set("blocked_reason", reason);

    startTransition(async () => {
      const result = await moveTask({ status: "idle" }, form);
      if (result.status === "error") {
        setError(result.message ?? "That did not save.");
        setTasks(initial);
      } else {
        setError(null);
      }
    });
  }

  function onDragEnd(event: DragEndEvent) {
    setDragging(null);

    const { active, over } = event;
    if (!over) return;

    const from = columnOf(String(active.id));
    const to = columnOf(String(over.id));
    if (!from || !to) return;

    const moved = tasks.find((task) => task.id === active.id);
    if (!moved) return;

    const previous = tasks;

    // Where in the destination column it landed.
    const destination = (byColumn.get(to) ?? []).filter((task) => task.id !== active.id);
    const overIndex = destination.findIndex((task) => task.id === over.id);
    const index = overIndex === -1 ? destination.length : overIndex;

    let next: BoardTask[];

    if (from === to) {
      const column = byColumn.get(from) ?? [];
      const oldIndex = column.findIndex((task) => task.id === active.id);
      const newIndex = column.findIndex((task) => task.id === over.id);
      if (oldIndex === -1 || newIndex === -1 || oldIndex === newIndex) return;

      const reordered = arrayMove(column, oldIndex, newIndex);
      next = tasks.map(
        (task) => reordered.find((entry) => entry.id === task.id) ?? task,
      );
      // Keep the column's own order for the payload.
      const order = reordered.map((task) => task.id);
      setTasks(orderWithin(next, from, order));
      commit(moved.id, to, order);
      return;
    }

    destination.splice(index, 0, { ...moved, status: to });
    const order = destination.map((task) => task.id);

    next = tasks.map((task) => (task.id === moved.id ? { ...task, status: to } : task));
    next = orderWithin(next, to, order);

    if (to === "blocked") {
      // Ask before committing, and remember how to put it back.
      setTasks(next);
      setPendingBlock({ task: moved, order, previous });
      return;
    }

    setTasks(next);
    commit(moved.id, to, order);
  }

  return (
    <>
      {error && (
        <p
          role="alert"
          className="mb-4 rounded-xl border border-danger/40 bg-danger-soft px-4 py-3 text-sm text-danger"
        >
          {error}
        </p>
      )}

      <DndContext
        /*
          A stable id, and it is not optional.

          Without one dnd-kit generates its own and it differs between the
          server render and the client one, so React reports a hydration
          mismatch on every board:

              A tree hydrated but some attributes of the server rendered HTML
              didn't match the client properties. This won't be patched up.

          "Won't be patched up" is the part that matters — the accessibility
          attributes dnd-kit puts on each draggable are the ones that disagree,
          so the announcements a screen reader relies on are the thing left
          wrong. Found on 2026-08-30 in a console the walkthrough was watching.
        */
        id="project-board"
        sensors={sensors}
        collisionDetection={closestCorners}
        onDragStart={(event: DragStartEvent) =>
          setDragging(tasks.find((task) => task.id === event.active.id) ?? null)
        }
        onDragCancel={() => setDragging(null)}
        onDragEnd={onDragEnd}
      >
        <div
          className={cn(
            "grid gap-4",
            "sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5",
          )}
        >
          {BOARD_COLUMNS.map((status) => {
            const column = byColumn.get(status) ?? [];

            return (
              <SortableContext
                key={status}
                id={status}
                items={column.map((task) => task.id)}
                strategy={verticalListSortingStrategy}
              >
                <Column
                  status={status}
                  label={TASK_STATUS_LABEL[status]}
                  tasks={column}
                  canWork={canWork}
                  canAssign={canAssign}
                  team={team}
                />
              </SortableContext>
            );
          })}
        </div>

        {/*
          The card follows the cursor in an overlay rather than the original
          moving. Without it the card is clipped by its column on the way out,
          which reads as the drag having failed.
        */}
        <DragOverlay>
          {dragging ? <TaskCard task={dragging} canWork={false} dragging /> : null}
        </DragOverlay>
      </DndContext>

      {pendingBlock && (
        <BlockedReasonDialog
          title={pendingBlock.task.title}
          onCancel={() => {
            setTasks(pendingBlock.previous);
            setPendingBlock(null);
          }}
          onConfirm={(reason) => {
            commit(pendingBlock.task.id, "blocked", pendingBlock.order, reason);
            setPendingBlock(null);
          }}
        />
      )}
    </>
  );
}

/** Put one column's tasks into the given order, leaving the rest alone. */
function orderWithin(tasks: BoardTask[], status: TaskStatus, order: string[]): BoardTask[] {
  const rank = new Map(order.map((id, index) => [id, index] as const));

  return [...tasks].sort((a, b) => {
    if (a.status !== status || b.status !== status) return 0;
    return (rank.get(a.id) ?? 0) - (rank.get(b.id) ?? 0);
  });
}
