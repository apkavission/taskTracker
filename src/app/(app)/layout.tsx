import Link from "next/link";
import { Bell } from "lucide-react";
import { BrandMark } from "@/components/brand/brand-loader";
import { SignOutButton } from "@/components/auth/sign-out-button";
import { MobileNav } from "@/components/shell/mobile-nav";
import { Sidebar } from "@/components/shell/sidebar";
import { ThemeToggle } from "@/components/admin/theme-toggle";
import { navFor } from "@/lib/auth/menu";
import { menuSubject, requireSession } from "@/lib/auth/session";
import { getWaiting } from "@/lib/queries/waiting";
import { roleLabel } from "@/components/role-note";
import { cn } from "@/lib/utils";

/**
 * Two shapes, because there are two kinds of user here rather than three.
 *
 * **Staff get a rail.** Seven screens is more than a row of links can carry, and
 * somebody who works in this all day needs the same thing in the same place
 * every time.
 *
 * **A client gets a header and nothing else.** They have no menu — one project, a
 * few tabs inside it, and no reason to hunt. Giving them an empty rail would be
 * showing them the shape of somebody else's application.
 *
 * The rail is built on the server from this person's role and their own two
 * arrays. Nothing in the browser decides what anybody may see: the rail draws
 * what it is handed, `requireMenu()` refuses the route, and row-level security
 * refuses the rows.
 *
 * The role is in the header on purpose, in full. Somebody wondering why they
 * cannot drag a card should be able to see they are signed in as a client
 * without asking, and an admin should be reminded that what they are looking at
 * is not what the client sees.
 */
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await requireSession();
  const groups = session.staff ? navFor(menuSubject(session)) : [];

  /*
    What is stuck, counted on every page.

    In the header rather than on one screen, because the whole point is to reach
    somebody who was not going to open that screen: a handover offered to a
    developer who never opens that task, leave waiting on an admin who never
    opens the leave page.

    It is a live count of rows that are genuinely still waiting — not an unread
    marker. There is nothing to clear, so it cannot be wrong in either direction:
    it will never claim work is done, and never nag about work that is.
  */
  const waiting = await getWaiting(session);

  const identity = (
    <div className="ml-auto flex items-center gap-2">
      <span className="hidden items-center gap-2 text-sm text-text-muted sm:flex">
        {session.name}
        <span className="inline-flex items-center rounded-full bg-surface-2 px-2.5 py-1 text-xs font-medium text-text">
          {/*
            The master role's own label, not a word invented here.

            "Developer", "Manager", whatever the company website calls it — so a
            role renamed there is renamed everywhere, which is the point of it
            being master data. `roleLabel` is the fallback for a client, who has
            no staff role at all, and for a staff member whose role has been
            deleted.
          */}
          {session.role?.label ?? roleLabel(session.kind)}
        </span>
      </span>
      <Link
        href="/waiting"
        aria-label={
          waiting.total === 0
            ? "Nothing is waiting on you"
            : `${waiting.total} things are waiting on you`
        }
        className={cn(
          "inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm transition-colors",
          waiting.total > 0
            ? "bg-accent-soft font-medium text-accent hover:bg-accent-soft/70"
            : "text-text-muted hover:bg-surface-2 hover:text-text",
        )}
      >
        <Bell className="size-4" aria-hidden />
        <span className="hidden sm:inline">Waiting</span>
        {waiting.total > 0 && (
          <span className="rounded-full bg-accent px-1.5 text-xs tabular-nums text-accent-fg">
            {waiting.total}
          </span>
        )}
      </Link>

      <Link
        href="/account"
        className="rounded-lg px-3 py-2 text-sm text-text-muted transition-colors hover:bg-surface-2 hover:text-text"
      >
        Account
      </Link>
      <ThemeToggle />
      <SignOutButton />
    </div>
  );

  if (!session.staff) {
    return (
      <div className="flex min-h-dvh flex-col">
        <header className="border-b border-border bg-surface">
          <div className="container-page flex h-16 items-center gap-4">
            <Link href="/" aria-label="Your projects">
              <BrandMark height={40} />
            </Link>
            {identity}
          </div>
        </header>

        <main className="container-page flex-1 py-8">{children}</main>

        <footer className="border-t border-border py-6">
          <p className="container-page text-xs text-text-subtle">
            Apka Saathi Private Limited
          </p>
        </footer>
      </div>
    );
  }

  return (
    <div className="flex min-h-dvh">
      <aside className="hidden w-60 shrink-0 border-r border-border bg-surface lg:block">
        <div className="flex h-16 items-center border-b border-border px-5">
          <Link href="/" aria-label="Projects">
            <BrandMark height={36} />
          </Link>
        </div>
        <Sidebar groups={groups} />
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-16 shrink-0 items-center gap-3 border-b border-border bg-surface px-4 sm:px-6">
          <div className="lg:hidden">
            <MobileNav groups={groups} />
          </div>

          <Link href="/" className="lg:hidden" aria-label="Projects">
            <BrandMark height={32} />
          </Link>

          {identity}
        </header>

        <main className="flex-1 px-4 py-8 sm:px-6 lg:px-10">{children}</main>
      </div>
    </div>
  );
}
