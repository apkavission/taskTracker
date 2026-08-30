import "server-only";

import { createClient } from "@/lib/supabase/server";
import type { TrackerSession } from "@/lib/auth/session";

/**
 * What is waiting on the person looking.
 *
 * **The gap this fills was the largest one left.** Everything built on
 * 2026-08-30 assumed somebody would open the right screen: a handover offered to
 * a developer who does not open that task is a message in a bottle; leave
 * waiting on an admin who does not open the leave screen is somebody who cannot
 * plan their week; a request nobody has approved is a client being ignored while
 * the team believes it was dealt with.
 *
 * **It is a pull, not a push.** No emails, no bell that clears itself, no
 * "unread" state to keep in step with reality. Every count here is a live query
 * for rows that are genuinely still waiting, so it cannot claim there is nothing
 * to do when there is, and it cannot nag about something already done. The cost
 * is that you have to look; the benefit is that it is never wrong.
 *
 * Each entry is a thing somebody can act on, with the link to act on it. A
 * notice that tells you something is waiting and not where is worse than
 * silence — it makes you hunt.
 */

export interface WaitingItem {
  id: string;
  what: string;
  detail: string;
  href: string;
  /** Days it has been waiting. Shown from three days, which is when it starts to hurt. */
  days: number;
}

export interface Waiting {
  /** Work another developer has offered to this person. */
  handovers: WaitingItem[];
  /** Leave this admin has to answer. Never their own — they cannot decide it. */
  leave: WaitingItem[];
  /** Client requests nobody has agreed to yet. Admin only, by policy. */
  requests: WaitingItem[];
  /** Approvals sitting with the client. Their action, and our problem. */
  approvals: WaitingItem[];
  total: number;
}

function daysSince(when: string): number {
  return Math.max(0, Math.floor((Date.now() - new Date(when).getTime()) / 86_400_000));
}

const EMPTY: Waiting = {
  handovers: [],
  leave: [],
  requests: [],
  approvals: [],
  total: 0,
};

export async function getWaiting(session: TrackerSession): Promise<Waiting> {
  const supabase = await createClient();
  const isAdmin = session.kind === "admin";

  const [transfersResult, leaveResult, requestsResult, approvalsResult] = await Promise.all([
    session.staff
      ? supabase
          .from("task_transfers")
          .select(
            "id, created_at, reason, task_id, from_person:staff!task_transfers_from_staff_id_fkey(full_name), task:tasks(title)",
          )
          .eq("to_staff_id", session.staff.id)
          .eq("status", "pending")
          .order("created_at")
      : Promise.resolve({ data: null, error: null }),

    isAdmin
      ? supabase
          .from("leave_requests")
          .select(
            "id, created_at, from_date, to_date, staff_id, person:staff!leave_requests_staff_id_fkey(full_name)",
          )
          .eq("status", "pending")
          .order("from_date")
      : Promise.resolve({ data: null, error: null }),

    isAdmin
      ? supabase
          .from("client_requests")
          .select("id, created_at, title, project:client_projects(name)")
          .is("approved_at", null)
          .in("status", ["submitted", "under_review"])
          .order("created_at")
      : Promise.resolve({ data: null, error: null }),

    supabase
      .from("approvals")
      .select("id, created_at, title, project:client_projects(name, slug)")
      .eq("status", "pending")
      .order("created_at"),
  ]);

  for (const [what, result] of [
    ["handovers", transfersResult],
    ["leave", leaveResult],
    ["requests", requestsResult],
    ["approvals", approvalsResult],
  ] as const) {
    const failed = (result as { error?: { message: string } | null }).error;
    if (failed) console.error(`[waiting] ${what} failed:`, failed.message);
  }

  const handovers: WaitingItem[] = (
    (transfersResult.data ?? []) as unknown as {
      id: string;
      created_at: string;
      reason: string;
      task_id: string;
      from_person: { full_name: string } | null;
      task: { title: string } | null;
    }[]
  ).map((row) => ({
    id: row.id,
    what: `${row.from_person?.full_name ?? "Somebody"} wants to hand you a task`,
    detail: row.task?.title ?? row.reason,
    href: `/task/${row.task_id}`,
    days: daysSince(row.created_at),
  }));

  /*
    An admin's own request is left out.

    They cannot decide it — the database refuses self-approval — so listing it
    here would be telling somebody to do something that will be refused, every
    time they look, until another admin gets to it.
  */
  const leave: WaitingItem[] = (
    (leaveResult.data ?? []) as unknown as {
      id: string;
      created_at: string;
      from_date: string;
      to_date: string;
      staff_id: string;
      person: { full_name: string } | null;
    }[]
  )
    .filter((row) => row.staff_id !== session.staff?.id)
    .map((row) => ({
      id: row.id,
      what: `${row.person?.full_name ?? "Somebody"} has asked for leave`,
      detail:
        row.from_date === row.to_date ? row.from_date : `${row.from_date} – ${row.to_date}`,
      href: "/leave?tab=waiting",
      days: daysSince(row.created_at),
    }));

  const requests: WaitingItem[] = (
    (requestsResult.data ?? []) as unknown as {
      id: string;
      created_at: string;
      title: string;
      project: { name: string } | null;
    }[]
  ).map((row) => ({
    id: row.id,
    what: "A client is waiting for an answer",
    detail: `${row.title}${row.project ? ` · ${row.project.name}` : ""}`,
    href: `/request/${row.id}`,
    days: daysSince(row.created_at),
  }));

  const approvals: WaitingItem[] = (
    (approvalsResult.data ?? []) as unknown as {
      id: string;
      created_at: string;
      title: string;
      project: { name: string; slug: string } | null;
    }[]
  ).map((row) => ({
    id: row.id,
    what:
      session.kind === "client"
        ? "We are waiting on your approval"
        : "Waiting on the client",
    detail: `${row.title}${row.project ? ` · ${row.project.name}` : ""}`,
    href: row.project ? `/p/${row.project.slug}/approvals` : "/",
    days: daysSince(row.created_at),
  }));

  const total =
    handovers.length + leave.length + requests.length + approvals.length;

  return { handovers, leave, requests, approvals, total };
}

export { EMPTY as NOTHING_WAITING };
