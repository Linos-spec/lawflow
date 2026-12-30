import nodemailer, { type Transporter } from "nodemailer";

/**
 * Outbound email via SMTP. Configured entirely by env vars so the app runs
 * without it:
 *   SMTP_HOST, SMTP_PORT (default 587), SMTP_USER, SMTP_PASS
 *   SMTP_SECURE ("true" for port 465 implicit TLS)
 *   EMAIL_FROM  (e.g. "Linoscore Legal <no-reply@yourfirm.com>")
 *
 * When SMTP isn't configured, sendEmail()
 * returns { delivered: false } — callers must not change behavior based on that
 * (e.g. password reset stays non-enumerating).
 */

export function mailerConfigured(): boolean {
  return !!(
    process.env.SMTP_HOST &&
    process.env.SMTP_USER &&
    process.env.SMTP_PASS
  );
}

function fromAddress(): string {
  return (
    process.env.EMAIL_FROM || process.env.SMTP_USER || "no-reply@linoscore.com"
  );
}

let _transport: Transporter | null = null;
function transport(): Transporter {
  if (!_transport) {
    _transport = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 587),
      secure: process.env.SMTP_SECURE === "true", // true for 465, false for 587/STARTTLS
      requireTLS: process.env.SMTP_HOST !== "127.0.0.1",
      connectionTimeout: 12000,
      greetingTimeout: 12000,
      socketTimeout: 25000,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    });
  }
  return _transport;
}

export async function sendEmail(msg: {
  to: string;
  replyTo?: string;
  subject: string;
  html: string;
  text: string;
  attachments?: {
    filename: string;
    content: Buffer;
    contentType: string;
    cid?: string;
  }[];
}): Promise<{ delivered: boolean }> {
  if (!mailerConfigured()) {
    console.warn("SMTP is not configured. Email delivery skipped.");
    return { delivered: false };
  }
  try {
    const info = await transport().sendMail({
      replyTo: msg.replyTo,
      from: fromAddress(),
      to: msg.to,
      subject: msg.subject,
      text: msg.text,
      html: msg.html,
      attachments: msg.attachments,
    });
    return { delivered: info.accepted.length > 0 };
  } catch {
    console.error("SMTP submission failed");
    return { delivered: false };
  }
}
