"use server";

import { z } from "zod";
import { requireSession } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { fieldErrors, type ActionState } from "@/lib/actions/state";

/**
 * Changing your own password.
 *
 * The approval email tells a new client and a new developer that the password
 * they were sent is temporary and to change it. This is the screen that promise
 * points at — without it the email was asking people to do something they could
 * not do, which is worse than not asking.
 *
 * **Only your own.** There is no path here to change anybody else's, not even
 * for an admin: resetting a colleague's password is an account action, and the
 * place for it is Supabase's own dashboard where it is logged as one.
 */

const schema = z
  .object({
    password: z
      .string()
      /*
        Twelve, and no rules about symbols.

        Length is what actually resists guessing; the rules about a capital and a
        number mostly produce `Password1!` and a note stuck to a monitor. Twelve
        characters of anything beats eight characters of ceremony.
      */
      .min(12, "Use at least twelve characters. Length matters more than symbols.")
      .max(200, "That is longer than anything will accept."),
    confirm: z.string(),
  })
  .refine((value) => value.password === value.confirm, {
    path: ["confirm"],
    message: "These two do not match.",
  });

export async function changePassword(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  await requireSession();

  const parsed = schema.safeParse({
    password: formData.get("password"),
    confirm: formData.get("confirm"),
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: "Check the highlighted fields.",
      fieldErrors: fieldErrors(parsed.error.issues),
    };
  }

  const supabase = await createClient();

  /*
    `updateUser` acts on the caller's own account and nobody else's.

    That is the property worth relying on: the id is taken from the session
    token by Supabase rather than from anything this form sends, so there is no
    parameter here that could be pointed at somebody else.
  */
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });

  if (error) {
    console.error("[account] password change failed:", error.message);
    return {
      status: "error",
      message:
        error.message.includes("should be different")
          ? "That is the password you already have. Choose a different one."
          : "Could not change it. Nothing was changed.",
    };
  }

  return {
    status: "success",
    message: "Changed. Use the new one next time you sign in.",
  };
}
