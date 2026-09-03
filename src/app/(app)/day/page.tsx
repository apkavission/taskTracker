import type { Metadata } from "next";
import Link from "next/link";
import { AlertTriangle, CheckCircle2, MapPin } from "lucide-react";
import { Breaks } from "@/components/day/breaks";
import { Clock } from "@/components/day/clock";
import { WorkLogForm } from "@/components/day/work-log-form";
import { RemoveLog } from "@/components/day/remove-log";
import { RoleNote } from "@/components/role-note";
import { activeTab, RangeLinks, Tabs, type TabDefinition } from "@/components/ui/tabs";
import { requireMenu } from "@/lib/auth/session";
import {
  asHours,
  getDayHistory,
  getMyDay,
  getMyWorkplace,
  HISTORY_RANGES,
  rangeStart,
  type HistoryRange,
} from "@/lib/queries/day";
import { formatDate } from "@/lib/utils";

export const metadata: Metadata = { title: "My day" };

const TIME = new Intl.DateTimeFormat("en-IN", {
  hour: "numeric",
  minute: "2-digit",
  timeZone: "Asia/Kolkata",
});

/**
 * The working day, in three tabs.
 *
 * The owner's shape: the clock on one, today's write-up on another, and
 * everything ever done on a third. They are three different moments — you press
 * the clock twice a day, you write up as you go, and you look at the history
 * when somebody asks you a question about last month.
 *
 * **Clocking out is refused until the day is written up.** That is stated on the
 * clock tab before somebody tries rather than after. An attendance system that
 * records only hours tells you a person was here and nothing about what for, and
 * the answer three weeks later — when a client asks where the time went — is a
 * shrug.
 */
