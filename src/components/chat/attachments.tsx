import { FileText, Paperclip } from "lucide-react";
import type { ThreadMessage } from "@/lib/queries/chat";

/**
 * The pictures, clips and files on a message.
 *
 * ---------------------------------------------------------------------------
 * **Nothing here knows where the file actually is.** Every one points at
 * `/api/chat-files/[id]`, which asks the database whether this person is in the
 * conversation and only then signs a URL good for a minute. The storage key is
 * never selected into this component's props, so there is no address to leak
 * even into the page source.
 *
 * **The space is reserved before the picture arrives.** `width` and `height`
 * are read off the file when it is sent, and given to the browser here. Without
 * them each image lands and shoves the conversation down the page — worst on a
 * phone, and exactly while somebody is reading it.
 */
export function Attachments({ message }: { message: ThreadMessage }) {
  if (message.attachments.length === 0) return null;

  return (
    <ul className="mt-2 space-y-2">
      {message.attachments.map((file) => {
        const href = `/api/chat-files/${file.id}`;
        const kind = file.mime_type ?? "";

        if (kind.startsWith("image/")) {
          return (
            <li key={file.id}>
              <a href={href} target="_blank" rel="noreferrer">
                {/*
                  A plain `img`, not `next/image`.

                  The optimiser would have to fetch the file itself to resize
                  it, and it fetches as the server rather than as the person
                  looking — which would quietly turn a private attachment into
                  one anybody with the id could pull through the image proxy.
                */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={href}
                  alt={file.filename}
                  width={file.width ?? undefined}
                  height={file.height ?? undefined}
                  loading="lazy"
                  className="max-h-80 w-auto max-w-full rounded-lg border border-border/50 bg-surface-2 object-contain"
                />
              </a>
            </li>
          );
        }

        if (kind.startsWith("video/")) {
          return (
            <li key={file.id}>
              <video
                src={href}
                controls
                preload="metadata"
                className="max-h-80 w-full max-w-sm rounded-lg border border-border/50 bg-black"
              />
            </li>
          );
        }

        return (
          <li key={file.id}>
            <a
              href={href}
              target="_blank"
              rel="noreferrer"
              className="inline-flex max-w-full items-center gap-2 rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text transition-colors hover:bg-surface-2"
            >
              {kind === "application/pdf" ? (
                <FileText className="size-4 shrink-0 text-text-muted" aria-hidden />
              ) : (
                <Paperclip className="size-4 shrink-0 text-text-muted" aria-hidden />
              )}
              <span className="truncate">{file.filename}</span>
              {file.size_bytes !== null && (
                <span className="shrink-0 text-xs text-text-subtle">
                  {size(file.size_bytes)}
                </span>
              )}
            </a>
          </li>
        );
      })}
    </ul>
  );
}

/** A file size somebody can read at a glance. */
function size(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}
