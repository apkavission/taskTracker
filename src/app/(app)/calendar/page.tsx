import type { Metadata } from "next";
import { CalendarOff, Info } from "lucide-react";
import { Celebrations } from "@/components/calendar/celebrations";
import { HolidayForm } from "@/components/calendar/holiday-form";
import { RemoveHoliday } from "@/components/calendar/remove-holiday";
import { OwnerTag, RoleNote } from "@/components/role-note";
import { requireMenu } from "@/lib/auth/session";
import { getCelebrations } from "@/lib/queries/celebrations";
import { currentYear, getApprovedLeaveIn, getHolidays } from "@/lib/queries/leave";
import { cn, formatDate } from "@/lib/utils";

export const metadata: Metadata = { title: "Calendar" };

/**
 * The company year: days the office is shut, and who is away.
 *
 * **Two different things on one page, kept visibly apart.** A holiday is a
 * decision about everybody; somebody's leave is one person's. Mixing them into a
 * single list would make "5 September" look the same whether the office is
 * closed or one developer is at a wedding — and the two lead to completely
 * different plans.
 *
 * **Only approved leave is shown.** A pending request is not an absence yet, and
 * drawing it as one makes people plan around leave that may never happen.
 */
export default async function CalendarPage() {
  const session = await requireMenu("calendar");
  const isAdmin = session.kind === "admin";
  const year = currentYear();

  const [holidays, away, celebrations] = await Promise.all([
    getHolidays(year),
    getApprovedLeaveIn(`${year}-01-01`, `${year}-12-31`),
    getCelebrations(),
  ]);

  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(
    new Date(),
  );

  const upcoming = holidays.filter((day) => day.on_date >= today);
  const past = holidays.filter((day) => day.on_date < today);

  /* Grouped by date so a day with three people off reads as one day, not three
     rows that have to be counted by eye. */
  const awayByDate = new Map<string, { person: string; kindLabel: string }[]>();
  for (const entry of away) {
    const list = awayByDate.get(entry.on_date) ?? [];
    list.push({ person: entry.person, kindLabel: entry.kindLabel });
    awayByDate.set(entry.on_date, list);
  }

  const awayAhead = [...awayByDate.entries()]
    .filter(([date]) => date >= today)
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(0, 30);

  return (
    <div className="mx-auto w-full max-w-4xl">
      <h1 className="text-2xl font-semibold">Calendar</h1>

      <RoleNote role={session.kind} className="mt-4">
        {isAdmin
          ? "Days the office is shut go in here, and everybody sees them. They are also the days leave is not counted against."
          : "Days the office is shut, and who is away. Holidays here are never counted against your leave — unless they are marked optional."}
      </RoleNote>

      {/* ---------------------------------------------------------------- */}
      {/* ---------------------------------------------------------------- */}
      {/*
        Above the holidays, deliberately.

        A holiday is still there next week; a birthday is only useful on the
        day it falls. Putting it under a list of dated rows means the one
        thing that expires is the one thing people scroll past.
      */}
      <section className="mt-8">
        <h2 className="text-base font-semibold">Coming up</h2>
        <Celebrations celebrations={celebrations} me={session.staff?.id ?? null} />
      </section>

      <section className="mt-8">
        <h2 className="text-base font-semibold">Holidays still to come in {year}</h2>

        {upcoming.length === 0 ? (
          <p className="mt-2 text-sm text-text-muted">
            None left this year.
            {isAdmin && " Next year's can go in below as soon as they are decided."}
          </p>
        ) : (
          <ul className="mt-4 divide-y divide-border rounded-2xl border border-border bg-surface">
            {upcoming.map((day) => (
              <li key={day.id} className="flex flex-wrap items-start gap-3 p-4">
                <span className="w-32 shrink-0 text-sm tabular-nums text-text-muted">
                  {formatDate(day.on_date)}
                </span>

                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
                    {day.name}
                    {day.is_optional && (
                      <span className="rounded-full bg-surface-2 px-2 py-0.5 text-xs font-normal text-text-muted">
                        Optional — counts against leave if taken
                      </span>
                    )}
                  </p>
                  {day.note && <p className="mt-0.5 text-xs text-text-subtle">{day.note}</p>}
                </div>

                {isAdmin && <RemoveHoliday holidayId={day.id} name={day.name} />}
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* ---------------------------------------------------------------- */}
      <section className="mt-8">
        <h2 className="text-base font-semibold">Who is away</h2>

        {awayAhead.length === 0 ? (
          <p className="mt-2 text-sm text-text-muted">
            Nobody is booked off from here on.
          </p>
        ) : (
          <ul className="mt-4 divide-y divide-border rounded-2xl border border-border bg-surface">
            {awayAhead.map(([date, people]) => (
              <li key={date} className="flex flex-wrap items-start gap-3 p-4">
                <span className="w-32 shrink-0 text-sm tabular-nums text-text-muted">
                  {formatDate(date)}
                </span>
                <p className="min-w-0 flex-1 text-sm">
                  {people
                    .map((entry) => `${entry.person} (${entry.kindLabel.toLowerCase()})`)
                    .join(", ")}
                </p>
              </li>
            ))}
          </ul>
        )}

        {awayByDate.size > awayAhead.length && (
          <p className="mt-3 flex items-start gap-2 text-xs text-text-subtle">
            <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />
            Showing the next thirty days that have somebody off.
          </p>
        )}
      </section>

      {/* ---------------------------------------------------------------- */}
      {isAdmin && (
        <section className="mt-10 rounded-2xl border border-accent/30 bg-accent-soft/30 p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base font-semibold">Add a holiday</h2>
            <OwnerTag role="admin" />
          </div>

          <div className="mt-4">
            <HolidayForm />
          </div>
        </section>
      )}

      {/* ---------------------------------------------------------------- */}
      {past.length > 0 && (
        <section className="mt-8">
          <h2 className="flex items-center gap-2 text-base font-semibold text-text-muted">
            <CalendarOff className="size-4" aria-hidden />
            Earlier this year
          </h2>

          <ul className={cn("mt-3 flex flex-wrap gap-2 text-xs text-text-subtle")}>
            {past.map((day) => (
              <li key={day.id} className="rounded-full bg-surface-2 px-3 py-1">
                {formatDate(day.on_date)} · {day.name}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
