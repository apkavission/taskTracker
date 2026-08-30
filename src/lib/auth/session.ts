import "server-only";

import { notFound, redirect } from "next/navigation";
import { canReach } from "@/lib/auth/menu";
import type { MenuKey } from "@/lib/nav";
import { createClient } from "@/lib/supabase/server";
import type { ClientUserRow, StaffRow } from "@/types/database";

/**
 * Who is asking, and what that lets them do.
 *
 * **Three kinds of person, not two, and not a ladder.** A client, an employee
 * and an admin have genuinely different powers rather than more or less of the
 * same thing:
 *
 *   **Client**   Their own project, the parts marked visible, and nothing about
 *                how the work is done. They ask; they do not assign.
 *   **Employee** The projects they are on. They do the work, move it, and talk
 *                about it — including in notes a client never sees.
 *   **Admin**    Everything, plus the two things that are about authority rather
 *                than work: who is on a project, and whose task is whose.
 *
 * **Which of the three somebody is, is not decided here.** It comes from the
 * master roles list in the company website, read through `portal.roles_master`.
 * The owner's rule on 2026-08-30: employees are added in the website, clients in
 * the internal panel, and whatever is there is what appears here. A second list
 * of roles in this file would be the stale one.
 *
 * **Where each boundary really lives.** Client against staff is in the database,
 * in row-level security, because on the wrong side of it a client sees another
 * client's work — and a condition in a component can be forgotten silently.
 * Admin against employee is in the database for writes and in the application
 * for what is listed, which is deliberate and is written down in
 * `20260830000011_tracker_roles.sql`.
 */

export type Capability =
  /** Put people on projects, assign somebody else's work, decide leave. */
  | "manage"
  /** Move work, comment internally, log time. */
  | "work"
  /** Ask for things, answer approvals, comment where a client may. */
  | "ask";

export interface TrackerSession {
  userId: string;
  email: string | null;
  /** Exactly one of these is set. */
  staff: StaffRow | null;
  clientUser: ClientUserRow | null;
  kind: "admin" | "employee" | "client";
  /** The master role, as the website describes it. Null if it no longer exists. */
  role: { key: string; label: string; isOwner: boolean } | null;
  can: (capability: Capability) => boolean;
  name: string;
}

const CAPABILITIES: Record<TrackerSession["kind"], Capability[]> = {
  admin: ["manage", "work"],
  employee: ["work"],
  client: ["ask"],
};

export async function getTrackerSession(): Promise<TrackerSession | null> {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return null;

  const [staffResult, clientResult] = await Promise.all([
    supabase.from("staff").select("*").eq("auth_user_id", user.id).maybeSingle(),
    supabase.from("client_users").select("*").eq("auth_user_id", user.id).maybeSingle(),
  ]);

  const staff = staffResult.data?.is_active ? staffResult.data : null;
  const clientUser = clientResult.data?.is_active ? clientResult.data : null;

  if (!staff && !clientUser) return null;

  /*
    The master role, looked up by key.

    Null is a real state and it is handled rather than defended against: a role
    that has been renamed or deleted in the website leaves somebody on staff with
    no role, and the honest consequence is that they keep their work and lose
    their authority. **Failing towards "not an admin" is the safe direction** —
    the alternative would be somebody gaining power because a row went missing.
  */
  let role: TrackerSession["role"] = null;

  if (staff?.role_key) {
    const { data } = await supabase
      .from("roles_master")
      .select("key, label, is_owner, is_active")
      .eq("key", staff.role_key)
      .maybeSingle();

    if (data?.is_active) {
      role = { key: data.key, label: data.label, isOwner: data.is_owner };
    }
  }

  /*
    Staff wins if somebody is somehow both.

    It happens — a person at a client company who later joins us, or an email
    reused in testing. Resolving towards staff is the safe direction: the
    alternative hands an employee the client's narrower view and leaves them
    unable to work, which is a bug people report. The reverse hands a client an
    employee's view, which is a bug nobody reports.
  */
  const kind: TrackerSession["kind"] = staff
    ? role?.isOwner
      ? "admin"
      : "employee"
    : "client";

  return {
    userId: user.id,
    email: user.email ?? null,
    staff,
    clientUser,
    kind,
    role,
    can: (capability) => CAPABILITIES[kind].includes(capability),
    name: staff?.full_name ?? clientUser?.full_name ?? "there",
  };
}

/** Signed in as anybody the tracker knows, or away. */
export async function requireSession(): Promise<TrackerSession> {
  const session = await getTrackerSession();
  if (!session) redirect("/no-access");
  return session;
}

/** Staff — an employee or an admin. */
export async function requireStaff(): Promise<TrackerSession & { staff: StaffRow }> {
  const session = await requireSession();
  if (!session.staff) notFound();
  return session as TrackerSession & { staff: StaffRow };
}

/**
 * Staff, allowed to open this particular screen.
 *
 * A screen somebody may not reach answers as though it does not exist. Not "you
 * are not allowed" — a refusal that explains itself has told the reader that the
 * screen is there, which is information they did not have.
 */
export async function requireMenu(
  key: MenuKey,
): Promise<TrackerSession & { staff: StaffRow }> {
  const session = await requireStaff();

  const allowed = canReach(
    {
      isAdmin: session.kind === "admin",
      tracker_menu_extra: session.staff.tracker_menu_extra,
      tracker_menu_denied: session.staff.tracker_menu_denied,
    },
    key,
  );

  if (!allowed) notFound();
  return session;
}

/** An admin, as the master role defines one. */
export async function requireAdmin(): Promise<TrackerSession & { staff: StaffRow }> {
  const session = await requireStaff();
  if (session.kind !== "admin") notFound();
  return session;
}

/** Somebody at a client company. */
export async function requireClient(): Promise<
  TrackerSession & { clientUser: ClientUserRow }
> {
  const session = await requireSession();
  if (!session.clientUser) notFound();
  return session as TrackerSession & { clientUser: ClientUserRow };
}

/** The menu this person sees, in the shape `navFor` wants. */
export function menuSubject(session: TrackerSession) {
  return {
    isAdmin: session.kind === "admin",
    tracker_menu_extra: session.staff?.tracker_menu_extra ?? [],
    tracker_menu_denied: session.staff?.tracker_menu_denied ?? [],
  };
}
