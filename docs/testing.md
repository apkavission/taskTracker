# What is tested, and what is not

The useful half of a document like this is the second list, because that is the
half nobody writes down and everybody assumes.

---

## What runs today

```
npm run typecheck    tsc --noEmit
npm run lint         eslint
npm test             vitest run           7 tests
npm run test:e2e     playwright test     30 tests, three roles
npm run build        next build          10 routes
```

All four clean as of 2026-08-30.

## The eleven permission checks, and why they are the important ones

Run against the real database, **signed in as each person**, not by reading the
code. A permission that has only been read is a permission nobody has tested.

**An employee who is on no project:**

- can look at the projects list — deliberate; looking is normal in a small company
- **cannot move work** on a project they are not on
- **cannot add work** to it
- **cannot put anybody on a project** — including themselves, which is the one
  that matters, because everything else about least privilege follows from it
- can read internal notes — they are staff

**A client:**

- sees **only** client-visible tasks
- sees **no** internal notes
- sees **no** time entries
- **cannot move** anything
- **cannot read the staff list**

All eleven hold. **Five of them did not, three hours earlier**, and that is the
point of having run them: the migration that separates the three roles had been
written and never applied, so an employee on no project could move anybody's
work. Nothing in the code looked wrong. The check is what found it.

### How the sessions were made

With `auth.admin.generateLink` and `verifyOtp`, which establishes a session
without touching the account. Resetting a colleague's password to test a
permission would be a real change to their account for a throwaway check.

## What was walked in a browser

**All three, on 2026-08-30**, at full width and — for the client, who is most
likely to be on one — at 390px as well.

| | Admin | Developer | Client |
|---|---|---|---|
| Drag handles on the board | 11 | 11 | **0** |
| Can add a task | yes | yes | no |
| Internal tasks visible | 2 | 2 | **0** |
| Internal notes on a task | yes | yes | **no** |
| Estimate shown | yes | yes | **no** |
| Internal-note switch offered | yes | yes | **no** |
| Team screen | opens | **refused** | **refused** |
| Assign control | list of the team | take-or-drop | none |
| Page says which role | yes | yes | yes |

The employee walk needed a password, and one was set for that test account and
written to `.env.test.local` rather than printed. Before that the boundary had
only been checked at the database — which is stronger evidence about the rule
and no evidence at all about the screen.

**A hydration mismatch was found by watching the console during that walk.**
dnd-kit generates its own id for the drag context when it is not given one, and
it differs between the server render and the client one — so React reported that
some attributes "won't be patched up", and the attributes in question were the
accessibility ones on every draggable. Fixed with a stable `id` on `DndContext`.

---

## What has never been checked

### Everything that needs a second pair of hands

- **A real phone.** The board is built for touch — an eight-pixel threshold
  before a drag starts, so a tap opens a task instead of dragging it — and that
  has been reasoned about rather than felt.
- **A keyboard, end to end.** dnd-kit provides the sensor and the card has a real
  button as its handle, so it should work: tab to the grip, space, arrows, space.
  Should is not the same as does.
- **A screen reader** through a drag. This is the interaction most likely to be
  silently useless, because a card that moves without announcing anything has
  moved for one person and not the other.

### The rules worth proving again after any change here

- An internal task must not **come back from the query** for a client — check
  the network response, not the page.
- One client must not see another's project: take a real slug from client A and
  open it as client B. It must answer exactly what a made-up slug answers.
- Moving a card must move the client's percentage within a second, and adding an
  **internal** task must not move it at all.
- Two people dragging the same card at once: the second should be told, not
  silently win.

### The suite, and the flake it started with

Thirty tests across three roles, each signed in once in a setup project. Almost
every assertion is about what somebody **cannot** do.

**The first run failed one test and the second passed thirty.** The failing one —
"an admin can assign to anybody" — passed on its own immediately afterwards. That
is the shape of a cold-compile problem rather than a real fault: a Next dev
server compiles a route the first time it is asked for, and under a parallel
suite that compile lands inside somebody else's assertion.

Fixed by warming every route before the suite starts, which is the same fix the
company website's harness carries, for the same reason. **Not by adding a
retry** — a retry would have hidden it, and a test that fails twice is a real
failure while a retry that hides a reproducible fault is worse than a flake.

---

## The rule going forward

A test is written when a defect is found, and it is written to fail on the
defect rather than on its symptom. The comment says what went wrong, so the next
person can tell a real failure from a rule they have not read yet.

Two from today, both worth keeping in mind:

**An error that becomes an empty list is invisible.** The board rendered with no
cards because a query failed and the failure was swallowed — and an empty board
looks exactly like a project nobody has added work to. Every query in
`lib/queries/work.ts` now says when it fails.

**A migration that is written is not a migration that is applied.** The role
separation existed as a file for an hour before anybody ran it, and everything
looked correct in the meantime.

---

## Three more, from the afternoon of 2026-08-30

**A production build under a dev server serves 404s for routes that exist.**
`rm -rf .next && next build` left a production build in place; the dev server was
then restarted on top of it and answered 404 for `/p/[slug]/requests` and
`/p/[slug]/approvals` — routes that were perfectly fine, and that came back the
moment an edit forced a recompile. Four client tests failed and nothing was
wrong. **If a route 404s and you can see the file, restart the dev server after
deleting `.next`** before looking for the bug.

**`fill()` on a controlled input is lost if React has not hydrated.** The value
lands in the DOM and the change event has no listener, so state stays empty and
the screen never updates — which reads as broken arithmetic rather than as a
race. The leave specs retry the *input* until the derived text appears; they do
not retry the assertion, because a retried assertion lets a genuinely broken
screen pass on the second go.

**A check that cannot fail is worse than no check.** Two of the first policy
checks were like this: one asserted `Boolean(error) || true`, and one counted
internal messages on a table that had none. Both passed, both proved nothing, and
both read as evidence. They now plant real data and look for it —
`portal/scripts/check-policies.mjs`.

