import type { Metadata } from "next";
import { TaskHistory } from "@/components/board/task-history";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Lock } from "lucide-react";
import { Badge } from "@/components/admin/badge";
import { AnswerTransfer } from "@/components/board/answer-transfer";
import { AssignForm } from "@/components/board/assign-form";
import { TimeLog } from "@/components/board/time-log";
import { TransferForm } from "@/components/board/transfer-form";
import { CommentForm } from "@/components/board/comment-form";
import { TASK_PRIORITY_LABEL, TASK_STATUS_LABEL, TASK_TONE } from "@/lib/labels";
import { requireSession } from "@/lib/auth/session";
import { today } from "@/lib/queries/day";
import { getBoard, getColleagues, getTask } from "@/lib/queries/work";
import { formatDate } from "@/lib/utils";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  await requireSession();
  const detail = await getTask(id);
  return { title: detail?.task.title ?? "Task" };
}

/**
 * One task, and the conversation on it.
 *
 * This is where the three roles are most visible, and where the difference is
 * carried by the database rather than by this file:
 *
 *   - An internal task does not exist for a client. Not hidden — the policy on
 *     `portal.tasks` means the row never arrives, so this page answers
 *     "not found" exactly as it would for an address nobody has ever used.
 *   - Internal comments are filtered the same way, by `is_internal` in the
 *     policy. **There is no condition in this file that hides them**, which is
 *     the point: a condition can be forgotten, and the forgetting is invisible.
 *   - Estimates and hours are not shown to a client, and that one *is* decided
 *     here — it is presentation rather than protection, and it is said so.
 */
