import type { Metadata } from "next";
import { canReach } from "@/lib/auth/menu";
import { designationLabels, titleFor } from "@/lib/queries/designations";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { Badge } from "@/components/admin/badge";
import { Board } from "@/components/board/board";
import { MyPart } from "@/components/board/my-part";
import { AddTaskDialog } from "@/components/board/add-task-dialog";
import { ProjectChat } from "@/components/board/project-chat";
import { ProjectFiles } from "@/components/board/project-files";
import { ProgressBar } from "@/components/admin/progress-bar";
import { RoleNote } from "@/components/role-note";
import { HEALTH_LABEL, HEALTH_TONE, STAGE_LABEL } from "@/lib/labels";
import { menuSubject, requireSession } from "@/lib/auth/session";
import { getDelivery } from "@/lib/queries/requests";
import {
  getBoard,
  getProjectFiles,
  getProjectMessages,
} from "@/lib/queries/work";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  /*
    The title only, read as whoever is asking.

    Deliberately not `getBoard` with an invented session: passing a fake role
    into a function whose whole job is to answer "what may this person see" is
    the kind of shortcut that eventually returns somebody else's data. A tab
    title is not worth that.
  */
  const { slug } = await params;
  const session = await requireSession();
  const board = await getBoard(slug, session);
  return { title: board?.project.name ?? "Project" };
}

/**
 * One project's board.
 *
 * `notFound()` covers both "no such project" and "not yours", and it must: a
 * different answer for the second would confirm that a project with that
 * address exists, which is the whole thing the client boundary is protecting.
 *
 * What changes between the three roles is not the layout. It is whether there is
 * a drag handle on a card, whether there is a form to add one, and whether the
 * internal tasks are in the list at all — and the last of those is decided by
 * the database rather than here.
 */
