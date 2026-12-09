export interface TicketPdfBookingInput {
  bookingRef: string;
  movieTitle: string;
  screeningDate: string;
  showtime: string;
  language: string;
  auditoriumName: string;
  guestCount: number;
  totalPaise: number;
  items: Array<{ seatCode: string; category: string }>;
  qrDataUrl?: string;
  verificationUrl?: string;
}

export async function downloadDigitalTicketPdf(
  booking: TicketPdfBookingInput
): Promise<void> {
  const [{ jsPDF }, QRCode] = await Promise.all([
    import("jspdf"),
    import("qrcode"),
  ]);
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
  doc.text(booking.movieTitle, 16, 33);

  doc.setTextColor(200, 120, 144);
  doc.setFontSize(10);
  doc.text(`Booking Reference: ${booking.bookingRef}`, 16, 43);

  doc.setTextColor(247, 243, 238);
  doc.setFontSize(10);
  doc.text(`Date & Time: ${booking.screeningDate} · ${booking.showtime}`, 16, 56);
  doc.text(`Language: ${booking.language}`, 16, 63);
  doc.text(`Auditorium: ${booking.auditoriumName}`, 16, 70);
  doc.text(`Guests: ${booking.guestCount}`, 16, 77);
  doc.text(
    `Seats: ${booking.items.map((i) => `${i.seatCode} (${i.category})`).join(", ")}`,
    16,
    85,
    { maxWidth: 116 }
  );
  doc.text(
    `Demo Total: INR ${Math.round(booking.totalPaise / 100)} (No payment processed)`,
    16,
    100
  );

  let qrUrl = booking.qrDataUrl;
  if (!qrUrl && booking.verificationUrl) {
    qrUrl = await QRCode.toDataURL(booking.verificationUrl, {
      width: 240,
      margin: 1,
      color: { dark: "#0D090B", light: "#F7F3EE" },
    });
  }
  if (qrUrl) {
    doc.addImage(qrUrl, "PNG", 49, 114, 50, 50);
  }

  doc.setTextColor(201, 185, 190);
  doc.setFontSize(8);
  doc.text(
    "Demo reservation only — not valid for commercial cinema admission.",
    16,
    182
  );

  doc.save(`CineVerse-${booking.bookingRef}.pdf`);
}
