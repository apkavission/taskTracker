"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { Download, EyeOff, Paperclip, Upload } from "lucide-react";
import { BrandSpinner } from "@/components/brand/brand-loader";
import { Button } from "@/components/ui/button";
import { Field, FIELD } from "@/components/ui/field";
import { attachFile } from "@/lib/actions/files";
import { idleState } from "@/lib/actions/state";
import { cn, formatDate } from "@/lib/utils";
import { useBusyWhile } from "@/components/forms/use-busy-while";

export interface ProjectFile {
  id: string;
  filename: string;
  size_bytes: number | null;
  category: string;
  is_client_visible: boolean;
  created_at: string;
}

function asSize(bytes: number | null): string {
  if (!bytes) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/**
 * Files on this project.
 *
 * **A client's list and a developer's list are the same component and different
 * lists** — because the filtering is in the database, not here. A client's query
 * returns only what is marked visible to them, so there is no condition in this
 * file that could be forgotten. What a client cannot see, they cannot see the
 * shape of either: no greyed rows, no "3 hidden".
 *
 * The *Internal* marker is therefore only ever drawn for staff, and it is drawn
 * for them precisely so they remember the client is not looking at it.
 */
export function ProjectFiles({
  projectId,
  files,
  canAttach,
}: {
  projectId: string;
  files: ProjectFile[];
  /** Staff. A client reads and downloads; they do not upload here. */
  canAttach: boolean;
}) {
  const [state, action, pending] = useActionState(attachFile, idleState);
  useBusyWhile(pending, "Working");
  const form = useRef<HTMLFormElement>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (state.status === "success") form.current?.reset();
  }, [state]);

  if (files.length === 0 && !canAttach) return null;

  return (
    <section className="mt-8 rounded-2xl border border-border bg-surface p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          <Paperclip className="size-4" aria-hidden />
          Files
          {files.length > 0 && (
            <span className="font-mono text-xs font-normal text-text-subtle">
              {files.length}
            </span>
          )}
        </h2>

        {canAttach && !open && (
          <Button
            type="button"
            variant="secondary"
            className="py-2 text-sm"
            onClick={() => setOpen(true)}
          >
            <Upload className="size-4" aria-hidden />
            Attach something
          </Button>
        )}
      </div>

      {files.length === 0 ? (
        <p className="mt-3 text-sm text-text-muted">Nothing attached yet.</p>
      ) : (
        <ul className="mt-3 divide-y divide-border">
          {files.map((file) => (
            <li key={file.id}>
              <a
                href={`/api/files/${file.id}`}
                className="group flex items-center gap-2 py-2.5"
              >
                <Download
                  className="size-4 shrink-0 text-text-subtle group-hover:text-accent"
                  aria-hidden
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm group-hover:text-accent">
                    {file.filename}
                  </span>
                  <span className="block truncate text-xs text-text-subtle">
                    {file.category}
                    {file.size_bytes ? ` · ${asSize(file.size_bytes)}` : ""} ·{" "}
                    {formatDate(file.created_at)}
                  </span>
                </span>

                {canAttach && !file.is_client_visible && (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-surface-2 px-2 py-0.5 text-xs text-text-muted">
                    <EyeOff className="size-3" aria-hidden />
                    Internal
                  </span>
                )}
              </a>
            </li>
          ))}
        </ul>
      )}

      {open && (
        <form ref={form} action={action} className="mt-5 space-y-4 border-t border-border pt-5">
          <input type="hidden" name="project_id" value={projectId} />

          <Field label="File" required hint="Up to 25 MB.">
            {(id, describedBy) => (
              <input
                id={id}
                name="file"
                type="file"
                required
                aria-describedby={describedBy}
                className={cn(
                  FIELD,
                  "file:mr-3 file:rounded file:border-0 file:bg-surface-2 file:px-3 file:py-1 file:text-sm",
                )}
              />
            )}
          </Field>

          <Field label="What it is">
            {(id) => (
              <select
                id={id}
                name="category"
                defaultValue="reference"
                className={cn(FIELD, "sm:w-56")}
              >
                <option value="reference">Something they sent us</option>
                <option value="design">Design</option>
                <option value="deliverable">Something being handed over</option>
                <option value="document">Document</option>
              </select>
            )}
          </Field>

          {/*
            Off by default here, and on by default in the panel.

            Both are right: somebody uploading on the commercial screen is
            usually attaching a contract, and somebody uploading mid-build is
            usually attaching a screenshot of something broken.
          */}
          <label className="flex items-start gap-3 text-sm">
            <input
              type="checkbox"
              name="is_client_visible"
              className="mt-0.5 size-4 rounded border-border-strong text-accent focus:ring-2 focus:ring-accent/20"
            />
            <span>
              <span className="font-medium">Let the client see this</span>
              <span className="block text-text-subtle">
                Left unticked it stays between the team.
              </span>
            </span>
          </label>

          {state.status !== "idle" && state.message ? (
            <p
              role={state.status === "error" ? "alert" : "status"}
              className={cn(
                "measure text-sm",
                state.status === "error" ? "text-danger" : "text-success",
              )}
            >
              {state.message}
            </p>
          ) : null}

          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={pending}>
              {pending ? <BrandSpinner /> : <Upload className="size-4" aria-hidden />}
              {pending ? "Attaching" : "Attach it"}
            </Button>
            <Button type="button" variant="quiet" onClick={() => setOpen(false)}>
              Done
            </Button>
          </div>
        </form>
      )}
    </section>
  );
}
