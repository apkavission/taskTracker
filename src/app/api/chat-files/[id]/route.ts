import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

/**
 * The one door chat files come out of.
 *
 * ---------------------------------------------------------------------------
 * The order is the whole point, and it is the same order as `/api/files/[id]`:
 *
 *   1. Ask the database, **as the person asking**, for the attachment's row.
 *      The policy on `chat_attachments` answers by looking the message up
 *      through `chat_messages`, which is behind the membership rule — so a row
 *      comes back only for somebody actually in that conversation. No row
 *      means no file.
 *   2. Only then, with the service role, sign a URL that lives for a minute.
 *
 * The bucket is private and the storage key is never sent to a browser, so
 * there is no address to share even by accident. The signed URL is the only way
 * in and it is stale before it can be pasted anywhere useful.
 *
 * **404 for "not yours", never 403.** A 403 confirms the file exists, which is
 * something a person guessing ids does not otherwise learn.
 *
 * ---------------------------------------------------------------------------
 * **Shown, not downloaded.** Unlike project files this does not force a save:
 * these are screenshots and clips meant to appear in the thread. The
 * `Content-Disposition` a download would need is what stops an `<img>` working.
 * Nothing is served from this application's own origin either way — the
 * redirect goes to storage, so nothing here can run as this site.
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;

  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return new NextResponse("Not found", { status: 404 });

  const { data: attachment } = await supabase
    .from("chat_attachments")
    .select("storage_key")
    .eq("id", id)
    .maybeSingle();

  if (!attachment) return new NextResponse("Not found", { status: 404 });

  const admin = createAdminClient();

  const { data: signed, error } = await admin.storage
    .from("chat-files")
    .createSignedUrl(attachment.storage_key, 60);

  if (error || !signed) {
    console.error("[chat] could not sign the url:", error?.message);
    return new NextResponse("That file could not be opened.", { status: 500 });
  }

  /*
    Never cached by anything in between.

    The URL this redirects to is signed for one person for a minute; a shared
    cache holding the redirect would hand the next person a working link to
    somebody else's conversation.
  */
  return NextResponse.redirect(signed.signedUrl, {
    headers: { "Cache-Control": "private, no-store" },
  });
}
