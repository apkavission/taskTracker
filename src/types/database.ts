/**
 * The `portal` schema, as TypeScript.
 *
 * **Hand-written, and provisional.** These types are normally generated with
 * `supabase gen types`, which reads the live database — and the migrations in
 * `supabase/migrations/` have not been run yet, because by this project's
 * convention the owner runs them in the Supabase SQL editor. Generating against
 * a schema that does not exist produces an empty file.
 *
 * So this is written by hand from those same migrations, and it is the one file
 * here that can silently disagree with the database. **Regenerate it the moment
 * the migrations have been run**, and treat any difference as a bug in this
 * file rather than in the SQL:
 *
 *     npx supabase gen types typescript --schema portal > src/types/database.ts
 *
 * Written narrowly on purpose: `Row`, `Insert` and `Update` for the tables this
 * application actually queries. A generated file will be wider, which is fine —
 * nothing here depends on it being minimal.
 */

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type ProjectStage =
  | "discovery"
  | "design"
  | "development"
  | "testing"
  | "launch"
  | "support"
  | "on_hold"
  | "closed";

export type PhaseStatus = "not_started" | "in_progress" | "blocked" | "done";

export type TaskStatus =
  | "backlog"
  | "todo"
  | "in_progress"
  | "in_review"
  | "blocked"
  | "done"
  | "cancelled";

export type TaskPriority = "low" | "normal" | "high" | "urgent";

export type RequestStatus =
  | "submitted"
  | "under_review"
  | "accepted"
  | "declined"
  | "converted";

export type Health = "on_track" | "at_risk" | "delayed";
export type StaffRole = "owner" | "manager" | "developer" | "designer" | "qa";
export type ClientUserRole = "primary" | "member" | "viewer";
export type MemberRole = "lead" | "developer" | "designer" | "qa" | "manager";
export type RequirementSource = "contract" | "client_request" | "internal";
export type RequirementStatus =
  | "agreed"
  | "in_progress"
  | "delivered"
  | "accepted"
  | "dropped";
export type ApprovalStatus = "pending" | "approved" | "changes_requested";
export type FileCategory = "document" | "design" | "deliverable" | "reference";
export type ActorType = "team" | "client" | "system";
export type ClientStatus = "prospect" | "active" | "paused" | "closed";

/**
 * Written as type aliases, not interfaces, and that is load-bearing.
 *
 * An interface does not get an implicit index signature, so it does not satisfy
 * the `Record<string, unknown>` constraint supabase-js puts on every table. The
 * first version of this file used interfaces: the constraint failed, the whole
 * schema resolved to `never`, and every query in the application reported that
 * its own columns did not exist. The types were right and the shape was wrong.
 */
type Timestamps = {
  created_at: string;
  updated_at: string;
}

export type StaffRow = Timestamps & {
  id: string;
  auth_user_id: string;
  full_name: string;
  email: string | null;
  /** SUPERSEDED by role_key. Kept until every application reads the master. */
  role: StaffRole;
  /** A key in the master roles list, edited in the company website. */
  role_key: string | null;
  is_active: boolean;

  /* The INTERNAL PANEL's screens. Not this application's. */
  menu_extra: string[];
  menu_denied: string[];

  /* This application's screens. See lib/auth/menu.ts. */
  tracker_menu_extra: string[];
  tracker_menu_denied: string[];
}

export type ClientRow = Timestamps & {
  id: string;
  name: string;
  company_name: string | null;
  email: string | null;
  phone: string | null;
  whatsapp: string | null;
  gst: string | null;
  address: string | null;
  status: ClientStatus;
  notes: string | null;
  lead_id: string | null;
}

export type ClientUserRow = Timestamps & {
  id: string;
  client_id: string;
  auth_user_id: string | null;
  full_name: string;
  email: string;
  role: ClientUserRole;
  is_active: boolean;
  invited_at: string;
  accepted_at: string | null;
}

