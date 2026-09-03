"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireSession } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { type ActionState } from "@/lib/actions/state";

/**
 * Signing something.
 *
 * ---------------------------------------------------------------------------
 * **The capacity is not passed in.** A staff member signs as `company`, a client
 * signs as `client`, and which of the two you are is decided by the session
 * rather than by the form. The policy refuses the other combination anyway —
 * this just means a forged one never gets sent.
 *
 * **A signature cannot be undone.** There is no update or delete policy on the
 * table, so neither is possible for anybody, including an admin. That is the
 * whole value of it: a signature that could be quietly altered afterwards
 * evidences nothing, and "the admin could have changed it" is enough to make it
 * worthless in the one conversation it exists for. A document signed in error is
 * superseded by a new document.
 */

const signSchema = z.object({
  document_id: z.string().uuid(),
  /*
    Typed, not drawn.

    A drawn signature on a phone is a scribble people are embarrassed by, and
    on a desktop with a mouse it is worse. A typed name with a timestamp and an
    account behind it is what actually gets relied on, and it is legible.
  */
  signed_name: z
    .string()
    .trim()
    .min(2, "Type your name as you want it to appear.")
    .max(120, "That is longer than a name."),
});

export async function signDocument(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const session = await requireSession();

  const parsed = signSchema.safeParse({
    document_id: formData.get("document_id"),
    signed_name: formData.get("signed_name"),
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: parsed.error.issues[0]?.message ?? "Check the form.",
    };
  }

  const supabase = await createClient();

  const isClient = session.kind === "client";

  const { error } = await supabase.from("document_signatures").insert({
    document_id: parsed.data.document_id,
    party: isClient ? "client" : "company",
    staff_id: isClient ? null : (session.staff?.id ?? null),
    client_user_id: isClient ? (session.clientUser?.id ?? null) : null,
    signed_name: parsed.data.signed_name,
  });

  if (error) {
    /*
      The commonest failure by far is signing twice — a unique index, because
      signing twice is a mistake rather than a second signature. Worth saying
      plainly: "that did not work" would send somebody looking for a problem
      that is not there.
    */
    if (error.code === "23505") {
      return { status: "error", message: "Your side has already signed this." };
    }

    console.error("[documents] sign failed:", error.message);
    return { status: "error", message: "That did not sign. Nothing was recorded." };
  }

  revalidatePath("/documents");

  return { status: "success", message: "Signed." };
}
