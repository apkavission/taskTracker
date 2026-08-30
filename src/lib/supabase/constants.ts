/**
 * The schema this application reads.
 *
 * `portal`, the same one the internal panel uses — and that is deliberate rather
 * than an oversight.
 *
 * The owner's rule is that no project may **depend on** another: a change in one
 * codebase must not be able to break a second. That is about code, and it holds
 * here — this application imports nothing from the portal and deploys on its
 * own.
 *
 * The data is a different question, and it has a different answer. `portal.tasks`
 * is where a project's work lives. The panel creates the project and reports its
 * progress; this application is where that work actually gets done. A second copy
 * of those tables would be two task lists that disagree with each other, and the
 * client's percentage would be computed from the wrong one.
 *
 * So: **separate code, shared data.** What that costs is that a migration
 * dropping a column breaks both, and the rule which follows is that migrations
 * on this schema are additive. It is written here rather than discovered.
 */
export const DB_SCHEMA = "portal" as const;

/** The cookie prefix Supabase writes. Used to tell "has a session" cheaply. */
export const AUTH_COOKIE_PREFIX = "sb-";
