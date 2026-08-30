# Two rules worth writing down

Both were asked for on 2026-08-30, both are easy to get subtly wrong, and both
have a failure mode that only shows up months later. This is what was decided
and why, so that nobody has to reconstruct it from the code.

---

## 1. Clocking in is checked against where somebody works

**What happens.** The browser is asked where it is, once when the day starts and
once when it ends. The distance from the employee's work address is measured and
recorded. Outside the fence, the clock refuses and says how far away you are.

**Where the address lives.** On the employee's account in the **company
website**, because that is where employees are created. The tracker reads it
through `portal.staff_workplace`, a one-way view. There is no foreign key across
the schemas — a migration over there must never be able to fail a write over
here.

**Free, and nothing leaves the building.** The location comes from the browser's
own Geolocation API: no key, no bill, no third party. The work point is typed in
or captured by standing at the place and pressing a button — deliberately **not**
geocoded from the address, because that would mean sending every employee's home
address to somebody else's service, and because a geocoder returns the middle of
a street when what matters is the building.

### The three things that are easy to get wrong

**Accuracy is part of the answer.** A phone reports how sure it is, and that
number is routinely 20 m in the open and several hundred indoors. A reading just
outside the fence but inside its own margin of error is **accepted and marked
borderline**, because refusing somebody who is probably standing at the door is
the worse mistake — and the first thing that happens after that is the feature
gets switched off. The forgiveness is capped at 150 m, so a phone claiming to be
900 m unsure does not delete the fence.

**It fails open when no point is set.** Somebody with no work address can clock
in from anywhere, recorded honestly as `unchecked` rather than dressed up as a
pass. This is the opposite of the roles rule, on purpose: a missing role costs
you authority, which is safe; a missing address costing you your working day
would lock out the whole company the moment this shipped.

**It is a check, not proof.** A browser's location can be faked in a few clicks.
This stops the ordinary case — clocking in from bed — and it does not stop
somebody determined. What makes it useful is that the distance is *recorded*: one
reading proves nothing, forty of them are a conversation. Reports shows the count
of borderline and unchecked days per person for exactly that reason.

**Two readings a day, and no more.** Where somebody is at three in the afternoon
is not collected and there is nowhere to put it. Adding that later would be a
decision somebody has to make on purpose.

---

## 2. A change is a change to something that was built

**What happens.** A project carries a **change allowance** — "three rounds of
changes", the sentence that is in every quote and used to be in no system. The
allowance only starts counting once the project has been **delivered**, and
delivery means *everybody* on the project has marked their own part done.

### Why delivery is not one person's decision

Four developers on a project means four people saying they are finished. One
person's "done" is one person's opinion about their own work, and a project
marked delivered on it is a client invited to inspect something that does not
exist yet.

`project_members.completed_at` is therefore per person, and
`client_projects.scope_delivered_at` is set by a trigger when the last one lands.
It is never typed in — anybody able to type a date into it could open a client's
change allowance early, and the first time that happens it will be by accident.

**Adding somebody to a delivered project un-delivers it.** If there is more work
to do, it was not finished, and the allowance closes again with it.

### Why nothing counts before delivery

Everything a client says before the thing exists is part of **agreeing what to
build**. Charging that against an allowance of three would be charging somebody
for describing what they wanted — and it is the single fastest way to make a
client stop talking to you, which is the last thing anybody wants during a build.

### The conversation, and who can see it

A request is a **thread**, not a form: the client says something, somebody asks
what they mean, they answer, and only then is there enough to decide. All of that
used to happen on the phone and the decision arrived on the board with no trace
of why.

**Until a request is approved, no developer sees it at all.** Not a filtered
version — nothing. That is the row policy on `client_requests`, not a condition
in a screen, because a condition in one screen is a condition the next screen
forgets. An admin sees everything from the moment it arrives; a developer sees a
request once somebody has decided it is work.

**Approving and counting are two decisions.** Approving makes it work. Ticking
"count this as one of the agreed changes" spends one of the client's rounds, and
the tick is only offered when the project is actually delivered. Going past the
allowance is refused with a sentence naming where the decision belongs: raising
the limit is a commercial choice made on the project, not something to slip
through on a request screen.

`change_number` is fixed at approval and never recomputed. Recounting it later —
when a limit changes, or an earlier request is deleted — would rewrite what the
client was told at the time.

---

## 3. Two things that are master data, and are not listed in this application

**Roles** and **leave types** both live in the company website's admin and are
read here through one-way views. There is no list of either in this codebase, and
adding one would be the second list — which is always the stale one.

The consequence, stated plainly: this application now reads three things from the
website's schema — `roles_master`, `leave_types_master` and `staff_workplace`.
Each is one view, read-only, no foreign key, and each **fails in the safe
direction**: a missing role means "not an admin", a missing leave type still
shows its key on old requests, and a missing work address means the clock is
recorded rather than refused.
