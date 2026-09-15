import Link from "next/link";
import { Inbox } from "lucide-react";
import { BrandMark } from "@/components/brand/brand-loader";
import { SignOutButton } from "@/components/auth/sign-out-button";
import { NotificationBell } from "@/components/chat/notification-bell";
import { MobileNav } from "@/components/shell/mobile-nav";
import { Sidebar } from "@/components/shell/sidebar";
import { ConfirmProvider } from "@/components/ui/confirm-dialog";
import { ToastHost } from "@/components/ui/toast";
import { ThemeToggle } from "@/components/admin/theme-toggle";
import { navFor } from "@/lib/auth/menu";
import { menuSubject, requireSession } from "@/lib/auth/session";
import { clearNotifications } from "@/lib/actions/chat";
import { getNotifications } from "@/lib/queries/chat";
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
export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await requireSession();
  const groups = session.staff ? navFor(menuSubject(session)) : [];

  /*
    What is stuck, and what has happened. Two different questions.

    Both are in the header rather than on a screen of their own, because the
    whole point is to reach somebody who was not going to open that screen: a
    handover offered to a developer who never opens that task, a message in a
    thread they were not looking at.

    They are counted separately and they clear differently. `waiting` is a
    live count of rows genuinely still stuck — there is nothing to mark read,
    so it can never claim work is done nor nag about work that is.
    Notifications are a record that something happened, true whether or not
    anything is left to do about it, and they clear by being looked at.

    Read together rather than one after the other: neither depends on the
    other, and awaiting them in turn would make every page in the application
    wait two round trips to draw its header.
  */
  const [waiting, notifications] = await Promise.all([
    getWaiting(session),
    getNotifications(),
  ]);

  const identity = (
    <div className="ml-auto flex items-center gap-2">
      <span className="hidden items-center gap-2 text-sm text-text-muted sm:flex">
        {/* Named for the browser suite, which has to know who it is signed in
            as. It used to match a card by a person's name written into the
            spec — so the test broke the day that person was not the test
            account any more, and failed as though the handover control was
            missing rather than as though the name was. */}
        <span data-testid="signed-in-name">{session.name}</span>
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
        <Inbox className="size-4" aria-hidden />
        <span className="hidden sm:inline">Waiting</span>
        {waiting.total > 0 && (
          <span className="rounded-full bg-accent px-1.5 text-xs tabular-nums text-accent-fg">
            {waiting.total}
          </span>
        )}
      </Link>

      {/* A bell for things that happened; the tray above for things that are
          still waiting on you. Two counts, because one number that meant both
          would mean neither. */}
      <NotificationBell
        notifications={notifications}
        onOpen={clearNotifications}
      />

      {/*
        A client has no sidebar, so these are their only way to their own
        threads and their own papers. Staff reach both from the rail and do not
        need them twice.

        Chat was reachable by nobody on the client's side for a while: the route
        asked for a staff row, which a client has none of. They could be added
        to a thread and notified about every message in it with no way to open
        it — the database letting them in and the route turning them away.
      */}
      {!session.staff && (
        <>
          <Link
            href="/chat"
            className="rounded-lg px-3 py-2 text-sm text-text-muted transition-colors hover:bg-surface-2 hover:text-text"
          >
            Chat
          </Link>
          <Link
            href="/documents"
            className="rounded-lg px-3 py-2 text-sm text-text-muted transition-colors hover:bg-surface-2 hover:text-text"
          >
            Documents
          </Link>
        </>
      )}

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
      <ConfirmProvider>
        <ToastHost>
          <div className="flex h-dvh flex-col overflow-hidden">
            <header className="chrome-bar">
              <div className="container-page flex h-24 items-center gap-4">
                <Link href="/" aria-label="Your projects">
                  <BrandMark height={72} />
                </Link>
                {identity}
              </div>
            </header>

            <main className="chrome-field relative flex-1 overflow-y-auto">
              <div className="page-enter container-page py-8">{children}</div>
            </main>

            <footer className="border-t border-border py-6">
              <p className="container-page text-xs text-text-subtle">
                Rahvian Technologies Private Limited
              </p>
            </footer>
          </div>
        </ToastHost>
      </ConfirmProvider>
    );
  }

  return (
    <ConfirmProvider>
      <ToastHost>
        <div className="flex h-dvh overflow-hidden">
          {/*
        `chrome-rail` is the wash and the lit edge; `scroll-hint` is the
        shadow that appears on whichever end has more menu beyond it. The
        rail carries enough groups that on a 720px laptop the last one sits
        below the fold, and a rail with no scrollbar and no shadow looks
        exactly like a rail with nothing else in it.
      */}
      <aside className="chrome-rail scroll-hint scroll-thin hidden w-60 shrink-0 flex-col overflow-y-auto lg:flex">
            <div className="flex h-24 items-center border-b border-border px-5">
              <Link href="/" aria-label="Projects">
                <BrandMark height={72} />
              </Link>
            </div>
            <Sidebar groups={groups} />
          </aside>

          <div className="flex min-w-0 flex-1 flex-col">
            <header className="chrome-bar flex h-24 shrink-0 items-center gap-3 px-4 sm:px-6">
              <div className="lg:hidden">
                <MobileNav groups={groups} />
              </div>

              <Link href="/" className="lg:hidden" aria-label="Projects">
                <BrandMark height={60} />
              </Link>

              {identity}
            </header>

            {/*
          The only thing on the page that scrolls.

          Padding is on an inner div rather than here, because a screen that
          wants the full height — chat — sets `h-full` on its own root and
          cannot do that inside a padded box.
        */}
            <main className="chrome-field relative flex-1 overflow-y-auto">
              <div className="page-enter h-full px-4 py-8 sm:px-6 lg:px-10">
                {children}
              </div>
            </main>
          </div>
        </div>
      </ToastHost>
    </ConfirmProvider>
  );
}
