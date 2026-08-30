# Task tracker — progress

**What this is.** Where the work actually happens. A board a developer moves
cards on, and the window a client watches their project through. One
application, three kinds of person, three different sets of powers.

**Started 2026-08-30.** The third project in the estate, after the company
website and the internal panel.

---

## Three kinds of person, and what each can do

The owner's requirement, and the thing this application is shaped around:

> task tracker me client ke paas kuch aur power hoga, aur employee ke paas kuch
> aur, aur isme admin bhi hoga

They are not a ladder of the same rights. They are three different jobs.

| | Admin | Employee | Client |
|---|---|---|---|
| Projects listed | every one | the ones they are on | their own |
| Open another project | yes | yes, read-only | does not exist for them |
| Move a card | any project | their projects | never |
| Add a task | any project | their projects | no — they raise a request |
| See a request before it is approved | yes | **no** | their own |
| Mark their part of a project done | if they are on it | if they are on it | no |
| Decide leave | yes (not their own) | no | — |
| Set somebody's screens or leave days | yes | no | — |
| Assign to somebody else | yes | no — may **hand one over**, and the other person answers | no |
| See internal tasks | yes | yes | **no** |
| See internal notes | yes | yes | **no** |
| Write an internal note | yes | yes | **no** |
| See estimates and hours | yes | yes | no |
| Put people on a project | yes | no | no |

**Verified against the database, as each person**, on 2026-08-30 — not by reading
the code. Eleven checks, all holding: an employee who is on no project can look
at it and cannot touch it; a client sees only client-visible tasks, no internal
notes, no time entries, cannot move anything and cannot read the staff list.

### Where each boundary actually lives

**Client against staff is in the database.** It is the one that matters: on the
wrong side of it a client sees another client's work, or an internal note about
their own. A condition in a component can be forgotten and the forgetting is
invisible until the day it is not.

**Admin against employee is in the database for writes, and in the application
for what is listed.** Deliberate: a colleague glancing at a project they are not
on is normal in a small company; assigning them work is not. Stated here rather
than implied, so nobody mistakes the second half for a guarantee.

`portal/supabase/migrations/20260830000011_tracker_roles.sql` is where both are
written down.

---

## How far along this is

| | |
|---|---|
| **Built** | 32 of 32 items — **100%** |
| **Left** | Nothing in code. One minute of the owner's time, below. |

**Changed on 2026-09-02, without moving the count.** The page container stopped
at 1280px on every screen size, so a 1600px or 1920px monitor — which is what
this is actually used on — left a third of its width empty while the tables
truncated and the board scrolled. It now steps up to 90rem above a 1600px
viewport and 100rem above 1920. Prose is untouched: `.measure` caps body copy at
68ch whatever the container does.

Steps rather than a fluid width, because a layout that is never twice the same
cannot be checked, and "it looked fine on mine" is how the 1280px cap survived
this long.

**Applied and checked, 2026-08-30.** All nine migrations are now in the database
— three in the company website's schema and six here. Verified afterwards rather
than assumed: `portal/scripts/check-schema.mjs` asks the live database for every
column, view and function the new code reads (all present), and
`check-policies.mjs` signs in as a real developer and a real client and tries to
do things they should not (eleven checks, all holding).

Two of those policy checks were weak when first written — one asserted something
that could not fail, and one counted internal messages on an empty table. Both
were rewritten to plant real data and look for it. A check that cannot fail is
worse than no check: it reads as evidence.

**The browser suite: 49 passing.** Twenty-three of them new,
covering the day, leave, the calendar, handovers and the request conversation.
Thirteen are skipped and say why — they need an admin session, and that account
is the owner's own, so its password is deliberately nowhere a test can read it.
One command fixes it, and the suite prints it.

**One flake was found and fixed properly.** Three runs put a failure on three
different tests, which is contention rather than a defect. The cause in the leave
specs was real and worth writing down: `fill()` on a **controlled** input
dispatches an event that nothing is listening to if React has not hydrated yet —
the value lands in the DOM, the state stays empty, and the failure reads as
broken arithmetic. The fix retries the *input*, not the assertion.

## Done

- [x] **Scaffolded** — Next 16.3.3, React 19.2.8, TypeScript, Tailwind 4, on
      port 3200, which is where the portal's approval email sends people.
- [x] **The brand** — the logo, the loader with the mark and the arrow, both
      themes. Copied per [brand-rules.md](brand-rules.md), never imported.
- [x] **Auth for three kinds of person**, resolved once per request, with the
      capability each has attached to it rather than re-derived per screen.
- [x] **The proxy**, with the same four-second limit on the auth call the other
      two projects carry.
- [x] **The board, with drag and drop that a keyboard and a thumb can both do.**
- [x] **Optimistic moves that tell the truth when they fail.**
- [x] **Dropping into Blocked asks why**, because the table refuses a blocked
      task with no reason and asking afterwards is asking too late.
- [x] **Task detail with the conversation**, internal notes marked and coloured.
- [x] **Row-level security proven, as each role** — eleven checks.
- [x] **Requests and approvals** — and, since 2026-08-30, **not in a developer's
      view at all**. They belong to the client and whoever runs the project.
