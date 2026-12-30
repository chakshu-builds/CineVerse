import fs from "node:fs";
import path from "node:path";
import nodemailer from "nodemailer";
import type { Attachment } from "nodemailer/lib/mailer";
import { jsPDF } from "jspdf";
import QRCode from "qrcode";
import { formatShowDate, formatShowTime } from "@/utils/formatters";

export interface TicketEmailPayload {
  bookingRef: string;
  movieTitle: string;
  auditoriumName: string;
  city: string;
  screeningDate: string;
  showtime: string;
  language: string;
  format: string;
  seatCodes: string[];
  totalPaise: number;
  customerName: string;
  customerEmail: string;
  posterSrc: string;
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatInrAscii(paise: number): string {
  return `Rs. ${Math.round(paise / 100).toLocaleString("en-IN")}`;
}

function formatInrHtml(paise: number): string {
  return `&#8377;${Math.round(paise / 100).toLocaleString("en-IN")}`;
}

function buildQrPayload(data: TicketEmailPayload): string {
  return JSON.stringify({
    bookingId: data.bookingRef,
    movie: data.movieTitle,
    auditorium: data.auditoriumName,
    date: data.screeningDate,
    time: data.showtime,
    seats: data.seatCodes,
  });
}

async function generateTicketPdfBuffer(data: TicketEmailPayload): Promise<Buffer> {
  const doc = new jsPDF({
    orientation: "landscape",
    unit: "mm",
    format: [105, 210],
  });

  doc.setFillColor(12, 10, 12);
  doc.rect(0, 0, 210, 105, "F");

  doc.setDrawColor(198, 163, 107);
  doc.setLineWidth(0.6);
  doc.roundedRect(5, 5, 200, 95, 4, 4, "S");

  doc.setTextColor(198, 163, 107);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.text("CINEVERSE", 13, 16);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(163, 156, 148);
  doc.text("DEMO TICKET - NOT VALID FOR ADMISSION", 50, 16);

  doc.setTextColor(244, 238, 228);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(20);
  doc.text(data.movieTitle, 13, 30, { maxWidth: 132 });

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(163, 156, 148);
  doc.text(`${data.language}  |  ${data.format}`, 13, 38);

  doc.setTextColor(244, 238, 228);
  doc.setFontSize(10.5);
  doc.text(`${data.auditoriumName}, ${data.city}`, 13, 49);
  doc.text(
    `${formatShowDate(data.screeningDate)}  |  ${formatShowTime(data.showtime)}`,
    13,
    56
  );

  doc.setDrawColor(60, 54, 52);
  doc.setLineWidth(0.3);
  doc.line(13, 64, 145, 64);

  doc.setFontSize(8.5);
  doc.setTextColor(163, 156, 148);
  doc.text("GUEST", 13, 72);
  doc.text("SEATS", 62, 72);
  doc.text("TOTAL PAID", 118, 72);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.setTextColor(244, 238, 228);
  doc.text(data.customerName, 13, 79, { maxWidth: 45 });
  doc.text(data.seatCodes.join(", "), 62, 79, { maxWidth: 52 });
  doc.setTextColor(198, 163, 107);
  doc.text(formatInrAscii(data.totalPaise), 118, 79);

  doc.setDrawColor(100, 88, 70);
  doc.setLineDashPattern([1.5, 1.5], 0);
  doc.line(152, 8, 152, 97);
  doc.setLineDashPattern([], 0);

  const qrDataUrl = await QRCode.toDataURL(buildQrPayload(data), {
    width: 220,
    margin: 1,
    color: { dark: "#080808", light: "#F4EEE4" },
  });
  doc.addImage(qrDataUrl, "PNG", 160, 18, 38, 38);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(163, 156, 148);
  doc.text("BOOKING ID", 179, 66, { align: "center" });

  doc.setFont("helvetica", "bold");
  doc.setFontSize(10.5);
  doc.setTextColor(244, 238, 228);
  doc.text(data.bookingRef, 179, 73, { align: "center" });

  return Buffer.from(doc.output("arraybuffer"));
}

function buildConfirmationHtml(
  data: TicketEmailPayload,
  hasPosterCid: boolean
): string {
  const seatChips = data.seatCodes
    .map(
      (code) =>
        `<span style="display:inline-block;margin:2px 5px 2px 0;padding:4px 10px;border-radius:6px;background:#650E24;border:1px solid #8A2440;color:#F4EEE4;font-size:12px;font-weight:700;letter-spacing:0.03em;">${escapeHtml(code)}</span>`
    )
    .join("");

  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background-color:#080808;color:#F4EEE4;font-family:Arial,Helvetica,sans-serif;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#080808;padding:32px 14px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:620px;background-color:#121012;border:1px solid #C6A36B;border-radius:20px;overflow:hidden;">
          <tr>
            <td style="padding:26px 30px;background:linear-gradient(135deg,#2B0914 0%,#121012 72%);border-bottom:1px solid rgba(198,163,107,0.28);text-align:center;">
              <div style="font-size:12px;letter-spacing:0.28em;color:#C6A36B;font-weight:700;">CV &nbsp;|&nbsp; CINEVERSE</div>
              <div style="margin:14px auto 10px;width:44px;height:44px;line-height:44px;border-radius:50%;border:1.5px solid #C6A36B;color:#C6A36B;font-size:22px;font-weight:700;text-align:center;">&#10003;</div>
              <h1 style="margin:0 0 6px;font-size:28px;line-height:1.15;color:#F4EEE4;font-family:Georgia,serif;font-weight:600;">Your ${data.seatCodes.length === 1 ? "seat is" : "seats are"} confirmed!</h1>
              <p style="margin:0;font-size:12px;color:#C6A36B;letter-spacing:0.04em;">Demo booking &bull; Not valid for real admission</p>
            </td>
          </tr>
          <tr>
            <td style="padding:24px 26px;">
              <p style="margin:0 0 18px;font-size:14px;line-height:1.5;color:#E5DED4;">
                Hi <strong style="color:#F4EEE4;">${escapeHtml(data.customerName)}</strong>, thank you for choosing CineVerse. Your digital pass and printable PDF e-ticket are ready below.
              </p>
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#181316;border:1px solid rgba(198,163,107,0.55);border-radius:14px;overflow:hidden;">
                <tr>
                  <td style="padding:20px;">
                    <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                      <tr>
                        ${
                          hasPosterCid
                            ? `<td width="104" valign="top" style="padding-right:18px;"><img src="cid:ticket-poster" alt="${escapeHtml(data.movieTitle)}" width="104" style="display:block;border-radius:8px;border:1px solid rgba(198,163,107,0.45);" /></td>`
                            : ""
                        }
                        <td valign="top">
                          <div style="font-size:24px;font-weight:700;color:#F4EEE4;font-family:Georgia,serif;line-height:1.15;">${escapeHtml(data.movieTitle)}</div>
                          <div style="margin-top:5px;font-size:13px;color:#A39C94;">${escapeHtml(data.language)} &bull; ${escapeHtml(data.format)}</div>
                          <div style="margin-top:12px;font-size:13.5px;color:#F4EEE4;"><strong>Auditorium:</strong> ${escapeHtml(data.auditoriumName)}, ${escapeHtml(data.city)}</div>
                          <div style="margin-top:4px;font-size:13.5px;color:#F4EEE4;"><strong>Showtime:</strong> ${escapeHtml(formatShowDate(data.screeningDate))} &bull; ${escapeHtml(formatShowTime(data.showtime))}</div>
                          <div style="margin-top:12px;">${seatChips}</div>
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
                <tr>
                  <td style="border-top:1px dashed rgba(198,163,107,0.35);padding:16px 20px;background-color:#120E10;">
                    <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                      <tr>
                        <td valign="middle">
                          <div style="font-size:10px;letter-spacing:0.14em;color:#A39C94;text-transform:uppercase;">Booking ID</div>
                          <div style="margin-top:3px;font-size:15px;font-weight:700;color:#F4EEE4;font-family:monospace;">${escapeHtml(data.bookingRef)}</div>
                          <div style="margin-top:10px;font-size:10px;letter-spacing:0.14em;color:#A39C94;text-transform:uppercase;">Total Paid</div>
                          <div style="margin-top:2px;font-size:22px;font-weight:700;color:#C6A36B;">${formatInrHtml(data.totalPaise)}</div>
                        </td>
                        <td width="110" align="right" valign="middle">
                          <img src="cid:ticket-qr" alt="Ticket QR" width="96" height="96" style="display:block;border-radius:8px;border:1px solid rgba(198,163,107,0.4);background:#F4EEE4;padding:4px;" />
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:16px 26px;background-color:#0B0A0B;border-top:1px solid rgba(255,255,255,0.06);font-size:11.5px;color:#A39C94;text-align:center;">
              Your PDF e-ticket is attached to this email &bull; CineVerse Private Cinema Experience
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

/** Sends a branded CineVerse HTML confirmation + PDF e-ticket via Gmail SMTP. */
export async function sendTicketViaGmail(
  data: TicketEmailPayload,
  gmailUser: string,
  gmailPass: string
): Promise<void> {
  const pdfBuffer = await generateTicketPdfBuffer(data);
  const qrPngBuffer = await QRCode.toBuffer(buildQrPayload(data), {
    width: 220,
    margin: 1,
    color: { dark: "#080808", light: "#F4EEE4" },
  });

  const attachments: Attachment[] = [
    {
      filename: `CineVerse-Ticket-${data.bookingRef}.pdf`,
      content: pdfBuffer,
      contentType: "application/pdf",
    },
    {
      filename: "ticket-qr.png",
      content: qrPngBuffer,
      cid: "ticket-qr",
    },
  ];

  let hasPosterCid = false;
  if (data.posterSrc && data.posterSrc.startsWith("/")) {
    const posterFile = path.join(
      process.cwd(),
      "public",
      data.posterSrc.replace(/^\/+/, "")
    );
    if (fs.existsSync(posterFile)) {
      attachments.push({
        filename: path.basename(posterFile),
        content: fs.readFileSync(posterFile),
        cid: "ticket-poster",
      });
      hasPosterCid = true;
    }
  }

  const transporter = nodemailer.createTransport({
    host: "smtp.gmail.com",
    port: 465,
    secure: true,
    connectionTimeout: 15_000,
    greetingTimeout: 15_000,
    socketTimeout: 30_000,
    auth: { user: gmailUser, pass: gmailPass },
  });

  const receipt = await transporter.sendMail({
    from: `CineVerse <${gmailUser}>`,
    to: data.customerEmail,
    subject: `Your CineVerse Demo Ticket — ${data.movieTitle} (${data.bookingRef})`,
    html: buildConfirmationHtml(data, hasPosterCid),
    attachments,
  });

  const accepted = receipt.accepted.some(
    (address) => String(address).toLowerCase() === data.customerEmail.toLowerCase()
  );
  const status = receipt.response.match(/^250(?:[ -]2\.0\.0)?/);
  if (!accepted || receipt.rejected.length || !status) {
    throw new Error("SMTP did not accept the ticket recipient");
  }
  console.info(
    `[send-ticket] SMTP ${status[0]} accepted=1 pdfBytes=${pdfBuffer.length}`
  );
}
