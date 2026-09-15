import type { Metadata } from "next";
import { Pagination } from "@/components/ui/pagination";
import { requestedPage, resolve } from "@/lib/pagination";
import { Download, FileText } from "lucide-react";
import { SignForm } from "@/components/documents/sign-form";
import { requireMenuOrClient } from "@/lib/auth/session";
import { getDocuments, getDocumentTypes, type DocumentSummary } from "@/lib/queries/documents";

export const metadata: Metadata = { title: "Documents" };

/**
 * Your papers.
 *
 * ---------------------------------------------------------------------------
 * **One screen for two audiences, because it is one question.** A member of
 * staff sees their offer letter and their salary slips; a client sees their
 * invoices and anything waiting to be signed. Neither is filtered here — the
 * policy returns what is theirs, and building two screens would be two places
 * for the rule to be got wrong.
 *
 * It is deliberately stricter than the money screens elsewhere: `payments` is
 * readable by any member of staff, which would let every developer read every
 * colleague's salary. Here a document is the owner's and an admin's, nobody
 * else's.
 *
 * **Grouped by kind, and the kinds come from the database.** Nothing on this
 * page compares a kind to a literal — the heading is that kind's own label, the
 * order is its own `sort_order`. Adding an experience letter next month is an
 * admin writing a row.
 */
