import "server-only";

import nodemailer, { type Transporter } from "nodemailer";
import { actionButton, escapeHtml, logoAttachment, renderEmail } from "@/lib/email/layout";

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

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
  html?: string;
  attachments?: { filename: string; content: Buffer; cid?: string }[];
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
    "Apka Saathi Private Limited",
  ].join("\n");

  const body = `
    <p style="margin:20px 0 0;font:400 15px/1.6 -apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0b1220">${escapeHtml(opening)}</p>

    <p style="margin:16px 0 0;padding:14px 16px;background:#f4f6f8;border-radius:10px;font:400 14px/1.6 -apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#344054">${escapeHtml(input.reason)}</p>

    <p style="margin:16px 0 0;font:400 13px/1.6 -apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#667085">
      It stays with ${escapeHtml(input.fromName)} until you answer, and you answer once — accept it, or refuse with a reason.
    </p>

    ${actionButton(link, "Open the task")}
  `;

  return {
    to: input.to,
    subject: `${input.fromName} wants to hand you a task`,
    text,
    html: renderEmail({
      preheader: opening,
      heading: "Work offered to you",
      intro: `Hello ${input.toName},`,
      body,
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
    "Apka Saathi Private Limited",
  ].join("\n");

  const body = `
    <p style="margin:20px 0 0;font:400 15px/1.6 -apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0b1220">${escapeHtml(opening)}</p>

    ${
      input.note
        ? `<p style="margin:16px 0 0;padding:14px 16px;background:#f4f6f8;border-radius:10px;font:400 14px/1.6 -apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#344054">${escapeHtml(input.note)}<br><span style="color:#667085">— ${escapeHtml(input.decidedBy)}</span></p>`
        : ""
    }

    ${actionButton(link, "See your leave")}
  `;

  return {
    to: input.to,
    subject: input.approved ? "Your leave is approved" : "About your leave request",
    text,
    html: renderEmail({
      preheader: opening,
      heading: input.approved ? "Leave approved" : "Leave not approved",
      intro: `Hello ${input.name},`,
      body,
    }),
    attachments: [await logoAttachment()],
  };
}
