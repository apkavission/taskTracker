import {
  BarChart3,
  CalendarDays,
  Clock,
  FileText,
  Inbox,
  Kanban,
  MessageCircle,
  Plane,
  Users,
  type LucideIcon,
} from "lucide-react";

/**
 * The sidebar's icons, by name.
 *
 * A map rather than an import per call site, because `nav.ts` is data — a menu
 * item names its icon as a string so one list can be read on the server, in the
 * browser, and by the permission form without any of them importing a component.
 *
 * An unknown name falls back rather than throwing: a sidebar with one wrong
 * picture is a cosmetic bug, a sidebar that crashes is the whole panel.
 */
const ICONS: Record<string, LucideIcon> = {
  clock: Clock,
  kanban: Kanban,
  inbox: Inbox,
  plane: Plane,
  calendar: CalendarDays,
  users: Users,
  chart: BarChart3,
  /*
    Both of these were missing while their menu items existed, and the fallback
    hid it: chat drew the Kanban icon, the same one as Projects, so two
    different screens looked like the same screen in the sidebar.

    The fallback is still right — a wrong picture beats a crashed panel — but it
    means a missing name is silent. Anything added to `nav.ts` needs adding
    here in the same change.
  */
  "message-circle": MessageCircle,
  "file-text": FileText,
};

export function Icon({ name, className }: { name: string; className?: string }) {
  const Component = ICONS[name] ?? Kanban;
  return <Component className={className} aria-hidden />;
}
