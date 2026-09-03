"use client";

import { useSelectedLayoutSegment } from "next/navigation";
import { cn } from "@/lib/utils";

/**
 * Two panes on a desktop, one at a time on a phone.
 *
 * ---------------------------------------------------------------------------
 * **Which one shows is read from the route, not from state.**
 *
 * `useSelectedLayoutSegment()` is null at `/chat` and the conversation's id at
 * `/chat/[id]`. So the back button, a shared link and a refresh all land on the
 * same pane, and there is no piece of state that can disagree with the address
 * bar.
 *
 * A `useState` version would have been shorter and would have shown the list
 * again after every refresh of an open thread.
 *
 * ---------------------------------------------------------------------------
 * **`min-h-0` on both panes is load-bearing.**
 *
 * A flex child's default `min-height: auto` means it refuses to shrink below
 * its content — so a long thread makes the pane taller than the screen, the
 * page scrolls instead of the pane, and the message box ends up below the fold.
 * `min-h-0` is what lets the pane be the height of the screen and the messages
 * scroll inside it, which is the whole point of this layout.
 */
export function ChatPanes({
  list,
  children,
}: {
  list: React.ReactNode;
  children: React.ReactNode;
}) {
  const open = useSelectedLayoutSegment();

  return (
    <div className="flex h-full min-h-0 overflow-hidden rounded-2xl border border-border bg-surface">
      <aside
        className={cn(
          "min-h-0 shrink-0 flex-col overflow-y-auto border-border",
          // Beside the thread on a desktop; instead of it on a phone.
          "lg:flex lg:w-80 lg:border-r",
          open ? "hidden w-full lg:flex" : "flex w-full",
        )}
      >
        {list}
      </aside>

      <div
        className={cn(
          "min-w-0 min-h-0 flex-1 flex-col",
          open ? "flex" : "hidden lg:flex",
        )}
      >
        {children}
      </div>
    </div>
  );
}
