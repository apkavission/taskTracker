/**
 * Every screen this tracker has, and who reaches it by default.
 *
 * Declared as data so one list drives the sidebar, the per-person checkboxes on
 * the people screen, and the route guards. Three copies of a menu drift, and the
 * one that drifts is the one nobody looks at.
 *
 * **This is the staff menu.** A client does not have one — they get a fixed,
 * small view of their own project, and there is nothing in here they could be
 * granted. Mixing the two into one list would mean every screen needed a note
 * saying "not for clients", which is a rule nobody reads.
 */

/**
 * A stable name for one screen.
 *
 * Stored in `staff.tracker_menu_extra` / `tracker_menu_denied`, so these strings
 * are a small piece of schema: renaming one silently drops that screen from the
 * menu of everyone who had it granted or taken away. Rename the label instead —
 * that is what the label is for.
 */
export type MenuKey =
  | "day"
  | "projects"
  | "requests"
  | "leave"
  | "calendar"
  | "people"
  | "reports";

export interface NavItem {
  key: MenuKey;
  label: string;
  href: string;
  icon: string;
  /**
   * Screens that come with being an admin and cannot be handed out.
   *
   * None so far, deliberately. The owner's case was making somebody a manager
   * and giving them part of this panel — and a screen that can never be given is
   * a screen that forces you to make somebody a full admin to share one job.
   */
  ownerOnly?: boolean;
}

export interface NavGroup {
  label: string;
  items: NavItem[];
}

export const NAV: NavGroup[] = [
  {
    label: "Today",
    items: [
      { key: "day", label: "My day", href: "/day", icon: "clock" },
      { key: "projects", label: "Projects", href: "/", icon: "kanban" },
      { key: "requests", label: "Requests", href: "/requests", icon: "inbox" },
    ],
  },
  {
    label: "Time off",
    items: [
      { key: "leave", label: "Leave", href: "/leave", icon: "plane" },
      { key: "calendar", label: "Calendar", href: "/calendar", icon: "calendar" },
    ],
  },
  {
    label: "Managing",
    items: [
      { key: "people", label: "People", href: "/people", icon: "users" },
      { key: "reports", label: "Reports", href: "/reports", icon: "chart" },
    ],
  },
];

export const NAV_ITEMS: NavItem[] = NAV.flatMap((group) => group.items);

export function navItem(key: string): NavItem | undefined {
  return NAV_ITEMS.find((item) => item.key === key);
}
