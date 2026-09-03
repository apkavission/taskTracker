import type { Metadata } from "next";
import { MapPin, ShieldCheck } from "lucide-react";
import { EntitlementField } from "@/components/people/entitlement-field";
import { MenuGrants } from "@/components/people/menu-grants";
import { OwnerTag, RoleNote } from "@/components/role-note";
import { activeTab, Tabs, type TabDefinition } from "@/components/ui/tabs";
import { Pagination } from "@/components/ui/pagination";
import { PAGE_SIZE, requestedPage, resolve, type Query } from "@/lib/pagination";
import { requireMenu } from "@/lib/auth/session";
import { getPeople } from "@/lib/queries/people";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "People" };

/**
 * The team, and the two things about them that are decided here.
 *
 * **Almost nothing on this screen is editable, and that is the point.** Names,
 * roles and work addresses come from the company website, because that is where
 * employees are created — the owner's rule. Editing them from two places is how
 * two answers to "what is this person's role" come to exist, and the wrong one
 * is always the one somebody is looking at.
 *
 * What is decided here is what the website has never heard of:
 *
 *   **Which of these screens somebody reaches** — the owner's case being a
 *   manager who gets part of this panel without being made an admin.
 *   **How much leave they get this year** — a decision about the year, not about
 *   the person.
 */
export default async function PeoplePage({
  searchParams,
}: {
  searchParams: Promise<Query>;
}) {
  const session = await requireMenu("people");

  const query = await searchParams;
  const wanted = typeof query.tab === "string" ? query.tab : undefined;

  const { people, types, year } = await getPeople();
  const active = people.filter((person) => person.isActive);

  /*
    Ten names a page, on the same pager every other list in the estate uses.

    The counts on the tabs stay whole — "the team, 14" is the size of the team,
    not the size of a page, and a tab that counted only what is on screen would
    be worse than one with no number at all.
  */
  const request = requestedPage(query, PAGE_SIZE);
  const paged = resolve(
    people.slice(request.from, request.to + 1),
    people.length,
    request,
  );

  const tabs: TabDefinition[] = [
    { key: "team", label: "The team", count: active.length },
    { key: "leave", label: "Leave allowances" },
  ];

  const tab = activeTab(tabs, wanted);
  const counted = types.filter((type) => type.needs_balance);

  return (
    <div className="mx-auto w-full max-w-5xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">People</h1>
        <OwnerTag role="admin" />
      </div>

      <RoleNote role={session.kind} className="mt-4">
        Names, roles and work addresses are set where employees are created — in
        the company website admin. What is set here is what this application
        knows about: which screens somebody reaches, and how much leave they have
        this year.
      </RoleNote>

      <Tabs tabs={tabs} active={tab.key} basePath="/people" className="mt-8" />

      {/* ------------------------------------------------------------------ */}
      {tab.key === "team" && (
        <ul className="mt-8 space-y-4">
          {paged.rows.map((person) => (
            <li
              key={person.id}
              className={cn(
                "rounded-2xl border border-border bg-surface p-6",
                !person.isActive && "opacity-60",
              )}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="font-medium">
                    {person.name}
                    {!person.isActive && (
                      <span className="ml-2 text-xs text-text-subtle">no longer active</span>
                    )}
                  </h2>

                  <p className="mt-1 flex flex-wrap items-center gap-3 text-xs text-text-subtle">
                    <span className="inline-flex items-center gap-1.5">
                      {person.isAdmin && <ShieldCheck className="size-3.5" aria-hidden />}
                      {person.roleLabel}
                    </span>

                    {person.address && (
                      <span className="inline-flex items-center gap-1.5">
                        <MapPin className="size-3.5" aria-hidden />
                        {person.address}
                        {!person.fenced && " (no point set — clock-in is not checked)"}
                      </span>
                    )}
                  </p>
                </div>

                <p className="text-xs text-text-subtle">
                  {person.menu.length} screen{person.menu.length === 1 ? "" : "s"}
                </p>
              </div>

              {person.isActive && (
                <MenuGrants
                  staffId={person.id}
                  isAdmin={person.isAdmin}
                  reaches={person.menu}
                />
              )}
            </li>
          ))}

          {people.length === 0 && (
            <li className="rounded-2xl border border-dashed border-border bg-surface-2/40 p-8 text-sm leading-relaxed text-text-muted">
              Nobody is set up in the tracker yet. Employees are created in the
              company website admin; they appear here once they exist.
            </li>
          )}
        </ul>
      )}

      {tab.key === "team" && people.length > 0 && (
        <Pagination paged={paged} pathname="/people" query={query} className="mt-6" />
      )}

      {/* ------------------------------------------------------------------ */}
      {tab.key === "leave" && (
        <section className="mt-8">
          <h2 className="text-base font-semibold">Allowances for {year}</h2>

          <p className="measure mt-2 text-sm leading-relaxed text-text-muted">
            Days granted, per person. What is left is worked out from the approved
            requests and is never stored — so it cannot drift out of step with the
            leave actually taken. Weekends and company holidays are not counted.
          </p>

          {counted.length === 0 ? (
            <p className="mt-6 rounded-2xl border border-dashed border-border bg-surface-2/40 p-6 text-sm text-text-muted">
              No leave types are set up to count against an allowance. They are
              added in the company website admin, under Users → Leave types.
            </p>
          ) : (
            <div className="mt-6 space-y-6">
              {active.map((person) => (
                <div
                  key={person.id}
                  className="rounded-2xl border border-border bg-surface p-6"
                >
                  <h3 className="font-medium">{person.name}</h3>

                  <dl className="mt-4 grid gap-4 sm:grid-cols-2">
                    {counted.map((type) => {
                      const entry = person.leave.find((row) => row.kind === type.key);

                      return (
                        <div key={type.key}>
                          <dt className="text-xs text-text-subtle">{type.label}</dt>
                          <dd className="mt-1">
                            <EntitlementField
                              staffId={person.id}
                              kind={type.key}
                              label={type.label}
                              year={year}
                              days={entry?.entitled ?? 0}
                              taken={entry?.taken ?? 0}
                            />
                          </dd>
                        </div>
                      );
                    })}
                  </dl>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
