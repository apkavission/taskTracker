import type { Metadata } from "next";
import { CalendarDays } from "lucide-react";
import { CancelLeave } from "@/components/leave/cancel-leave";
import { DecideLeave } from "@/components/leave/decide-leave";
import { LeaveForm } from "@/components/leave/leave-form";
import { OwnerTag, RoleNote } from "@/components/role-note";
import { Pagination } from "@/components/ui/pagination";
import { activeTab, Tabs, type TabDefinition } from "@/components/ui/tabs";
import { requireMenu } from "@/lib/auth/session";
import { asDays, dayPartLabel, LEAVE_STATUS } from "@/lib/leave";
import { getDecidedLeave, getMyLeave, getPendingLeave } from "@/lib/queries/leave";
import { PAGE_SIZE, requestedPage, resolve, type Query } from "@/lib/pagination";
import { cn, formatDate } from "@/lib/utils";
import type { LeaveRequestView } from "@/lib/queries/leave";

export const metadata: Metadata = { title: "Leave" };

/**
 * Leave, in tabs: what you have taken, what you have left, and asking for more.
 *
 * The owner's shape, and it is the right one — the three are separate questions
 * asked at separate moments. Stacked on one page they were a scroll, and the
 * form was at the bottom under a list that grows all year.
 *
 * **An admin gets a fourth tab**, for what is waiting on them. Not a separate
 * screen: an admin asks for leave like everybody else, and two places to look
 * means one of them gets forgotten. The tab is marked as theirs, which is this
 * application's rule — it should always be obvious whose view you are in.
 *
 * The tab is in the URL, so the data behind it is fetched only when it is
 * opened, and a refresh comes back to the same place.
 */
export default async function LeavePage({
  searchParams,
}: {
  searchParams: Promise<Query>;
}) {
  const session = await requireMenu("leave");
  const isAdmin = session.kind === "admin";

  const query = await searchParams;
  const wanted = typeof query.tab === "string" ? query.tab : undefined;

  const mine = await getMyLeave(session.staff.id);

  /*
    The waiting count is needed on every tab, because it is on the tab itself —
    an admin should see that three people are waiting without opening anything.
    It is a count, not the rows, so it costs nothing on the other tabs.
  */
  const pending = isAdmin ? await getPendingLeave() : [];
  const waiting = pending.filter((request) => request.staff_id !== session.staff.id);

  const tabs: TabDefinition[] = [
    { key: "taken", label: "Your leave" },
    { key: "balance", label: "What is left" },
    { key: "ask", label: "Ask for time off" },
    ...(isAdmin
      ? [{ key: "waiting", label: "Waiting on you", count: waiting.length }]
      : []),
  ];

  const tab = activeTab(tabs, wanted);
  const decided = tab.key === "waiting" ? await getDecidedLeave(10) : [];

  return (
    <div className="mx-auto w-full max-w-4xl">
      <h1 className="text-2xl font-semibold">Leave</h1>

      <RoleNote role={session.kind} className="mt-4">
        {isAdmin
          ? "Your own leave is here like anybody's, and so is everything waiting for an answer. You cannot decide your own — another admin does that."
          : "Ask here, and the answer appears here. Weekends and company holidays are never counted against your days."}
      </RoleNote>

      <Tabs tabs={tabs} active={tab.key} basePath="/leave" className="mt-8" />

      <div className="mt-8">
        {tab.key === "taken" && (
          <TakenTab requests={mine.requests} year={mine.year} query={query} />
        )}

        {tab.key === "balance" && <BalanceTab mine={mine} />}

        {tab.key === "ask" && (
          <section className="rounded-2xl border border-border bg-surface p-6">
            <h2 className="text-base font-semibold">Ask for time off</h2>
            <p className="measure mt-1 text-sm text-text-muted">
              The days are counted as you pick the dates, so you can see what it
              costs before you send it.
            </p>
            <div className="mt-5">
              <LeaveForm types={mine.types} closed={mine.closed} balances={mine.balances} />
            </div>
          </section>
        )}

        {tab.key === "waiting" && isAdmin && (
          <WaitingTab
            waiting={waiting}
            mineWaiting={pending.length - waiting.length}
            decided={decided}
          />
        )}
      </div>
    </div>
  );
}

