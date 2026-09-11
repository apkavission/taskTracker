import "server-only";

import nodemailer, { type Transporter } from "nodemailer";
import { logoAttachment, renderEmail, type EmailBrand } from "@/lib/email/layout";

/**
 * Who these emails are from, in the footer.
 *
 * Stated once here rather than in each message. The company website reads the
 * same fields out of its settings table; this application has none, so this
 * constant is the one place an address changes.
 */
const BRAND: EmailBrand = {
  companyName: "Rahvian",
  legalName: "Rahvian Technologies Private Limited",
  email: "hello@rahvian.com",
  siteUrl: "https://rahvian.com",
};

/**
 * Outbound mail from the tracker.
 *
 * **Its own copy, not the panel's.** No project in this estate imports another's
 * code: a change made there for their reasons must never alter what this one
 * sends. The SMTP credentials are the same mailbox because the company has one
 * mailbox, not because the two applications share anything.
 *
 * Two rules, and both matter more here than in a marketing form:
 *
 * **Sending never throws.** Every message here is sent *after* something has
 * already happened — a handover offered, leave decided. A refused SMTP
 * connection must not roll back a decision that was correctly recorded, or
 * report a failure for work that succeeded. Failures come back as a value and
 * the caller says so in its own words.
 *
 * **Unconfigured is a valid state.** With `SMTP_HOST` blank the message is
 * logged instead of sent, so the whole application can be walked through on a
 * machine with no credentials.
 *
 * ---------------------------------------------------------------------------
 * **What this application does and does not email.**
 *
 * Two moments, both of which leave somebody unable to act until they know:
 * being offered a colleague's work, and having leave answered. That is all.
 *
 * Everything else is on the *Waiting on you* screen, which is a live count of
 * what is genuinely still open. Emailing all of it would produce the thing
 * everybody already has too much of — a mailbox of notifications that get
 * filtered into a folder, after which the important two are missed as well.
 */

/**
 * One part travelling inside the message.
 *
 * Named rather than written inline because `layout.ts` refers to it: the logo
 * is attached with a `cid` and referenced from the header, so the two files
 * have to agree on the shape. It was inline until 2026-09-03, when the shared
 * layout arrived expecting a name for it.
 */
export interface MailAttachment {
  filename: string;
  content: Buffer;
  /** The id the HTML references as `cid:…`, for an image that must render
      without "show images". */
  cid?: string;
}

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
  html?: string;
  attachments?: MailAttachment[];
}

export type MailResult =
  | { sent: true }
  | { sent: false; reason: "not-configured" | "no-address" | "failed"; error?: string };

let transporter: Transporter | null = null;

function getTransporter(): Transporter | null {
  const host = process.env.SMTP_HOST?.trim();
  if (!host) return null;

  if (!transporter) {
    transporter = nodemailer.createTransport({
      host,
      port: Number(process.env.SMTP_PORT ?? 465),
      secure: (process.env.SMTP_SECURE ?? "true") === "true",
      auth: {
        user: process.env.SMTP_USER ?? "",
        pass: process.env.SMTP_PASS ?? "",
      },
    });
  }

  return transporter;
}

export async function sendMail(message: MailMessage): Promise<MailResult> {
  if (!message.to) return { sent: false, reason: "no-address" };

  const mailer = getTransporter();

  if (!mailer) {
    console.info(
      `[mail] SMTP is not configured, so nothing was sent.\n  to: ${message.to}\n  subject: ${message.subject}\n${message.text}`,
    );
    return { sent: false, reason: "not-configured" };
  }

  try {
    await mailer.sendMail({
      from: process.env.EMAIL_FROM ?? process.env.SMTP_USER,
      to: message.to,
      subject: message.subject,
      text: message.text,
      html: message.html,
      attachments: message.attachments,
    });
    return { sent: true };
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    console.error(`[mail] send failed for "${message.subject}": ${detail}`);
    return { sent: false, reason: "failed", error: detail };
  }
}

