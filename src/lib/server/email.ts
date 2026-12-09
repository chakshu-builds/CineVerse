import crypto from "node:crypto";
import nodemailer from "nodemailer";
import QRCode from "qrcode";
import { prisma } from "./prisma";

// Distributed per-recipient email rate limit via PostgreSQL AuditLog (max 5 emails / 15 min)
const EMAIL_RATE_WINDOW_MS = 15 * 60_000;
const EMAIL_RATE_MAX = 5;

async function checkEmailRecipientRateLimit(email: string): Promise<boolean> {
  const emailHash = crypto
    .createHash("sha256")
    .update(email.trim().toLowerCase())
    .digest("hex")
    .slice(0, 16);
  const eventType = `CONFIRMATION_EMAIL_RATE:${emailHash}`;
  const windowStart = new Date(Date.now() - EMAIL_RATE_WINDOW_MS);
  try {
    const count = await prisma.auditLog.count({
      where: { eventType, createdAt: { gte: windowStart } },
    });
    if (count >= EMAIL_RATE_MAX) return false;
    await prisma.auditLog.create({ data: { eventType } });
    return true;
  } catch {
    return true;
  }
}

export interface ConfirmationEmailPayload {
  bookingId: string;
  bookingRef: string;
  customerName: string;
  customerEmail: string;
  movieTitle: string;
  auditoriumName: string;
  screeningDate: string;
  showtime: string;
  language: string;
  guestCount: number;
  totalPaise: number;
  items: Array<{ seatCode: string; category: string }>;
  verificationUrl: string;
}

