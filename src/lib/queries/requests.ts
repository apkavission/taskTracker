import "server-only";

import { createClient } from "@/lib/supabase/server";
import type {
  ClientRequestRow,
  RequestMessageRow,
} from "@/types/database";

/**
 * A client request as a conversation, and the delivery that unlocks changes.
 *
 * The owner's model, 2026-08-30:
 *
 *   A client asks for something. It is a **thread**, not a form — somebody asks
 *   what they mean, they answer, and only then is there enough to decide.
 *   Until it is approved, **no developer sees it at all.** That is a row policy,
 *   not a filter here: `client_requests` is readable by staff only once
 *   `approved_at` is set, and by an admin always.
 *   Once every person on the project has marked their part done, the project
 *   counts as delivered and the client's agreed **change rounds** begin.
 *
 * Nothing in this file re-implements those rules. It reads what the database is
 * willing to hand over, and the screens draw it — which is why an employee
 * opening a request they should not see gets "not found" rather than a screen
 * that carefully hides everything.
 */

export interface RequestThread {
  request: ClientRequestRow;
  project: { id: string; name: string; slug: string };
  messages: RequestMessageRow[];
}

export async function getRequestThread(requestId: string): Promise<RequestThread | null> {
  const supabase = await createClient();

  const { data: request, error } = await supabase
    .from("client_requests")
    .select("*, project:client_projects(id, name, slug)")
    .eq("id", requestId)
    .maybeSingle();

  if (error) console.error("[requests] thread failed:", error.message);
  if (!request) return null;

  /*
    Internal messages are filtered by the policy, not here.

    A client's request for this list simply does not include them. There is no
    condition in this file and there must not be one — that is the difference
    between a rule and a habit, and a habit is what gets forgotten in the next
    screen somebody writes.
  */
  const { data: messages, error: messagesError } = await supabase
    .from("request_messages")
    .select("*")
    .eq("request_id", requestId)
    .order("created_at", { ascending: true });

  if (messagesError) console.error("[requests] messages failed:", messagesError.message);

  const shaped = request as unknown as ClientRequestRow & {
    project: { id: string; name: string; slug: string };
  };

  return {
    request: shaped,
    project: shaped.project,
    messages: (messages ?? []) as RequestMessageRow[],
  };
}

export interface MemberProgress {
  staffId: string;
  name: string;
  role: string;
  completedAt: string | null;
  note: string | null;
}

export interface Delivery {
  members: MemberProgress[];
  /** Everybody on the project has marked their part done. */
  delivered: boolean;
  deliveredAt: string | null;
  changeLimit: number;
  changesUsed: number;
  changeTerms: string | null;
}

/**
 * Where the project stands: who is finished, and what the change allowance is.
 *
 * **A project with nobody on it is not delivered.** The empty case matters more
 * than it looks: "nobody is unfinished" is trivially true of an empty team, and
 * treating that as delivered would open a client's change rounds on a project
 * that has not been started. The database's `scope_is_complete` makes the same
 * distinction, and so does this.
 */
export async function getDelivery(projectId: string): Promise<Delivery> {
  const supabase = await createClient();

  const [membersResult, projectResult, changesResult] = await Promise.all([
    supabase
      .from("project_members")
      .select("staff_id, role, completed_at, completion_note, staff:staff(full_name)")
      .eq("project_id", projectId),
    supabase
      .from("client_projects")
      .select("change_limit, change_terms, scope_delivered_at")
      .eq("id", projectId)
      .maybeSingle(),
    supabase
      .from("client_requests")
      .select("id", { count: "exact", head: true })
      .eq("project_id", projectId)
      .not("change_number", "is", null),
  ]);

  if (membersResult.error)
    console.error("[requests] members failed:", membersResult.error.message);
  if (projectResult.error)
    console.error("[requests] project failed:", projectResult.error.message);

  const rows = (membersResult.data ?? []) as unknown as {
    staff_id: string;
    role: string;
    completed_at: string | null;
    completion_note: string | null;
    staff: { full_name: string } | null;
  }[];

  const members: MemberProgress[] = rows.map((row) => ({
    staffId: row.staff_id,
    name: row.staff?.full_name ?? "Someone",
    role: row.role,
    completedAt: row.completed_at,
    note: row.completion_note,
  }));

  return {
    members,
    delivered: members.length > 0 && members.every((member) => member.completedAt),
    deliveredAt: projectResult.data?.scope_delivered_at ?? null,
    changeLimit: projectResult.data?.change_limit ?? 0,
    changesUsed: changesResult.count ?? 0,
    changeTerms: projectResult.data?.change_terms ?? null,
  };
}
