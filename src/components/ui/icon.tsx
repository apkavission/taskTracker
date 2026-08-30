import {
  BarChart3,
  CalendarDays,
  Clock,
  Inbox,
  Kanban,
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
};

export function Icon({ name, className }: { name: string; className?: string }) {
  const Component = ICONS[name] ?? Kanban;
  return <Component className={className} aria-hidden />;
}
