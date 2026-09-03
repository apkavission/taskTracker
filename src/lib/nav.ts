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
  | "chat"
  | "projects"
  | "requests"
  | "leave"
  | "calendar"
  | "documents"
  | "assign"
  | "people"
  | "reports";

export interface NavItem {
  key: MenuKey;
  label: string;
  href: string;
  icon: string;

  /**
   * Something somebody may *do*, rather than a screen they may open.
   *
   * The owner's rule: assigning work and setting a priority might be given to a
   * manager or a lead without making them an admin. So it is granted like a
   * screen — it appears on the people screen's checkboxes and is stored in the
   * same two arrays — but it is not drawn in the sidebar, because there is
   * nothing to navigate to.
   */
  capability?: boolean;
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
      /*
        `/waiting`, not `/requests`.

        There is no `/requests` route and there never was — a request belongs to
        a project and lives at `/p/<project>/requests`. This item 404'd from
        every screen in the tracker, for everybody, because the sidebar is on
        every screen.

        `/waiting` is what this slot wanted: one list of everything stuck on
        you, across every project, and it includes "Clients waiting on us" —
        which is the requests. It had no menu entry at all, so the same edit
        fixes a dead link and reveals a screen nobody could reach.
      */
      { key: "requests", label: "Waiting on you", href: "/waiting", icon: "inbox" },
      /* Chat sits with the day's work rather than in a section of its own:
         it is where the questions that block the work get asked. */
      { key: "chat", label: "Chat", href: "/chat", icon: "message-circle" },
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
    label: "Yours",
    items: [
      /* Its own group rather than under "Managing": these are a person's own
         papers — their offer letter, their salary slips — and sitting them
         beside the screens that are about other people would suggest they need
         somebody's permission to look. */
      { key: "documents", label: "Documents", href: "/documents", icon: "file-text" },
    ],
  },
  {
    label: "Managing",
    items: [
      /*
        Not a screen. It decides whether the "Add a task" dialog offers a
        priority and lets somebody hand work to a colleague — see `capability`
        above. It is in this group so it sits with the other things that are
        about other people, on the form where it is granted.
      */
      {
        key: "assign",
        label: "Assigning work and setting priority",
        href: "",
        icon: "users",
        capability: true,
      },
      { key: "people", label: "People", href: "/people", icon: "users" },
      { key: "reports", label: "Reports", href: "/reports", icon: "chart" },
    ],
  },
];

export const NAV_ITEMS: NavItem[] = NAV.flatMap((group) => group.items);

export function navItem(key: string): NavItem | undefined {
  return NAV_ITEMS.find((item) => item.key === key);
}
