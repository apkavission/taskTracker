import "server-only";

import { createClient } from "@/lib/supabase/server";
import type { PageRequest } from "@/lib/pagination";
import type { DocumentSignatureRow, DocumentTypeRow } from "@/types/database";

/**
 * Documents, read as whoever is asking.
 *
 * ---------------------------------------------------------------------------
 * **Nothing here filters by person.** The policy does it, and it is deliberately
 * stricter than its neighbours: `payments` is readable by any member of staff,
 * which is right for money coming in from clients and would be very wrong here —
 * it would let every developer read every colleague's salary slip.
 *
 * So a document is visible to the person or company it belongs to, and to an
 * admin. That rule is in the database, written once, and this file would return
 * the same rows whether or not it tried to be careful.
 *
 * **The kind is never compared to a literal.** `document_types` is master data:
 * the label, whether it needs a month, whether it needs an amount, all come from
 * that row. A page that said `kind === "salary_slip"` would be the second list,
 * and the second list is always the stale one.
 */

export interface DocumentSummary {
  id: string;
  kindKey: string;
  /** The kind's own label, or the key if that kind has since been removed. */
  kindLabel: string;
  title: string;
  amount: string | null;
  periodStart: string | null;
  periodEnd: string | null;
  issuedOn: string;
  note: string | null;
  /** Whether there is a file to open. */
  hasFile: boolean;
  filename: string | null;
  needsSignature: boolean;
  signatures: Pick<DocumentSignatureRow, "party" | "signed_name" | "signed_at">[];
  /** Set when the document evidences a payment — a salary slip's proof. */
  paidOn: string | null;
  paidBy: string | null;
  paymentReference: string | null;
  projectName: string | null;
}

/**
 * A page of documents.
 *
 * A salary slip a month per person means this grows for as long as somebody
 * works here, so it pages — and the count comes back with the rows from one
 * request, so the total can never describe a different set.
 */
export async function getDocuments(
  request?: PageRequest,
): Promise<{ rows: DocumentSummary[]; total: number | null }> {
  const supabase = await createClient();

  let builder = supabase
    .from("documents")
    .select(
      `id, kind_key, title, amount, period_start, period_end, issued_on, note,
       storage_key, filename, needs_signature, paid_on, paid_method,
       type:document_types(label),
       project:client_projects(name),
       payment:payments(paid_on, method, reference),
       signatures:document_signatures(party, signed_name, signed_at)`,
      { count: "exact" },
    )
    .order("issued_on", { ascending: false });

  if (request) builder = builder.range(request.from, request.to);

  const { data, error, count } = await builder;

  if (error) {
    console.error("[documents] read failed:", error.message);
    return { rows: [], total: null };
  }

  const rows = (data ?? []).map((row) => {
    const document = row as unknown as {
      id: string;
      kind_key: string;
      title: string;
      amount: string | null;
      period_start: string | null;
      period_end: string | null;
      issued_on: string;
      note: string | null;
      storage_key: string | null;
      filename: string | null;
      needs_signature: boolean;
      paid_on: string | null;
      paid_method: string | null;
      type: { label: string } | { label: string }[] | null;
      project: { name: string } | { name: string }[] | null;
      payment:
        | { paid_on: string; method: string | null; reference: string | null }
        | { paid_on: string; method: string | null; reference: string | null }[]
        | null;
      signatures: DocumentSummary["signatures"];
    };

    const payment = one(document.payment);

    return {
      id: document.id,
      kindKey: document.kind_key,
      /* Falls back to the key rather than to a word invented here. If a kind
         has been deactivated and its row removed, "salary_slip" is ugly and
         true; "Document" would be neither. */
      kindLabel: one(document.type)?.label ?? document.kind_key,
      title: document.title,
      amount: document.amount,
      periodStart: document.period_start,
      periodEnd: document.period_end,
      issuedOn: document.issued_on,
      note: document.note,
      hasFile: document.storage_key !== null,
      filename: document.filename,
      needsSignature: document.needs_signature,
      signatures: document.signatures ?? [],
      /*
         Two ways a document evidences a payment, and only ever one of them.

         `payment_id` is money that came IN — a row somebody entered against a
         project, which an invoice points at. `paid_on` is money that went OUT,
         which is not a row anywhere else: `payments` hangs off `project_id`
         and a salary has no project. The database refuses both at once, so
         reading them together here cannot show two different answers.
      */
      paidOn: document.paid_on ?? payment?.paid_on ?? null,
      paidBy: document.paid_method ?? payment?.method ?? null,
      paymentReference: payment?.reference ?? null,
      projectName: one(document.project)?.name ?? null,
    };
  });

  return { rows, total: count ?? null };
}

/** The kinds that exist, for grouping and for a create form. */
export async function getDocumentTypes(): Promise<DocumentTypeRow[]> {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("document_types")
    .select("*")
    .eq("is_active", true)
    .order("sort_order");

  if (error) {
    console.error("[documents] types failed:", error.message);
    return [];
  }

  return (data ?? []) as DocumentTypeRow[];
}

/* -------------------------------------------------------------------------- */

function one<T>(value: T | T[] | null): T | null {
  if (Array.isArray(value)) return value[0] ?? null;
  return value;
}
