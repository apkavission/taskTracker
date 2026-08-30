import "server-only";

import { createClient } from "@/lib/supabase/server";
import { resolveMenu } from "@/lib/auth/menu";
import { workingDays, type LeaveType } from "@/lib/leave";
import { currentYear, getHolidays, getLeaveTypes } from "@/lib/queries/leave";
import type { MenuKey } from "@/lib/nav";

/**
 * The team, for an admin.
 *
 * Three things about each person, and they come from three different places on
 * purpose:
 *
 *   **Who they are and what role they hold** — from the company website. Not
 *   editable here; employees are created there, which is the owner's rule.
 *   **Which tracker screens they reach** — here, because these screens exist
 *   only in this application and the website has never heard of them.
 *   **How much leave they get** — here, because it is a decision about the year
 *   rather than about the person.
 *
 * The split is worth stating plainly on the screen too, or somebody will look
 * for the name field and conclude it is broken.
 */

export interface Person {
  id: string;
  name: string;
  roleKey: string | null;
  roleLabel: string;
  isAdmin: boolean;
  isActive: boolean;
  /** The tracker screens they reach, already resolved. */
  menu: MenuKey[];
  extra: string[];
  denied: string[];
  address: string | null;
  fenced: boolean;
  /** Entitlement and days taken, per master leave type, for the year. */
  leave: { kind: string; label: string; entitled: number; taken: number }[];
}

export interface People {
  people: Person[];
  types: LeaveType[];
  year: number;
}

export async function getPeople(): Promise<People> {
  const supabase = await createClient();
  const year = currentYear();

  const [staffResult, rolesResult, types, holidays] = await Promise.all([
    supabase
      .from("staff")
      .select(
        "id, full_name, role_key, is_active, tracker_menu_extra, tracker_menu_denied",
      )
      .order("full_name"),
    supabase.from("roles_master").select("key, label, is_owner, is_active"),
    getLeaveTypes(),
    getHolidays(year),
  ]);

  if (staffResult.error) console.error("[people] staff failed:", staffResult.error.message);
  if (rolesResult.error) console.error("[people] roles failed:", rolesResult.error.message);

  const roles = new Map(
    (rolesResult.data ?? []).map((role) => [
      role.key,
      { label: role.label, isOwner: role.is_owner && role.is_active },
    ]),
  );

  const staff = (staffResult.data ?? []) as unknown as {
    id: string;
    full_name: string;
    role_key: string | null;
    is_active: boolean;
    tracker_menu_extra: string[] | null;
    tracker_menu_denied: string[] | null;
  }[];

  const ids = staff.map((person) => person.id);

  const [entitlementsResult, requestsResult, workplacesResult] = await Promise.all([
    supabase.from("leave_entitlements").select("*").eq("year", year).in("staff_id", ids),
    supabase
      .from("leave_requests")
      .select("staff_id, kind, kind_key, from_date, to_date, day_part")
      .eq("status", "approved")
      .gte("from_date", `${year}-01-01`)
      .in("staff_id", ids),
    supabase.from("staff_workplace").select("staff_id, address, work_latitude"),
  ]);

  if (entitlementsResult.error)
    console.error("[people] entitlements failed:", entitlementsResult.error.message);

  const closed = new Set(
    holidays.filter((day) => !day.is_optional).map((day) => day.on_date),
  );

  /* Taken days, worked out the same way the database counts them. Weekends and
     company holidays do not count, so a fortnight is ten days and not fourteen. */
  const taken = new Map<string, number>();
  for (const row of requestsResult.data ?? []) {
    const key = `${row.staff_id}:${row.kind_key ?? row.kind}`;
    const days = workingDays(row.from_date, row.to_date, row.day_part, closed);
    taken.set(key, (taken.get(key) ?? 0) + days);
  }

  const entitled = new Map<string, number>();
  for (const row of entitlementsResult.data ?? []) {
    entitled.set(`${row.staff_id}:${row.kind_key ?? row.kind}`, Number(row.days));
  }

  const workplaces = new Map(
    ((workplacesResult.data ?? []) as unknown as {
      staff_id: string;
      address: string | null;
      work_latitude: number | null;
    }[]).map((row) => [row.staff_id, row]),
  );

  const people: Person[] = staff.map((person) => {
    const role = person.role_key ? roles.get(person.role_key) : undefined;
    const isAdmin = role?.isOwner ?? false;
    const workplace = workplaces.get(person.id);

    return {
      id: person.id,
      name: person.full_name,
      roleKey: person.role_key,
      roleLabel: role?.label ?? person.role_key ?? "No role",
      isAdmin,
      isActive: person.is_active,
      menu: [
        ...resolveMenu({
          isAdmin,
          tracker_menu_extra: person.tracker_menu_extra,
          tracker_menu_denied: person.tracker_menu_denied,
        }),
      ],
      extra: person.tracker_menu_extra ?? [],
      denied: person.tracker_menu_denied ?? [],
      address: workplace?.address ?? null,
      fenced: workplace?.work_latitude != null,
      leave: types.map((type) => ({
        kind: type.key,
        label: type.label,
        entitled: entitled.get(`${person.id}:${type.key}`) ?? 0,
        taken: taken.get(`${person.id}:${type.key}`) ?? 0,
      })),
    };
  });

  return { people, types, year };
}
