"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireStaff } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { type ActionState } from "@/lib/actions/state";

/**
 * Saying happy birthday.
 *
 * ---------------------------------------------------------------------------
 * **It is a chat message, not a new kind of thing.**
 *
 * The owner asked that congratulating somebody reaches them in the tracker. A
 * "greetings" table would have been a second inbox with its own screen, its own
 * unread count and its own policies — and the person would still have to know
 * to look at it.
 *
 * A message in their one-to-one thread arrives where they already read
 * messages, notifies them through the trigger that notifies everything else,
 * and can be replied to. Nothing here had to be built twice.
 *
 * **The wording is the sender's, with a sensible default.** A greeting somebody
 * chose beats one the system wrote, and a system that only ever sends the same
 * sentence teaches people to ignore it. The default exists so that wanting to
 * say the obvious thing costs one click.
 */

const congratulateSchema = z.object({
  staff_id: z.string().uuid(),
  message: z
    .string()
    .trim()
    .min(1, "Write something first.")
    .max(1000, "Keep it to a greeting."),
});

export async function congratulate(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  await requireStaff();

  const parsed = congratulateSchema.safeParse({
    staff_id: formData.get("staff_id"),
    message: formData.get("message"),
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: parsed.error.issues[0]?.message ?? "Check the message.",
    };
  }

  const supabase = await createClient();

  /*
    Their one-to-one thread, opened if it does not exist yet.

    One call, in the database, because find-then-create races — and the moment
    this races is exactly now: several people congratulate somebody within the
    same minute on the same morning. Two threads with one person split the
    conversation in half and neither looks wrong.
  */
  const { data: conversationId, error: openError } = await supabase.rpc(
    "direct_conversation",
    { p_other_staff_id: parsed.data.staff_id },
  );

  if (openError || !conversationId) {
    console.error("[celebrations] could not open the thread:", openError?.message);
    return { status: "error", message: "Could not open a thread with them." };
  }

  const { error } = await supabase.rpc("send_chat_message", {
    p_conversation_id: conversationId,
    p_body: parsed.data.message,
    p_attachments: [],
    p_reply_to_id: null,
  });

  if (error) {
    console.error("[celebrations] could not send:", error.message);
    return { status: "error", message: "That did not send. Nothing was posted." };
  }

  revalidatePath("/calendar");
  revalidatePath("/chat");

  return { status: "success", message: "Sent." };
}