/** Every request this year, answered or not. The record of what happened. */
function TakenTab({
  requests,
  year,
  query,
}: {
  requests: LeaveRequestView[];
  year: number;
  /** Everything in the address, so paging keeps the tab it is inside. */
  query: Query;
}) {
  /*
    Counted from the whole year, listed ten at a time.

    The summary above the list — "eleven days taken across four requests" — is
    the answer somebody came for, and it would be a lie if it counted only the
    page on screen.
  */
  const approved = requests.filter((request) => request.status === "approved");
  const daysOff = approved.reduce((sum, request) => sum + request.days, 0);

  const request = requestedPage(query, PAGE_SIZE);
  const paged = resolve(
    requests.slice(request.from, request.to + 1),
    requests.length,
    request,
  );

  return (
    <section>
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2 className="text-base font-semibold">Your requests in {year}</h2>
        {approved.length > 0 && (
          <p className="text-sm text-text-muted">
            {asDays(daysOff)} taken across {approved.length}{" "}
            {approved.length === 1 ? "request" : "requests"}
          </p>
        )}
      </div>

      {requests.length === 0 ? (
        <p className="measure mt-3 text-sm leading-relaxed text-text-muted">
          Nothing yet this year. Anything you ask for shows here, including the
          ones that are turned down — a request that vanishes when it is declined
          leaves you with no way to show you made it.
        </p>
      ) : (
        <ul className="mt-4 divide-y divide-border rounded-2xl border border-border bg-surface">
          {paged.rows.map((request) => (
            <li key={request.id} className="p-4">
              <RequestLine request={request} />

              {request.reason && (
                <p className="measure mt-2 text-sm text-text-muted">{request.reason}</p>
              )}

              {request.decision_note && (
                <p className="measure mt-2 rounded-lg bg-surface-2 px-3 py-2 text-sm text-text-muted">
                  “{request.decision_note}”
                  {request.decidedByName ? ` — ${request.decidedByName}` : ""}
                </p>
              )}

              {request.status === "pending" && (
                <div className="mt-2">
                  <CancelLeave requestId={request.id} />
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      {requests.length > 0 && (
        <Pagination paged={paged} pathname="/leave" query={query} className="mt-6" />
      )}
    </section>
  );
}

/**
 * What is left, by kind.
 *
 * **Worked out, never stored.** Entitlement minus the working days in approved
 * requests. A stored balance is a second copy of a number, and the day it
 * disagrees with the requests is the day somebody is told they cannot take leave
 * they have.
 */
function BalanceTab({
  mine,
}: {
  mine: Awaited<ReturnType<typeof getMyLeave>>;
}) {
  return (
    <section>
      <h2 className="text-base font-semibold">What you have left in {mine.year}</h2>

      {mine.balances.length === 0 ? (
        <p className="measure mt-3 text-sm leading-relaxed text-text-muted">
          Nothing has been set up for you this year yet. You can still ask for
          leave — an admin sets the days on the People screen, and this fills in
          the moment they have.
        </p>
      ) : (
        <>
          <dl className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {mine.balances.map((balance) => (
              <div
                key={balance.kind}
                className="rounded-2xl border border-border bg-surface p-5"
              >
                <dt className="text-sm text-text-muted">{balance.label}</dt>
                <dd className="mt-1 flex items-baseline gap-2">
                  <span
                    className={cn(
                      "text-3xl font-semibold tabular-nums",
                      balance.left < 0 && "text-danger",
                    )}
                  >
                    {balance.left}
                  </span>
                  <span className="text-xs text-text-subtle">
                    of {balance.entitled}
                    {balance.taken > 0 ? ` · ${balance.taken} taken` : ""}
                  </span>
                </dd>
              </div>
            ))}
          </dl>

          <p className="measure mt-5 text-sm leading-relaxed text-text-muted">
            These are counted from your approved requests, not kept as a running
            total — so they cannot drift out of step with what you actually took.
            Weekends and days the office is shut are never counted.
          </p>
        </>
      )}
    </section>
  );
}

/** An admin's tab: what is waiting, and what was recently answered. */
function WaitingTab({
  waiting,
  mineWaiting,
  decided,
}: {
  waiting: LeaveRequestView[];
  mineWaiting: number;
  decided: LeaveRequestView[];
}) {
  return (
    <div className="space-y-8">
      <section className="rounded-2xl border border-accent/30 bg-accent-soft/30 p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-semibold">Waiting for an answer</h2>
          <OwnerTag role="admin" />
        </div>

        {waiting.length === 0 ? (
          <p className="mt-2 text-sm text-text-muted">
            Nothing waiting.
            {mineWaiting > 0 &&
              " Your own request is on the first tab — another admin answers that one."}
          </p>
        ) : (
          <ul className="mt-4 space-y-4">
            {waiting.map((request) => (
              <li key={request.id} className="rounded-xl border border-border bg-surface p-4">
                <RequestLine request={request} showPerson />

                {request.reason && (
                  <p className="measure mt-3 text-sm text-text-muted">{request.reason}</p>
                )}

                <div className="mt-4">
                  <DecideLeave requestId={request.id} person={request.person} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {decided.length > 0 && (
        <section>
          <h2 className="text-base font-semibold">Recently answered</h2>

          <ul className="mt-4 divide-y divide-border rounded-2xl border border-border bg-surface">
            {decided.map((request) => (
              <li key={request.id} className="p-4">
                <RequestLine request={request} showPerson />
                {request.decision_note && (
                  <p className="measure mt-2 text-sm text-text-muted">
                    “{request.decision_note}”
                    {request.decidedByName ? ` — ${request.decidedByName}` : ""}
                  </p>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

/**
 * One request, said in a line.
 *
 * The days shown are the counted days rather than the span — "3 days" for a
 * Friday to a Tuesday is the number that matters and the one people argue about.
 */
function RequestLine({
  request,
  showPerson,
}: {
  request: LeaveRequestView;
  showPerson?: boolean;
}) {
  const status = LEAVE_STATUS[request.status];
  const oneDay = request.from_date === request.to_date;

  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
          {showPerson && <span>{request.person}</span>}
          <span className="inline-flex items-center gap-1.5 text-text-muted">
            <CalendarDays className="size-4" aria-hidden />
            {formatDate(request.from_date)}
            {!oneDay && ` – ${formatDate(request.to_date)}`}
          </span>
        </p>

        <p className="mt-1 text-xs text-text-subtle">
          {request.kindLabel} · {asDays(request.days)}
          {request.day_part !== "full" && ` · ${dayPartLabel(request.day_part)}`}
        </p>
      </div>

      <span
        className={cn(
          "inline-flex shrink-0 items-center rounded-full px-2.5 py-1 text-xs font-medium",
          status.tone,
        )}
      >
        {status.label}
      </span>
    </div>
  );
}