export default async function DayPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; range?: string }>;
}) {
  const session = await requireMenu("day");
  const { tab: wanted, range: wantedRange } = await searchParams;

  const [day, workplace] = await Promise.all([
    getMyDay(session.staff.id),
    getMyWorkplace(session.staff.id),
  ]);

  const tabs: TabDefinition[] = [
    { key: "clock", label: "Clock in and out" },
    { key: "today", label: "What you did today", count: day.logs.length },
    { key: "history", label: "Everything so far" },
  ];

  const tab = activeTab(tabs, wanted);

  const range: HistoryRange =
    HISTORY_RANGES.find((entry) => entry.key === wantedRange)?.key ?? HISTORY_RANGES[0].key;

  const history =
    tab.key === "history"
      ? await getDayHistory(session.staff.id, rangeStart(range))
      : null;

  const started = Boolean(day.attendance);
  const finished = Boolean(day.attendance?.clock_out);
  const unaccounted = day.clockedMinutes - day.loggedMinutes;

  return (
    <div className="mx-auto w-full max-w-3xl">
      <h1 className="text-2xl font-semibold">My day</h1>

      <RoleNote role={session.kind} className="mt-4">
        Start when you begin, write up what you did as you go, and finish at the
        end. The write-up is what answers &ldquo;what did those hours go on&rdquo;
        later, so it is asked for now — the only moment it costs nothing.
      </RoleNote>

      <Tabs
        tabs={tabs}
        active={tab.key}
        basePath="/day"
        keep={tab.key === "history" ? { range } : undefined}
        className="mt-8"
      />

      <div className="mt-8">
        {/* ---------------------------------------------------------------- */}
        {tab.key === "clock" && (
          <section className="rounded-2xl border border-border bg-surface p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold">
                  {!started
                    ? "Not started yet"
                    : finished
                      ? "Finished for today"
                      : "You are clocked in"}
                </h2>

                {day.attendance && (
                  <p className="mt-1 text-sm text-text-muted">
                    Started {TIME.format(new Date(day.attendance.clock_in))}
                    {day.attendance.clock_out
                      ? ` · finished ${TIME.format(new Date(day.attendance.clock_out))}`
                      : ""}
                  </p>
                )}
              </div>

              <Clock
                started={started}
                finished={finished}
                hasLogs={day.logs.length > 0}
                fenced={workplace?.fenced ?? false}
              />

              {/*
                Breaks, under the clock rather than on a tab of their own.

                They are part of the same question — how much of today was
                work — and a break somebody has to go and find is a break that
                does not get recorded, which makes the hours wrong in the
                direction nobody notices.
              */}
              <div className="mt-6 border-t border-border pt-6">
                <Breaks
                  breaks={day.breaks}
                  breakMinutes={day.breakMinutes}
                  started={started}
                  finished={finished}
                />
              </div>
            </div>

            {/*
              Said out loud rather than left as a surprise.

              Somebody refused at 9am should already know what the check is and
              what it is measured against — finding out only in the refusal is
              how a reasonable rule turns into a grievance.
            */}
            {workplace?.fenced && workplace.address && (
              <p className="mt-4 flex items-start gap-2 rounded-xl bg-surface-2 px-4 py-3 text-sm text-text-muted">
                <MapPin className="mt-0.5 size-4 shrink-0" aria-hidden />
                <span>
                  Starting and finishing are checked against{" "}
                  <span className="text-text">{workplace.address}</span>, within{" "}
                  {workplace.radiusMetres} m. Your location is read at those two
                  moments and nowhere else.
                </span>
              </p>
            )}

            <dl className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
              <div>
                <dt className="text-xs text-text-subtle">On the clock</dt>
                <dd className="mt-0.5 text-lg font-semibold tabular-nums">
                  {asHours(day.clockedMinutes)}
                </dd>
              </div>
              {/*
                Breaks and worked time sit beside the clocked span rather than
                replacing it: the clock is what the door saw, worked is what
                the payslip is built from, and somebody checking their pay
                needs to see both and the difference between them.
              */}
              <div>
                <dt className="text-xs text-text-subtle">On a break</dt>
                <dd className="mt-0.5 text-lg font-semibold tabular-nums text-text-muted">
                  {day.breakMinutes > 0 ? asHours(day.breakMinutes) : "—"}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-text-subtle">Worked</dt>
                <dd className="mt-0.5 text-lg font-semibold tabular-nums">
                  {asHours(day.workedMinutes)}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-text-subtle">Written up</dt>
                <dd className="mt-0.5 text-lg font-semibold tabular-nums">
                  {asHours(day.loggedMinutes)}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-text-subtle">Not accounted for</dt>
                <dd className="mt-0.5 text-lg font-semibold tabular-nums text-text-muted">
                  {unaccounted > 0 ? asHours(unaccounted) : "—"}
                </dd>
              </div>
            </dl>

            {/*
              Not a telling-off. A gap is normal — lunch is a gap — and the
              number is here to be seen rather than closed.
            */}
            {started && !finished && day.logs.length === 0 && (
              <p className="mt-5 flex items-start gap-2 rounded-xl bg-warning-soft px-4 py-3 text-sm text-warning">
                <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
                <span>
                  Nothing written up yet. You will need at least one line on the
                  next tab before you can finish for the day.
                </span>
              </p>
            )}

            {finished && (
              <p className="mt-5 flex items-start gap-2 rounded-xl bg-success-soft px-4 py-3 text-sm text-success">
                <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden />
                <span>Day closed. Anything else you remember can go in tomorrow.</span>
              </p>
            )}
          </section>
        )}

        {/* ---------------------------------------------------------------- */}
        {tab.key === "today" && (
          <section className="rounded-2xl border border-border bg-surface p-6">
            <h2 className="text-base font-semibold">What you did today</h2>

            {day.logs.length === 0 ? (
              <p className="mt-2 text-sm text-text-muted">Nothing yet.</p>
            ) : (
              <ul className="mt-4 divide-y divide-border">
                {day.logs.map((log) => (
                  <li key={log.id} className="flex flex-wrap items-start gap-3 py-3">
                    <span className="w-16 shrink-0 font-mono text-sm tabular-nums text-text-muted">
                      {asHours(log.minutes)}
                    </span>

                    <div className="min-w-0 flex-1">
                      <p className="text-sm">{log.summary}</p>
                      {log.project && (
                        <Link
                          href={`/p/${log.project.slug}`}
                          className="mt-0.5 inline-block text-xs text-text-subtle underline-offset-2 hover:underline"
                        >
                          {log.project.name}
                        </Link>
                      )}
                    </div>

                    <RemoveLog
                      logId={log.id}
                      summary={log.summary}
                      /* The confirmation says more when this is the only line,
                         because removing it reopens the day. */
                      isLast={day.logs.length === 1}
                    />
                  </li>
                ))}
              </ul>
            )}

            {finished ? (
              <p className="mt-6 border-t border-border pt-6 text-sm text-text-muted">
                Today is closed, so nothing more can be added to it. Anything you
                remember goes in tomorrow.
              </p>
            ) : (
              <div className="mt-6 border-t border-border pt-6">
                <WorkLogForm projects={day.projects} />
              </div>
            )}
          </section>
        )}

        {/* ---------------------------------------------------------------- */}
        {tab.key === "history" && history && (
          <section>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-base font-semibold">Everything you have done</h2>
              <RangeLinks
                ranges={HISTORY_RANGES}
                active={range}
                basePath="/day"
                keep={{ tab: "history" }}
              />
            </div>

            <dl className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-3">
              <div className="rounded-2xl border border-border bg-surface p-4">
                <dt className="text-xs text-text-subtle">On the clock</dt>
                <dd className="mt-0.5 text-xl font-semibold tabular-nums">
                  {asHours(history.clockedMinutes)}
                </dd>
              </div>
              <div className="rounded-2xl border border-border bg-surface p-4">
                <dt className="text-xs text-text-subtle">Written up</dt>
                <dd className="mt-0.5 text-xl font-semibold tabular-nums">
                  {asHours(history.loggedMinutes)}
                </dd>
              </div>
              <div className="rounded-2xl border border-border bg-surface p-4">
                <dt className="text-xs text-text-subtle">Days</dt>
                <dd className="mt-0.5 text-xl font-semibold tabular-nums">
                  {history.entries.length}
                </dd>
              </div>
            </dl>

            {history.unfinished > 0 && (
              <p className="mt-4 flex items-start gap-2 rounded-xl bg-warning-soft px-4 py-3 text-sm text-warning">
                <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
                <span>
                  {history.unfinished === 1
                    ? "One day was started and never finished, so it counts as no hours."
                    : `${history.unfinished} days were started and never finished, so they count as no hours.`}{" "}
                  An admin can correct a forgotten clock-out.
                </span>
              </p>
            )}

            {history.entries.length === 0 ? (
              <p className="mt-6 text-sm text-text-muted">
                Nothing recorded in this stretch.
              </p>
            ) : (
              <ul className="mt-6 space-y-3">
                {history.entries.map((entry) => (
                  <li
                    key={entry.on_date}
                    className="rounded-2xl border border-border bg-surface p-5"
                  >
                    <div className="flex flex-wrap items-baseline justify-between gap-3">
                      <h3 className="text-sm font-semibold">{formatDate(entry.on_date)}</h3>

                      <p className="flex items-center gap-4 text-xs tabular-nums text-text-muted">
                        {entry.clockIn ? (
                          <span>
                            {TIME.format(new Date(entry.clockIn))}
                            {entry.clockOut
                              ? ` – ${TIME.format(new Date(entry.clockOut))}`
                              : " – still open"}
                          </span>
                        ) : (
                          <span className="text-text-subtle">No clock-in</span>
                        )}
                        <span>{asHours(entry.clockedMinutes)} on the clock</span>

                        {/*
                          Breaks are shown beside the clocked total, never
                          subtracted from it. Both are facts and they answer
                          different questions — how long they were here, and
                          how much of that was a break. One number that quietly
                          means the first minus the second is one nobody can
                          check.
                        */}
                        {entry.breaks > 0 && (
                          <span>
                            {asHours(entry.breakMinutes)} on{" "}
                            {entry.breaks === 1 ? "a break" : entry.breaks + " breaks"}
                          </span>
                        )}

                        <span>{asHours(entry.loggedMinutes)} written up</span>

                        {/*
                          What the write-up does not account for.

                          Shown rather than reconciled. It is the difference
                          between being here and saying what you did, and the
                          honest thing is to name it and let a person explain
                          it — not to adjust one number until it matches the
                          other.
                        */}
                        {entry.unaccountedMinutes >= 30 && (
                          <span className="text-warning">
                            {asHours(entry.unaccountedMinutes)} not accounted for
                          </span>
                        )}
                      </p>
                    </div>

                    {entry.logs.length === 0 ? (
                      <p className="mt-3 text-sm text-text-subtle">
                        Nothing was written up for this day.
                      </p>
                    ) : (
                      <ul className="mt-3 divide-y divide-border">
                        {entry.logs.map((log) => (
                          <li key={log.id} className="flex flex-wrap gap-3 py-2">
                            <span className="w-16 shrink-0 font-mono text-sm tabular-nums text-text-muted">
                              {asHours(log.minutes)}
                            </span>
                            <div className="min-w-0 flex-1">
                              <p className="text-sm">{log.summary}</p>
                              {/*
                                Project, client and task on one line.

                                "Three hours on Clinic website" is half an
                                answer when there are two clinics, and the task
                                is what turns a summary into something somebody
                                can check against the board.
                              */}
                              {(log.project || log.task) && (
                                <span className="text-xs text-text-subtle">
                                  {[log.project, log.client, log.task]
                                    .filter(Boolean)
                                    .join(" · ")}
                                </span>
                              )}
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