export default async function BoardPage({ params }: Props) {
  const session = await requireSession();
  const { slug } = await params;

  const board = await getBoard(slug, session);
  if (!board) notFound();

  const { project, tasks, team, canWork } = board;

  /* Titles for the names on this board. Cached — sixteen words that change
     when somebody invents a job title, not with the work. */
  const titles = await designationLabels();

  /*
    Whether this person may set a priority and hand work out.

    A grant rather than a role — the owner's rule: a superadmin might give this
    to a manager or a team lead without making them an admin. `canReach` reads
    the same two arrays every screen permission uses.
  */
  /*
    This person's own work on this project, for the panel above the board.

    Matched against *every* assignee, not the first one. A task shared between
    two people has to appear for both, or each of them assumes the other has it
    — which is the failure a shared task is most likely to produce.
  */
  const mine = session.staff
    ? tasks
        .filter((task) =>
          task.assignees.some((person) => person.id === session.staff!.id),
        )
        .map((task) => ({
          id: task.id,
          title: task.title,
          status: task.status,
          priority: task.priority,
          dueDate: task.due_date,
          withOthers: task.assignees
            .filter((person) => person.id !== session.staff!.id)
            .map((person) => person.full_name),
        }))
    : [];

  const canPrioritise = session.staff
    ? canReach(menuSubject(session), "assign")
    : false;

  const internal = tasks.filter((task) => !task.is_client_visible).length;

  /* Who is finished, for the panel below. Only staff — a client is told where
     the project stands on the requests screen, in terms of what it means for
     them, rather than as a list of colleagues' names. */
  const [delivery, files, messages] = await Promise.all([
    session.staff ? getDelivery(project.id) : Promise.resolve(null),
    getProjectFiles(project.id),
    getProjectMessages(project.id),
  ]);
  const myPart = delivery?.members.find(
    (member) => member.staffId === session.staff?.id,
  );
  const othersLeft =
    delivery?.members.filter(
      (member) => member.staffId !== session.staff?.id && !member.completedAt,
    ).length ?? 0;

  return (
    <div className="mx-auto w-full max-w-7xl">
      <Link
        href="/"
        className="inline-flex items-center gap-2 text-sm text-text-muted hover:text-text"
      >
        <ArrowLeft className="size-4" aria-hidden />
        Projects
      </Link>

      <header className="mt-4">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="accent">{STAGE_LABEL[project.stage]}</Badge>
          <Badge tone={HEALTH_TONE[project.health]}>
            {HEALTH_LABEL[project.health]}
          </Badge>
          {session.kind !== "client" && internal > 0 && (
            <Badge>{internal} internal</Badge>
          )}
        </div>

        <h1 className="head-rule mt-3 text-2xl font-semibold">{project.name}</h1>
        {session.kind !== "client" && project.client && (
          <p className="mt-7 text-sm text-text-muted">
            {project.client.company_name ?? project.client.name}
          </p>
        )}
      </header>

      <div className="mt-6 max-w-md">
        <ProgressBar
          value={project.progress_percent}
          label={`${project.name} progress`}
        />
      </div>

      {/*
        Whose view this is, said out loud.

        Somebody who cannot drag a card otherwise assumes the board is broken —
        the most common wrong conclusion a permission produces. And an admin
        looking at it should be reminded that what they see is not what the
        client sees.
      */}
      <RoleNote role={session.kind} className="mt-6">
        {session.kind === "client"
          ? "This board is read-only for you. To ask for a change, use Requests — a request is looked at before it becomes work, which is what keeps a fixed price fixed."
          : canWork
            ? session.kind === "admin"
              ? "You can move anything here, add work, and put people on this project. Internal tasks are marked; the client sees none of them."
              : "You are on this project, so you can move its work and add to it. Internal tasks are marked; the client sees none of them."
            : "You are not on this project, so you can look but not move anything. An admin can add you on the Team tab."}
      </RoleNote>

      {/*
        Only for somebody who is actually on the project.

        An admin looking at a project they are not a member of has no part to
        finish, and offering them one would let the delivery moment — which opens
        the client's change allowance — be set by somebody who did none of the
        work.
      */}
      {myPart && (
        <div className="mt-6">
          <MyPart
            completedAt={myPart.completedAt}
            /* Filtered from the board this page already has, rather than a
               second query: the tasks are in memory and "which are mine" is a
               filter over them. */
            tasks={mine}
            othersLeft={othersLeft}
          />
        </div>
      )}

      <ProjectFiles
        projectId={project.id}
        files={files}
        canAttach={Boolean(session.staff)}
      />

      <ProjectChat
        projectId={project.id}
        messages={messages}
        canWriteInternal={Boolean(session.staff)}
      />

      <div className="mt-8">
        {/*
          The board's own heading row, with the one control that belongs to it.

          "Add a task" used to be a panel *under* the board, which is the last
          place somebody looks for it and pushed the first column below the fold
          on a phone.
        */}
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-semibold">The work</h2>

          {canWork && (
            <AddTaskDialog
              projectId={project.id}
              team={team.map((person) => ({
                id: person.id,
                full_name: person.full_name,
                designation: titleFor(titles, person.designation_key),
              }))}
              /* Setting a priority is granted, not a role — so a lead or a
                 manager can be given it without being made an admin. */
              canPrioritise={canPrioritise}
              me={session.staff?.id ?? null}
            />
          )}
        </div>

        <Board
          tasks={tasks.map((task) => ({
            id: task.id,
            title: task.title,
            status: task.status,
            priority: task.priority,
            is_client_visible: task.is_client_visible,
            blocked_reason: task.blocked_reason,
            due_date: task.due_date,
            estimate_hours:
              session.kind === "client" ? null : task.estimate_hours,
            assignee: task.assignee,
            /* Everybody on it, with what each is called. A card naming one of
               two people is how the other stops thinking it is theirs. */
            assignees: task.assignees.map((person) => ({
              id: person.id,
              full_name: person.full_name,
              designation: titleFor(titles, person.designation_key),
            })),
          }))}
          canWork={canWork}
          canAssign={session.kind === "admin"}
          /* Name and title together: "Rahul" is ambiguous on a team of
             eight, "Rahul — Senior Software Developer" is not. */
          team={team.map((person) => ({
            id: person.id,
            full_name: person.full_name,
            designation: titleFor(titles, person.designation_key),
          }))}
        />
      </div>
    </div>
  );
}
