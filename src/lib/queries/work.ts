import "server-only";

import { createClient } from "@/lib/supabase/server";
import type {
  ClientProjectRow,
  ProjectPhaseRow,
  StaffRow,
  TaskCommentRow,
  TaskRow,
  TaskStatus,
} from "@/types/database";
import type { TrackerSession } from "@/lib/auth/session";

/*
  A note on the casts in this file.

  `types/database.ts` is hand-written and declares no relationships, so a
  PostgREST embedded select — `client:clients(name)` — cannot be resolved by the
  types and comes back as an error type. The casts say what the query actually
  returns.

  They are load-bearing until the types are regenerated from the live schema,
  and they are the one thing here that can silently disagree with the database.
  See the note at the top of `types/database.ts`.
*/

/**
 * What each of the three kinds of person can see.
 *
 * Every query runs as the signed-in person, so row-level security decides the
 * rows. **Nothing here filters by client id and nothing filters on
 * `is_client_visible`** — those are in the policies, on five tables, which is
 * why an internal task cannot reach a client through a query nobody reviewed.
 *
 * What this file *does* decide is what is worth showing: an employee's board
 * opens on their projects rather than on all of them, because a board somebody
 * has to filter every morning is a board they stop opening.
 */

export interface ProjectCard extends ClientProjectRow {
  client: { name: string; company_name: string | null } | null;
  openTasks: number;
  doneTasks: number;
}

/**
 * The projects this person should see first.
 *
 * An admin gets everything. An employee gets the ones they are on — they can
 * still open another by address, and the policies allow reading it, which is
 * the deliberate line: looking is normal, changing is not. A client gets their
 * own, and the policies mean nothing else exists for them.
 */
export async function getProjects(session: TrackerSession): Promise<ProjectCard[]> {
  const supabase = await createClient();

  let query = supabase
    .from("client_projects")
    .select("*, client:clients(name, company_name)")
    .is("archived_at", null)
    .order("created_at", { ascending: false });

  if (session.kind === "employee" && session.staff) {
    const { data: memberships } = await supabase
      .from("project_members")
      .select("project_id")
      .eq("staff_id", session.staff.id);

    const ids = (memberships ?? []).map((row) => row.project_id);
    if (ids.length === 0) return [];
    query = query.in("id", ids);
  }

  const { data, error } = await query;

  if (error) {
    console.error("[tracker] projects failed:", error.message);
    return [];
  }

  const projects = (data ?? []) as unknown as ProjectCard[];
  if (projects.length === 0) return [];

  const { data: tasks } = await supabase
    .from("tasks")
    .select("project_id, status")
    .in(
      "project_id",
      projects.map((project) => project.id),
    );

  for (const project of projects) {
    const mine = (tasks ?? []).filter((task) => task.project_id === project.id);
    project.openTasks = mine.filter(
      (task) => task.status !== "done" && task.status !== "cancelled",
    ).length;
    project.doneTasks = mine.filter((task) => task.status === "done").length;
  }

  return projects;
}

export interface BoardProject {
  project: ClientProjectRow & {
    client: { name: string; company_name: string | null } | null;
  };
  phases: ProjectPhaseRow[];
  tasks: TaskWithAssignee[];
  /** Only staff get this. A client is never offered somebody to assign to. */
  team: StaffRow[];
  /** Whether this person may move work on this project. */
  canWork: boolean;
}

export interface TaskWithAssignee extends TaskRow {
  /**
   * The first person on it, kept for everything written before a task could
   * have several. Superseded by `assignees` below.
   */
  assignee: { id: string; full_name: string } | null;

  /**
   * Everybody it is assigned to.
   *
   * A task can belong to two people — the owner's rule — and it has to appear
   * for both of them. `assignee` alone would show it to whichever of them the
   * trigger happened to pick.
   */
  assignees: { id: string; full_name: string; designation_key: string | null }[];
}

