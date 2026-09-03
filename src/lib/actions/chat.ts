"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireSession } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { fieldErrors, type ActionState } from "@/lib/actions/state";

/**
 * Saying something, with or without a picture attached.
 *
 * ---------------------------------------------------------------------------
 * **Who may write is decided by the database, not here.** The insert policy on
 * `chat_messages` requires membership of the conversation *and* that the author
 * columns match who you actually are — so a forged author is refused rather
 * than believed, and this file could be deleted without opening a door.
 *
 * **Telling the others is not done here either.** A trigger does it. It was
 * done here once, and every insert was silently refused by the policy that says
 * a notification must belong to whoever is writing it: the thread had messages
 * and nobody had been told.
 *
 * **The send itself is one database call.** A message with an attachment and no
 * caption is momentarily empty, which a deferred check allows only because the
 * attachment lands in the same transaction — and two `.insert()` calls are two
 * transactions. `portal.send_chat_message` is that one call, and it runs as the
 * caller so every policy still applies.
 */

/** 25 MB, matching project files. Larger than a screenshot, smaller than a film. */
const MAX_BYTES = 25 * 1024 * 1024;

/** How many can ride along with one message. */
const MAX_FILES = 6;

/**
 * What may be sent.
 *
 * An allow-list rather than a block-list. The bucket is private and nothing is
 * ever served as HTML out of it, but this is the cheap half of that promise: a
 * list of what is expected keeps an `.html` or an `.svg` — both of which run
 * script when opened — out of a conversation entirely.
 *
 * SVG is deliberately absent despite being an image. It is a document that can
 * carry script, and there is no reason to send one in a chat.
 */
const ALLOWED = [
  "image/png",
  "image/jpeg",
  "image/gif",
  "image/webp",
  "image/avif",
  "image/heic",
  "video/mp4",
  "video/webm",
  "video/quicktime",
  "application/pdf",
];

const sendSchema = z.object({
  conversation_id: z.string().uuid(),
  body: z.string().trim().max(4000, "That is longer than a message — send it as a file."),
  /* Optional, and never trusted: the database drops a quote pointing at a
     message the sender cannot see, rather than believing this field. */
  reply_to_id: z.string().uuid().optional(),
});

interface Attachment {
  filename: string;
  storage_key: string;
  mime_type: string | null;
  size_bytes: number;
  width: number | null;
  height: number | null;
}

export async function sendMessage(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  await requireSession();

  const parsed = sendSchema.safeParse({
    conversation_id: formData.get("conversation_id"),
    body: formData.get("body") ?? "",
    reply_to_id: formData.get("reply_to_id") || undefined,
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: "Check the message.",
      fieldErrors: fieldErrors(parsed.error.issues),
    };
  }

  const files = formData
    .getAll("files")
    .filter((entry): entry is File => entry instanceof File && entry.size > 0);

  /* Something has to be here. The database says the same thing, but saying it
     now avoids a round trip to be told what an empty form already knew. */
  if (parsed.data.body.length === 0 && files.length === 0) {
    return { status: "error", message: "Write something, or attach something." };
  }

  if (files.length > MAX_FILES) {
    return {
      status: "error",
      message: `That is ${files.length} files. Send up to ${MAX_FILES} at a time.`,
    };
  }

  for (const file of files) {
    if (file.size > MAX_BYTES) {
      return {
        status: "error",
        message: `“${file.name}” is ${Math.round(file.size / 1024 / 1024)} MB and the limit is 25 MB.`,
      };
    }

    if (!ALLOWED.includes(file.type)) {
      return {
        status: "error",
        message: `“${file.name}” is not a kind of file you can send here. Pictures, video and PDFs.`,
      };
    }
  }

  const supabase = await createClient();

  /*
    The conversation is checked before anything reaches storage.

    Read as the person sending, so the policy answers it. Without this, an
    upload to a thread they are not in would succeed, be refused at the insert,
    and leave an object in the bucket that nothing points at — invisible,
    permanent, and billed for.
  */
  const { data: conversation } = await supabase
    .from("conversations")
    .select("id")
    .eq("id", parsed.data.conversation_id)
    .maybeSingle();

  if (!conversation) {
    return { status: "error", message: "That conversation is no longer there." };
  }

  const admin = createAdminClient();
  const uploaded: Attachment[] = [];

  /** Everything put in the bucket, so a later failure can take it back out. */
  const keys: string[] = [];

  try {
    for (const file of files) {
      const key = keyFor(parsed.data.conversation_id, file.name);

      const { error } = await admin.storage
        .from("chat-files")
        .upload(key, file, { contentType: file.type || "application/octet-stream" });

      if (error) {
        console.error("[chat] upload failed:", error.message);
        await cleanUp(admin, keys);
        return { status: "error", message: "That did not upload. Nothing was sent." };
      }

      keys.push(key);

      const size = await pixelSize(file);

      uploaded.push({
        filename: file.name.slice(0, 200),
        storage_key: key,
        mime_type: file.type || null,
        size_bytes: file.size,
        width: size?.width ?? null,
        height: size?.height ?? null,
      });
    }

    const { error } = await supabase.rpc("send_chat_message", {
      p_conversation_id: parsed.data.conversation_id,
      p_body: parsed.data.body,
      p_attachments: uploaded,
      p_reply_to_id: parsed.data.reply_to_id ?? null,
    });

    if (error) {
      console.error("[chat] send failed:", error.message);
      await cleanUp(admin, keys);
      return { status: "error", message: "Could not send that. Nothing was posted." };
    }
  } catch (error) {
    console.error("[chat] send threw:", error);
    await cleanUp(admin, keys);
    return { status: "error", message: "Could not send that. Nothing was posted." };
  }

  revalidatePath("/chat");
  revalidatePath(`/chat/${parsed.data.conversation_id}`);

  return { status: "success", message: "Sent." };
}

