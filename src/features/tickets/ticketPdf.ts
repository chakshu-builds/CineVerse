import type { ConfirmedTicketRecord } from "@/services/types";

async function loadImageDataUrl(src: string): Promise<string | null> {
  if (typeof window === "undefined" || !src) return null;
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      try {
        const c = document.createElement("canvas");
        c.width = img.naturalWidth || 300;
        c.height = img.naturalHeight || 450;
        const ctx = c.getContext("2d");
        if (!ctx) return resolve(null);
        ctx.drawImage(img, 0, 0, c.width, c.height);
        resolve(c.toDataURL("image/jpeg", 0.88));
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function formatInrText(paise: number): string {
  const rupees = Math.round(paise / 100);
  return `INR ${rupees.toLocaleString("en-IN")}`;
}

export async function generateDemoTicketPdfBlob(
  ticket: ConfirmedTicketRecord
): Promise<{ blob: Blob; filename: string }> {
  const [{ jsPDF }, QRCode, posterDataUrl] = await Promise.all([
    import("jspdf"),
    import("qrcode"),
    loadImageDataUrl(ticket.posterSrc),
  ]);

  const doc = new jsPDF({
    orientation: "landscape",
    unit: "mm",
    format: [210, 108],
    compress: true,
  });

  // Obsidian + subtle burgundy ticket backdrop
  doc.setFillColor(12, 10, 12);
  doc.rect(0, 0, 210, 108, "F");

  doc.setFillColor(34, 10, 18);
  doc.roundedRect(6, 6, 198, 96, 4, 4, "F");

  // Champagne gold outer border
  doc.setDrawColor(198, 163, 107);
  doc.setLineWidth(0.5);
  doc.roundedRect(6, 6, 198, 96, 4, 4);

  // Movie Poster on left
  if (posterDataUrl) {
    doc.addImage(posterDataUrl, "JPEG", 12, 14, 42, 62);
  } else {
    doc.setFillColor(24, 24, 28);
    doc.rect(12, 14, 42, 62, "F");
  }

  // Branding + Movie Metadata
  doc.setTextColor(198, 163, 107);
  doc.setFontSize(8);
  doc.text("CINEVERSE  •  DEMO CINEMA PASS", 60, 16);

  doc.setTextColor(244, 238, 228);
  doc.setFontSize(17);
  doc.text(ticket.movieTitle, 60, 25, { maxWidth: 86 });

  doc.setTextColor(163, 156, 148);
  doc.setFontSize(9);
  doc.text(`${ticket.language} • ${ticket.format}`, 60, 34);
  doc.text(`${ticket.auditoriumName}, ${ticket.city}`, 60, 40);
  doc.text(`${ticket.screeningDate} • ${ticket.showtime}`, 60, 46);
  doc.text(`Guest: ${ticket.customerName}`, 60, 52);

  // Thin gold divider
  doc.setDrawColor(198, 163, 107);
  doc.setLineWidth(0.25);
  doc.line(60, 56, 145, 56);

  // Info columns: CLASS | SEATS | TICKETS | TOTAL
  doc.setTextColor(163, 156, 148);
  doc.setFontSize(7);
  doc.text("CLASS", 60, 62);
  doc.text("SEAT(S)", 82, 62);
  doc.text("TICKETS", 112, 62);
  doc.text("TOTAL", 130, 62);

  doc.setTextColor(244, 238, 228);
  doc.setFontSize(10);
  doc.text(ticket.seatCategoryLabel, 60, 68);
  doc.text(ticket.seatCodes.join(", "), 82, 68, { maxWidth: 28 });
  doc.text(String(ticket.seatCodes.length), 112, 68);
  doc.setTextColor(198, 163, 107);
  doc.text(formatInrText(ticket.totalPaise), 130, 68);

  // Price breakdown line
  doc.setTextColor(163, 156, 148);
  doc.setFontSize(7.5);
  const breakdown = ticket.lineItems
    .map(
      (l) =>
        `${l.count}x ${l.category} (${formatInrText(l.unitPricePaise)})`
    )
    .join(" + ");
  const feeStr =
    ticket.feePaise > 0 ? ` + Fee ${formatInrText(ticket.feePaise)}` : "";
  doc.text(`${breakdown}${feeStr}`, 60, 79, { maxWidth: 86 });

  // Vertical dashed perforation before QR stub
  doc.setDrawColor(198, 163, 107);
  doc.setLineDashPattern([1.5, 1.5], 0);
  doc.line(152, 10, 152, 98);
  doc.setLineDashPattern([], 0);

  // Scannable non-sensitive Demo QR Code
  const qrPayload = `CINEVERSE:DEMO:${ticket.bookingRef}`;
  const qrUrl = await QRCode.toDataURL(qrPayload, {
    width: 320,
    margin: 2,
    color: { dark: "#080808", light: "#F4EEE4" },
  });
  doc.addImage(qrUrl, "PNG", 160, 18, 36, 36);

  doc.setTextColor(163, 156, 148);
  doc.setFontSize(7);
  doc.text("BOOKING ID", 178, 62, { align: "center" });

  doc.setTextColor(244, 238, 228);
  doc.setFontSize(9.5);
  doc.text(ticket.bookingRef, 178, 68, { align: "center" });

  // Mandatory Demo Disclaimer
  doc.setTextColor(198, 163, 107);
  doc.setFontSize(7.5);
  doc.text(
    "DEMO TICKET — NOT VALID FOR ADMISSION",
    105,
    95,
    { align: "center" }
  );

  const filename = `CineVerse-${ticket.bookingRef}.pdf`;
  const blob = doc.output("blob");
  return { blob, filename };
}

export async function downloadDemoTicketPdf(
  ticket: ConfirmedTicketRecord
): Promise<void> {
  const { blob, filename } = await generateDemoTicketPdfBlob(ticket);
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 2000);
}
