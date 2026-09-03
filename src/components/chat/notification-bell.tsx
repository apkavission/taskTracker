"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Bell } from "lucide-react";
import type { NotificationRow } from "@/types/database";
import { cn } from "@/lib/utils";

/**
 * What has happened, as opposed to what is waiting on you.
 *
 * ---------------------------------------------------------------------------
 * **Why this is not the same control as "Waiting", which is also a bell.**
 *
 * They answer different questions and they clear differently.
 *
 * *Waiting* counts rows that are genuinely still stuck — a handover nobody has
 * accepted, leave nobody has decided. It is derived, there is nothing to mark
 * read, and it goes down only when the work is actually done.
 *
 * *This* is a record that something happened. Somebody wrote in a thread. It is
 * true whether or not there is anything left to do about it, and it clears by
 * being looked at.
 *
 * Merging them would make one number that means neither: either work would
 * vanish from the count because somebody glanced at a message, or a message
 * you have read would keep claiming work is outstanding. So the bell belongs
 * here — that is what a bell means everywhere else — and "Waiting" keeps its
 * label and takes an inbox tray, which is what it actually is.
 *
 * ---------------------------------------------------------------------------
 * **The unread count is rendered on the server.** It arrives with the page, so
 * there is no moment where the header says nothing and then flickers to three.
 * Opening the panel marks them read through a Server Action.
 */
export function NotificationBell({
  notifications,
  onOpen,
}: {
  notifications: NotificationRow[];
  /** Marks everything read. Called once, when the panel is first opened. */
  onOpen: () => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [cleared, setCleared] = useState(false);
  const panel = useRef<HTMLDivElement>(null);

  const unread = notifications.filter((row) => row.read_at === null).length;
  const showing = cleared ? 0 : unread;

  /*
    Escape closes it, and so does a click anywhere else.

    Both are bound only while it is open. A document listener that lives for
    the life of the page runs on every click in the application to decide it
    has nothing to do.
  */
  useEffect(() => {
    if (!open) return;

    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }

    function onClick(event: MouseEvent) {
      if (!panel.current?.contains(event.target as Node)) setOpen(false);
    }

    document.addEventListener("keydown", onKey);
    // `click` rather than `mousedown`: pressing down inside and releasing
    // outside — the end of a text selection — should not close it.
    document.addEventListener("click", onClick);

    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("click", onClick);
    };
  }, [open]);

  async function toggle() {
    const next = !open;
    setOpen(next);

    if (next && unread > 0 && !cleared) {
      /*
        Marked read as it opens, not on the way out.

        Optimistically, too: the count goes to nothing immediately rather than
        after a round trip, because the person has by then read them and a
        badge that lingers reads as broken. If the write fails they are marked
        read again the next time it is opened — the cost of being wrong here is
        one repeated notification, so it is not worth a spinner.
      */
      setCleared(true);
      await onOpen();
    }
  }

  return (
    <div className="relative" ref={panel}>
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        aria-label={
          showing === 0
            ? "Notifications, nothing new"
            : `Notifications, ${showing} new`
        }
        data-testid="notifications-button"
        className={cn(
          "relative inline-flex items-center rounded-lg p-2 transition-colors",
          showing > 0
            ? "text-accent hover:bg-accent-soft"
            : "text-text-muted hover:bg-surface-2 hover:text-text",
        )}
      >
        <Bell className="size-4" aria-hidden />
        {showing > 0 && (
          <span
            data-testid="notifications-count"
            className="absolute -right-0.5 -top-0.5 min-w-4 rounded-full bg-accent px-1 text-[10px] font-medium leading-4 tabular-nums text-accent-fg"
          >
            {showing > 9 ? "9+" : showing}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Notifications"
          className="absolute right-0 top-full z-50 mt-2 w-80 max-w-[calc(100vw-2rem)] overflow-hidden rounded-xl border border-border bg-surface shadow-lg"
        >
          <p className="border-b border-border px-4 py-3 text-sm font-medium text-text">
            Notifications
          </p>

          {notifications.length === 0 ? (
            <p className="px-4 py-6 text-sm text-text-muted">
              Nothing yet. This is where you will hear about messages.
            </p>
          ) : (
            <ul className="max-h-96 divide-y divide-border overflow-y-auto">
              {notifications.map((row) => (
                <li key={row.id}>
                  <Item row={row} onFollow={() => setOpen(false)} />
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */

/**
 * One notification, a link when it points somewhere.
 *
 * `link` is nullable and a notification without one is still worth showing —
 * "your leave was approved" needs no destination. Wrapping that in an anchor to
 * nowhere would give a keyboard user something to land on that does nothing.
 */
function Item({ row, onFollow }: { row: NotificationRow; onFollow: () => void }) {
  const body = (
    <>
      <span className="block text-sm font-medium text-text">{row.title}</span>
      {row.body && <span className="mt-0.5 block text-sm text-text-muted">{row.body}</span>}
      <span className="mt-1 block text-xs text-text-subtle">{when(row.created_at)}</span>
    </>
  );

  if (!row.link) return <div className="px-4 py-3">{body}</div>;

  return (
    <Link
      href={row.link}
      onClick={onFollow}
      className="block px-4 py-3 transition-colors hover:bg-surface-2"
    >
      {body}
    </Link>
  );
}

/**
 * How long ago, in words.
 *
 * A timestamp is the wrong answer to "is this new?" — the only question anybody
 * asks of a notification list. Anything past a week gets a date, because "9
 * days ago" is not more useful than the day it was.
 */
function when(iso: string): string {
  const minutes = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);

  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes}m ago`;
  if (minutes < 60 * 24) return `${Math.floor(minutes / 60)}h ago`;
  if (minutes < 60 * 24 * 7) return `${Math.floor(minutes / (60 * 24))}d ago`;

  return new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short" });
}
