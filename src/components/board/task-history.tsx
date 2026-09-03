import { ArrowRight, History } from "lucide-react";
import { Badge } from "@/components/admin/badge";
import { TASK_STATUS_LABEL, TASK_TONE } from "@/lib/labels";
import type { TaskEventView } from "@/lib/queries/work";

/**
 * How this card got here.
 *
 * ---------------------------------------------------------------------------
 * **The reason was already being asked for and never shown.**
 *
 * Dropping a card into In review, Blocked or Needs changes asks who is picking
 * it up and why, and refuses the move without an answer. All of that was going
 * into `task_events` and being read by nobody — so "why is this blocked" still
 * had no answer a week later, which is the exact problem the question was added
 * to solve.
 *
 * This is where it is read. Newest first, because the question people arrive
 * with is "what is happening to this", not "what happened to it in March".
 *
 * **Names are the ones stored on the move**, not looked up now. A join returns
 * null the day somebody leaves, and a history that forgets who did what is not
 * a history.
 */
export function TaskHistory({ events }: { events: TaskEventView[] }) {
  if (events.length === 0) return null;

  return (
    <section className="mt-8">
      <h2 className="flex items-center gap-2 text-base font-semibold">
        <History className="size-4 text-text-subtle" aria-hidden />
        How it got here
      </h2>

      <ol className="mt-4 space-y-3">
        {events.map((event) => (
          <li
            key={event.id}
            className="rounded-xl border border-border bg-surface p-4"
          >
            <div className="flex flex-wrap items-center gap-2 text-sm">
              {/* Where it came from, when that is known. A card created
                  straight into a column has no "from", and an arrow out of
                  nothing reads as a bug. */}
              {event.from_status && (
                <>
                  <Badge tone={TASK_TONE[event.from_status]}>
                    {TASK_STATUS_LABEL[event.from_status]}
                  </Badge>
                  <ArrowRight className="size-3.5 text-text-subtle" aria-hidden />
                </>
              )}

              <Badge tone={TASK_TONE[event.to_status]}>
                {TASK_STATUS_LABEL[event.to_status]}
              </Badge>

              <span className="text-text-muted">
                by {event.moved_by_name}
                {/* Who was asked to pick it up. Null means they kept it, which
                    is a real answer rather than a missing one. */}
                {event.handed_to_name && <> · handed to {event.handed_to_name}</>}
              </span>

              <span className="ml-auto text-xs text-text-subtle">
                {when(event.created_at)}
              </span>
            </div>

            {event.reason && (
              <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-text">
                {event.reason}
              </p>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}

function when(iso: string): string {
  return new Date(iso).toLocaleString(undefined, {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}