export default async function TaskPage({ params }: Props) {
  const session = await requireSession();
  const { id } = await params;

  const detail = await getTask(id);
  if (!detail) notFound();

  const { task, project, comments, transfers, time, history, assignees } = detail;
  const isClient = session.kind === "client";
  const isAdmin = session.kind === "admin";

  // The team on this project, for the assign control. A client never gets one.
  const board = isClient ? null : await getBoard(project.slug, session);

  const mine = Boolean(session.staff && task.assignee?.id === session.staff.id);
  const openTransfer = transfers.find((entry) => entry.status === "pending") ?? null;
  const offeredToMe = Boolean(
    session.staff && openTransfer && openTransfer.toId === session.staff.id,
  );

  /* Only fetched when there is a control that needs it — the list is everybody
     on staff, and a page that is only being read should not ask for it. */
  const colleagues =
    session.staff && mine && !openTransfer ? await getColleagues(session.staff.id) : [];

  return (
    <div className="mx-auto w-full max-w-3xl">
      <Link
        href={`/p/${project.slug}`}
        className="inline-flex items-center gap-2 text-sm text-text-muted hover:text-text"
      >
        <ArrowLeft className="size-4" aria-hidden />
        {project.name}
      </Link>

      <header className="mt-4">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={TASK_TONE[task.status]}>{TASK_STATUS_LABEL[task.status]}</Badge>
          {task.priority !== "normal" && (
            <Badge tone={task.priority === "urgent" ? "danger" : "warning"}>
              {TASK_PRIORITY_LABEL[task.priority]}
            </Badge>
          )}
          {!isClient && !task.is_client_visible && <Badge>Internal</Badge>}
        </div>

        <h1 className="mt-3 text-2xl font-semibold">{task.title}</h1>
      </header>

      {task.status === "blocked" && task.blocked_reason && (
        <p className="mt-6 rounded-xl bg-danger-soft px-4 py-3 text-sm text-danger">
          <span className="font-medium">Blocked: </span>
          {task.blocked_reason}
        </p>
      )}

      {task.description && (
        <p className="measure mt-6 whitespace-pre-line text-sm leading-relaxed">
          {task.description}
        </p>
      )}

      <dl className="mt-8 grid grid-cols-2 gap-4 rounded-2xl border border-border bg-surface p-5 text-sm sm:grid-cols-4">
        {/*
          Everybody on it, and who gave it to them.

          A task can belong to two people, so naming one of them is how the
          other stops thinking it is theirs. "by X" is the owner's
          question — who assigned this — answered where somebody is already
          looking at the task rather than on a report.
        */}
        <Fact
          label="Assigned to"
          value={
            assignees.length === 0
              ? "Nobody"
              : assignees
                  .map((person) =>
                    person.assignedBy
                      ? `${person.name} (by ${person.assignedBy})`
                      : person.name,
                  )
                  .join(", ")
          }
        />
        <Fact label="Due" value={task.due_date ? formatDate(task.due_date) : "Not set"} />
        {/*
          Hours are ours. On a fixed-price job a client who can see them ends up
          negotiating them, and they were never part of what was agreed. This is
          presentation rather than protection — the number is in the row — and
          saying so is better than implying a guarantee that is not there.
        */}
        {!isClient && (
          <Fact
            label="Estimate"
            value={task.estimate_hours !== null ? `${task.estimate_hours}h` : "None"}
          />
        )}
        {!isClient && <Fact label="Logged" value={`${task.logged_hours}h`} />}
      </dl>

      {/*
        Three different controls, and which one you get is which role you are.

        An **admin** gives the work to somebody. A **developer** who holds it can
        offer it on, with a reason. Whoever is being offered it answers, once.
        Nobody takes work and nobody drops it — that is the owner's rule, and the
        shapes here are what make it visible rather than something to be
        discovered by pressing a button that fails.
      */}
      {isAdmin && board?.canWork && (
        <div className="mt-4 rounded-2xl border border-border bg-surface p-5">
          <AssignForm
            taskId={task.id}
            team={board.team.map((p) => ({ id: p.id, full_name: p.full_name }))}
            assigneeId={task.assignee?.id ?? null}
          />
        </div>
      )}

      {offeredToMe && openTransfer && (
        <div className="mt-4">
          <AnswerTransfer
            transferId={openTransfer.id}
            from={openTransfer.fromName}
            reason={openTransfer.reason}
          />
        </div>
      )}

      {!isClient && mine && !openTransfer && (
        <div className="mt-4 rounded-2xl border border-border bg-surface p-5">
          <TransferForm taskId={task.id} colleagues={colleagues} />
        </div>
      )}

      {openTransfer && !offeredToMe && (
        <p className="mt-4 rounded-2xl border border-border bg-surface-2 px-5 py-4 text-sm">
          <span className="font-medium">Waiting on {openTransfer.toName}. </span>
          {openTransfer.fromName} has offered this to them. It stays with{" "}
          {openTransfer.fromName} until they answer.
        </p>
      )}

      {/*
        Refused and accepted handovers stay on the record.

        A refusal with a reason is the most useful thing on this page three weeks
        later — it is the answer to "why is this still with you", written at the
        moment somebody knew it.
      */}
      {/*
        Every move, with the reason given at the time.

        Staff only. A client seeing "moved to Needs changes — validation is
        missing on the phone field" is being shown the inside of how the work
        is going, which is not what they agreed to buy.
      */}
      {!isClient && <TaskHistory events={history} />}

      {!isClient && transfers.some((entry) => entry.status !== "pending") && (
        <section className="mt-6">
          <h2 className="text-sm font-semibold text-text-muted">Handovers</h2>
          <ul className="mt-3 space-y-2">
            {transfers
              .filter((entry) => entry.status !== "pending")
              .map((entry) => (
                <li
                  key={entry.id}
                  className="rounded-xl border border-border bg-surface p-4 text-sm"
                >
                  <p className="font-medium">
                    {entry.fromName} → {entry.toName}
                    <span
                      className={
                        entry.status === "accepted"
                          ? "ml-2 text-success"
                          : "ml-2 text-danger"
                      }
                    >
                      {entry.status === "accepted" ? "accepted" : "refused"}
                    </span>
                    <span className="ml-2 text-xs font-normal text-text-subtle">
                      {formatDate(entry.responded_at ?? entry.created_at)}
                    </span>
                  </p>

                  <p className="measure mt-1 text-text-muted">{entry.reason}</p>

                  {entry.response_reason && (
                    <p className="measure mt-1 text-text-muted">
                      “{entry.response_reason}” — {entry.toName}
                    </p>
                  )}
                </li>
              ))}
          </ul>
        </section>
      )}

      {/*
        Time against this task, for staff only.

        Not the same thing as the day's write-up, and both are needed: the
        write-up answers "what did today go on" in somebody's own words, and this
        answers "how long did this take" — which is what the next estimate
        depends on. One table doing both jobs is how you get a system where
        either the days do not add up or nobody fills it in.
      */}
      {!isClient && session.staff && (
        <TimeLog
          taskId={task.id}
          today={today()}
          entries={time.map((entry) => ({
            id: entry.id,
            minutes: entry.minutes,
            note: entry.note,
            logged_on: entry.logged_on,
            person: entry.person,
            mine: entry.staff_id === session.staff?.id,
          }))}
        />
      )}

      <section className="mt-10">
        <h2 className="text-base font-semibold">
          Conversation
          <span className="ml-2 font-mono text-xs text-text-subtle">{comments.length}</span>
        </h2>

        {comments.length === 0 ? (
          <p className="mt-3 text-sm text-text-muted">Nothing said yet.</p>
        ) : (
          <ul className="mt-4 space-y-4">
            {comments.map((comment) => (
              <li
                key={comment.id}
                className={
                  comment.is_internal
                    ? "rounded-xl border border-warning/40 bg-warning-soft p-4"
                    : "rounded-xl border border-border bg-surface p-4"
                }
              >
                <div className="flex flex-wrap items-center gap-2 text-xs text-text-subtle">
                  <span className="font-medium text-text">
                    {comment.staff?.full_name ?? comment.client?.full_name ?? "Someone"}
                  </span>
                  {/*
                    Who said it, and on which side.

                    On a thread with both a client and the team in it, "Priya"
                    and "Rahul" are two names; which of them is the client is the
                    thing that changes how a sentence reads.
                  */}
                  <span className="rounded-full bg-surface-2 px-2 py-0.5 font-medium">
                    {comment.author_type === "client" ? "Client" : "Our team"}
                  </span>
                  <span>{formatDate(comment.created_at)}</span>
                  {comment.is_internal && (
                    <span className="inline-flex items-center gap-1 font-medium text-warning">
                      <Lock className="size-3" aria-hidden />
                      Internal — the client never sees this
                    </span>
                  )}
                </div>

                <p className="mt-2 whitespace-pre-line text-sm leading-relaxed">
                  {comment.body}
                </p>
              </li>
            ))}
          </ul>
        )}

        <div className="mt-6 rounded-2xl border border-border bg-surface p-5">
          <CommentForm taskId={task.id} canWriteInternal={!isClient} />
        </div>
      </section>
    </div>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-text-subtle">{label}</dt>
      <dd className="mt-0.5 font-medium">{value}</dd>
    </div>
  );
}