export type ClientProjectRow = Timestamps & {
  id: string;
  client_id: string;
  name: string;
  slug: string;
  summary: string | null;
  stage: ProjectStage;
  health: Health;
  start_date: string | null;
  target_date: string | null;
  actual_end_date: string | null;
  progress_percent: number;
  contract_value: number | null;
  currency: string;
  is_client_visible: boolean;
  archived_at: string | null;

  /* The commercial detail a client document is written from. */
  terms: string | null;
  payment_terms: string | null;
  exclusions: string | null;
  internal_notes: string | null;

  /* What they asked for, and what we said we would build. Kept apart on
     purpose — the gap between the two is where projects go wrong. */
  client_brief: string | null;
  what_we_will_do: string | null;

  /* Money. `contract_value` is the quote before anything is knocked off; what
     has been paid is the sum of `payments` and is never a column here. */
  discount_amount: number;
  estimated_weeks: number | null;

  /* Changes, and delivery. Added by 20260830000018_changes_and_conversation.sql.
     `scope_delivered_at` is set by a trigger when every person on the project has
     marked their part done — never typed in. */
  change_limit: number;
  change_terms: string | null;
  scope_delivered_at: string | null;

  /* Approval, and what it started. */
  approved_at: string | null;
  approved_note: string | null;
  lead_developer_id: string | null;
  accounts_created_at: string | null;
}

export type ProjectPhaseRow = Timestamps & {
  id: string;
  project_id: string;
  name: string;
  description: string | null;
  sort_order: number;
  status: PhaseStatus;
  start_date: string | null;
  target_date: string | null;
  completed_at: string | null;
  weight: number;
  progress_percent: number;
}

export type ProjectMemberRow = {
  id: string;
  project_id: string;
  staff_id: string;
  role: MemberRole;
  is_client_visible: boolean;
  assigned_at: string;

  /* This person's part of the documented work. The project counts as delivered
     when nobody on it is still unfinished. */
  completed_at: string | null;
  completion_note: string | null;
}

export type RequirementRow = Timestamps & {
  id: string;
  project_id: string;
  phase_id: string | null;
  title: string;
  description: string | null;
  source: RequirementSource;
  status: RequirementStatus;
  sort_order: number;
}

export type MilestoneRow = Timestamps & {
  id: string;
  project_id: string;
  name: string;
  description: string | null;
  due_date: string | null;
  completed_at: string | null;
  requires_approval: boolean;
  payment_note: string | null;
  sort_order: number;
}

export type ApprovalRow = Timestamps & {
  id: string;
  project_id: string;
  milestone_id: string | null;
  phase_id: string | null;
  title: string;
  detail: string | null;
  status: ApprovalStatus;
  requested_by: string | null;
  responded_by: string | null;
  /** Who answered, captured at the time. Outlives their account. */
  responded_by_name: string | null;
  note: string | null;
  requested_at: string;
  responded_at: string | null;
}

export type TaskRow = Timestamps & {
  id: string;
  project_id: string;
  phase_id: string | null;
  requirement_id: string | null;
  title: string;
  description: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  assignee_id: string | null;
  created_by: string | null;
  created_by_type: ActorType;
  due_date: string | null;
  estimate_hours: number | null;
  logged_hours: number;
  sort_order: number;
  is_client_visible: boolean;
  blocked_reason: string | null;
  completed_at: string | null;
}

export type TaskCommentRow = Timestamps & {
  id: string;
  task_id: string;
  author_staff_id: string | null;
  author_client_id: string | null;
  author_type: ActorType;
  body: string;
  is_internal: boolean;
  attachments: Json;
}

export type ClientRequestRow = Timestamps & {
  id: string;
  project_id: string;
  client_user_id: string | null;
  title: string;
  description: string | null;
  attachments: Json;
  status: RequestStatus;
  reviewed_by: string | null;
  review_note: string | null;
  converted_task_id: string | null;
  is_scope_change: boolean;

  /* What the client said is holding them up. tasks.priority is what actually
     happens, and only an admin can set that. */
  is_urgent: boolean;
  urgency_reason: string | null;

  /* Approval — the moment somebody decided this becomes work. No developer sees
     a request at all until it is set; the policy, not a screen, enforces that. */
  approved_at: string | null;
  approved_by: string | null;
  /** Which agreed change round this was, or null if it did not count as one. */
  change_number: number | null;
}

export type ProjectFileRow = {
  id: string;
  project_id: string;
  filename: string;
  storage_key: string;
  mime_type: string | null;
  size_bytes: number | null;
  category: FileCategory;
  is_client_visible: boolean;
  version: number;
  uploaded_by: string | null;
  created_at: string;
}

export type ActivityLogRow = {
  id: string;
  project_id: string;
  actor_type: ActorType;
  actor_staff_id: string | null;
  actor_client_id: string | null;
  action: string;
  entity: string;
  entity_id: string | null;
  summary: string;
  is_client_visible: boolean;
  created_at: string;
}

