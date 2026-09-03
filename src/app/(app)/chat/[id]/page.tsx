import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { ThreadView } from "@/components/chat/thread-view";
import { requireMenuOrClient } from "@/lib/auth/session";
import { getConversations, getThread } from "@/lib/queries/chat";

type Params = { params: Promise<{ id: string }> };

export const metadata: Metadata = { title: "Conversation" };

/**
 * One conversation.
 *
 * ---------------------------------------------------------------------------
 * **Three bands, and only the middle one scrolls.** The heading stays, the
 * message box stays, and the messages move between them. The whole page used to
 * scroll instead, which meant a long thread pushed the box you type in off the
 * bottom of the screen — so replying began with scrolling to find where.
 *
 * **A thread you are not in is not found, rather than refused.** `getThread`
 * returns null because row-level security returned no row — so this cannot tell
 * a stranger that the conversation exists, which a "you are not allowed"
 * message would.
 *
 * **Every message shows the name stored on it**, not one looked up now. A join
 * returns null the day that person leaves, and a conversation that forgets who
 * said what is not a record of anything.
 */
export default async function ThreadPage({ params }: Params) {
  const session = await requireMenuOrClient("chat");
  const { id } = await params;

  /* The thread, and everywhere a message from it could be forwarded to. Read
     together — neither depends on the other. */
  const [thread, conversations] = await Promise.all([
    getThread(id),
    getConversations(),
  ]);

  if (!thread) notFound();

  const title =
    thread.conversation.title ??
    thread.conversation.projectName ??
    thread.people.filter((person) => person !== session.name).join(", ") ??
    "Conversation";

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex shrink-0 items-center gap-3 border-b border-border px-4 py-3">
        {/* The way back to the list, on a phone. On a desktop the list is
            already beside this and a back link would go nowhere useful. */}
        <Link
          href="/chat"
          aria-label="Back to conversations"
          className="rounded-lg p-1.5 text-text-muted transition-colors hover:bg-surface-2 hover:text-text lg:hidden"
        >
          <ArrowLeft className="size-5" aria-hidden />
        </Link>

        <div className="min-w-0">
          <h1 className="truncate text-base font-semibold">{title}</h1>
          <p className="truncate text-xs text-text-subtle">{thread.people.join(" · ")}</p>
        </div>
      </header>

      <ThreadView
        conversationId={thread.conversation.id}
        messages={thread.messages}
        me={session.name}
        isAdmin={session.kind === "admin"}
        conversations={conversations}
      />
    </div>
  );
}
