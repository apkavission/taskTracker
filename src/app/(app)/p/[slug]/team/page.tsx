import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { MemberForm } from "@/components/board/member-form";
import { RemoveMember } from "@/components/board/remove-member";
import { OwnerTag, RoleNote } from "@/components/role-note";
import { requireAdmin } from "@/lib/auth/session";
import { getAllStaff, getBoard } from "@/lib/queries/work";

export const metadata: Metadata = { title: "Team" };

type Props = { params: Promise<{ slug: string }> };

/**
 * Who is on this project.
 *
 * **Admin only, and the page says so.** This is the screen that decides what
 * everybody else can change — an employee works on the projects they are on, and
 * nothing else — so being able to edit it is the same thing as being able to
 * grant yourself any project. That is what being an admin means rather than a
 * permission to hand out.
 *
 * `requireAdmin()` answers `notFound()` for anybody else, so the address behaves
 * exactly like one that was never built. The tab is also absent from the
 * navigation for them, which is about not inviting the attempt rather than about
 * security — the refusal is the security.
 *
 * Until this screen existed, putting somebody on a project was a line of SQL in
 * the owner's checklist. That is what it replaces.
 */
export default async function ProjectTeamPage({ params }: Props) {
  const session = await requireAdmin();
  const { slug } = await params;

  const board = await getBoard(slug, session);
  if (!board) notFound();

  const staff = await getAllStaff();
  const onProject = new Set(board.team.map((person) => person.id));
  const available = staff.filter((person) => !onProject.has(person.id));

  return (
    <div className="mx-auto w-full max-w-2xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">Team</h1>
        <OwnerTag role="admin" />
      </div>

      <RoleNote role="admin" className="mt-4">
        Only the people on this list can move its work. Everybody on staff can
        look at the project; being on it is what makes it theirs to change.
      </RoleNote>

      <section className="mt-8">
        <h2 className="text-base font-semibold">
          On this project
          <span className="ml-2 font-mono text-xs text-text-subtle">
            {board.team.length}
          </span>
        </h2>

        {board.team.length === 0 ? (
          <p className="mt-4 rounded-2xl border border-dashed border-border bg-surface-2/40 p-6 text-sm leading-relaxed text-text-muted">
            Nobody yet. Until somebody is added, only an admin can move this
            project&rsquo;s work — which is correct, and is probably not what you
            want for long.
          </p>
        ) : (
          <ul className="mt-4 divide-y divide-border overflow-hidden rounded-2xl border border-border bg-surface">
            {board.team.map((person) => (
              <li
                key={person.id}
                className="flex flex-wrap items-center justify-between gap-3 px-5 py-4"
              >
                <div className="min-w-0">
                  <p className="font-medium">{person.full_name}</p>
                  {person.email && (
                    <p className="mt-0.5 text-sm text-text-muted">{person.email}</p>
                  )}
                </div>

                <RemoveMember
                  projectId={board.project.id}
                  staffId={person.id}
                  name={person.full_name}
                />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-10 rounded-2xl border border-border bg-surface p-6">
        <h2 className="text-base font-semibold">Add somebody</h2>

        {available.length === 0 ? (
          <p className="mt-3 text-sm text-text-muted">
            Everybody on staff is already on this project.
          </p>
        ) : (
          <MemberForm projectId={board.project.id} staff={available} />
        )}
      </section>
    </div>
  );
}
