import { NAV, navItem, NAV_ITEMS, type MenuKey, type NavGroup, type NavItem } from "@/lib/nav";

/**
 * What one member of staff may reach in the tracker.
 *
 * Not server-only, and it must not become one: the people screen builds its
 * checkboxes from these same functions in the browser, and a second
 * implementation of "what does this person see" is the bug this file prevents.
 *
 * **Roles are not listed here any more.** They are master data, edited in the
 * company website and read through `portal.roles_master` — the owner's rule on
 * 2026-08-30. A hard-coded list of five role names in this file would be the
 * second list, and the second list is always the stale one.
 *
 * So the default menu turns on one question: **is this person an admin?** — which
 * the master role answers with `is_owner`. Everything finer than that is a
 * per-person grant, which is what the owner actually wanted: make somebody a
 * manager and hand them part of this panel.
 *
 * Hiding a link is never the mechanism. `requireMenu()` checks this on the
 * server for every screen, and row-level security refuses the rows underneath
 * regardless of both.
 */

/** Everything. What an admin reaches before anybody grants them anything. */
const ADMIN_MENU: MenuKey[] = [
  "day",
  "chat",
  "projects",
  "requests",
  "leave",
  "calendar",
  "documents",
  "assign",
  "people",
  "reports",
];

/**
 * The work, and your own day.
 *
 * What anybody on staff gets. `people` and `reports` are the two that are held
 * back, because they are about other people rather than about the work — and
 * they are exactly what gets handed to a manager one at a time.
 */
/* Chat is in both menus, deliberately. It is the one screen whose whole point
   is reaching somebody more senior than you — a menu that gave it only to
   admins would be a chat nobody could start. */
/* Documents is in both menus too. It is where somebody finds their own
   salary slip and their own offer letter — the two documents that are most
   theirs, and that they should never have to ask an admin for. */
const STAFF_MENU: MenuKey[] = [
  "day",
  "chat",
  "projects",
  "requests",
  "leave",
  "calendar",
  "documents",
];

export interface MenuSubject {
  /** From the master role's `is_owner`. Resolved once, in the session. */
  isAdmin: boolean;
  tracker_menu_extra?: string[] | null;
  tracker_menu_denied?: string[] | null;
}

export function defaultMenuFor(isAdmin: boolean): MenuKey[] {
  return (isAdmin ? ADMIN_MENU : STAFF_MENU)
    .map((key) => navItem(key))
    .filter((item): item is NavItem => item !== undefined)
    .map((item) => item.key);
}

/** Every screen an admin may hand out or take away, in menu order. */
export const GRANTABLE_ITEMS: NavItem[] = NAV_ITEMS.filter((item) => !item.ownerOnly);

/**
 * The screens this person may reach.
 *
 * Default, then the extras, then the removals. **Taken away wins**, so a mistake
 * that grants and revokes the same screen fails closed. The database refuses to
 * hold both at once, so this is the second answer to a question that should
 * never be asked — the right number for a permission.
 */
export function resolveMenu(person: MenuSubject): Set<MenuKey> {
  const menu = new Set<MenuKey>(defaultMenuFor(person.isAdmin));

  for (const key of person.tracker_menu_extra ?? []) {
    const item = navItem(key);
    if (item && !item.ownerOnly) menu.add(item.key);
  }

  for (const key of person.tracker_menu_denied ?? []) {
    const item = navItem(key);
    if (item) menu.delete(item.key);
  }

  return menu;
}

export function canReach(person: MenuSubject, key: MenuKey): boolean {
  return resolveMenu(person).has(key);
}

/** The menu as this person sees it. Empty groups are dropped. */
export function navFor(person: MenuSubject): NavGroup[] {
  const menu = resolveMenu(person);

  return NAV.map((group) => ({
    ...group,
    /* Capabilities are granted like screens and stored in the same two arrays,
       but there is nothing to navigate to — so the rail draws screens only. */
    items: group.items.filter((item) => !item.capability && menu.has(item.key)),
  })).filter((group) => group.items.length > 0);
}

/**
 * A resolved menu expressed as the two stored arrays.
 *
 * What is stored is how this person differs from the default. Recomputed against
 * the admin-ness being saved rather than the one on screen when the page loaded,
 * so changing somebody's role and their screens in one save gives the right
 * answer instead of the difference from a role they no longer have.
 */
export function menuOverrides(
  isAdmin: boolean,
  wanted: string[],
): { tracker_menu_extra: string[]; tracker_menu_denied: string[] } {
  const chosen = new Set(wanted);
  const byDefault = new Set(defaultMenuFor(isAdmin));

  const extra: string[] = [];
  const denied: string[] = [];

  for (const item of GRANTABLE_ITEMS) {
    const has = chosen.has(item.key);
    const had = byDefault.has(item.key);

    if (has && !had) extra.push(item.key);
    if (!has && had) denied.push(item.key);
  }

  return { tracker_menu_extra: extra, tracker_menu_denied: denied };
}
