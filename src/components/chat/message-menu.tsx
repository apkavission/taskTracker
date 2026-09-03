"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { BrandSpinner } from "@/components/brand/brand-loader";
import {
  ChevronDown,
  Copy,
  Forward,
  Info,
  Pencil,
  Pin,
  Reply,
  Smile,
  ShieldAlert,
  Star,
  Trash2,
} from "lucide-react";
import {
  deleteMessage,
  react,
  readReceipts,
  togglePin,
  toggleStar,
  type ReadReceipt,
} from "@/lib/actions/message-actions";
import { useToast } from "@/components/ui/toast";
import type { ActionState } from "@/lib/actions/state";
import type { ThreadMessage } from "@/lib/queries/chat";
import { cn } from "@/lib/utils";

/**
 * What you can do to one message.
 *
 * ---------------------------------------------------------------------------
 * **Nothing here decides whether an action is allowed.**
 *
 * Edit and Delete are offered on your own messages and refused by the database
 * once the other side has read it — and the refusal is shown as it is written:
 * "that message has already been read, so it cannot be changed."
 *
 * They are offered rather than hidden on purpose. Hiding them would mean
 * somebody looking for the edit button on a message they wrote a minute ago
 * finds nothing and no explanation. Being told why is the feature.
 *
 * **The quick reactions are the six everybody uses.** The full picker is one
 * more click behind "React", because a menu that opens onto two thousand emoji
 * is a menu nobody can use with a thumb.
 */

const QUICK = ["👍", "❤️", "😂", "😮", "😢", "🙏"];

