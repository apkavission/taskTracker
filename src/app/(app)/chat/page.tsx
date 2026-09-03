import type { Metadata } from "next";
import dynamic from "next/dynamic";

export const metadata: Metadata = { title: "Chat" };

/**
 * The right-hand pane, before anybody has picked a conversation.
 *
 * ---------------------------------------------------------------------------
 * The list of conversations used to be here. It is now the layout, so it stays
 * mounted while you move between threads — no refetch, no flash, and the unread
 * counts on every other thread stay visible while you read one.
 *
 * **On a phone this is never seen.** `ChatPanes` shows the list instead when no
 * conversation is open. So this is the desktop's empty half.
 *
 * **It draws rather than explains.** An envelope crossing from one person to
 * another says what this screen is for without asking anybody to read a
 * sentence they will read once and never again.
 */
const MessageInFlight = dynamic(
  () =>
    import("@/components/chat/message-in-flight").then((module) => module.MessageInFlight),
  {
    /*
      Loaded only when this pane is shown, which is exactly when nothing else
      is happening. three.js is a large dependency and every other screen in
      the application — including every open conversation — would otherwise
      pay for a decoration it never draws.

      A blank box of the same height while it arrives, so nothing jumps.
    */
    loading: () => <div className="h-56 w-full max-w-lg" />,
  },
);

export default function ChatPage() {
  return (
    <div className="flex h-full flex-col items-center justify-center px-8 text-center">
      {/*
        Named, even though the name is not drawn.

        This pane is deliberately wordless — a picture and two sentences — and
        the conversation list beside it lives in the layout. The result was a
        screen with no heading of any kind: somebody arriving here with a screen
        reader was told the page is called nothing at all. `sr-only` gives it a
        name without putting a title on a screen whose whole point is that it is
        quiet.
      */}
      <h1 className="sr-only">Chat</h1>

      <MessageInFlight />

      <p className="mt-2 text-sm font-medium text-text">Pick a conversation to read it.</p>

      <p className="mt-2 max-w-sm text-xs leading-relaxed text-text-subtle">
        Ask the question that is holding the work up. A client&rsquo;s thread
        reaches whoever holds their project, never a developer directly — so
        nobody is answering for work that is not theirs.
      </p>
    </div>
  );
}
