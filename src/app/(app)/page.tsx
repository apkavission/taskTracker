import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Badge } from "@/components/admin/badge";
import { ProgressBar } from "@/components/admin/progress-bar";
import { RoleNote } from "@/components/role-note";
import { HEALTH_LABEL, HEALTH_TONE, STAGE_LABEL } from "@/lib/labels";
import { requireSession } from "@/lib/auth/session";
import { getProjects } from "@/lib/queries/work";

export const metadata: Metadata = { title: "Projects" };

/**
 * The projects this person has.
 *
 * The same page for all three, with three different meanings:
 *
 *   an **admin** sees every live project;
 *   an **employee** sees the ones they are on;
 *   a **client** sees their own, and the policies mean nothing else exists.
 *
 * Each empty state says which of those it is, because "no projects" means
 * something different in each case and a single blank page would leave all three
 * wondering whether the software is broken.
 */
export default async function ProjectsPage() {
  const session = await requireSession();
  const projects = await getProjects(session);

  return (
    <div className="mx-auto w-full max-w-4xl">
      <header>
        <h1 className="text-2xl font-semibold">
          {session.kind === "client" ? "Your projects" : "Projects"}
        </h1>
      </header>

      <RoleNote role={session.kind} className="mt-4">
        {session.kind === "client"
          ? "How the work is going. The percentage comes from the tasks themselves, so it is what has actually been finished rather than a figure somebody typed."
          : session.kind === "admin"
            ? "Every live project. You can move work on any of them, and decide who is on each."
            : "The projects you are on. You can open others and look; moving work needs you to be on it."}
      </RoleNote>

      {projects.length === 0 ? (
        <div className="mt-10 rounded-2xl border border-dashed border-border bg-surface-2/40 p-8">
          <h2 className="text-lg font-semibold">Nothing here yet</h2>
          <p className="measure mt-3 text-sm leading-relaxed text-text-muted">
            {session.kind === "client"
              ? "No project has been shared with this account yet. If work has started and you expected to see it, tell us — a project stays hidden until somebody opens it up, so this is usually a switch nobody has flicked."
              : session.kind === "employee"
                ? "You are not on any project yet. An admin puts people on projects; ask to be added and this fills in."
                : "No live projects. They are created in the internal panel, not here."}
          </p>
        </div>
      ) : (
        <ul className="mt-10 space-y-4">
          {projects.map((project) => (
            <li key={project.id}>
              <Link
                href={`/p/${project.slug}`}
                className="group block rounded-2xl border border-border bg-surface p-6 transition-colors hover:border-border-strong"
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0">
                    <h2 className="text-lg font-semibold">{project.name}</h2>
                    {session.kind !== "client" && project.client && (
                      <p className="mt-0.5 text-sm text-text-muted">
                        {project.client.company_name ?? project.client.name}
                      </p>
                    )}
                  </div>
                  <ArrowRight
                    className="mt-1 size-5 shrink-0 text-text-subtle transition-transform group-hover:translate-x-0.5"
                    aria-hidden
                  />
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-2">
                  <Badge tone="accent">{STAGE_LABEL[project.stage]}</Badge>
                  <Badge tone={HEALTH_TONE[project.health]}>
                    {HEALTH_LABEL[project.health]}
                  </Badge>
                  <span className="text-xs text-text-subtle">
                    {project.openTasks} open · {project.doneTasks} done
                  </span>
                </div>

                <ProgressBar
                  className="mt-4"
                  value={project.progress_percent}
                  label={`${project.name} progress`}
                />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
