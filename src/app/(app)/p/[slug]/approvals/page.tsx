import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Badge } from "@/components/admin/badge";
import { RespondForm } from "@/components/board/respond-form";
import { RoleNote } from "@/components/role-note";
import { APPROVAL_STATUS_LABEL, APPROVAL_TONE } from "@/lib/labels";
import { requireSession } from "@/lib/auth/session";
import { getApprovals, getBoard } from "@/lib/queries/work";
import { formatDate } from "@/lib/utils";
import { PageHead } from "@/components/ui/page-head";

export const metadata: Metadata = { title: "Approvals" };

type Props = { params: Promise<{ slug: string }> };

/**
 * What is waiting on the client.
 *
 * Pending first and answered below, because this page is opened to do something
 * rather than to read history. An approval sitting for a week is the most
 * expensive row in the system: the work behind it has stopped and nobody is
 * being told.
 *
 * Only a client can answer one. Staff see the same list and see who answered
 * and when — which is the whole reason an approval is a row rather than a
 * message: "you approved this on the 14th" has to be something both sides can
 * look at.
 */
export default async function ApprovalsPage({ params }: Props) {
  const session = await requireSession();
  const { slug } = await params;

  const board = await getBoard(slug, session);
  if (!board) notFound();

  /*
    Not a developer's screen.

    Hiding the tab is not the rule — this is. A screen somebody may not open
    answers as though it does not exist, rather than explaining itself, because a
    refusal that explains itself has told the reader the screen is there.
  */
  if (session.kind === "employee") notFound();

  const approvals = await getApprovals(board.project.id);
  const pending = approvals.filter((entry) => entry.status === "pending");
  const answered = approvals.filter((entry) => entry.status !== "pending");
  const isClient = session.kind === "client";

  return (
    <div className="mx-auto w-full max-w-3xl">
      <PageHead section="Project" title="Approvals" />

      <RoleNote role={session.kind} className="mt-7">
        {isClient
          ? "Things we need a yes or a change from you on. Your answer is recorded with your name and the date, so both of us can look it up later."
          : "What is waiting on the client. Only they can answer one — you can see where each stands and who answered."}
      </RoleNote>

      <section className="mt-8">
        <h2 className="text-base font-semibold">
          {isClient ? "Waiting on you" : "Waiting on the client"}
          <span className="ml-2 font-mono text-xs text-text-subtle">{pending.length}</span>
        </h2>

        {pending.length === 0 ? (
          <p className="mt-4 panel border-dashed bg-surface-2/40 p-6 text-sm leading-relaxed text-text-muted">
            Nothing at the moment.
          </p>
        ) : (
          <ul className="mt-4 space-y-4">
            {pending.map((approval) => (
              <li
                key={approval.id}
                className="rounded-2xl border border-warning/40 bg-surface p-5"
              >
                <h3 className="font-medium">{approval.title}</h3>
                {approval.detail && (
                  <p className="measure mt-2 text-sm leading-relaxed text-text-muted">
                    {approval.detail}
                  </p>
                )}
                <p className="mt-2 text-xs text-text-subtle">
                  Asked {formatDate(approval.requested_at)}
                </p>

                {isClient ? (
                  <RespondForm approvalId={approval.id} />
                ) : (
                  <p className="mt-4 text-sm text-text-subtle">
                    Only the client can answer this.
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      {answered.length > 0 && (
        <section className="mt-12">
          <h2 className="text-base font-semibold">Already answered</h2>

          <ul className="mt-4 space-y-3">
            {answered.map((approval) => (
              <li key={approval.id} className="rounded-xl border border-border bg-surface p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <span className="font-medium">{approval.title}</span>
                  <Badge tone={APPROVAL_TONE[approval.status]}>
                    {APPROVAL_STATUS_LABEL[approval.status]}
                  </Badge>
                </div>

                {approval.note && (
                  <p className="measure mt-2 text-sm leading-relaxed text-text-muted">
                    {approval.note}
                  </p>
                )}

                {approval.responded_at && (
                  <p className="mt-2 text-xs text-text-subtle">
                    Answered {formatDate(approval.responded_at)}
                    {approval.responded_by_name ? ` by ${approval.responded_by_name}` : ""}
                  </p>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
