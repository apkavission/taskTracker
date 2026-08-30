"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireMenu } from "@/lib/auth/session";
import { menuOverrides } from "@/lib/auth/menu";
import { createClient } from "@/lib/supabase/server";
import { type ActionState } from "@/lib/actions/state";

/**
 * What an admin decides about somebody in this application, and nothing more.
 *
 * **Names, roles and addresses are not here.** Employees are created in the
 * company website — the owner's rule — and editing them from two places is how
 * two answers to "what is this person's role" come to exist. This file changes
 * only the two things the website has never heard of: which of *these* screens
 * somebody reaches, and how much leave they get this year.
 */

/**
 * Which tracker screens one person reaches.
 *
 * Stored as the difference from their default rather than as a list, so
 * somebody promoted to admin picks up the admin screens automatically instead of
 * keeping a frozen copy of what a developer could see. `menuOverrides` works
 * that out; this only saves it.
 *
 * The owner's case for it, on 2026-08-30: making somebody a manager and handing
 * them part of this panel — reports, say — without making them an admin.
 */
export async function saveMenuGrants(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const session = await requireMenu("people");

  if (session.kind !== "admin") {
    return { status: "error", message: "Only an admin can change what people see." };
  }

  const staffId = String(formData.get("staff_id") ?? "");
  const isAdmin = formData.get("is_admin") === "true";

  if (!staffId) return { status: "error", message: "That request did not make sense." };

  const wanted = formData.getAll("menu").map(String);
  const { tracker_menu_extra, tracker_menu_denied } = menuOverrides(isAdmin, wanted);

  const supabase = await createClient();

  const { error } = await supabase
    .from("staff")
    .update({ tracker_menu_extra, tracker_menu_denied })
    .eq("id", staffId);

  if (error) {
    console.error("[people] menu save failed:", error.message);
    return { status: "error", message: "Could not save. Nothing was changed." };
  }

  revalidatePath("/", "layout");

  return {
    status: "success",
    message: "Saved. It applies on their next request — they do not need to sign in again.",
  };
}

const entitlementSchema = z.object({
  staff_id: z.string().uuid(),
  kind: z.string().trim().min(1),
  year: z.coerce.number().int().min(2020).max(2100),
  days: z.coerce
    .number()
    .min(0, "Days cannot be negative.")
    .max(365, "That is more days than there are."),
});

/**
 * How many days of one kind somebody gets this year.
 *
 * **Only the entitlement is stored.** What is left is entitlement minus the
 * working days in approved requests, worked out every time it is shown. A stored
 * balance is a second copy of a number, and the day it disagrees with the
 * requests is the day somebody is told they cannot take leave they have.
 *
 * Written as an upsert because setting an allowance for the first time and
 * changing it are the same act from where an admin is sitting, and two buttons
 * for one intention is how you get a screen where one of them is always the
 * wrong one.
 */
export async function saveEntitlement(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const session = await requireMenu("people");

  if (session.kind !== "admin") {
    return { status: "error", message: "Only an admin can set leave allowances." };
  }

  const parsed = entitlementSchema.safeParse({
    staff_id: formData.get("staff_id"),
    kind: formData.get("kind"),
    year: formData.get("year"),
    days: formData.get("days"),
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: parsed.error.issues[0]?.message ?? "Check the number.",
    };
  }

  const supabase = await createClient();

  const { error } = await supabase.from("leave_entitlements").upsert(
    {
      staff_id: parsed.data.staff_id,
      year: parsed.data.year,
      kind_key: parsed.data.kind,
      days: parsed.data.days,
    },
    { onConflict: "staff_id,year,kind_key" },
  );

  if (error) {
    console.error("[people] entitlement failed:", error.message);
    return { status: "error", message: "Could not save that allowance." };
  }

  revalidatePath("/people");
  revalidatePath("/leave");

  return { status: "success", message: "Saved." };
}
