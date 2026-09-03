import { ChatPanes } from "@/components/chat/chat-panes";
import { ConversationList } from "@/components/chat/conversation-list";
import { requireMenuOrClient } from "@/lib/auth/session";
import { getConversations } from "@/lib/queries/chat";

/**
 * Chat, as one screen.
 *
 * ---------------------------------------------------------------------------
 * **The list is a layout, not a page.**
 *
 * It used to be a page of its own: tap a conversation, the list disappears,
 * read, press back, the list comes back. That is two screens for one activity,
 * and it means the whole list is refetched every time somebody moves between
 * threads.
 *
 * As a layout it is fetched once and stays mounted, so switching conversations
 * changes only the right-hand pane — no flash, no scroll position lost, and the
 * unread counts beside every other thread stay on screen while you read one.
 *
 * **On a phone it is still two screens**, because 360 pixels cannot hold both.
 * `ChatPanes` decides which one is showing from the route, so it is the same
 * markup either way rather than two layouts to keep in step.
 *
 * ---------------------------------------------------------------------------
 * **`requireMenuOrClient`, not `requireMenu`.**
 *
 * This was `requireMenu("chat")`, which requires a staff row — and a client
 * has none. So a client could be added to a thread, be notified about every
 * message in it, and have no way to open it. The database was letting them in
 * and the route was turning them away.
 */
export default async function ChatLayout({ children }: { children: React.ReactNode }) {
  const session = await requireMenuOrClient("chat");
  const conversations = await getConversations();

  return (
    <ChatPanes
      list={<ConversationList conversations={conversations} me={session.name} />}
    >
      {children}
    </ChatPanes>
  );
}