export type PaymentRow = {
  id: string;
  project_id: string;
  amount: number;
  paid_on: string;
  method: "bank" | "upi" | "cash" | "cheque" | "card" | "other";
  reference: string | null;
  note: string | null;
  recorded_by: string | null;
  created_at: string;
};

export type TimeEntryRow = {
  id: string;
  task_id: string;
  staff_id: string;
  minutes: number;
  note: string | null;
  logged_on: string;
  created_at: string;
}


/* --------------------------------------------------------------------------
   The working day, leave and the company calendar.
   Added by 20260830000012_attendance_and_leave.sql.
   -------------------------------------------------------------------------- */

export type LeaveKind = "casual" | "sick" | "earned" | "unpaid" | "comp_off";
export type LeaveStatus = "pending" | "approved" | "declined" | "cancelled";
export type DayPart = "full" | "first_half" | "second_half";

/** inside | borderline | unchecked — see 20260830000015_workplace_and_attendance.sql. */
export type FenceVerdictKey = "inside" | "borderline" | "unchecked";

export type AttendanceRow = Timestamps & {
  id: string;
  staff_id: string;
  on_date: string;
  clock_in: string;
  clock_out: string | null;
  adjusted_by: string | null;
  adjust_note: string | null;

  /* Where the two presses happened. Two readings a day and no more: where
     somebody is at 3pm is not collected. */
  clock_in_lat: number | null;
  clock_in_lng: number | null;
  clock_in_accuracy_m: number | null;
  clock_in_distance_m: number | null;
  clock_in_verdict: FenceVerdictKey | null;

  clock_out_lat: number | null;
  clock_out_lng: number | null;
  clock_out_accuracy_m: number | null;
  clock_out_distance_m: number | null;
  clock_out_verdict: FenceVerdictKey | null;
};

/** Where one person works, read from company.profiles through a view. */
export type StaffWorkplaceRow = {
  staff_id: string;
  auth_user_id: string;
  address: string | null;
  work_latitude: number | null;
  work_longitude: number | null;
  work_radius_metres: number;
};

/** One message in the conversation on a client request. */
export type RequestMessageRow = {
  id: string;
  request_id: string;
  staff_id: string | null;
  client_user_id: string | null;
  author_name: string;
  body: string;
  /** Staff talking among themselves. The policy hides these from a client. */
  is_internal: boolean;
  created_at: string;
};

/** One message in a project's own conversation. Not about one task or request. */
export type ProjectMessageRow = {
  id: string;
  project_id: string;
  staff_id: string | null;
  client_user_id: string | null;
  /** Kept on the message so a thread still reads properly after somebody leaves. */
  author_name: string;
  body: string;
  /** Staff talking among themselves. The policy hides these from a client. */
  is_internal: boolean;
  created_at: string;
};

/** One developer offering a task to another. Answered once, with a reason. */
export type TaskTransferRow = {
  id: string;
  task_id: string;
  from_staff_id: string;
  to_staff_id: string;
  reason: string;
  status: "pending" | "accepted" | "rejected";
  responded_at: string | null;
  response_reason: string | null;
  created_at: string;
};

/** A leave type, as the company website's master list describes it. */
export type LeaveTypeRow = {
  key: string;
  label: string;
  description: string | null;
  is_paid: boolean;
  needs_balance: boolean;
  is_active: boolean;
  sort_order: number;
};

export type WorkLogRow = Timestamps & {
  id: string;
  staff_id: string;
  project_id: string;
  task_id: string | null;
  on_date: string;
  minutes: number;
  summary: string;
};

export type HolidayRow = {
  id: string;
  on_date: string;
  name: string;
  is_optional: boolean;
  note: string | null;
  created_by: string | null;
  created_at: string;
};

export type LeaveEntitlementRow = Timestamps & {
  id: string;
  staff_id: string;
  year: number;
  /** SUPERSEDED by kind_key, and now nullable. Kept so old rows stay readable. */
  kind: LeaveKind | null;
  /** A key in company.leave_types — the master list, edited in the website. */
  kind_key: string | null;
  days: number;
};