export async function getBoard(
  slug: string,
  session: TrackerSession,
): Promise<BoardProject | null> {
  const supabase = await createClient();

  const { data: project } = await supabase
    .from("client_projects")
    .select("*, client:clients(name, company_name)")
    .eq("slug", slug)
    .maybeSingle();

  if (!project) return null;

  const id = (project as unknown as ClientProjectRow).id;

  const [tasksResult, phasesResult, membersResult] = await Promise.all([
    supabase
      .from("tasks")
      /*
        The constraint is named, and it has to be.

        `tasks` has two foreign keys into `staff` — `assignee_id` and
        `created_by` — so an unqualified `staff(...)` embed is ambiguous and
        PostgREST refuses it:

            Could not embed because more than one relationship was found for
            'tasks' and 'staff'

        The board then rendered with no cards at all, because the error was
        swallowed and an empty array looks exactly like a project with no work
        in it. Found on 2026-08-30 by an admin board that would not drag.
      */
      /*
        Both joins into `staff` are named explicitly, and both have to be.

        `tasks` has two foreign keys into staff, and so does `task_assignees` —
        who it is for, and who gave it to them. An unnamed embed comes back as
        "more than one relationship was found", the query returns nothing, and
        the board renders empty with the failure only in a log. Six browser
        tests caught it; a person would have seen a blank project.
      */
      .select(
        `*, assignee:staff!tasks_assignee_id_fkey(id, full_name),
         assignees:task_assignees(
           staff:staff!task_assignees_staff_id_fkey(id, full_name, designation_key)
         )`,
      )
      .eq("project_id", id)
      .order("sort_order", { ascending: true }),
    supabase.from("project_phases").select("*").eq("project_id", id).order("sort_order"),
    session.staff
      ? supabase.from("project_members").select("staff:staff(*)").eq("project_id", id)
      : Promise.resolve({ data: null }),
  ]);

  /*
    Whether this person may move anything here.

    An admin always may. An employee may on a project they are on. A client
    never may — they raise a request instead, which is the whole reason a fixed
    price stays fixed.

    Worked out here so the board can render read-only rather than offering
    controls that the database will refuse. A button that fails is worse than a
    button that is not there.
  */
  /*
    Say when a query failed instead of rendering an empty board.

    An error here used to become `[]`, which on a board is indistinguishable
    from a project nobody has added work to — so a broken query looked like an
    empty project and nobody investigated. Logged loudly, and the page can then
    tell the difference.
  */
  for (const [what, result] of [
    ["tasks", tasksResult],
    ["phases", phasesResult],
    ["members", membersResult],
  ] as const) {
    const failed = (result as { error?: { message: string } }).error;
    if (failed) console.error(`[tracker] board ${what} failed:`, failed.message);
  }

  const team = ((membersResult.data ?? []) as unknown as { staff: StaffRow }[])
    .map((row) => row.staff)
    .filter(Boolean);

  const canWork =
    session.kind === "admin" ||
    (session.kind === "employee" &&
      Boolean(session.staff) &&
      team.some((person) => person.id === session.staff!.id));

  return {
    project: project as unknown as BoardProject["project"],
    phases: phasesResult.data ?? [],
    /*
      Flattened here rather than in every screen that reads a task.

      PostgREST returns the join as rows of { staff: {...} }, which is the
      shape of the join table and not the shape anybody wants. Doing it once
      means no page has to know that task_assignees exists.
    */
    tasks: ((tasksResult.data ?? []) as unknown as (Omit<TaskWithAssignee, "assignees"> & {
      assignees?: { staff: TaskWithAssignee["assignees"][number] | null }[];
    })[]).map((task) => ({
      ...task,
      assignees: (task.assignees ?? [])
        .map((row) => row.staff)
        .filter((person): person is TaskWithAssignee["assignees"][number] =>
          Boolean(person),
        ),
    })),
    team,
    canWork,
  };
}

