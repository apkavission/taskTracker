import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

/**
 * The one door documents come out of.
 *
 * ---------------------------------------------------------------------------
 * The same order as every other file route here, and it matters most on this
 * one — a salary slip is the most private thing in this database:
 *
 *   1. Ask the database, **as the person asking**, for the document's row. The
 *      policy answers: your own, your company's, or anything if you are an
 *      admin. No row means no file.
 *   2. Only then, with the service role, sign a URL that lives for a minute.
 *
 * **404 for "not yours", never 403.** A 403 confirms the document exists, which
 * tells somebody trying ids that a colleague has a salary slip for March — and
 * that on its own is more than they should learn.
 *
 * **Downloaded, not shown.** Unlike a chat picture these are papers people keep,
 * so the original filename is restored on the way out; `document.pdf` in a
 * downloads folder is a file nobody can find again.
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

  const { data: document } = await supabase
    .from("documents")
    .select("storage_key, filename, title")
    .eq("id", id)
    .maybeSingle();

  if (!document?.storage_key) return new NextResponse("Not found", { status: 404 });

  const admin = createAdminClient();

  const { data: signed, error } = await admin.storage
    .from("project-files")
    .createSignedUrl(document.storage_key, 60, {
      download: document.filename ?? `${document.title}.pdf`,
    });

  if (error || !signed) {
    console.error("[documents] could not sign the url:", error?.message);
    return new NextResponse("That file could not be opened.", { status: 500 });
  }

  /* Never cached by anything in between: the URL is signed for one person for
     one minute, and a shared cache holding the redirect would hand the next
     person a working link to somebody else's salary slip. */
  return NextResponse.redirect(signed.signedUrl, {
    headers: { "Cache-Control": "private, no-store" },
  });
}
