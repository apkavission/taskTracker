import Link from "next/link";
import { CheckCircle2, CircleDashed } from "lucide-react";
import { Badge } from "@/components/admin/badge";
import { TASK_STATUS_LABEL, TASK_TONE } from "@/lib/labels";
import type { TaskStatus } from "@/types/database";
import { cn } from "@/lib/utils";

export interface MyTask {
  id: string;
  title: string;
  status: TaskStatus;
  priority: string;
  dueDate: string | null;
  /** Everybody else on it, when it is shared. */
  withOthers: string[];
}

/**
 * Your work on this project, and nobody else's.
 *
 * ---------------------------------------------------------------------------
 * **The owner's rule: an employee sees their own tasks here.** The board below
 * is the shared picture — everybody's work, because moving a card between
 * people is the whole point of it. This is the other question, and it is the
 * one somebody opens a project to answer: *what am I meant to be doing.*
 *
 * A board of forty cards does not answer that. Six of them are yours and the
 * rest are noise you have to filter by eye, every time.
 *
 * **A task shared with somebody else still appears**, and says who with. A task
 * can belong to two people, and showing it to only one of them is how both of
 * them assume the other is doing it.
 *
 * ---------------------------------------------------------------------------
 * **There is no "mark my part done" button any more.**
 *
 * It was a second opinion about a fact the tasks already state, and the two
 * disagreed in both directions: somebody finished their last task and forgot to
 * press it, so the project never counted as delivered; or pressed it and was
 * then given another task, and the project claimed their part was finished
 * while they were still working.
 *
 * It is worked out now — `portal.recompute_member_done` — and it un-marks
 * itself the moment somebody is given more work, which no button could do.
 */
export function MyPart({
  completedAt,
  tasks,
  othersLeft,
}: {
  completedAt: string | null;
  /** This person's own tasks on this project. */
  tasks: MyTask[];
  /** How many colleagues still have work outstanding. */
  othersLeft: number;
}) {
  const finished = completedAt !== null;
  const open = tasks.filter(
    (task) => task.status !== "done" && task.status !== "cancelled",
  );

  return (
    <section
      className={cn(
        "rounded-2xl border p-5",
        finished ? "border-success/40 bg-success-soft/50" : "border-border bg-surface",
      )}
    >
      <h2 className="flex items-center gap-2 text-sm font-medium">
        {finished ? (
          <CheckCircle2 className="size-4 shrink-0 text-success" aria-hidden />
        ) : (
          <CircleDashed className="size-4 shrink-0 text-text-subtle" aria-hidden />
        )}
        Your work here
      </h2>

      <p className="mt-1.5 text-sm text-text-muted">
        {tasks.length === 0 ? (
          "Nothing on this project is assigned to you yet."
        ) : finished ? (
          <>
            All {tasks.length} {tasks.length === 1 ? "task" : "tasks"} assigned to
            you are finished.
            {othersLeft > 0 && (
              <>
                {" "}
                {othersLeft} {othersLeft === 1 ? "colleague" : "colleagues"} still
                {othersLeft === 1 ? " has" : " have"} work outstanding.
              </>
            )}
          </>
        ) : (
          <>
            {open.length} of your {tasks.length}{" "}
            {tasks.length === 1 ? "task is" : "tasks are"} still open.
          </>
        )}
      </p>

      {tasks.length > 0 && (
        <ul className="mt-4 divide-y divide-border rounded-xl border border-border bg-surface">
          {tasks.map((task) => (
            <li key={task.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 p-3">
              <Link
                href={`/task/${task.id}`}
                className="min-w-0 flex-1 truncate text-sm underline-offset-2 hover:underline"
              >
                {task.title}
              </Link>

              {/*
                Only High and Urgent are drawn. Low and Normal are for whoever
                planned the work — a list where every row says "normal" tells
                nobody anything, and the two that matter stop standing out.
              */}
              {task.priority === "urgent" && <Badge tone="danger">Urgent</Badge>}
              {task.priority === "high" && <Badge tone="warning">High</Badge>}

              <Badge tone={TASK_TONE[task.status]}>
                {TASK_STATUS_LABEL[task.status]}
              </Badge>

              {task.withOthers.length > 0 && (
                <span className="text-xs text-text-subtle">
                  with {task.withOthers.join(", ")}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}

      {/* Said plainly, because somebody used to press a button here and will
          look for it. Being told it happens by itself beats finding the control
          gone and assuming something is broken. */}
      <p className="mt-3 text-xs text-text-subtle">
        Whether your part is done works itself out from these — there is nothing
        to mark.
      </p>
    </section>
  );
}
