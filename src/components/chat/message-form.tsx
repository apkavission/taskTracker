"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { BrandSpinner } from "@/components/brand/brand-loader";
import { ImagePlus, Send, X } from "lucide-react";
import { EmojiPicker } from "@/components/chat/emoji-picker";
import { sendMessage } from "@/lib/actions/chat";
import { idleState } from "@/lib/actions/state";
import { cn } from "@/lib/utils";
import { useBusyWhile } from "@/components/forms/use-busy-while";

/**
 * Saying something, and attaching things to it.
 *
 * ---------------------------------------------------------------------------
 * **One row: attach, emoji, what you are writing, send.** Send is on the right,
 * where every messaging application puts it and where the thumb already is on a
 * phone. It is a circle rather than a labelled button because at the end of a
 * row of round controls a rectangle reads as a different kind of thing.
 *
 * **The box clears only on success.** A message that failed to send and vanished
 * at the same time is one somebody has to type again from memory, which is
 * exactly when they type a shorter one.
 *
 * **Files are held in state, not left to the input.** A native file input
 * replaces its whole selection every time it is used, so choosing one picture
 * and then another gives you the second alone. Keeping the list here means
 * "add" means add, one can be removed, and a screenshot pasted from the
 * clipboard joins the same list as one that was browsed for.
 */
