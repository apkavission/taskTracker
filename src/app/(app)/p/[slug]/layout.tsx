import { notFound } from "next/navigation";
import { ProjectTabs } from "@/components/shell/project-tabs";
import { requireSession } from "@/lib/auth/session";
import { getBoard } from "@/lib/queries/work";

/**
 * The tabs across one project.
 *
 * **Team is only in the list for an admin.** Not disabled, not shown-and-refused
 * — absent, because a tab somebody cannot open is a door they will keep trying.
 * The page behind it refuses anyway; this is about not inviting the attempt.
 *
 * The project is read here as well as on each page, which costs one query per
 * navigation and is worth it: a project that is not theirs answers "not found"
 * at the layout, before any child page runs a query at all.
 */
export default async function ProjectLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ slug: string }>;
}) {
  const session = await requireSession();
  const { slug } = await params;

  const board = await getBoard(slug, session);
  if (!board) notFound();

  /*
    Requests and approvals are between the client and whoever runs the project.

    The owner's rule, 2026-08-30: they belong in the admin panel, not in a
    developer's view. A developer's job on this screen is the work — a queue of
    things a client has asked for, half of which will be turned down, is noise
    to them and an invitation to answer something that is not theirs to answer.

    What reaches them is a task, once somebody has decided it is one.
  */
  const tabs = [
    { href: `/p/${slug}`, label: "Board" },
    ...(session.kind === "employee"
      ? []
      : [
          { href: `/p/${slug}/requests`, label: "Requests" },
          { href: `/p/${slug}/approvals`, label: "Approvals" },
        ]),
    ...(session.kind === "admin"
      ? [{ href: `/p/${slug}/team`, label: "Team" }]
      : []),
  ];

  return (
    <div>
      <ProjectTabs tabs={tabs} />

      {children}
    </div>
  );
}
