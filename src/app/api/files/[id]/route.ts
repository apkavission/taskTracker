import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

/**
 * The one door files come out of, here.
 *
 * **Deliberately its own copy, not shared with the internal panel.** The rule
 * for this estate is that no project imports another's code: a change made over
 * there for their reasons must never quietly alter who can download a file here.
 * Sixty lines repeated is the cheaper mistake.
 *
 * The order is the whole point:
 *
 *   1. Ask the database, **as the person asking**, for the file's row. The
 *      policies on `project_files` decide — a client gets it only if it is their
 *      project and it is marked visible to them. No row means no file.
 *   2. Only then, with the service role, sign a URL that lives for a minute.
 *
 * **404 for "not yours", never 403.** A 403 confirms the file exists, which is
 * information somebody probing does not otherwise have.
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

  const { data: file } = await supabase
    .from("project_files")
    .select("storage_key, filename")
    .eq("id", id)
    .maybeSingle();

  if (!file) return new NextResponse("Not found", { status: 404 });

  const admin = createAdminClient();

  const { data: signed, error } = await admin.storage
    .from("project-files")
    .createSignedUrl(file.storage_key, 60, { download: file.filename });

  if (error || !signed) {
    console.error("[files] could not sign the url:", error?.message);
    return new NextResponse("That file could not be opened.", { status: 500 });
  }

  return NextResponse.redirect(signed.signedUrl);
}