export function MessageMenu({
  message,
  mine,
  isAdmin,
  onReply,
  onEdit,
  onForward,
  onAdminRemove,
}: {
  message: ThreadMessage;
  mine: boolean;
  /** Decided on the server. The database checks it again — this only
      decides whether the control is drawn. */
  isAdmin: boolean;
  onReply: () => void;
  onEdit: () => void;
  onForward: () => void;
  onAdminRemove: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [info, setInfo] = useState<ReadReceipt[] | null>(null);
  const [pending, start] = useTransition();
  const box = useRef<HTMLDivElement>(null);
  const toast = useToast();

  useEffect(() => {
    if (!open) return;

    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        setInfo(null);
      }
    }
    function onClick(event: MouseEvent) {
      if (!box.current?.contains(event.target as Node)) {
        setOpen(false);
        setInfo(null);
      }
    }

    document.addEventListener("keydown", onKey);
    document.addEventListener("click", onClick);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("click", onClick);
    };
  }, [open]);

  /** Runs a server action built from a FormData, and says what came back. */
  function run(
    action: (previous: never, data: FormData) => Promise<ActionState>,
    extra?: Record<string, string>,
  ) {
    const data = new FormData();
    data.set("message_id", message.id);
    for (const [key, value] of Object.entries(extra ?? {})) data.set(key, value);

    start(async () => {
      const result = await action(undefined as never, data);
      /* The database's own sentence, or the action's. Either way it is written
         to be read by a person — see the note in `message-actions.ts`. */
      if (result.message) toast(result.status === "error" ? "no" : "ok", result.message);
      setOpen(false);
    });
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(message.body);
      toast("ok", "Copied.");
    } catch {
      /* Denied, or an insecure origin. Saying so beats a silent no-op that
         leaves somebody pasting whatever was on the clipboard before. */
      toast("no", "Your browser would not let this page copy.");
    }
    setOpen(false);
  }

  return (
    <div className="relative" ref={box}>
      <button
        type="button"
        onClick={() => setOpen((was) => !was)}
        aria-expanded={open}
        aria-label="What you can do with this message"
        data-testid="message-menu-button"
        className={cn(
          "grid size-6 place-items-center rounded-full transition-all duration-150",
          "opacity-0 focus-visible:opacity-100 group-hover:opacity-100",
          open && "opacity-100",
          mine
            ? "text-accent-fg/70 hover:bg-black/10"
            : "text-text-subtle hover:bg-surface-3",
        )}
      >
        <ChevronDown className="size-4" aria-hidden />
      </button>

      {open && (
        <div
          role="menu"
          aria-label="Message actions"
          className={cn(
            "absolute z-50 mt-1 w-56 overflow-hidden rounded-xl border border-border bg-surface py-1 shadow-lg",
            "[animation:emoji-in_140ms_cubic-bezier(0.16,1,0.3,1)_both]",
            // Opens inward, so it never runs off the edge it is nearest to.
            mine ? "right-0 origin-top-right" : "left-0 origin-top-left",
          )}
        >
          {info ? (
            <Receipts message={message} receipts={info} onBack={() => setInfo(null)} />
          ) : (
            <>
              {/* The six people actually use. The rest are behind "React". */}
              <div className="flex justify-between px-2 pb-1.5 pt-1">
                {QUICK.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => run(react, { emoji })}
                    aria-label={`React with ${emoji}`}
                    className={cn(
                      "grid size-8 place-items-center rounded-full text-lg leading-none transition-transform",
                      "hover:scale-125 active:scale-95",
                      message.reactions.some((r) => r.mine && r.emoji === emoji) &&
                        "bg-accent-soft",
                    )}
                  >
                    {emoji}
                  </button>
                ))}
              </div>

              <div className="my-1 border-t border-border" />

              <Item icon={Reply} label="Reply" onClick={() => { onReply(); setOpen(false); }} />
              <Item icon={Copy} label="Copy" onClick={copy} />
              <Item
                icon={Smile}
                label="React"
                onClick={() => {
                  /* The quick row above is this menu's answer for most people.
                     "React" scrolls to it rather than opening a second picker
                     on top of an open menu, which on a phone is two panels
                     covering the message they are reacting to. */
                  box.current?.querySelector("button")?.focus();
                }}
              />
              <Item icon={Forward} label="Forward" onClick={() => { onForward(); setOpen(false); }} />
              <Item
                icon={Pin}
                label={message.pinned_at ? "Unpin" : "Pin"}
                onClick={() => run(togglePin)}
                busy={pending}
              />
              <Item
                icon={Star}
                label={message.starred ? "Remove from saved" : "Save"}
                onClick={() => run(toggleStar)}
                busy={pending}
              />
              <Item
                icon={Info}
                label="Message info"
                onClick={async () => {
                  const receipts = await readReceipts(message.id);
                  setInfo(receipts);
                }}
              />

              {mine && !message.deleted_at && (
                <>
                  <div className="my-1 border-t border-border" />
                  <Item icon={Pencil} label="Edit" onClick={() => { onEdit(); setOpen(false); }} />
                  <Item
                    icon={Trash2}
                    label="Delete"
                    tone="danger"
                    onClick={() => run(deleteMessage)}
                    busy={pending}
                  />
                </>
              )}

              {/*
                The admin door, kept visibly apart.

                Somebody else's message, and one the ordinary rules protect
                once it has been read. It asks for a reason and the thread
                afterwards says who removed it — so an admin taking something
                down can never be mistaken for its author deleting it.
              */}
              {isAdmin && !mine && !message.deleted_at && (
                <>
                  <div className="my-1 border-t border-border" />
                  <p className="px-3.5 pb-1 pt-1.5 text-[11px] font-medium uppercase tracking-wide text-text-subtle">
                    Admin
                  </p>
                  <Item
                    icon={ShieldAlert}
                    label="Remove for everyone"
                    tone="danger"
                    onClick={() => {
                      onAdminRemove();
                      setOpen(false);
                    }}
                  />
                </>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */

function Item({
  icon: Icon,
  label,
  onClick,
  tone,
  busy,
}: {
  icon: typeof Reply;
  label: string;
  onClick: () => void;
  tone?: "danger";
  busy?: boolean;
}) {
  return (
    <button
      type="button"
      role="menuitem"
      onClick={onClick}
      disabled={busy}
      className={cn(
        "flex w-full items-center gap-3 px-3.5 py-2 text-left text-sm transition-colors",
        "disabled:opacity-50",
        tone === "danger"
          ? "text-danger hover:bg-danger-soft"
          : "text-text hover:bg-surface-2",
      )}
    >
      {/* The icon becomes the spinner, so the row keeps its shape and the
          label stays where the eye already is. */}
      {busy ? <BrandSpinner /> : <Icon className="size-4 shrink-0" aria-hidden />}
      {label}
    </button>
  );
}

/**
 * When it was sent, and when each person read it.
 *
 * ---------------------------------------------------------------------------
 * This is where the author's name and the timestamp went. They used to sit
 * under every bubble, which put the same two facts on the screen once per
 * message and made a long thread mostly metadata. They are asked for perhaps
 * once a week, so they live one click away.
 *
 * **"Read" is the time that person last opened the thread**, which is at or
 * after when they read this. It is never shown for somebody who has not opened
 * it since — so it can be late, but it can never claim somebody saw something
 * they did not.
 */
function Receipts({
  message,
  receipts,
  onBack,
}: {
  message: ThreadMessage;
  receipts: ReadReceipt[];
  onBack: () => void;
}) {
  return (
    <div className="px-3.5 py-2 text-sm">
      <button
        type="button"
        onClick={onBack}
        className="mb-2 text-xs font-medium text-accent underline-offset-2 hover:underline"
      >
        ← Back
      </button>

      <dl className="space-y-2">
        <div>
          <dt className="text-xs text-text-subtle">Sent</dt>
          <dd className="text-text">{full(message.created_at)}</dd>
        </div>

        {message.edited_at && (
          <div>
            <dt className="text-xs text-text-subtle">Edited</dt>
            <dd className="text-text">{full(message.edited_at)}</dd>
          </div>
        )}

        <div>
          <dt className="text-xs text-text-subtle">Read</dt>
          <dd>
            {receipts.length === 0 ? (
              <span className="text-text-muted">Nobody else is in this thread.</span>
            ) : (
              <ul className="space-y-0.5">
                {receipts.map((receipt) => (
                  <li key={receipt.person} className="text-text">
                    {receipt.person} —{" "}
                    {receipt.hasRead && receipt.readAt ? (
                      full(receipt.readAt)
                    ) : (
                      <span className="text-text-muted">not yet</span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </dd>
        </div>
      </dl>
    </div>
  );
}

function full(iso: string): string {
  return new Date(iso).toLocaleString(undefined, {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}
