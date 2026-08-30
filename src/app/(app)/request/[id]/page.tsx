import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, EyeOff, Lock } from "lucide-react";
import { Badge } from "@/components/admin/badge";
import { MessageForm } from "@/components/requests/message-form";
import { RoleNote } from "@/components/role-note";
import { REQUEST_STATUS_LABEL, REQUEST_TONE } from "@/lib/labels";
import { requireSession } from "@/lib/auth/session";
import { getRequestThread } from "@/lib/queries/requests";
import { cn, formatDate } from "@/lib/utils";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  await requireSession();
  const { id } = await params;
  const thread = await getRequestThread(id);
  return { title: thread?.request.title ?? "Request" };
}

/**
 * One request, as the conversation it actually is.
 *
 * The owner's rule, 2026-08-30: before a request is approved it is a chat
 * between the client and whoever runs the project, and **no developer sees it**.
 * That is not enforced on this page — the row policy on `client_requests` hands
 * a developer nothing until `approved_at` is set, so an unapproved request
 * answers "not found" for them exactly as an address nobody has ever used
 * would.
 *
 * What this page adds is the part a policy cannot: saying, to each of the three
 * people who can open it, what they are looking at and what happens next.
 */
export default async function RequestPage({ params }: Props) {
  const session = await requireSession();
  const { id } = await params;

  const thread = await getRequestThread(id);
  if (!thread) notFound();

  const { request, project, messages } = thread;
  const isStaff = Boolean(session.staff);
  const isAdmin = session.kind === "admin";
  const approved = Boolean(request.approved_at);

  return (
    <div className="mx-auto w-full max-w-3xl">
      <Link
        href={`/p/${project.slug}/requests`}
        className="inline-flex items-center gap-2 text-sm text-text-muted hover:text-text"
      >
        <ArrowLeft className="size-4" aria-hidden />
        {project.name}
      </Link>

      <header className="mt-4">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={REQUEST_TONE[request.status]}>
            {REQUEST_STATUS_LABEL[request.status]}
          </Badge>
          {request.is_urgent && <Badge tone="danger">Client says urgent</Badge>}
          {request.change_number !== null && (
            <Badge tone="accent">Change {request.change_number}</Badge>
          )}
        </div>

        <h1 className="mt-3 text-2xl font-semibold">{request.title}</h1>
        <p className="mt-1 text-xs text-text-subtle">
          Raised {formatDate(request.created_at)}
        </p>
      </header>

      {request.description && (
        <p className="measure mt-6 whitespace-pre-line text-sm leading-relaxed">
          {request.description}
        </p>
      )}

      {request.is_urgent && request.urgency_reason && (
        <p className="measure mt-4 rounded-xl bg-danger-soft px-4 py-3 text-sm text-danger">
          <span className="font-medium">Why it is urgent: </span>
          {request.urgency_reason}
        </p>
      )}

      {/* ------------------------------------------------------------------ */}
      <RoleNote role={session.kind} className="mt-6">
        {session.kind === "client"
          ? approved
            ? "This has been agreed and is with the team. Anything else you think of can go in below."
            : "This is with us and is being read. Nothing has been agreed yet — say anything that would help us understand it."
          : isAdmin
            ? approved
              ? "Agreed. The team can see this one."
              : "Not approved yet, so nobody on the team can see this. It is a conversation between you and the client until you decide it is work."
            : "This has been agreed, which is why you can see it. Anything not yet agreed stays between the client and an admin."}
      </RoleNote>

      {!approved && isAdmin && (
        <p className="measure mt-4 flex items-start gap-2 rounded-xl border border-border bg-surface-2 px-4 py-3 text-sm text-text-muted">
          <Lock className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>
            Approving this is done in the internal panel, where the change
            allowance and the money live. This screen is the conversation.
          </span>
        </p>
      )}

      {/* ------------------------------------------------------------------ */}
      <section className="mt-8">
        <h2 className="text-base font-semibold">
          Conversation
          <span className="ml-2 font-mono text-xs text-text-subtle">{messages.length}</span>
        </h2>

        {messages.length === 0 ? (
          <p className="mt-3 text-sm text-text-muted">
            Nothing said yet. The first message goes below.
          </p>
        ) : (
          <ul className="mt-4 space-y-4">
            {messages.map((message) => (
              <li
                key={message.id}
                className={cn(
                  "rounded-xl border p-4",
                  message.is_internal
                    ? "border-warning/40 bg-warning-soft"
                    : message.client_user_id
                      ? "border-border bg-surface-2"
                      : "border-border bg-surface",
                )}
              >
                <p className="flex flex-wrap items-center gap-2 text-xs text-text-subtle">
                  <span className="font-medium text-text">{message.author_name}</span>
                  {message.client_user_id && <span>· client</span>}
                  <span>· {formatDate(message.created_at)}</span>
                  {message.is_internal && (
                    <span className="inline-flex items-center gap-1 text-warning">
                      <EyeOff className="size-3" aria-hidden />
                      team only
                    </span>
                  )}
                </p>

                <p className="measure mt-2 whitespace-pre-line text-sm leading-relaxed">
                  {message.body}
                </p>
              </li>
            ))}
          </ul>
        )}

        <div className="mt-6 rounded-2xl border border-border bg-surface p-5">
          <MessageForm
            requestId={request.id}
            canBeInternal={isStaff}
            placeholder={
              session.kind === "client"
                ? "Anything that would help us understand what you need…"
                : "Reply, or ask what they meant…"
            }
          />
        </div>
      </section>
    </div>
  );
}