/** Mark a thread as read up to now. */
export async function markRead(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  await requireSession();

  const id = String(formData.get("conversation_id") ?? "");
  if (!id) return { status: "error", message: "That request did not make sense." };

  const supabase = await createClient();

  /* The policy limits this to your own membership row, so no `staff_id`
     predicate is needed — and adding one here would be a second, weaker copy
     of a rule the database already holds. */
  await supabase
    .from("conversation_members")
    .update({ last_read_at: new Date().toISOString() })
    .eq("conversation_id", id);

  revalidatePath("/chat");
  return { status: "success", message: "" };
}

/** Mark every notification read. */
export async function clearNotifications(): Promise<void> {
  await requireSession();

  const supabase = await createClient();

  await supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .is("read_at", null);

  revalidatePath("/chat");
}

/* -------------------------------------------------------------------------- */

/**
 * Where a file goes in the bucket.
 *
 * The conversation's id is the folder, so everything for one thread is together
 * and a stray object is traceable. The name is *not* used: a file called
 * `passport-scan.png` would otherwise put that word in a storage key, and the
 * random part is what stops one key being guessed from another.
 */
function keyFor(conversationId: string, filename: string): string {
  const dot = filename.lastIndexOf(".");
  const suffix = dot > -1 ? filename.slice(dot).toLowerCase().slice(0, 12) : "";
  const stamp = Date.now().toString(36);
  const noise = Math.random().toString(36).slice(2, 10);

  return `${conversationId}/${stamp}-${noise}${suffix}`;
}

/** Take back everything already uploaded, so a failure leaves no orphans. */
async function cleanUp(
  admin: ReturnType<typeof createAdminClient>,
  keys: string[],
): Promise<void> {
  if (keys.length === 0) return;

  const { error } = await admin.storage.from("chat-files").remove(keys);
  if (error) console.error("[chat] could not clean up:", error.message);
}

/**
 * How big a picture is, read from the file itself.
 *
 * Stored so the thread can hold the right amount of space before the image
 * arrives. Without it every picture lands and shoves the conversation down the
 * page — worst on a phone, and exactly while somebody is reading.
 *
 * Only PNG, GIF and JPEG are measured, because those three are nearly every
 * screenshot and cost a few bytes of header to read. Anything else returns null
 * and is laid out on a sensible default rather than guessed at: a wrong size
 * reserves the wrong space, which is worse than reserving none.
 */
async function pixelSize(file: File): Promise<{ width: number; height: number } | null> {
  try {
    const head = new DataView(await file.slice(0, 64 * 1024).arrayBuffer());

    if (head.byteLength < 24) return null;

    // PNG: an IHDR chunk at a fixed offset, width and height big-endian.
    if (head.getUint32(0) === 0x89504e47) {
      return { width: head.getUint32(16), height: head.getUint32(20) };
    }

    // GIF: little-endian, right after the six-byte signature.
    if (head.getUint32(0) >>> 8 === 0x474946) {
      return { width: head.getUint16(6, true), height: head.getUint16(8, true) };
    }

    // JPEG: walk the segments to a start-of-frame marker, which carries them.
    if (head.getUint16(0) === 0xffd8) {
      let at = 2;

      while (at + 9 < head.byteLength) {
        if (head.getUint8(at) !== 0xff) break;

        const marker = head.getUint8(at + 1);
        const length = head.getUint16(at + 2);

        // SOF0 through SOF15, skipping the three that are not frame headers.
        if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
          return { width: head.getUint16(at + 7), height: head.getUint16(at + 5) };
        }

        if (length <= 0) break;
        at += 2 + length;
      }
    }

    return null;
  } catch {
    // Never worth failing a send over. The picture is fine; only the layout
    // hint is missing.
    return null;
  }
}
