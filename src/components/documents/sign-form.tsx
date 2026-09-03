"use client";

import { useActionState } from "react";
import { PenLine } from "lucide-react";
import { BrandSpinner } from "@/components/brand/brand-loader";
import { Button } from "@/components/ui/button";
import { signDocument } from "@/lib/actions/documents";
import { idleState } from "@/lib/actions/state";
import { useBusyWhile } from "@/components/forms/use-busy-while";

/**
 * Signing, by typing your name.
 *
 * Not a drawn signature. On a phone that is a scribble people are embarrassed
 * by and on a desktop with a mouse it is worse — and neither is worth more than
 * a typed name recorded against an account, with a timestamp, that nobody
 * including an admin can alter afterwards.
 *
 * The name is prefilled with theirs and left editable: somebody signing as
 * "R. Kumar" or with their full legal name should be able to, and being made to
 * retype what the system already knows is a small insult at the one moment the
 * screen is asking for care.
 */
export function SignForm({
  documentId,
  name,
  as: capacity,
}: {
  documentId: string;
  name: string;
  /** Which side this person signs for. Decided on the server; shown here. */
  as: string;
}) {
  const [state, action, pending] = useActionState(signDocument, idleState);
  useBusyWhile(pending, "Signing in document");

  return (
    <form action={action} className="mt-3 border-t border-border pt-3">
      <input type="hidden" name="document_id" value={documentId} />

      <label
        htmlFor={`sign-${documentId}`}
        className="block text-xs font-medium text-text-muted"
      >
        Sign as {capacity} — type your name
      </label>

      <div className="mt-1.5 flex flex-wrap items-center gap-2">
        <input
          id={`sign-${documentId}`}
          name="signed_name"
          defaultValue={name}
          maxLength={120}
          required
          className="min-w-0 flex-1 rounded-lg border border-border bg-surface px-3 py-2 text-sm focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
        />

        <Button type="submit" disabled={pending}>
          {pending ? (
            <>
              <BrandSpinner />
              Signing
            </>
          ) : (
            <>
              <PenLine className="size-4" aria-hidden />
              Sign
            </>
          )}
        </Button>
      </div>

      {/* Said before it is done, not after. Once signed there is no undoing it
          for anybody, and somebody should know that while the button is still
          unpressed. */}
      <p className="mt-1.5 text-xs text-text-subtle">
        A signature cannot be changed or withdrawn afterwards.
      </p>

      {state.status === "error" && (
        <p role="status" className="mt-1.5 text-sm text-danger">
          {state.message}
        </p>
      )}
    </form>
  );
}
