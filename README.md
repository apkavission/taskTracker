# Apka Vission — task tracker

Where the work happens. A board the team moves cards on, and the window a client
watches their project through.

```
/            the projects this person has
/p/[slug]    the board — drag and drop, or a keyboard, or a thumb
/task/[id]   one task, and the conversation on it
```

## Three kinds of person

An **admin** can do everything, including putting people on projects and
assigning somebody else's work. An **employee** does the work on the projects
they are on. A **client** watches, comments, and asks — they never move a card,
because a request is looked at before it becomes work, and that is what keeps a
fixed price fixed.

The full table, and where each boundary is enforced, is in
[docs/PROGRESS.md](docs/PROGRESS.md).

## A separate project, sharing one database

This imports nothing from the company website or the internal panel, and deploys
on its own. It reads the same `portal` schema the panel writes, because this is
where that same work gets done — two copies of the tasks would be two task lists
that disagree, and the client's percentage would come from the wrong one.

Separate code, shared data. The rule that follows is that migrations on this
schema are additive.

## Checks

```
npm run typecheck
npm run lint
npm test
npm run build
```
