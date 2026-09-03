import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge } from "@/components/admin/badge";
import { AskForm } from "@/components/board/ask-form";
import { AnswerForm } from "@/components/board/answer-form";
import { RoleNote } from "@/components/role-note";
import { REQUEST_STATUS_LABEL, REQUEST_TONE } from "@/lib/labels";
import { Pagination } from "@/components/ui/pagination";
import { PAGE_SIZE, requestedPage, resolve, type Query } from "@/lib/pagination";
import { requireSession } from "@/lib/auth/session";
import { getDelivery } from "@/lib/queries/requests";
import { getBoard, getRequests } from "@/lib/queries/work";
import { formatDate } from "@/lib/utils";

export const metadata: Metadata = { title: "Requests" };

type Props = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Query>;
};

/**
 * Asking, and answering — the other half of the board's rule.
 *
 * The board does not let a client drag a card. This is where that rule has
 * somewhere to go: a client asks here, and somebody reads it and either turns it
 * into work or says no with a reason.
 *
 * Without this screen the rule was a wall with no door in it, and it was the
 * largest gap in the application on 2026-08-30.
 *
 * One page, three meanings, and it says which one you are looking at:
 *
 *   a **client** gets the form, and their own requests with our answers;
 *   a **developer** and an **admin** get the queue, oldest first, because the
 *   oldest unanswered request is the one doing the damage — that client has been
 *   waiting longest and has heard nothing.
 */
