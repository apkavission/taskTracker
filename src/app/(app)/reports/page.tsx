import type { Metadata } from "next";
import { AlertTriangle, MapPin } from "lucide-react";
import { OwnerTag, RoleNote } from "@/components/role-note";
import { activeTab, RangeLinks, Tabs, type TabDefinition } from "@/components/ui/tabs";
import { requireMenu } from "@/lib/auth/session";
import { asHours, HISTORY_RANGES, rangeStart, today, type HistoryRange } from "@/lib/queries/day";
import { getPendingLeave } from "@/lib/queries/leave";
import { getReport } from "@/lib/queries/reports";
import { asDays } from "@/lib/leave";
import { formatDate } from "@/lib/utils";

export const metadata: Metadata = { title: "Reports" };

/**
 * What the team has been doing.
 *
 * Three tabs, because they are three different questions asked by three
 * different worries: was everybody here, what did the hours go on, and who is
 * away next week.
 *
 * **The two totals are never reconciled.** Clocked time and written-up time are
 * different measurements of the same day and the gap between them is ordinary —
 * lunch is a gap. Showing one as a check on the other turns a useful pair of
 * numbers into an accusation, and the first thing that happens then is that
 * people write up their days to match the clock rather than to say what
 * happened.
 */
export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; range?: string }>;
}) {
  const session = await requireMenu("reports");
  const { tab: wanted, range: wantedRange } = await searchParams;

  const range: HistoryRange =
    HISTORY_RANGES.find((entry) => entry.key === wantedRange)?.key ?? HISTORY_RANGES[0].key;

  const from = rangeStart(range);
  const to = today();

  const tabs: TabDefinition[] = [
    { key: "attendance", label: "Who was here" },
    { key: "work", label: "What was done" },
    { key: "leave", label: "Time off" },
  ];

  const tab = activeTab(tabs, wanted);

  const report = tab.key === "leave" ? null : await getReport(from, to);
  const pending = tab.key === "leave" ? await getPendingLeave() : [];

  return (
    <div className="mx-auto w-full max-w-5xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">Reports</h1>
        <OwnerTag role="admin" />
      </div>

      <RoleNote role={session.kind} className="mt-4">
        Everything here is counted from the rows underneath — hours on the clock,
        hours written up, days off. Nothing is a stored total, so nothing here can
        drift away from what actually happened.
      </RoleNote>

      <Tabs
        tabs={tabs}
        active={tab.key}
        basePath="/reports"
        keep={tab.key === "leave" ? undefined : { range }}
        className="mt-8"
      />

      {tab.key !== "leave" && (
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-text-muted">
            {formatDate(from)} – {formatDate(to)}
          </p>
          <RangeLinks
            ranges={HISTORY_RANGES}
            active={range}
            basePath="/reports"
            keep={{ tab: tab.key }}
          />
        </div>
      )}

      {/* ------------------------------------------------------------------ */}
      {tab.key === "attendance" && report && (
        <section className="mt-6">
          <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3">
            <div className="rounded-2xl border border-border bg-surface p-4">
              <dt className="text-xs text-text-subtle">On the clock</dt>
              <dd className="mt-0.5 text-xl font-semibold tabular-nums">
                {asHours(report.clockedMinutes)}
              </dd>
            </div>
            <div className="rounded-2xl border border-border bg-surface p-4">
              <dt className="text-xs text-text-subtle">Written up</dt>
              <dd className="mt-0.5 text-xl font-semibold tabular-nums">
                {asHours(report.loggedMinutes)}
              </dd>
            </div>
            <div className="rounded-2xl border border-border bg-surface p-4">
              <dt className="text-xs text-text-subtle">People</dt>
              <dd className="mt-0.5 text-xl font-semibold tabular-nums">
                {report.people.filter((person) => person.days > 0).length}
              </dd>
            </div>
          </dl>

          <div className="mt-6 overflow-x-auto">
            <table className="w-full min-w-[40rem] border-collapse text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs text-text-subtle">
                  <th className="py-2 font-medium">Person</th>
                  <th className="py-2 font-medium">Days</th>
                  <th className="py-2 font-medium">On the clock</th>
                  <th className="py-2 font-medium">Written up</th>
                  <th className="py-2 font-medium">Worth a look</th>
                </tr>
              </thead>
              <tbody>
                {report.people.map((person) => (
                  <tr key={person.staffId} className="border-b border-border last:border-0">
                    <td className="py-3">{person.name}</td>
                    <td className="py-3 tabular-nums">{person.days}</td>
                    <td className="py-3 tabular-nums">{asHours(person.clockedMinutes)}</td>
                    <td className="py-3 tabular-nums">{asHours(person.loggedMinutes)}</td>
                    <td className="py-3 text-xs text-text-muted">
                      <span className="flex flex-wrap gap-3">
                        {person.unfinished > 0 && (
                          <span className="inline-flex items-center gap-1 text-warning">
                            <AlertTriangle className="size-3" aria-hidden />
                            {person.unfinished} not finished
                          </span>
                        )}
                        {person.borderline > 0 && (
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="size-3" aria-hidden />
                            {person.borderline} borderline
                          </span>
                        )}
                        {person.unchecked > 0 && (
                          <span>{person.unchecked} location not checked</span>
                        )}
                        {person.unfinished === 0 &&
                          person.borderline === 0 &&
                          person.unchecked === 0 &&
                          "—"}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <p className="measure mt-4 text-xs leading-relaxed text-text-subtle">
            &ldquo;Borderline&rdquo; means a clock-in landed just outside somebody&rsquo;s
            work address but inside their phone&rsquo;s own margin of error, so it was
            accepted. One is nothing; a run of them is a conversation.
            &ldquo;Not checked&rdquo; means no work address has been set for that person
            — clocking in is recorded, honestly, as unchecked rather than as a pass.
          </p>
        </section>
      )}

      {/* ------------------------------------------------------------------ */}
      {tab.key === "work" && report && (
        <section className="mt-6">
          {report.lines.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-border bg-surface-2/40 p-8 text-sm text-text-muted">
              Nothing was written up in this stretch.
            </p>
          ) : (
            <ul className="divide-y divide-border rounded-2xl border border-border bg-surface">
              {report.lines.map((line) => (
                <li key={line.id} className="flex flex-wrap items-start gap-3 p-4">
                  <span className="w-24 shrink-0 text-xs tabular-nums text-text-subtle">
                    {formatDate(line.on_date)}
                  </span>
                  <span className="w-16 shrink-0 font-mono text-sm tabular-nums text-text-muted">
                    {asHours(line.minutes)}
                  </span>

                  <div className="min-w-0 flex-1">
                    <p className="text-sm">{line.summary}</p>
                    <p className="mt-0.5 text-xs text-text-subtle">
                      {line.person}
                      {line.project ? ` · ${line.project}` : ""}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {/* ------------------------------------------------------------------ */}
      {tab.key === "leave" && (
        <section className="mt-6">
          <h2 className="text-base font-semibold">Waiting for an answer</h2>

          {pending.length === 0 ? (
            <p className="mt-3 rounded-2xl border border-dashed border-border bg-surface-2/40 p-8 text-sm text-text-muted">
              Nothing waiting. Answering one is done on the Leave screen, where
              the balances are.
            </p>
          ) : (
            <ul className="mt-4 divide-y divide-border rounded-2xl border border-border bg-surface">
              {pending.map((request) => (
                <li key={request.id} className="flex flex-wrap items-start gap-3 p-4">
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium">{request.person}</span>
                    <span className="block text-xs text-text-subtle">
                      {request.kindLabel} · {asDays(request.days)} ·{" "}
                      {formatDate(request.from_date)}
                      {request.from_date !== request.to_date &&
                        ` – ${formatDate(request.to_date)}`}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
