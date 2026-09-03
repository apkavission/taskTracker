"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { Smile } from "lucide-react";
import { useTheme } from "@/components/admin/theme-toggle";
import { cn } from "@/lib/utils";

/**
 * The whole emoji set, from `emoji-picker-react`.
 *
 * ---------------------------------------------------------------------------
 * **Loaded only when somebody opens it.**
 *
 * A full picker is a large amount of data and an index — every emoji, every
 * name, every skin tone. Bundled into the page it would be paid for by everyone
 * who opens a conversation, including everybody who never sends one.
 *
 * `next/dynamic` with `ssr: false` means it is fetched on the first click and
 * cached from then on. The button itself is a few bytes and always there, so
 * nothing about the composer waits for it.
 *
 * `ssr: false` is not optional here: the picker measures the window while it
 * renders, and there is no window on the server.
 */
const Picker = dynamic(() => import("emoji-picker-react"), {
  ssr: false,
  loading: () => (
    <div className="grid h-80 w-[--picker-width] place-items-center text-sm text-text-muted">
      Loading emoji…
    </div>
  ),
});

/**
 * Adds an emoji wherever the cursor is.
 *
 * `onPick` rather than appending inside: dropping every emoji at the end of the
 * message is wrong the moment somebody wants one mid-sentence, and where the
 * cursor sits belongs to the textarea rather than to this button.
 */
export function EmojiPicker({ onPick }: { onPick: (emoji: string) => void }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const theme = useTheme();

  useEffect(() => {
    if (!open) return;

    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }

    function onClick(event: MouseEvent) {
      if (!box.current?.contains(event.target as Node)) setOpen(false);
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

  return (
    <div className="relative" ref={box}>
      <button
        type="button"
        onClick={() => setOpen((was) => !was)}
        aria-expanded={open}
        aria-label="Add an emoji"
        data-testid="emoji-button"
        className={cn(
          "inline-flex size-10 items-center justify-center rounded-full transition-all duration-200",
          "hover:scale-110 active:scale-95",
          open
            ? "bg-accent-soft text-accent"
            : "text-text-muted hover:bg-surface-2 hover:text-text",
        )}
      >
        <Smile className="size-5" aria-hidden />
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Emoji"
          /* Rises as it appears, quickly. Long enough to be seen as a movement
             rather than a jump; short enough that a second click is not waiting
             on it. */
          className="absolute bottom-full right-0 z-50 mb-2 origin-bottom-right [animation:emoji-in_140ms_cubic-bezier(0.16,1,0.3,1)_both]"
        >
          <Picker
            onEmojiClick={(chosen) => onPick(chosen.emoji)}
            /*
              The system's own emoji, not the picker's pictures.

              By default this package renders every emoji as an image fetched
              from a public CDN — so opening the picker would tell a third party
              that somebody at this company is writing a message, on every use.
              The owner's rule is that nothing leaves this estate.

              Native also means the emoji in the box looks like the one that
              arrives on the other person's phone, which the images do not.
            */
            emojiStyle={"native" as never}
            /* Matches the application rather than the picker's own default, so
               it does not flash white in a dark room. */
            theme={theme === "dark" ? ("dark" as never) : ("light" as never)}
            width={320}
            height={400}
            /* Kept open. People send two or three at a time, and re-opening it
               for each is four clicks to say "🎉🎉". Escape and a click
               elsewhere both close it. */
            autoFocusSearch={false}
            lazyLoadEmojis
          />
        </div>
      )}
    </div>
  );
}