export default async function RequestsPage({ params, searchParams }: Props) {
  const session = await requireSession();
  const { slug } = await params;
  const query = await searchParams;

  const board = await getBoard(slug, session);
  if (!board) notFound();

  /*
    Not a developer's screen.

    Hiding the tab is not the rule — this is. A screen somebody may not open
    answers as though it does not exist, rather than explaining itself, because a
    refusal that explains itself has told the reader the screen is there.
  */
  if (session.kind === "employee") notFound();

  const [requests, delivery] = await Promise.all([
    getRequests(board.project.id),
    getDelivery(board.project.id),
  ]);

  const isClient = session.kind === "client";

  /* The agreed change rounds, and whether they have started.

     Stated plainly on the screen for both sides. A client who does not know
     they have three changes will either not use them or be surprised by the
     fourth; and the number only starts counting once the project was actually
     delivered, because a change is a change to something that was built. */
  const changesLeft = Math.max(0, delivery.changeLimit - delivery.changesUsed);

  const open = requests.filter(
    (request) => request.status === "submitted" || request.status === "under_review",
  );
  const answered = requests.filter(
    (request) => request.status !== "submitted" && request.status !== "under_review",
  );

  /*
    The answered list pages; the open one does not.

    Open requests are the work — a client waiting for an answer must not be on
    page two, and there are never many at once by definition. Answered ones are
    the archive, and that grows for the life of the project.
  */
  const request = requestedPage(query, PAGE_SIZE);
  const pagedAnswered = resolve(
    answered.slice(request.from, request.to + 1),
    answered.length,
    request,
  );

  return (
    <div className="mx-auto w-full max-w-3xl">
      <h1 className="text-2xl font-semibold">Requests</h1>

      <RoleNote role={session.kind} className="mt-4">
        {isClient
          ? "Ask for a change here and somebody will read it. It does not go straight onto the board — if it affects what was agreed we will say so before anything is built, which is how a fixed price stays a fixed price."
          : "What the client has asked for. Turning one into a task puts it on the board; answering without building it tells them where it stands. A no needs a reason — the database refuses one without."}
      </RoleNote>

      {/* ---------------------------------------------------------------- */}
      <section className="mt-6 rounded-2xl border border-border bg-surface p-5">
        <h2 className="text-sm font-semibold">
          {delivery.delivered ? "Delivered — changes are open" : "Still being built"}
        </h2>

        <p className="measure mt-2 text-sm leading-relaxed text-text-muted">
          {delivery.delivered ? (
            <>
              Everybody on this project has marked their part done
              {delivery.deliveredAt ? ` (${formatDate(delivery.deliveredAt)})` : ""}.
              {delivery.changeLimit > 0 ? (
                <>
                  {" "}
                  {changesLeft} of the {delivery.changeLimit} agreed change
                  {delivery.changeLimit === 1 ? "" : "s"}{" "}
                  {changesLeft === 1 ? "is" : "are"} left.
                </>
              ) : (
                <> No change rounds were included, so anything further is quoted separately.</>
              )}
            </>
          ) : (
            <>
              {delivery.members.filter((member) => member.completedAt).length} of{" "}
              {delivery.members.length || "no"} people on this project have marked
              their part done. Until everybody has, anything asked for here is part
              of agreeing what to build rather than a change to it — so nothing is
              counted against the change allowance.
            </>
          )}
        </p>

        {delivery.changeTerms && (
          <p className="measure mt-2 text-xs text-text-subtle">{delivery.changeTerms}</p>
        )}
      </section>

      {isClient && (
        <section className="mt-8 rounded-2xl border border-border bg-surface p-6">
          <h2 className="text-base font-semibold">Ask for something</h2>
          <AskForm projectId={board.project.id} />
        </section>
      )}

      <section className="mt-10">
        <h2 className="text-base font-semibold">
          {isClient ? "Waiting on us" : "Waiting on an answer"}
          <span className="ml-2 font-mono text-xs text-text-subtle">{open.length}</span>
        </h2>

        {open.length === 0 ? (
          <p className="mt-4 rounded-2xl border border-dashed border-border bg-surface-2/40 p-6 text-sm leading-relaxed text-text-muted">
            {isClient ? "Nothing outstanding." : "Nothing waiting. That is the state this page should usually be in."}
          </p>
        ) : (
          <ul className="mt-4 space-y-4">
            {open.map((request) => (
              <li key={request.id} className="rounded-2xl border border-border bg-surface p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <h3 className="font-medium">{request.title}</h3>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={REQUEST_TONE[request.status]}>
                      {REQUEST_STATUS_LABEL[request.status]}
                    </Badge>
                    {/*
                      A week is when a client concludes they were ignored.
                      Marked rather than left to be worked out from a date.
                    */}
                    {!isClient && request.waitingDays >= 7 && (
                      <Badge tone="danger">Waiting {request.waitingDays} days</Badge>
                    )}
                  </div>
                </div>

                {request.description && (
                  <p className="measure mt-2 text-sm leading-relaxed text-text-muted">
                    {request.description}
                  </p>
                )}

                <p className="mt-3 flex flex-wrap items-center gap-3 text-xs text-text-subtle">
                  <span>Sent {formatDate(request.created_at)}</span>
                  {/*
                    A request is a conversation, not a form. The thread is where
                    "what do you mean by that" happens — which used to happen on
                    the phone, leaving the decision on the board with no trace of
                    why it was made.
                  */}
                  <Link
                    href={`/request/${request.id}`}
                    className="text-accent underline-offset-2 hover:underline"
                  >
                    Open the conversation
                  </Link>
                </p>

                {!isClient && (
                  <AnswerForm
                    requestId={request.id}
                    projectId={board.project.id}
                    title={request.title}
                  />
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      {answered.length > 0 && (
        <section className="mt-12">
          <h2 className="text-base font-semibold">Answered</h2>

          <ul className="mt-4 space-y-3">
            {pagedAnswered.rows.map((request) => (
              <li key={request.id} className="rounded-xl border border-border bg-surface p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <span className="font-medium">{request.title}</span>
                  <Badge tone={REQUEST_TONE[request.status]}>
                    {REQUEST_STATUS_LABEL[request.status]}
                  </Badge>
                </div>

                {/*
                  A declined request always carries a reason — the table refuses
                  one without — so this is never an empty box where an
                  explanation should be.
                */}
                {request.review_note && (
                  <div className="mt-3 rounded-lg bg-surface-2 px-3 py-2 text-sm">
                    <span className="font-medium">Our answer: </span>
                    {request.review_note}
                  </div>
                )}

                {request.is_scope_change && (
                  <p className="mt-3 text-xs text-warning">
                    This changes what was agreed, so it is priced separately.
                  </p>
                )}

                {/*
                  Answered is not finished.

                  The conversation stays open on a request that has been agreed
                  or turned down — that is exactly when somebody asks "what did
                  we mean by that", and sending them to email for it is how the
                  answer ends up somewhere nobody else can find it.
                */}
                <p className="mt-3 flex flex-wrap items-center gap-3 text-xs text-text-subtle">
                  {request.change_number !== null && (
                    <span>Counted as change {request.change_number}</span>
                  )}
                  <Link
                    href={`/request/${request.id}`}
                    className="text-accent underline-offset-2 hover:underline"
                  >
                    Open the conversation
                  </Link>
                </p>
              </li>
            ))}
          </ul>

          <Pagination
            paged={pagedAnswered}
            pathname={`/p/${slug}/requests`}
            query={query}
            className="mt-6"
          />
        </section>
      )}
    </div>
  );
}
