import type { Metadata } from "next";
import Link from "next/link";
import { AlertTriangle, ArrowRight, CheckCircle2 } from "lucide-react";
import { RoleNote } from "@/components/role-note";
import { requireSession } from "@/lib/auth/session";
import { getWaiting, type WaitingItem } from "@/lib/queries/waiting";
import { cn } from "@/lib/utils";
import { PageHead } from "@/components/ui/page-head";

export const metadata: Metadata = { title: "Waiting on you" };

/**
 * Everything that is stuck until somebody does something.
 *
 * **This is a pull, not a push.** There is no unread state and nothing to mark
 * as read: every line is a live query for a row that is genuinely still waiting.
 * So it cannot say there is nothing to do when there is, and it cannot nag about
 * something already done — the two ways a notification list loses people's
 * trust, after which they stop looking at it and it may as well not exist.
 *
 * **Ordered by how long it has waited, not by what it is.** The oldest thing is
 * the one doing damage: three days is where a client concludes they were
 * ignored, and a handover nobody answered is a task with two people assuming the
 * other one has it.
 */
export default async function WaitingPage() {
  const session = await requireSession();
  const waiting = await getWaiting(session);

  const groups = [
    { key: "handovers", title: "Work offered to you", items: waiting.handovers },
    { key: "leave", title: "Leave to answer", items: waiting.leave },
    { key: "requests", title: "Clients waiting on us", items: waiting.requests },
    {
      key: "approvals",
      title:
        session.kind === "client" ? "Waiting on you to approve" : "Waiting on the client",
      items: waiting.approvals,
    },
  ].filter((group) => group.items.length > 0);

  return (
    <div className="mx-auto w-full max-w-3xl">
      <PageHead section="Today" title="Waiting on you" />

      <RoleNote role={session.kind} className="mt-7">
        {session.kind === "client"
          ? "Anything that is stuck until you answer it. Nothing here is a reminder we have sent you — it is simply what is still open."
          : "Everything that is stopped until somebody acts. Counted live, so it is never out of date and there is nothing to mark as read."}
      </RoleNote>

      {waiting.total === 0 ? (
        <p className="mt-8 flex items-start gap-3 rounded-2xl border border-success/40 bg-success-soft p-6 text-sm">
          <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-success" aria-hidden />
          <span>
            <span className="font-medium">Nothing is waiting on you.</span>
            <span className="mt-1 block text-text-muted">
              This is the state this page should usually be in.
            </span>
          </span>
        </p>
      ) : (
        <div className="mt-8 space-y-8">
          {groups.map((group) => (
            <section key={group.key}>
              <h2 className="text-base font-semibold">
                {group.title}
                <span className="ml-2 font-mono text-xs text-text-subtle">
                  {group.items.length}
                </span>
              </h2>

              <ul className="mt-3 divide-y divide-border panel">
                {[...group.items]
                  .sort((a, b) => b.days - a.days)
                  .map((item) => (
                    <li key={item.id}>
                      <Row item={item} />
                    </li>
                  ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}

function Row({ item }: { item: WaitingItem }) {
  /*
    Three days is when it starts to matter.

    Not a colour on everything — if every row is urgent then none of them is.
    Marked rather than left to be worked out from a date somebody has to subtract
    in their head.
  */
  const overdue = item.days >= 3;

  return (
    <Link
      href={item.href}
      className="flex items-start gap-3 p-4 transition-colors hover:bg-surface-2"
    >
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
          {item.what}
          {overdue && (
            <span
              className={cn(
                "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-normal",
                "bg-warning-soft text-warning",
              )}
            >
              <AlertTriangle className="size-3" aria-hidden />
              {item.days} days
            </span>
          )}
        </p>
        <p className="mt-0.5 truncate text-sm text-text-muted">{item.detail}</p>
      </div>

      <ArrowRight className="mt-0.5 size-4 shrink-0 text-text-subtle" aria-hidden />
    </Link>
  );
}