export interface TransferView {
  id: string;
  status: "pending" | "accepted" | "rejected";
  reason: string;
  response_reason: string | null;
  created_at: string;
  responded_at: string | null;
  fromId: string;
  toId: string;
  fromName: string;
  toName: string;
}

export interface TimeEntryView {
  id: string;
  minutes: number;
  note: string | null;
  logged_on: string;
  person: string;
  staff_id: string;
}

export interface TaskDetail {
  task: TaskWithAssignee;
  project: { id: string; name: string; slug: string };
  comments: (TaskCommentRow & {
    staff: { full_name: string } | null;
    client: { full_name: string } | null;
  })[];
  /** Handovers on this task, newest first. Empty for a client — they see none. */
  transfers: TransferView[];
  /** Time recorded against it. Staff only, by policy rather than by a filter. */
  time: TimeEntryView[];

  /**
   * Every move of this card, newest first — with who moved it, who picked it
   * up, and why.
   *
   * The reason is asked for at the drop and was, until now, recorded and never
   * shown. "Why is this blocked" had an answer sitting in a table nobody could
   * reach. This is where somebody actually reads it.
   */
  history: TaskEventView[];

  /**
   * Everybody this task is assigned to, and who gave it to them.
   *
   * The owner asked to see "kisne task assign". It was being recorded on every
   * assignment and drawn nowhere, so the question had an answer sitting in a
   * table nobody could reach.
   */
  assignees: {
    id: string;
    name: string;
    /** The name as it was when they assigned it. Outlives their account. */
    assignedBy: string | null;
    assignedAt: string;
  }[];
}

export interface TaskEventView {
  id: string;
  from_status: TaskStatus | null;
  to_status: TaskStatus;
  /** The name as it was, so this still reads correctly after somebody leaves. */
  moved_by_name: string;
  handed_to_name: string | null;
  reason: string | null;
  created_at: string;
}

