import type { Metadata } from "next";
import { PasswordForm } from "@/components/account/password-form";
import { RoleNote } from "@/components/role-note";
import { requireSession } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Your account" };

/**
 * Your own account, and nothing else.
 *
 * The one screen every kind of person reaches, and the one the approval email
 * promised: the password people are sent is temporary, and this is where it
 * stops being.
 */
export default async function AccountPage() {
  const session = await requireSession();

  return (
    <div className="mx-auto w-full max-w-lg">
      <h1 className="text-2xl font-semibold">Your account</h1>

      <RoleNote role={session.kind} className="mt-4">
        This is your own account. Nothing here changes anybody else&rsquo;s.
      </RoleNote>

      <dl className="mt-8 space-y-3 rounded-2xl border border-border bg-surface p-6 text-sm">
        <div className="flex items-baseline justify-between gap-4">
          <dt className="text-text-muted">Name</dt>
          <dd className="font-medium">{session.name}</dd>
        </div>
        <div className="flex items-baseline justify-between gap-4">
          <dt className="text-text-muted">Email</dt>
          <dd className="font-medium">{session.email}</dd>
        </div>
      </dl>

      <section className="mt-8 rounded-2xl border border-border bg-surface p-6">
        <h2 className="text-base font-semibold">Change your password</h2>
        <p className="measure mt-2 text-sm leading-relaxed text-text-muted">
          If you were sent one by email, it was temporary and this is where to
          replace it. Twelve characters or more — length does more than symbols.
        </p>

        <PasswordForm />
      </section>
    </div>
  );
}
