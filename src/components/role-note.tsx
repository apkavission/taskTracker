import { Eye, Shield, Wrench } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Whose view this is, said on the screen.
 *
 * The owner asked for it directly: it should be obvious which parts of the
 * tracker belong to an admin, which to a developer, and which to a client.
 *
 * That is not decoration. Three people look at the same board and see three
 * different things, and the commonest wrong conclusion any of them reaches is
 * "this is broken" — a client who cannot drag a card, a developer who cannot see
 * a project, an admin who forgets that the client cannot see the note they just
 * wrote. A line saying which view this is answers all three before they ask.
 *
 * Used two ways:
 *
 *   `RoleNote` — a band at the top of a screen, saying what this person can do
 *                here and, where it matters, what they cannot.
 *   `OwnerTag` — a small marker on one section, for the parts of a screen that
 *                belong to a different role from the rest of it.
 */

export type Role = "admin" | "employee" | "client";

const ROLE = {
  admin: {
    label: "Admin",
    icon: Shield,
    tone: "border-accent/40 bg-accent-soft",
  },
  employee: {
    label: "Developer",
    icon: Wrench,
    tone: "border-info/40 bg-info-soft",
  },
  client: {
    label: "Client",
    icon: Eye,
    tone: "border-border bg-surface-2/60",
  },
} as const;

export function RoleNote({
  role,
  children,
  className,
}: {
  role: Role;
  children: React.ReactNode;
  className?: string;
}) {
  const { label, icon: Icon, tone } = ROLE[role];

  return (
    <p
      className={cn(
        "measure flex items-start gap-3 rounded-xl border px-4 py-3 text-sm leading-relaxed",
        tone,
        className,
      )}
    >
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden />
      <span>
        <span className="font-medium">You are here as {label}. </span>
        {children}
      </span>
    </p>
  );
}

/**
 * A marker on one section of a screen that belongs to a role.
 *
 * "Admin only" on a panel an employee can see but not use tells them why the
 * controls are missing, which is better than leaving them to work it out from
 * an absence.
 */
export function OwnerTag({ role, className }: { role: Role; className?: string }) {
  const { label, icon: Icon } = ROLE[role];

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border border-border px-2.5 py-1 text-xs font-medium text-text-muted",
        className,
      )}
    >
      <Icon className="size-3" aria-hidden />
      {label} only
    </span>
  );
}

/** The word for a role, wherever one is needed on its own. */
export function roleLabel(role: Role): string {
  return ROLE[role].label;
}