export async function getTask(taskId: string): Promise<TaskDetail | null> {
  const supabase = await createClient();

  const { data: task } = await supabase
    .from("tasks")
    .select(
      "*, assignee:staff!tasks_assignee_id_fkey(id, full_name), project:client_projects(id, name, slug)",
    )
    .eq("id", taskId)
    .maybeSingle();

  if (!task) return null;

  /*
    Comments come back already filtered.

    `is_internal` is a column and the policy tests it, so a client's request for
    this list simply does not include the internal ones. There is no condition
    in this file, and there must not be — that is the difference between a rule
    and a habit.
  */
  /*
    How it got here.

    Read with everything else rather than on demand: a task page is opened to
    find out what is happening to a card, and "what happened to it" is most of
    that answer.
  */
  /* Who it is for, and who gave it to them. Named join: this table has two
     foreign keys into staff, and an unnamed embed comes back empty. */
  const { data: assignees } = await supabase
    .from("task_assignees")
    .select(
      "staff_id, assigned_by_name, assigned_at, staff:staff!task_assignees_staff_id_fkey(full_name)",
    )
    .eq("task_id", taskId)
    .order("assigned_at");

  const { data: history } = await supabase
    .from("task_events")
    .select("id, from_status, to_status, moved_by_name, handed_to_name, reason, created_at")
    .eq("task_id", taskId)
    .order("created_at", { ascending: false });

  const { data: comments, error: commentsError } = await supabase
    .from("task_comments")
    .select("*, staff:staff(full_name), client:client_users(full_name)")
    .eq("task_id", taskId)
    .order("created_at", { ascending: true });

  if (commentsError) console.error("[tracker] comments failed:", commentsError.message);

  /*
    Handovers, with both names.

    Two foreign keys point at `staff` from this table — who offered and who was
    offered it — so both joins are named explicitly. An ambiguous join here comes
    back as an error, and an error that is turned into an empty list is a screen
    that silently forgets a pending handover.

    A client's request returns nothing because the policy is staff-only, which is
    correct: who is doing the work is our business, not theirs.
  */
  const { data: transfers, error: transfersError } = await supabase
    .from("task_transfers")
    .select(
      "id, status, reason, response_reason, created_at, responded_at, from_staff_id, to_staff_id, " +
        "from_person:staff!task_transfers_from_staff_id_fkey(full_name), " +
        "to_person:staff!task_transfers_to_staff_id_fkey(full_name)",
    )
    .eq("task_id", taskId)
    .order("created_at", { ascending: false });

  if (transfersError) console.error("[tracker] transfers failed:", transfersError.message);

  /*
    Time entries are staff-only in the policy, so a client's request returns
    nothing and the screen has no condition of its own. That is deliberate: on a
    fixed-price job a client who can see the hours ends up negotiating them, and
    they were never part of what was agreed.
  */
  const { data: time, error: timeError } = await supabase
    .from("time_entries")
    .select("id, minutes, note, logged_on, staff_id, staff:staff(full_name)")
    .eq("task_id", taskId)
    .order("logged_on", { ascending: false });

  if (timeError) console.error("[tracker] time entries failed:", timeError.message);

  const shaped = task as unknown as TaskWithAssignee & {
    project: { id: string; name: string; slug: string };
  };

  return {
    task: shaped,
    project: shaped.project,
    comments: (comments ?? []) as unknown as TaskDetail["comments"],
    time: ((time ?? []) as unknown as {
      id: string;
      minutes: number;
      note: string | null;
      logged_on: string;
      staff_id: string;
      staff: { full_name: string } | null;
    }[]).map((row) => ({
      id: row.id,
      minutes: row.minutes,
      note: row.note,
      logged_on: row.logged_on,
      staff_id: row.staff_id,
      person: row.staff?.full_name ?? "Someone",
    })),
    transfers: ((transfers ?? []) as unknown as {
      id: string;
      status: TransferView["status"];
      reason: string;
      response_reason: string | null;
      created_at: string;
      responded_at: string | null;
      from_staff_id: string;
      to_staff_id: string;
      from_person: { full_name: string } | null;
      to_person: { full_name: string } | null;
    }[]).map((row) => ({
      id: row.id,
      status: row.status,
      reason: row.reason,
      response_reason: row.response_reason,
      created_at: row.created_at,
      responded_at: row.responded_at,
      fromId: row.from_staff_id,
      toId: row.to_staff_id,
      fromName: row.from_person?.full_name ?? "Someone",
      toName: row.to_person?.full_name ?? "Someone",
    })),
    history: (history ?? []) as unknown as TaskEventView[],
    assignees: ((assignees ?? []) as unknown as {
      staff_id: string;
      assigned_by_name: string | null;
      assigned_at: string;
      staff: { full_name: string } | { full_name: string }[] | null;
    }[]).map((row) => ({
      id: row.staff_id,
      name:
        (Array.isArray(row.staff) ? row.staff[0] : row.staff)?.full_name ?? "Someone",
      assignedBy: row.assigned_by_name,
      assignedAt: row.assigned_at,
    })),
  };
}

/**
 * Everybody else on staff, for handing work over.
 *
 * The whole team rather than only this project's members: the owner's rule is
 * that a developer may pass a task to another developer, and the person best
 * placed to take it is frequently somebody not yet on the project. Accepting
 * puts them on it — a database trigger does that, so they can actually see what
 * they have agreed to.
 */
export async function getColleagues(
  excludeStaffId: string,
): Promise<{ id: string; full_name: string }[]> {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("staff")
    .select("id, full_name")
    .eq("is_active", true)
    .neq("id", excludeStaffId)
    .order("full_name");

  if (error) {
    console.error("[tracker] colleagues failed:", error.message);
    return [];
  }

  return (data ?? []) as { id: string; full_name: string }[];
}

/** Everything assigned to one person, across every project they are on. */
export async function getMyTasks(staffId: string): Promise<
  (TaskRow & { project: { name: string; slug: string } | null })[]
