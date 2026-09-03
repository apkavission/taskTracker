"use client";

import Link from "next/link";
import { useSelectedLayoutSegment } from "next/navigation";
import type { ConversationSummary } from "@/lib/queries/chat";
import { cn } from "@/lib/utils";

/**
 * The list of conversations, down the side.
 *
 * ---------------------------------------------------------------------------
 * **A client component only so it can mark which one is open.**
 *
 * The data is fetched on the server and handed down. The one thing this needs
 * the browser for is `useSelectedLayoutSegment()` — which conversation the
 * child route is showing — and a layout has no other way to know. Doing it with
 * `usePathname` would work too and would break the day the route gains a
 * suffix; the segment is the route's own answer.
 */
export function ConversationList({
  conversations,
  me,
}: {
  conversations: ConversationSummary[];
  /** The signed-in person's name, so a direct thread is named by the other. */
  me: string;
}) {
  const open = useSelectedLayoutSegment();

  if (conversations.length === 0) {
    return (
      <p className="p-4 text-sm leading-relaxed text-text-muted">
        No conversations yet. One is started for you when somebody adds you to a
        project thread, or when a colleague writes to you.
      </p>
    );
  }

  return (
    <ul className="divide-y divide-border">
      {conversations.map((conversation) => {
        const current = open === conversation.id;

        return (
          <li key={conversation.id}>
            <Link
              href={`/chat/${conversation.id}`}
              aria-current={current ? "page" : undefined}
              className={cn(
                "block px-4 py-3 transition-colors",
                current ? "bg-accent-soft" : "hover:bg-surface-2",
              )}
            >
              <div className="flex items-baseline justify-between gap-2">
                <p
                  className={cn(
                    "min-w-0 truncate",
                    conversation.unread > 0 ? "font-semibold" : "font-medium",
                  )}
                >
                  {name(conversation, me)}
                </p>

                {conversation.lastAt && (
                  <span className="shrink-0 text-xs text-text-subtle">
                    {when(conversation.lastAt)}
                  </span>
                )}
              </div>

              {conversation.projectName && (
                <p className="mt-0.5 truncate text-xs text-text-subtle">
                  {conversation.projectName}
                </p>
              )}

              <div className="mt-1 flex items-center justify-between gap-2">
                <p
                  className={cn(
                    "min-w-0 truncate text-sm",
                    conversation.unread > 0 ? "text-text" : "text-text-muted",
                  )}
                >
                  {conversation.lastMessage ?? "Nothing said yet."}
                </p>

                {conversation.unread > 0 && (
                  <span className="shrink-0 rounded-full bg-accent px-2 py-0.5 text-xs font-medium text-accent-fg">
                    {conversation.unread}
                  </span>
                )}
              </div>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/* -------------------------------------------------------------------------- */

/**
 * What to call a conversation.
 *
 * A group has a title. A project thread is the project. A direct one is the
 * other person — which means dropping yourself from the list, because "Nitish
 * Kumar and Rahul Kumar" is not what Rahul calls this thread.
 */
function name(
  conversation: Pick<ConversationSummary, "kind" | "title" | "projectName" | "people">,
  me: string,
): string {
  if (conversation.title) return conversation.title;
  if (conversation.kind === "project" && conversation.projectName) {
    return conversation.projectName;
  }

  const others = conversation.people.filter((person) => person !== me);
  return others.length > 0 ? others.join(", ") : "Just you, so far";
}

/**
 * The time on a row: a clock today, a day this week, a date before that.
 *
 * The same shape every messaging application uses, because the question a list
 * answers is "is this recent", not "exactly when was this".
 */
function when(iso: string): string {
  const at = new Date(iso);
  const now = new Date();

  const sameDay =
    at.getDate() === now.getDate() &&
    at.getMonth() === now.getMonth() &&
    at.getFullYear() === now.getFullYear();

  if (sameDay) {
    return at.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  }

  const days = Math.floor((now.getTime() - at.getTime()) / 86_400_000);
  if (days < 7) return at.toLocaleDateString(undefined, { weekday: "short" });

  return at.toLocaleDateString(undefined, { day: "numeric", month: "short" });
}