export function MessageForm({
  conversationId,
  replyToId,
  onSent,
}: {
  conversationId: string;
  /** The message this answers, when somebody is replying. */
  replyToId?: string | null;
  /** Clears the reply banner once it has actually gone. */
  onSent?: () => void;
}) {
  const [state, action, pending] = useActionState(sendMessage, idleState);
  useBusyWhile(pending, "Sending message");
  const [files, setFiles] = useState<File[]>([]);
  const [empty, setEmpty] = useState(true);

  const form = useRef<HTMLFormElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const cleared = useRef<typeof state | null>(null);

  useEffect(() => {
    if (state.status === "success" && cleared.current !== state) {
      cleared.current = state;
      form.current?.reset();
      setFiles([]);
      setEmpty(true);
      resize();
      onSent?.();
    }
  }, [state, onSent]);

  /*
    The chosen files are put back onto the input just before it submits.

    A `File` cannot be conjured from nothing, so the list cannot be handed to a
    Server Action as a plain value — it has to travel as the input's own
    `files`, and a `DataTransfer` is the only way to build a `FileList`. Done on
    submit rather than on every change, so the two can never disagree.
  */
  function loadInput() {
    if (!picker.current) return;

    const carrier = new DataTransfer();
    for (const file of files) carrier.items.add(file);
    picker.current.files = carrier.files;
  }

  function add(incoming: FileList | File[] | null) {
    if (!incoming) return;

    const list = Array.from(incoming);
    if (list.length === 0) return;

    // Six is what the action accepts. Cut here too, so somebody who drops
    // twenty is told by the form rather than by a round trip.
    setFiles((was) => [...was, ...list].slice(0, 6));
  }

  /**
   * Grows with what is written, up to a point.
   *
   * A one-line box for a paragraph means writing into a slot; a permanently
   * tall one steals the conversation's space when almost every message is a
   * line. The cap is about five lines, after which it scrolls.
   */
  function resize() {
    const field = box.current;
    if (!field) return;

    field.style.height = "auto";
    field.style.height = `${Math.min(field.scrollHeight, 140)}px`;
  }

  /**
   * A screenshot pasted straight in.
   *
   * This is how a screenshot is actually shared — Print Screen or Win+Shift+S,
   * then Ctrl+V into the box. Without this it pastes as nothing at all and
   * somebody has to save it to a file first, which is enough friction that they
   * describe the problem in words instead.
   */
  function onPaste(event: React.ClipboardEvent<HTMLTextAreaElement>) {
    const pasted = Array.from(event.clipboardData.files);
    if (pasted.length === 0) return;

    // Only when it really is a file. Pasting text while an image happens to be
    // on the clipboard should still paste the text.
    event.preventDefault();
    add(pasted);
  }

  /** Puts an emoji where the cursor is, rather than at the end. */
  function insert(emoji: string) {
    const field = box.current;
    if (!field) return;

    const at = field.selectionStart ?? field.value.length;
    const to = field.selectionEnd ?? at;

    field.value = field.value.slice(0, at) + emoji + field.value.slice(to);
    field.focus();
    field.selectionStart = field.selectionEnd = at + emoji.length;

    setEmpty(field.value.trim().length === 0);
    resize();
  }

  const canSend = !pending && (!empty || files.length > 0);

  return (
    <form ref={form} action={action} onSubmit={loadInput} className="space-y-2">
      <input type="hidden" name="conversation_id" value={conversationId} />
      {replyToId && <input type="hidden" name="reply_to_id" value={replyToId} />}

      {/* Never shown. It exists to carry the files at submit — see `loadInput`. */}
      <input
        ref={picker}
        type="file"
        name="files"
        multiple
        accept="image/png,image/jpeg,image/gif,image/webp,image/avif,image/heic,video/mp4,video/webm,video/quicktime,application/pdf"
        onChange={(event) => {
          add(event.target.files);
          /* Cleared so choosing the same file twice running still fires a
             change — the input holds its selection otherwise and the second
             attempt does nothing, which reads as the button being broken. */
          event.target.value = "";
        }}
        className="sr-only"
        tabIndex={-1}
        aria-hidden
      />

      {files.length > 0 && (
        <ul
          data-testid="chat-attachments"
          className="flex flex-wrap gap-2 [animation:emoji-in_160ms_cubic-bezier(0.16,1,0.3,1)_both]"
        >
          {files.map((file, index) => (
            <li
              key={`${file.name}-${index}`}
              className="inline-flex max-w-full items-center gap-2 rounded-full border border-border bg-surface-2 py-1 pl-3 pr-1 text-xs"
            >
              <span className="truncate">{file.name}</span>
              <button
                type="button"
                onClick={() => setFiles((was) => was.filter((_, i) => i !== index))}
                aria-label={`Remove ${file.name}`}
                className="rounded-full p-1 text-text-muted transition-colors hover:bg-surface hover:text-text"
              >
                <X className="size-3" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="flex items-end gap-1.5">
        <button
          type="button"
          onClick={() => picker.current?.click()}
          aria-label="Attach a picture, video or PDF"
          data-testid="attach-button"
          className="inline-flex size-10 shrink-0 items-center justify-center rounded-full text-text-muted transition-all duration-200 hover:scale-110 hover:bg-surface-2 hover:text-text active:scale-95"
        >
          <ImagePlus className="size-5" aria-hidden />
        </button>

        <EmojiPicker onPick={insert} />

        <label htmlFor="chat-body" className="sr-only">
          Your message
        </label>
        <textarea
          ref={box}
          id="chat-body"
          name="body"
          rows={1}
          maxLength={4000}
          onPaste={onPaste}
          onInput={(event) => {
            setEmpty(event.currentTarget.value.trim().length === 0);
            resize();
          }}
          onKeyDown={(event) => {
            /*
              Enter sends; Shift+Enter starts a line.

              What everybody expects from a chat box, and what the previous
              version did not do — Enter made a newline and the message sat
              there until somebody found the button.
            */
            if (event.key === "Enter" && !event.shiftKey) {
              event.preventDefault();
              if (canSend) form.current?.requestSubmit();
            }
          }}
          placeholder="Write a message, or paste a screenshot"
          className={cn(
            "block max-h-[140px] min-h-10 w-full resize-none rounded-2xl border border-border bg-surface px-4 py-2.5 text-sm leading-6",
            "placeholder:text-text-subtle focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20",
            "transition-shadow duration-200",
          )}
        />

        <button
          type="submit"
          disabled={!canSend}
          aria-label={pending ? "Sending" : "Send"}
          className={cn(
            "inline-flex size-10 shrink-0 items-center justify-center rounded-full transition-all duration-200",
            canSend
              ? "bg-accent text-accent-fg hover:scale-110 hover:shadow-lg active:scale-95"
              : "bg-surface-2 text-text-subtle",
            pending && "[animation:send-away_600ms_ease-in-out_infinite]",
          )}
        >
          {/* The estate's own spinner, in place of the arrow. The button keeps
              its size, so the row does not shift while a message is going. */}
          {pending ? (
            <BrandSpinner className="size-[18px]" />
          ) : (
            <Send className="size-[18px] -translate-x-px" aria-hidden />
          )}
        </button>
      </div>

      {state.status === "error" && (
        <p role="status" className="px-2 text-sm text-danger">
          {state.message}
        </p>
      )}
    </form>
  );
}
