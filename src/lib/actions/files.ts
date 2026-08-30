"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireStaff } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { type ActionState } from "@/lib/actions/state";

/**
 * Attaching something to a project, from where the work happens.
 *
 * A developer with a screenshot, an export, a font file the client sent — until
 * now that went by email and was gone in a week. The panel could hold files and
 * the tracker could not, which meant the person most likely to have one had
 * nowhere to put it.
 *
 * **Uploads here default to internal.** The panel's default is the opposite,
 * and both are right: somebody uploading on the commercial screen is usually
 * attaching a contract, and somebody uploading mid-build is usually attaching a
 * screenshot of something broken. Whoever is wrong can change it in the panel in
 * one click.
 *
 * The bucket is private and nothing links straight to it — every download goes
 * through `/api/files/[id]`, which asks the database as the person clicking.
 */

const MAX_BYTES = 25 * 1024 * 1024;

const uploadSchema = z.object({
  project_id: z.string().uuid(),
  category: z.enum(["document", "design", "deliverable", "reference"]),
  is_client_visible: z.boolean(),
});

function keyFor(projectId: string, filename: string): string {
  const suffix = filename.includes(".") ? filename.slice(filename.lastIndexOf(".")) : "";
  const stamp = Date.now().toString(36);
  const noise = Math.random().toString(36).slice(2, 8);
  return `${projectId}/${stamp}-${noise}${suffix.toLowerCase().slice(0, 12)}`;
}

export async function attachFile(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const session = await requireStaff();

  const parsed = uploadSchema.safeParse({
    project_id: formData.get("project_id"),
    category: formData.get("category") || "reference",
    is_client_visible: formData.get("is_client_visible") === "on",
  });

  if (!parsed.success) {
    return { status: "error", message: "That request did not make sense." };
  }

  const file = formData.get("file");

  if (!(file instanceof File) || file.size === 0) {
    return { status: "error", message: "Choose a file first." };
  }

  if (file.size > MAX_BYTES) {
    return {
      status: "error",
      message: `That file is ${Math.round(file.size / 1024 / 1024)} MB and the limit is 25 MB. Send anything larger by a link.`,
    };
  }

  const supabase = await createClient();

  /* Their project, decided by the policy rather than here. Checked before
     anything reaches storage, so a refusal never leaves an orphan object. */
  const { data: project } = await supabase
    .from("client_projects")
    .select("id, slug")
    .eq("id", parsed.data.project_id)
    .maybeSingle();

  if (!project) return { status: "error", message: "That project is no longer there." };

  const key = keyFor(project.id, file.name);
  const admin = createAdminClient();

  const { error: uploadError } = await admin.storage
    .from("project-files")
    .upload(key, file, { contentType: file.type || "application/octet-stream" });

  if (uploadError) {
    console.error("[files] upload failed:", uploadError.message);
    return { status: "error", message: "That did not upload. Nothing was saved." };
  }

  const { error } = await supabase.from("project_files").insert({
    project_id: project.id,
    filename: file.name.slice(0, 200),
    storage_key: key,
    mime_type: file.type || null,
    size_bytes: file.size,
    category: parsed.data.category,
    is_client_visible: parsed.data.is_client_visible,
    uploaded_by: session.staff.id,
  });

  if (error) {
    // An object nothing points at is invisible, permanent and billed for.
    console.error("[files] could not record the upload:", error.message);
    await admin.storage.from("project-files").remove([key]);

    return { status: "error", message: "That did not save. Nothing was kept." };
  }

  revalidatePath(`/p/${project.slug}`);

  return {
    status: "success",
    message: parsed.data.is_client_visible
      ? "Attached, and the client can see it."
      : "Attached, and kept internal.",
  };
}
