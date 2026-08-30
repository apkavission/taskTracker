# What only you can do

**The migrations are done.** All eleven ran on 2026-08-30 — three in the company
website's schema and eight in the panel's — and every one was checked afterwards,
column by column, against the live database. What is left is short.

---

## 1. Sign in once, so the admin tests can run — one minute

Thirteen tests skip today. They need a session for your own account, and that
password is deliberately in no file a test can read.

```
cd tracker && node e2e/save-admin-session.mjs
```

A browser opens at the sign-in screen. Sign in as yourself; it saves and closes
on its own. Do the same for the panel if you want its four staff tests too:

```
cd portal && node e2e/save-admin-session.mjs
```

The session lasts weeks. When it expires the specs skip again and print this
command, rather than failing as though something broke.

---

## 2. Two migrations were added after that — both already applied

`20260830000020_logged_hours_and_notice.sql` and
`20260830000021_project_conversation.sql` went in the same way, and
`npm run check:schema` confirms them. Nothing for you to run.

The first fixed something quietly untrue: **`tasks.logged_hours` had always been
zero**, because the column existed and nothing ever wrote to it. A number on a
screen is believed, so it is now maintained by the database from the time
entries, and no application may write it.

There is also a **private storage bucket**, `project-files`, created for
attachments. Files are never served from it directly — every download goes
through the application, which asks the database whether that person may have
that file and only then signs a URL that lives for a minute.

---

## 3. Set a work address for anybody whose clock should be checked

Company website admin → **Users** → pick the account → **Where they work**.

- Press **Use my location** while standing at the place, or paste a pair copied
  from a map (long-press the spot → copy).
- Leave **How close counts** at 200 m to start with.

**Nobody has one set today**, which is why every clock-in is being recorded as
*unchecked*. That is the deliberate default: an employee with no address set can
clock in from anywhere, honestly recorded as unchecked rather than dressed up as
a pass. Setting one turns the check on for that person only.

---

## 4. Give people their leave days

Task tracker → **People** → **Leave allowances** → type a number beside each kind
→ Save. Twelve casual and six sick is a normal start.

Nothing is set for anybody yet, so the Leave screen currently says so — correct,
and it looks like a bug if you were not expecting it.

---

## 5. Set the change allowance on each project

Internal panel → **Projects** → a project → **Changes included**, and the
sentence saying what counts as one.

It reads **0** on the one project that exists, which means no change rounds were
agreed. That is a real answer and the client's screen says so; it is not
"unlimited".

---

## 6. Then walk it, as each person

Signed in as the developer:

- [ ] **My day** → Clock in. The browser asks for your location — allow it. With
      no work address set it will simply start and record the reading as
      unchecked. Set one first if you want to see the refusal.
- [ ] Try to **finish** without writing anything up. It refuses, and says so on
      the button before you press it.
- [ ] **Leave** → ask for a fortnight and check it says **ten days**.
- [ ] Open a task that is yours → **Hand this to somebody** with a reason.
- [ ] Confirm a project has **no Requests or Approvals tab** for you.
- [ ] On a task, **Record time** — minutes and a day, not a timer. Then check the
      task's logged hours have moved.
- [ ] On the project, **Attach something** and leave the client tick off; confirm
      it shows as *Internal*.
- [ ] Check the **Waiting** count in the header. It counts what is genuinely
      still open, so it should be zero unless something really is.

Signed in as the other developer:

- [ ] Accept or refuse the handover. Refusing demands a reason.
- [ ] If accepted, the task is yours and the project is on your list even though
      nobody added you to it.

Signed in as yourself (admin):

- [ ] **Leave** → **Waiting on you**. Approve one, decline one — the decline
      refuses to go through without a reason.
- [ ] Try to decide **your own** request. It refuses.
- [ ] **Calendar** → add a holiday, then ask for leave spanning it and watch the
      day count drop.
- [ ] **People** → take **Reports** away from somebody and confirm it disappears
      from their sidebar and that `/reports` gives them a 404.
- [ ] **Reports** → all three tabs, all three ranges.

Signed in as the client:

- [ ] Raise a request, then **Open the conversation** and send a message.
- [ ] On the project, use **About this project** — and confirm there is no
      "only the team sees this" tick, and no way to attach a file.
- [ ] Confirm it says the project is **still being built**, and that nothing is
      counted against the change allowance yet.

Back in the panel, as yourself:

- [ ] **Requests** → **Open the conversation and decide it**. Reply. Tick *only
      the team sees this* and confirm the client cannot see that one.
- [ ] Approve it, and check the developer can now see it.
- [ ] Have every developer on a project mark their part done — the project then
      reads **Delivered — changes are open** on the client's screen.
- [ ] Approve a new request **as one of the agreed changes** and watch the
      counter move.
- [ ] On a client, **Add somebody** — they get a login and a generated password
      by email. Use one of the two test addresses.
- [ ] On a project, upload a file and toggle **Shared / Internal**, then check
      what the client can see from their side.

---

## 7. Two commands worth knowing

From the `portal` folder:

```
npm run check:schema     # does the database have everything the code reads?
npm run check:policies   # signed in as a real developer and a real client,
                         # try what they should not be able to do
```

The second is the one to run twice a year, and after anybody touches a policy.
It is what caught two weak checks in its own first version.

---

## What is deliberately not on this list

**Nothing is committed or pushed.** That stays yours.

**Nothing has left this machine.** No location, no address, no client data — see
[privacy-rules.md](privacy-rules.md).

**Regenerating `src/types/database.ts`** is still open in both projects. The
hand-written types are now checked against the live schema by `check:schema`,
which covers the disagreement that would actually bite.
