"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { CircleAlert, CircleCheck, X } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * A line that appears, says what happened, and goes.
 *
 * ---------------------------------------------------------------------------
 * **Why this exists at all.** Most of this application reports an outcome next
 * to the control that caused it — a form says what went wrong under itself, and
 * that is better than a toast because it is where somebody is already looking.
 *
 * The message menu cannot. It closes on the action, so there is nowhere left to
 * put "that message has already been read, so it cannot be changed" — which is
 * the one sentence in this feature that must actually be read.
 *
 * ---------------------------------------------------------------------------
 * **`role="status"` for both kinds, not `alert` for errors.** An `alert`
 * interrupts a screen reader mid-sentence. Nothing here is urgent enough to
 * take somebody off what they were reading; a polite announcement arrives when
 * they finish the line.
 *
 * **A refusal stays longer than a confirmation.** "Deleted." is a note; "that
 * message has already been read" is a fact somebody has to take in and may want
 * to re-read, and four seconds is not enough for a sentence that changes what
 * they thought was going to happen.
 */

type Tone = "ok" | "no";
type Note = { id: number; tone: Tone; text: string };

const Toasts = createContext<(tone: Tone, text: string) => void>(() => {});

export function useToast() {
  return useContext(Toasts);
}

export function ToastHost({ children }: { children: React.ReactNode }) {
  const [notes, setNotes] = useState<Note[]>([]);

  const push = useCallback((tone: Tone, text: string) => {
    if (!text) return;
    setNotes((was) => [...was, { id: Date.now() + Math.random(), tone, text }]);
  }, []);

  return (
    <Toasts.Provider value={push}>
      {children}

      <div
        className="pointer-events-none fixed inset-x-0 bottom-4 z-[60] flex flex-col items-center gap-2 px-4"
        aria-live="polite"
      >
        {notes.map((note) => (
          <Line
            key={note.id}
            note={note}
            onDone={() => setNotes((was) => was.filter((n) => n.id !== note.id))}
          />
        ))}
      </div>
    </Toasts.Provider>
  );
}

function Line({ note, onDone }: { note: Note; onDone: () => void }) {
  useEffect(() => {
    /* A refusal is a sentence somebody has to take in; a confirmation is a
       note. Six seconds against three. */
    const timer = setTimeout(onDone, note.tone === "no" ? 6000 : 3000);
    return () => clearTimeout(timer);
  }, [note.tone, onDone]);

  return (
    <div
      role="status"
      className={cn(
        "pointer-events-auto flex max-w-md items-start gap-2.5 rounded-xl border px-4 py-3 text-sm shadow-lg",
        "[animation:toast-in_180ms_cubic-bezier(0.16,1,0.3,1)_both]",
        note.tone === "no"
          ? "border-danger/30 bg-danger-soft text-danger"
          : "border-border bg-surface text-text",
      )}
    >
      {note.tone === "no" ? (
        <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
      ) : (
        <CircleCheck className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />
      )}

      <span className="min-w-0">{note.text}</span>

      <button
        type="button"
        onClick={onDone}
        aria-label="Dismiss"
        className="-mr-1 ml-1 shrink-0 rounded p-0.5 opacity-60 transition-opacity hover:opacity-100"
      >
        <X className="size-3.5" aria-hidden />
      </button>
    </div>
  );
}