type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function DocumentsPage({ searchParams }: Props) {
  /* A client is always in — this screen is largely for them. Staff still need
     the grant, so an admin can take Documents off somebody. */
  const session = await requireMenuOrClient("documents");

  /* A salary slip a month per person: this grows for as long as somebody
     works here, so it pages. */
  const query = await searchParams;
  const request = requestedPage(query);

  const [filed, types] = await Promise.all([
    getDocuments(request),
    getDocumentTypes(),
  ]);

  const documents = filed.rows;
  const paged = resolve(documents, filed.total, request);

  /*
    Grouped by the master list's order, not by whatever came back first.

    Anything whose kind has since been deactivated still has to appear — it is
    somebody's salary slip and it does not stop being theirs because the list
    changed. Those fall to the end under their own key.
  */
  const order = new Map(types.map((type, index) => [type.key, index]));
  const groups = new Map<string, { label: string; items: DocumentSummary[] }>();

  for (const document of documents) {
    const group = groups.get(document.kindKey) ?? {
      label: document.kindLabel,
      items: [],
    };
    group.items.push(document);
    groups.set(document.kindKey, group);
  }

  const sorted = [...groups.entries()].sort(
    ([a], [b]) => (order.get(a) ?? 999) - (order.get(b) ?? 999),
  );

  const isClient = session.kind === "client";
  const capacity = isClient ? "the client" : "Rahvian";
  const party = isClient ? "client" : "company";

  return (
    <div className="mx-auto w-full max-w-3xl">
      <header>
        <h1 className="head-rule text-2xl font-semibold">Documents</h1>
        <p className="mt-7 text-sm text-text-muted">
          {isClient
            ? "Invoices and agreements for your company."
            : "Your offer letter, your salary slips, and anything you have been sent."}
        </p>
      </header>

      {documents.length === 0 ? (
        <p className="mt-8 rounded-xl border border-dashed border-border bg-surface-2/40 p-6 text-sm text-text-muted">
          Nothing here yet. Documents appear as they are issued — you do not need
          to ask for them.
        </p>
      ) : (
        <div className="mt-8 space-y-8">
          {sorted.map(([key, group]) => (
            <section key={key}>
              <h2 className="text-sm font-medium text-text-subtle">{group.label}</h2>

              <ul className="mt-2 space-y-3">
                {group.items.map((document) => (
                  <li
                    key={document.id}
                    className="rounded-xl border border-border bg-surface p-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-medium text-text">{document.title}</p>

                        <p className="mt-0.5 text-xs text-text-subtle">
                          {[
                            period(document),
                            document.projectName,
                            `Issued ${date(document.issuedOn)}`,
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </p>

                        {document.note && (
                          <p className="mt-1.5 text-sm text-text-muted">{document.note}</p>
                        )}
                      </div>

                      <div className="flex shrink-0 items-center gap-3">
                        {document.amount !== null && (
                          <span className="text-sm font-medium tabular-nums text-text">
                            ₹{Number(document.amount).toLocaleString("en-IN")}
                          </span>
                        )}

                        {document.hasFile ? (
                          <a
                            href={`/api/document-files/${document.id}`}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-sm text-text transition-colors hover:bg-surface-2"
                          >
                            <Download className="size-4" aria-hidden />
                            Open
                          </a>
                        ) : (
                          <span
                            className="inline-flex items-center gap-1.5 text-xs text-text-subtle"
                            title="No file was attached to this one."
                          >
                            <FileText className="size-4" aria-hidden />
                            No file
                          </span>
                        )}
                      </div>
                    </div>

                    {/*
                      The proof, on a document that evidences a payment.

                      The owner asked that a salary slip carry proof of payment.
                      It points at the payment row rather than copying the
                      amount and reference, so there is only ever one of each —
                      two numbers that can disagree, and the one people trust
                      is always the wrong one.
                    */}
                    {document.paidOn && (
                      <p className="mt-2 rounded-lg bg-surface-2/60 px-3 py-2 text-xs text-text-muted">
                        Paid {date(document.paidOn)}
                        {document.paidBy ? ` by ${document.paidBy}` : ""}
                        {document.paymentReference
                          ? ` · reference ${document.paymentReference}`
                          : ""}
                      </p>
                    )}

                    {document.needsSignature && (
                      <Signatures
                        document={document}
                        party={party}
                        capacity={capacity}
                        name={session.name}
                      />
                    )}
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}

      <Pagination paged={paged} pathname="/documents" query={query} className="mt-8" />
    </div>
  );
}

/* -------------------------------------------------------------------------- */

/**
 * Who has signed, and the form if this person has not.
 *
 * Both sides are shown even when only one has signed, because "waiting on them"
 * and "waiting on you" are the two things anybody opens this to find out, and a
 * list of only what is done answers neither.
 */
function Signatures({
  document,
  party,
  capacity,
  name,
}: {
  document: DocumentSummary;
  party: string;
  capacity: string;
  name: string;
}) {
  const mine = document.signatures.find((signature) => signature.party === party);

  return (
    <div className="mt-3 rounded-lg border border-border/70 bg-surface-2/40 p-3">
      <p className="text-xs font-medium text-text-subtle">Signatures</p>

      <ul className="mt-1.5 space-y-1 text-sm">
        {(["company", "client"] as const).map((side) => {
          const signature = document.signatures.find((s) => s.party === side);
          const label = side === "company" ? "Rahvian" : "The client";

          return (
            <li key={side} className="flex flex-wrap gap-x-2 text-text-muted">
              <span className="text-text">{label}:</span>
              {signature ? (
                <span>
                  {signature.signed_name} · {date(signature.signed_at)}
                </span>
              ) : (
                <span className="text-text-subtle">not signed yet</span>
              )}
            </li>
          );
        })}
      </ul>

      {!mine && <SignForm documentId={document.id} name={name} as={capacity} />}
    </div>
  );
}

/** The period a document covers, when it covers one. */
function period(document: DocumentSummary): string | null {
  if (!document.periodStart || !document.periodEnd) return null;

  const from = new Date(document.periodStart);
  const to = new Date(document.periodEnd);

  /* A single month is said as a month. "1 Mar – 31 Mar 2026" is three times the
     words for the same fact, and a salary slip is nearly always one month. */
  if (from.getMonth() === to.getMonth() && from.getFullYear() === to.getFullYear()) {
    return from.toLocaleDateString(undefined, { month: "long", year: "numeric" });
  }

  return `${date(document.periodStart)} – ${date(document.periodEnd)}`;
}

function date(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}