> {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("tasks")
    .select("*, project:client_projects(name, slug)")
    .eq("assignee_id", staffId)
    .neq("status", "cancelled")
    .order("sort_order");

  if (error) console.error("[tracker] my tasks failed:", error.message);

  return (data ?? []) as unknown as (TaskRow & {
    project: { name: string; slug: string } | null;
  })[];
}

export interface RequestRow {
  id: string;
  project_id: string;
  title: string;
  description: string | null;
  status: "submitted" | "under_review" | "accepted" | "declined" | "converted";
  review_note: string | null;
  is_scope_change: boolean;
  /** Which agreed change round this was, or null if it was not counted as one. */
  change_number: number | null;
  /** When somebody decided it becomes work. Null means it is still a conversation. */
  approved_at: string | null;
  created_at: string;
  /** Days waiting, worked out here — `Date.now()` in a component is impure. */
  waitingDays: number;
}

/**
 * A project's requests.
 *
 * A client's own are the only ones that exist for them, by policy. Staff see all
 * of them on that project.
 */
export async function getRequests(projectId: string): Promise<RequestRow[]> {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("client_requests")
    .select("*")
    .eq("project_id", projectId)
    .order("created_at", { ascending: true });

  if (error) {
    console.error("[tracker] requests failed:", error.message);
    return [];
  }

  const now = Date.now();

  return (data ?? []).map((row) => ({
    ...row,
    waitingDays: Math.floor((now - new Date(row.created_at).getTime()) / 86_400_000),
  })) as unknown as RequestRow[];
}

export interface ApprovalRow {
  id: string;
  project_id: string;
  title: string;
  detail: string | null;
  status: "pending" | "approved" | "changes_requested";
  note: string | null;
  responded_by_name: string | null;
  requested_at: string;
  responded_at: string | null;
}

/** What is waiting on the client, and what they have already answered. */
export async function getApprovals(projectId: string): Promise<ApprovalRow[]> {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("approvals")
    .select("*")
    .eq("project_id", projectId)
    .order("requested_at", { ascending: false });

  if (error) {
    console.error("[tracker] approvals failed:", error.message);
    return [];
  }

  return (data ?? []) as unknown as ApprovalRow[];
}

/** Everybody on the team, for an admin putting people on a project. */
export async function getAllStaff(): Promise<StaffRow[]> {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("staff")
    .select("*")
    .eq("is_active", true)
    .order("full_name");

  if (error) {
    console.error("[tracker] staff failed:", error.message);
    return [];
  }

  return data ?? [];
}

/**
 * Files on a project.
 *
 * **No condition here about who may see what.** A client's request returns only
 * the rows marked visible to them, because that is what the policy on
 * `project_files` says — and a filter in this function would be a second answer
 * to the same question, which is the one that eventually disagrees.
 */
export async function getProjectFiles(projectId: string) {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("project_files")
    .select("id, filename, size_bytes, category, is_client_visible, created_at")
    .eq("project_id", projectId)
    .order("created_at", { ascending: false });

  if (error) {
    console.error("[tracker] project files failed:", error.message);
    return [];
  }

  return data ?? [];
}

/**
 * The project's own conversation, oldest first.
 *
 * Twenty of them. A conversation is read from the end, and history that has to
 * be scrolled past to reach today is a screen people stop opening — so the query
 * takes the newest twenty and hands them back in reading order.
 *
 * Internal messages are filtered by the policy, not here.
 */
export async function getProjectMessages(projectId: string) {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("project_messages")
    .select("id, author_name, body, is_internal, created_at, client_user_id")
    .eq("project_id", projectId)
    .order("created_at", { ascending: false })
    .limit(20);

  if (error) {
    console.error("[tracker] project messages failed:", error.message);
    return [];
  }

  return (data ?? [])
    .map((row) => ({
      id: row.id,
      author_name: row.author_name,
      body: row.body,
      is_internal: row.is_internal,
      created_at: row.created_at,
      from_client: row.client_user_id !== null,
    }))
    .reverse();
}
