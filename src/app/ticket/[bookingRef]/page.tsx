"use client";

import { CineVerseLogo } from "@/components/brand/CineVerseLogo";

import React, { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { Download, Printer, Share2 } from "lucide-react";
import { getLocalBookingByRef } from "@/services/bookingsService";

interface TicketItem {
  id: string;
  ticketCode: string;
  verificationToken: string;
  seatCode: string;
  category: string;
  qrDataUrl: string;
}

interface BookingDetail {
  bookingRef: string;
  movieId: string;
  movieTitle: string;
  auditoriumName: string;
  screeningDate: string;
  showtime: string;
  language: string;
  customerName: string;
  customerEmail: string;
  guestCount: number;
  subtotalPaise: number;
  feePaise: number;
  totalPaise: number;
  status: string;
  isDemo: boolean;
  confirmedAt: string;
  tickets: TicketItem[];
}

async function loadTicket(bookingRef: string): Promise<BookingDetail | null> {
  const local = getLocalBookingByRef(bookingRef);
  if (!local) return null;

  const QRCode = (await import("qrcode")).default;
  const tickets: TicketItem[] = await Promise.all(
    local.seatCodes.map(async (seatCode, idx) => {
      const ticketCode = `${local.bookingRef}-${seatCode}`;
      const qrDataUrl = await QRCode.toDataURL(
        JSON.stringify({
          ref: local.bookingRef,
          seat: seatCode,
          movie: local.movieTitle,
          demo: true,
        }),
        { width: 200, margin: 1 }
      );
      return {
        id: `${local.bookingRef}_${idx}`,
        ticketCode,
        verificationToken: ticketCode,
        seatCode,
        category: local.seatCategoryLabel,
        qrDataUrl,
      };
    })
  );

  return {
    bookingRef: local.bookingRef,
    movieId: local.movieSlug,
    movieTitle: local.movieTitle,
    auditoriumName: local.auditoriumName,
    screeningDate: local.screeningDate,
    showtime: local.showtime,
    language: local.language,
    customerName: local.customerName,
    customerEmail: "",
    guestCount: local.seatCodes.length,
    subtotalPaise: local.subtotalPaise,
    feePaise: local.feePaise,
    totalPaise: local.totalPaise,
    status: local.status,
    isDemo: local.isDemo,
    confirmedAt: local.confirmedAt,
    tickets,
  };
}

export default function DigitalTicketPage() {
  const params = useParams<{ bookingRef: string }>();
  const router = useRouter();
  const bookingRef = params?.bookingRef ?? "";

  const [booking, setBooking] = useState<BookingDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [shareNote, setShareNote] = useState<string | null>(null);

  useEffect(() => {
    if (!bookingRef) return;
    let cancelled = false;
    const onFailure = () => {
      if (cancelled) return;
      setError("Unable to retrieve booking ticket.");
      setLoading(false);
    };
    void loadTicket(bookingRef).then(ticket => {
      if (cancelled) return;
      if (!ticket) return onFailure();
      setBooking(ticket);
      setError(null);
      setLoading(false);
    }, onFailure);
    return () => {
      cancelled = true;
    };
  }, [bookingRef]);

  const handleDownloadPdf = async () => {
    if (!booking) return;
    const { jsPDF } = await import("jspdf");
    const doc = new jsPDF({ unit: "pt", format: "a5" });
    doc.setFillColor(13, 9, 11);
    doc.rect(0, 0, 420, 595, "F");

    doc.setTextColor(247, 243, 238);
    doc.setFontSize(11);
    doc.text("CINEVERSE · DIGITAL DEMO PASS", 32, 42);

    doc.setFontSize(22);
    doc.text(booking.movieTitle, 32, 82);

    doc.setTextColor(201, 185, 190);
    doc.setFontSize(10);
    doc.text(`${booking.screeningDate} · ${booking.showtime} · ${booking.language}`, 32, 104);
    doc.text(booking.auditoriumName, 32, 120);

    doc.setDrawColor(114, 19, 47);
    doc.line(32, 138, 388, 138);

    doc.setTextColor(247, 243, 238);
    doc.setFontSize(11);
    doc.text(`Booking Ref: ${booking.bookingRef}`, 32, 162);
    doc.text(`Seats: ${booking.tickets.map((t) => t.seatCode).join(", ")}`, 32, 180);
    doc.text(`Guests: ${booking.guestCount}`, 32, 198);
    doc.text(`Demo Total: INR ${Math.round(booking.totalPaise / 100)}`, 32, 216);

    const firstQr = booking.tickets[0]?.qrDataUrl;
    if (firstQr) {
      doc.addImage(firstQr, "PNG", 140, 250, 140, 140);
    }

    doc.setTextColor(200, 120, 144);
    doc.setFontSize(9);
    doc.text("DEMO RESERVATION ONLY — NOT A COMMERCIAL TICKET", 72, 425);

    doc.save(`${booking.bookingRef}-ticket.pdf`);
  };

  const handleShare = async () => {
    if (!booking) return;
    const text = `CineVerse Demo Reservation · ${booking.movieTitle} (${booking.screeningDate} ${booking.showtime}) · Seats: ${booking.tickets.map((t) => t.seatCode).join(", ")} · Ref: ${booking.bookingRef}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: `CineVerse · ${booking.movieTitle}`, text });
        return;
      }
      await navigator.clipboard.writeText(text);
      setShareNote("Ticket summary copied to clipboard.");
    } catch {
      setShareNote("Unable to share automatically.");
    }
  };

  return (
    <div className="min-h-screen bg-[#0D090B] text-[#F7F3EE]">
      <header className="border-b border-[#F7F3EE]/[.08] px-6 py-4 print:hidden sm:px-10">
        <div className="mx-auto flex max-w-4xl items-center justify-between">
          <button
            type="button"
            onClick={() => router.push("/")}
            className="cursor-pointer text-base font-semibold tracking-[0.2em] uppercase"
            style={{ fontFamily: "var(--font-display)" }}
          >
            <CineVerseLogo />
          </button>
          <div className="flex items-center gap-4 text-xs">
            <button
              type="button"
              onClick={() => router.push("/bookings")}
              className="cursor-pointer text-[#C9B9BE] hover:text-[#F7F3EE]"
            >
              My Bookings
            </button>
            <button
              type="button"
              onClick={() => router.push("/")}
              className="cursor-pointer rounded border border-[#F7F3EE]/20 px-3 py-1.5 hover:border-[#F7F3EE]"
            >
              Home
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-6 py-10 sm:px-10">
        {loading ? (
          <div className="py-20 text-center text-xs tracking-[0.18em] text-[#C9B9BE] uppercase">
            Loading digital ticket...
          </div>
        ) : error || !booking ? (
          <div className="rounded-xl border border-[#350B1B] bg-[#160D12] p-8 text-center">
            <p className="text-sm text-[#C87890]">{error ?? "Ticket unavailable."}</p>
            <button
              type="button"
              onClick={() => router.push("/")}
              className="mt-4 cursor-pointer rounded bg-[#72132F] px-5 py-2 text-xs font-semibold uppercase"
            >
              Return Home
            </button>
          </div>
        ) : (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4 print:hidden">
              <div>
                <p className="text-[10px] font-semibold tracking-[0.2em] text-[#C87890] uppercase">
                  Demo Reservation Confirmed
                </p>
                <h1
                  className="mt-1 text-3xl font-semibold text-[#F7F3EE]"
                  style={{ fontFamily: "var(--font-display)" }}
                >
                  Your Digital Cinema Pass
                </h1>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => void handleDownloadPdf().catch(() => setShareNote("Unable to generate your PDF. Please try again."))}
                  className="flex cursor-pointer items-center gap-2 rounded-lg bg-[#72132F] px-4 py-2.5 text-xs font-semibold tracking-[0.1em] uppercase hover:bg-[#8E1F42]"
                >
                  <Download size={14} /> Download PDF
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="flex cursor-pointer items-center gap-2 rounded-lg border border-[#F7F3EE]/20 px-4 py-2.5 text-xs font-semibold tracking-[0.1em] uppercase hover:border-[#F7F3EE]"
                >
                  <Printer size={14} /> Print
                </button>
                <button
                  type="button"
                  onClick={handleShare}
                  className="flex cursor-pointer items-center gap-2 rounded-lg border border-[#F7F3EE]/20 px-4 py-2.5 text-xs font-semibold tracking-[0.1em] uppercase hover:border-[#F7F3EE]"
                >
                  <Share2 size={14} /> Share
                </button>
              </div>
            </div>

            {shareNote && (
              <p className="text-xs text-[#C87890] print:hidden">{shareNote}</p>
            )}

            {/* Ticket Card */}
            <article className="ticket-reveal overflow-hidden rounded-xl border border-[#C6A36B]/25 bg-[#160D12] shadow-2xl">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-dashed border-[#C6A36B]/40 bg-[#230E18] px-6 py-5 sm:px-8">
                <div>
                  <CineVerseLogo />
                  <div className="mt-3 text-[10px] font-semibold tracking-[0.24em] text-[#C9B9BE] uppercase">
                    CINEVERSE · DEMO RESERVATION
                  </div>
                  <h2
                    className="mt-1 text-3xl font-semibold text-[#F7F3EE]"
                    style={{ fontFamily: "var(--font-display)" }}
                  >
                    {booking.movieTitle}
                  </h2>
                </div>
                <div className="text-right">
                  <p className="text-[10px] tracking-[0.14em] text-[#C9B9BE] uppercase">
                    Booking Reference
                  </p>
                  <p className="font-mono text-lg font-semibold text-[#F7F3EE]">
                    {booking.bookingRef}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-6 p-6 sm:grid-cols-12 sm:p-8">
                <div className="space-y-4 sm:col-span-8">
                  <div className="grid grid-cols-2 gap-4 text-xs">
                    <div>
                      <p className="text-[10px] tracking-[0.14em] text-[#C9B9BE] uppercase">
                        Date & Time
                      </p>
                      <p className="mt-1 font-medium text-[#F7F3EE]">
                        {booking.screeningDate} · {booking.showtime}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] tracking-[0.14em] text-[#C9B9BE] uppercase">
                        Language
                      </p>
                      <p className="mt-1 font-medium text-[#F7F3EE]">
                        {booking.language}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] tracking-[0.14em] text-[#C9B9BE] uppercase">
                        Auditorium
                      </p>
                      <p className="mt-1 font-medium text-[#F7F3EE]">
                        {booking.auditoriumName}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] tracking-[0.14em] text-[#C9B9BE] uppercase">
                        Guests
                      </p>
                      <p className="mt-1 font-medium text-[#F7F3EE]">
                        {booking.guestCount}
                      </p>
                    </div>
                  </div>

                  <div className="border-t border-[#F7F3EE]/10 pt-4">
                    <p className="text-[10px] tracking-[0.14em] text-[#C9B9BE] uppercase">
                      Reserved Seats ({booking.tickets.length})
                    </p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {booking.tickets.map((t) => (
                        <span
                          key={t.id}
                          className="rounded border border-[#72132F] bg-[#350B1B]/60 px-3 py-1 font-mono text-xs font-semibold text-[#F7F3EE]"
                        >
                          {t.seatCode} · {t.category}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="border-t border-[#F7F3EE]/10 pt-4 text-xs text-[#C9B9BE]">
                    <p>
                      Demo Total:{" "}
                      <span className="font-mono font-semibold text-[#F7F3EE]">
                        ₹{Math.round(booking.totalPaise / 100)}
                      </span>{" "}
                      (Demo reservation — no payment processed)
                    </p>
                  </div>
                </div>

                {/* Opaque QR Code (Zero PII encoded) */}
                <div className="flex flex-col items-center justify-center rounded-xl border border-[#F7F3EE]/10 bg-[#0D090B] p-4 sm:col-span-4">
                  {booking.tickets[0]?.qrDataUrl && (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={booking.tickets[0].qrDataUrl}
                      alt={`Verification QR code for ${booking.bookingRef}`}
                      className="h-36 w-36 rounded"
                    />
                  )}
                  <p className="mt-2 font-mono text-[10px] text-[#C9B9BE]">
                    {booking.tickets[0]?.ticketCode}
                  </p>
                  <p className="mt-1 text-center text-[9px] tracking-[0.12em] text-[#C87890] uppercase">
                    Verifiable Demo Pass
                  </p>
                </div>
              </div>
            </article>
          </div>
        )}
      </main>
    </div>
  );
}
