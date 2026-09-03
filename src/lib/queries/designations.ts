import "server-only";

import { createClient } from "@/lib/supabase/server";

/**
 * What people are called.
 *
 * ---------------------------------------------------------------------------
 * **A designation is not a role.** A role decides what somebody may do — it is
 * read by every menu and every policy. A designation is what goes beside their
 * name: "Senior Software Developer", "UI/UX Designer". It decides nothing, and
 * that is exactly why it must not be stored as one: needing a new role to give
 * somebody a new title is how permissions drift.
 *
 * **Read from the master list**, so renaming a title in the company admin
 * renames it everywhere it appears rather than in one screen.
 *
 * ---------------------------------------------------------------------------
 * **Not cached, and the first version was — which broke the project page.**
 *
 * `unstable_cache` refuses anything that reads `cookies()`, and every client in
 * this application does, because every read is made as the person asking:
 *
 *     Route /p/[slug] used `cookies()` inside a function cached with
 *     `unstable_cache()`. Accessing Dynamic data sources inside a cache scope
 *     is not supported.
 *
 * The board stopped rendering entirely. The alternative — reaching for the
 * service role so there is no session to cache around — would be using an
 * unrestricted key to read sixteen public words, which is a worse trade than
 * one small query per page.
 */
export async function designationLabels(): Promise<Map<string, string>> {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("designations_master")
    .select("key, label")
    .order("sort_order");

  if (error) {
    /* Not thrown. A missing title is a name without a subtitle, which is what
       this looked like yesterday — not a reason for a screen to fail. */
    console.error("[designations] read failed:", error.message);
    return new Map();
  }

  return new Map((data ?? []).map((row) => [row.key, row.label]));
}

/**
 * One person's title, or nothing.
 *
 * Falls back to the key rather than to an invented word: a title that has been
 * removed from the master list shows as `senior_developer`, which is ugly and
 * true. "Team member" would be neither.
 */
export function titleFor(
  labels: Map<string, string>,
  key: string | null | undefined,
): string | null {
  if (!key) return null;
  return labels.get(key) ?? key;
}