const TRACKER_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3200";

/**
 * Somebody has offered you their work.
 *
 * The one message this application most needed to send. A handover sits until
 * the other person answers, and until then the task belongs to somebody who is
 * expecting to be rid of it — so an offer nobody sees is two people each
 * assuming the other has it.
 *
 * The reason is in the email, in full. "Rahul wants to hand you a task" tells
 * you to go and look; the reason tells you whether you can say yes.
 */
export async function buildHandoverEmail(input: {
  to: string;
  toName: string;
  fromName: string;
  taskTitle: string;
  taskId: string;
  reason: string;
}): Promise<MailMessage> {
  const link = `${TRACKER_URL}/task/${input.taskId}`;
  const opening = `${input.fromName} would like to hand "${input.taskTitle}" to you.`;

  const text = [
    `Hello ${input.toName},`,
    "",
    opening,
    "",
    "What they said:",
    input.reason,
    "",
    `It stays with ${input.fromName} until you answer, and you answer once — accept it, or refuse with a reason.`,
    "",
    link,
    "",
    "Rahvian Technologies Private Limited",
  ].join("\n");

  return {
    to: input.to,
    subject: `${input.fromName} wants to hand you a task`,
    text,
    html: renderEmail({
      preheader: opening,
      heading: "Work offered to you",
      intro: `Hello ${input.toName}. ${opening}`,
      button: { label: "Open the task", href: link },

      /*
        The reason set apart from our words, not run in with them.

        It is the half of this message that decides the answer — "Rahul wants to
        hand you a task" tells you to go and look; the reason tells you whether
        you can say yes. The shared frame draws a block with a rule down the
        side, so it reads as somebody's words rather than as ours.
      */
      blocks: [{ label: `What ${input.fromName} said`, body: input.reason }],

      note: `It stays with ${input.fromName} until you answer, and you answer once — accept it, or refuse with a reason.`,
      brand: BRAND,
    }),
    attachments: [await logoAttachment()],
  };
}

/**
 * Your leave has been answered.
 *
 * Sent for a refusal as well as an approval, and the refusal carries the reason
 * — which the database refuses to record without. Somebody planning a week
 * around an answer they have not seen is the whole reason this exists.
 */
export async function buildLeaveDecisionEmail(input: {
  to: string;
  name: string;
  approved: boolean;
  from: string;
  to_date: string;
  note: string | null;
  decidedBy: string;
}): Promise<MailMessage> {
  const dates = input.from === input.to_date ? input.from : `${input.from} to ${input.to_date}`;

  const opening = input.approved
    ? `Your leave for ${dates} has been approved.`
    : `Your leave for ${dates} has not been approved.`;

  const link = `${TRACKER_URL}/leave`;

  const text = [
    `Hello ${input.name},`,
    "",
    opening,
    ...(input.note ? ["", `${input.decidedBy} said:`, input.note] : []),
    "",
    link,
    "",
    "Rahvian Technologies Private Limited",
  ].join("\n");

  return {
    to: input.to,
    subject: input.approved ? "Your leave is approved" : "About your leave request",
    text,
    html: renderEmail({
      preheader: opening,
      heading: input.approved ? "Leave approved" : "Leave not approved",
      intro: `Hello ${input.name}. ${opening}`,

      /* The dates, back in writing. Somebody planning a week around this answer
         should not have to go and check which request it was about. */
      rows: [
        ["Dates", dates],
        ["Answered by", input.decidedBy],
      ],

      /*
        A refusal always carries a reason — the table refuses to record one
        without — so the block is there whenever it matters. An approval often
        has nothing to add, and an empty quoted box reads as a message somebody
        forgot to finish.
      */
      blocks: input.note ? [{ label: `${input.decidedBy} said`, body: input.note }] : [],

      button: { label: "See your leave", href: link },
      brand: BRAND,
    }),
    attachments: [await logoAttachment()],
  };
}