export interface EmailDispatchResult {
  status:
    | "SENT"
    | "SKIPPED_UNCONFIGURED"
    | "SKIPPED_DUPLICATE"
    | "RATE_LIMITED"
    | "UNKNOWN"
    | "FAILED";
  messageId?: string;
  error?: string;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export async function generateTicketPdfBuffer(
  payload: ConfirmationEmailPayload
): Promise<Buffer> {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a5", compress: true });

  doc.setFillColor(13, 9, 11);
  doc.rect(0, 0, 148, 210, "F");

  doc.setDrawColor(114, 19, 47);
  doc.setLineWidth(0.8);
  doc.rect(8, 8, 132, 194);

  doc.setTextColor(201, 185, 190);
  doc.setFontSize(9);
  doc.text("CINEVERSE · DEMO CINEMA PASS", 16, 20);

  doc.setTextColor(247, 243, 238);
  doc.setFontSize(20);
  doc.text(payload.movieTitle, 16, 33);

  doc.setTextColor(200, 120, 144);
  doc.setFontSize(10);
  doc.text(`Booking Reference: ${payload.bookingRef}`, 16, 43);

  doc.setTextColor(247, 243, 238);
  doc.setFontSize(10);
  doc.text(`Guest: ${payload.customerName}`, 16, 52);
  doc.text(
    `Date & Time: ${payload.screeningDate} · ${payload.showtime}`,
    16,
    59
  );
  doc.text(`Language: ${payload.language}`, 16, 66);
  doc.text(`Auditorium: ${payload.auditoriumName}`, 16, 73);
  doc.text(
    `Seats: ${payload.items.map((i) => `${i.seatCode} (${i.category})`).join(", ")}`,
    16,
    81,
    { maxWidth: 116 }
  );
  doc.text(
    `Demo Total: INR ${Math.round(payload.totalPaise / 100)} (No payment processed)`,
    16,
    97
  );

  const qrDataUrl = await QRCode.toDataURL(payload.verificationUrl, {
    width: 240,
    margin: 1,
    color: { dark: "#0D090B", light: "#F7F3EE" },
  });
  doc.addImage(qrDataUrl, "PNG", 49, 112, 50, 50);

  doc.setTextColor(201, 185, 190);
  doc.setFontSize(8);
  doc.text(
    "Demo reservation only — not valid for commercial cinema admission.",
    16,
    182
  );

  const arrayBuf = doc.output("arraybuffer");
  return Buffer.from(arrayBuf);
}

function buildConfirmationHtml(payload: ConfirmationEmailPayload): string {
  const seatList = payload.items
    .map((i) => `${escapeHtml(i.seatCode)} (${escapeHtml(i.category)})`)
    .join(", ");
  const totalInr = Math.round(payload.totalPaise / 100);

  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8" /><title>CineVerse Demo Reservation</title></head>
<body style="margin:0;padding:24px;background-color:#F7F3EE;color:#0D090B;font-family:'Plus Jakarta Sans',Arial,sans-serif;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;margin:0 auto;background-color:#FFFFFF;border:1px solid #72132F;border-radius:10px;overflow:hidden;">
    <tr>
      <td style="padding:24px 28px;background-color:#72132F;color:#F7F3EE;">
        <p style="margin:0;font-size:11px;letter-spacing:2px;text-transform:uppercase;color:#F7F3EE;opacity:0.85;">CINEVERSE · DEMO RESERVATION</p>
        <h1 style="margin:8px 0 0;font-size:26px;font-weight:600;color:#F7F3EE;font-family:Georgia,serif;">${escapeHtml(payload.movieTitle)}</h1>
      </td>
    </tr>
    <tr>
      <td style="padding:24px 28px;font-size:13px;line-height:1.6;color:#2E1C22;">
        <p style="margin:0 0 12px;color:#0D090B;">Hello <strong>${escapeHtml(payload.customerName)}</strong>,</p>
        <p style="margin:0 0 18px;">Your interactive <strong>demo reservation</strong> is confirmed. Your PDF cinema ticket with its verifiable QR code is attached to this email.</p>
        <table role="presentation" width="100%" cellspacing="0" cellpadding="8" style="background-color:#F7F3EE;border:1px solid #E5D6DB;border-radius:8px;font-size:12px;">
          <tr><td style="color:#5B3E47;">Booking Reference</td><td align="right" style="color:#72132F;font-family:monospace;font-weight:700;">${escapeHtml(payload.bookingRef)}</td></tr>
          <tr><td style="color:#5B3E47;">Cinema</td><td align="right" style="color:#0D090B;">${escapeHtml(payload.auditoriumName)}</td></tr>
          <tr><td style="color:#5B3E47;">Date &amp; Showtime</td><td align="right" style="color:#0D090B;">${escapeHtml(payload.screeningDate)} · ${escapeHtml(payload.showtime)}</td></tr>
          <tr><td style="color:#5B3E47;">Language</td><td align="right" style="color:#0D090B;">${escapeHtml(payload.language)}</td></tr>
          <tr><td style="color:#5B3E47;">Selected Seats</td><td align="right" style="color:#0D090B;font-family:monospace;">${seatList}</td></tr>
          <tr><td style="color:#5B3E47;">Demo Total</td><td align="right" style="color:#72132F;font-weight:700;">₹${totalInr} (No payment processed)</td></tr>
        </table>
        <p style="margin:18px 0 0;font-size:11px;color:#5B3E47;">This is a demo reservation only. No real payment was charged and this pass is not valid for commercial theatre admission.</p>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

/**
 * Sends a single transactional confirmation email with the PDF pass attached via Gmail SMTP (Nodemailer).
 * Never throws on email failure, enforces per-recipient rate limiting, and prevents duplicate sends.
 */
export async function sendBookingConfirmationEmail(
  payload: ConfirmationEmailPayload
): Promise<EmailDispatchResult> {
  // Duplicate email guard across retries / repeated requests
  const alreadySent = await prisma.auditLog.findFirst({
    where: {
      bookingId: payload.bookingId,
      eventType: "CONFIRMATION_EMAIL_SENT",
    },
    select: { id: true },
  });
  if (alreadySent) {
    return { status: "SKIPPED_DUPLICATE" };
  }

  if (!(await checkEmailRecipientRateLimit(payload.customerEmail))) {
    await prisma.auditLog
      .create({
        data: {
          eventType: "CONFIRMATION_EMAIL_RATE_LIMITED",
          bookingId: payload.bookingId,
          metadataJson: { reason: "Recipient email rate limit exceeded" },
        },
      })
      .catch(() => {});
    return {
      status: "RATE_LIMITED",
      error: "Email rate limit exceeded for this address.",
    };
  }

  const gmailUser = process.env.GMAIL_SMTP_USER?.trim();
  const gmailPass = process.env.GMAIL_SMTP_APP_PASSWORD?.trim();
  const smtpHost = process.env.SMTP_HOST?.trim() || "smtp.gmail.com";
  const smtpPort = Number(process.env.SMTP_PORT || "465");

  if (!gmailUser || !gmailPass) {
    await prisma.auditLog
      .create({
        data: {
          eventType: "CONFIRMATION_EMAIL_SKIPPED",
          bookingId: payload.bookingId,
          metadataJson: {
            reason: "GMAIL_SMTP_USER or GMAIL_SMTP_APP_PASSWORD missing",
          },
        },
      })
      .catch(() => {});
    return {
      status: "SKIPPED_UNCONFIGURED",
      error: "Gmail SMTP credentials not configured.",
    };
  }

  try {
    const pdfBuffer = await generateTicketPdfBuffer(payload);
    const transporter = sharedTransport ??= nodemailer.createTransport({
      host: smtpHost,
      port: smtpPort,
      secure: smtpPort === 465,
      pool: true,
      maxConnections: 2,
      maxMessages: 50,
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 30_000,
      auth: {
        user: gmailUser,
        pass: gmailPass,
      },
    });

    const info = await transporter.sendMail({
      from: `CineVerse <${gmailUser}>`,
      to: payload.customerEmail,
      subject: `CineVerse Demo Pass · ${payload.movieTitle} (${payload.bookingRef})`,
      html: buildConfirmationHtml(payload),
      attachments: [
        {
          filename: `CineVerse-${payload.bookingRef}.pdf`,
          content: pdfBuffer,
          contentType: "application/pdf",
        },
      ],
    });

    await prisma.auditLog
      .create({
        data: {
          eventType: "CONFIRMATION_EMAIL_SENT",
          bookingId: payload.bookingId,
          metadataJson: { messageId: info.messageId ?? null },
        },
      })
      .catch(() => {});

    return { status: "SENT", messageId: info.messageId };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Unknown SMTP error";
    await prisma.auditLog
      .create({
        data: {
          eventType: "CONFIRMATION_EMAIL_FAILED",
          bookingId: payload.bookingId,
          metadataJson: { error: msg },
        },
      })
      .catch(() => {});
    // A disconnect after DATA can mean Gmail accepted the message but its reply
    // was lost. Do not automatically resend that ambiguous delivery.
    const smtpError = err as { command?: string; responseCode?: number };
    const uncertain = smtpError.command === "DATA" && !smtpError.responseCode;
    return { status: uncertain ? "UNKNOWN" : "FAILED", error: msg };
  }
}

let sharedTransport: ReturnType<typeof nodemailer.createTransport> | undefined;
