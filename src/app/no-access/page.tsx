import type { Metadata } from "next";
import { SignOutButton } from "@/components/auth/sign-out-button";

export const metadata: Metadata = { title: "No access" };

/**
 * Signed in, and known to nobody here.
 *
 * A real state rather than an error: an auth account with no staff row and no
 * client link. That is what an invitation that was created and never finished
 * looks like, and what an account made inactive looks like after somebody
 * leaves.
 *
 * Deliberately does not redirect to the sign-in screen. Bouncing somebody back
 * to a form they have already used is the most confusing possible answer to
 * "you are signed in as the wrong person".
 */
export default function NoAccessPage() {
  return (
    <main className="container-page flex min-h-dvh flex-col items-center justify-center py-16">
      <div className="w-full max-w-md rounded-2xl border border-border bg-surface p-8 shadow-[var(--shadow-2)]">
        <h1 className="text-xl font-semibold">This account cannot open anything yet</h1>

        <p className="measure mt-3 text-sm leading-relaxed text-text-muted">
          You are signed in, but this account is not linked to a project team or
          to a client company — or it has been made inactive.
        </p>

        <p className="measure mt-3 text-sm leading-relaxed text-text-muted">
          If you were expecting to see a project, reply to the email that sent you
          here and somebody will check it. If you have more than one account, sign
          out and try the other.
        </p>

        <div className="mt-6">
          <SignOutButton />
        </div>
      </div>
    </main>
  );
}