export type LeaveRequestRow = Timestamps & {
  id: string;
  staff_id: string;
  /** SUPERSEDED by kind_key, and now nullable. Kept so old rows stay readable. */
  kind: LeaveKind | null;
  /** A key in company.leave_types — the master list, edited in the website. */
  kind_key: string | null;
  from_date: string;
  to_date: string;
  day_part: DayPart;
  reason: string | null;
  status: LeaveStatus;
  decided_by: string | null;
  decided_at: string | null;
  decision_note: string | null;
};

export type RolesMasterRow = {
  key: string;
  label: string;
  description: string | null;
  is_owner: boolean;
  is_staff: boolean;
  is_active: boolean;
  sort_order: number;
};

/** A table as Supabase's client wants it: what comes out, goes in, and changes. */
type Table<Row, Required extends keyof Row = never> = {
  Row: Row;
  Insert: Partial<Row> & Pick<Row, Required>;
  Update: Partial<Row>;
  Relationships: [];
};

export type Database = {
  portal: {
    Tables: {
      staff: Table<StaffRow, "auth_user_id" | "full_name">;
      clients: Table<ClientRow, "name">;
      client_users: Table<ClientUserRow, "client_id" | "full_name" | "email">;
      client_projects: Table<ClientProjectRow, "client_id" | "name" | "slug">;
      project_phases: Table<ProjectPhaseRow, "project_id" | "name">;
      project_members: Table<ProjectMemberRow, "project_id" | "staff_id">;
      requirements: Table<RequirementRow, "project_id" | "title">;
      milestones: Table<MilestoneRow, "project_id" | "name">;
      approvals: Table<ApprovalRow, "project_id" | "title">;
      tasks: Table<TaskRow, "project_id" | "title">;
      task_comments: Table<TaskCommentRow, "task_id" | "body">;
      task_transfers: Table<TaskTransferRow, "task_id" | "from_staff_id" | "to_staff_id" | "reason">;
      request_messages: Table<RequestMessageRow, "request_id" | "author_name" | "body">;
      project_messages: Table<ProjectMessageRow, "project_id" | "author_name" | "body">;
      client_requests: Table<ClientRequestRow, "project_id" | "title">;
      project_files: Table<ProjectFileRow, "project_id" | "filename" | "storage_key">;
      activity_log: Table<ActivityLogRow, "project_id" | "action" | "entity" | "summary">;
      roles_master: Table<RolesMasterRow, "key" | "label">;
      leave_types_master: Table<LeaveTypeRow, "key" | "label">;
      staff_workplace: Table<StaffWorkplaceRow, "staff_id">;
      attendance: Table<AttendanceRow, "staff_id">;
      work_logs: Table<WorkLogRow, "staff_id" | "project_id" | "minutes" | "summary">;
      holidays: Table<HolidayRow, "on_date" | "name">;
      /* `kind` is no longer required: the master key in `kind_key` supersedes it,
         and the enum column is nullable since 20260830000016. */
      leave_entitlements: Table<LeaveEntitlementRow, "staff_id" | "year" | "days">;
      leave_requests: Table<LeaveRequestRow, "staff_id" | "from_date" | "to_date">;
      payments: Table<PaymentRow, "project_id" | "amount">;
      time_entries: Table<TimeEntryRow, "task_id" | "staff_id" | "minutes">;
    };
    Views: Record<never, never>;
    Functions: Record<never, never>;
    Enums: {
      project_stage: ProjectStage;
      phase_status: PhaseStatus;
      task_status: TaskStatus;
      task_priority: TaskPriority;
      request_status: RequestStatus;
      health: Health;
      staff_role: StaffRole;
      client_user_role: ClientUserRole;
      member_role: MemberRole;
      requirement_source: RequirementSource;
      requirement_status: RequirementStatus;
      approval_status: ApprovalStatus;
      file_category: FileCategory;
      actor_type: ActorType;
      leave_kind: LeaveKind;
      leave_status: LeaveStatus;
      day_part: DayPart;
      client_status: ClientStatus;
    };
    CompositeTypes: Record<never, never>;
  };
}

/** Shorthands, so a component says `Tables<"tasks">` rather than the long form. */
export type Tables<T extends keyof Database["portal"]["Tables"]> =
  Database["portal"]["Tables"][T]["Row"];

export type TablesInsert<T extends keyof Database["portal"]["Tables"]> =
  Database["portal"]["Tables"][T]["Insert"];

export type TablesUpdate<T extends keyof Database["portal"]["Tables"]> =
  Database["portal"]["Tables"][T]["Update"];