- [x] **The team screen**, admin only and marked as such.
- [x] **Assigning is an admin's decision.** No taking work and no dropping it: an
      assignment arrives and it is yours.
- [x] **Handovers between developers.** You may offer your task to a named
      colleague, with a reason; they answer once, and refusing needs a reason
      too. The task does not move until they accept — a database trigger moves
      it, and adds them to the project so they can see what they took on.
- [x] **Changing your own password.**
- [x] **Whose view this is, said on every screen.**
- [x] **A browser suite: 30 tests across three roles**, green twice — against the
      application as it stood that morning. See the note above.
- [x] **The working day**, in three tabs: the clock, today's write-up, and
      everything so far with a day / month / year range. **Clocking out is
      refused until the day is written up** — an attendance system that records
      only hours cannot answer what the hours went on.
- [x] **Clocking in is checked against where somebody works.** The browser's own
      location, free and with nothing sent to any third party; the point comes
      from the employee's record in the company website. It **fails open when no
      point is set** — recorded honestly as "unchecked" — because the opposite
      would lock the company out on the day it shipped. Stated plainly in the
      code and on the screen: this is a check, not proof.
- [x] **Leave, in tabs** — what you took, what is left, and asking for more, with
      an admin's fourth tab for what is waiting on them. Days are counted the way
      the database counts them: weekends and company holidays never count, so a
      fortnight is ten days and not fourteen.
- [x] **The company calendar** — holidays an admin sets, and who is away.
      Optional holidays are marked as what they are: days you may take, which
      spend a day.
- [x] **People** — per-person tracker screens (the owner's manager case), and
      leave allowances for the year. Names, roles and addresses are deliberately
      **not** editable here; they come from the company website.
- [x] **Reports** — who was here, what was done, and time off, over a day, a
      month or a year. Every figure counted from the rows; no stored totals.
- [x] **Roles come from the company website's master list.** No list of roles in
      this application, by the owner's rule.
- [x] **Leave types come from the same place.** No list of them here either — a
      company that adds "bereavement" adds it once, in the website admin.
- [x] **A client request is a conversation.** A thread, with internal messages
      the client cannot see, and **nothing reaches a developer until it is
      approved** — the row policy, not a filter in a screen.
- [x] **Delivery, and the change allowance.** Each person marks their own part of
      a project done; when everybody has, the project counts as delivered and the
      client's agreed change rounds begin. Nothing asked for before delivery is
      counted against them, because a change is a change to something that was
      built.
- [x] **Waiting on you.** Every handover, leave request, unanswered client
      request and open approval that is stuck on the person looking, counted live
      in the header on every screen. **A pull, not a push**: no unread state to
      keep in step with reality, so it can never claim work is done or nag about
      work that is. Verified by planting a real handover and watching it appear.
- [x] **Time against a task.** `time_entries` had a table, a policy and no screen
      since day one — and `tasks.logged_hours` had **always been zero**, because
      the column existed and nothing ever wrote to it. A trigger now keeps it
      equal to the sum of its entries, and no application may write it.
- [x] **Files on a project**, in both applications. A private bucket, and every
      download goes through one route that asks the database *as the person
      clicking* before signing a URL that lives for a minute. `is_client_visible`
      is one click to change, because it is the one thing anybody edits after
      uploading — usually straight away, because they have just realised it is
      wrong.
- [x] **The project's own conversation** — the thing that used to happen on
      WhatsApp, where nobody joining the project later can read it. Internal
      messages are staff-only, enforced by the policy and proved by planting one.
- [x] **Tabs everywhere they help**, in the URL rather than in browser state — so
      a refresh keeps your place, a tab can be sent to somebody, and each tab
      fetches only its own data.

## Not done

Nothing. The two that were open on the morning of 2026-08-30 are done:

- [x] **Email, for the two moments that need it.** A handover offered, and leave
      answered — both leave somebody unable to act until they know. Everything
      else stays on *Waiting on you*, which is a live count rather than a
      mailbox: emailing all of it produces the thing everybody already has too
      much of, after which the important two are missed as well. Sending never
      fails the action that caused it, and a failed send is reported as
      "tell them yourself" rather than swallowed.
- [x] **The types can no longer disagree with the database.** `database.ts` is
      still written by hand, because it carries the reasoning a generator cannot
      know — but `npm run gen:types` now reads the live schema, and
      `src/types/conformance.ts` compares the two at compile time. It found three
      columns already adrift in the internal panel the first time it ran.

**One thing is left and it is not code**: thirteen tests skip until somebody
signs in once — `node e2e/save-admin-session.mjs`. That account is the owner's
own, so its password is deliberately in no file a test can read. A session
expires; a password does not.

---

## The rules this project inherits

- **One logo and one loader, in every project** — [brand-rules.md](brand-rules.md).
- **Everything local** — [privacy-rules.md](privacy-rules.md).
- **Nobody commits or pushes but the owner.**
- **Migrations are run by the owner**, by hand, in the Supabase SQL editor.
- **Finish, say so, then test in a browser** — in that order.
- **Every project carries a counted percentage**, with a sentence saying what it
  does not cover.
