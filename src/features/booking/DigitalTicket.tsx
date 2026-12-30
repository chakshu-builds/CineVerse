"use client";

import Image from "next/image";

import { formatInrFromPaise, formatShowDate, formatShowTime } from "@/utils/formatters";

import React, { useEffect, useState } from "react";
import { Calendar, MapPin } from "lucide-react";
import type { ConfirmedTicketRecord } from "@/services/types";

export function DigitalTicket({ ticket }: { ticket: ConfirmedTicketRecord }) {
  const [qrDataUrl, setQrDataUrl] = useState<string>("");

  useEffect(() => {
    let active = true;
    import("qrcode")
      .then((QRCode) =>
        QRCode.toDataURL(`CINEVERSE:DEMO:${ticket.bookingRef}`, {
          width: 320,
          margin: 2,
          color: { dark: "#080808", light: "#F4EEE4" },
        })
      )
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [ticket.bookingRef]);

  return (
    <div className="relative mx-auto w-full max-w-[920px] overflow-hidden rounded-[18px] border border-[#C6A36B]/55 bg-gradient-to-br from-[#2B0813] via-[#17090E] to-[#121013] shadow-[0_24px_80px_rgba(0,0,0,0.75)]">
      <div className="grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_minmax(160px,28%)]">
        {/* Left + Center Section */}
        <div className="relative flex flex-col justify-between p-5 sm:p-7">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
            <Image width={296} height={440} sizes="148px"
              src={ticket.posterSrc}
              alt={ticket.movieTitle}
              className="mx-auto h-[220px] w-[148px] shrink-0 rounded-[12px] border border-[#C6A36B]/30 object-cover shadow-lg sm:mx-0 sm:h-[214px] sm:w-[144px]"
            />

            <div className="min-w-0 flex-1">
              <h2 className="font-serif text-[28px] font-semibold leading-[1.12] text-[#F4EEE4] sm:text-[34px]">
                {ticket.movieTitle}
              </h2>
              <p className="mt-2 font-sans text-[14px] text-[#A39C94]">
                {ticket.language} <span className="mx-1.5">•</span>{" "}
                {ticket.format}
              </p>

              <div className="mt-4 space-y-2 font-sans text-[14px] text-[#F4EEE4]/90">
                <p className="flex items-center gap-2.5">
                  <MapPin className="h-4 w-4 shrink-0 text-[#A39C94]" />
                  <span>
                    {ticket.auditoriumName}, {ticket.city}
                  </span>
                </p>
                <p className="flex items-center gap-2.5">
                  <Calendar className="h-4 w-4 shrink-0 text-[#A39C94]" />
                  <span>
                    {formatShowDate(ticket.screeningDate)} •{" "}
                    {formatShowTime(ticket.showtime)}
                  </span>
                </p>
              </div>

              <div className="my-5 border-b border-[#C6A36B]/25" />

              {/* Four Ticket Info Groups */}
              <div className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4 md:grid-cols-2 lg:grid-cols-4">
                <div>
                  <p className="font-sans text-[10px] font-semibold tracking-[0.14em] text-[#A39C94] uppercase">
                    Class
                  </p>
                  <p className="mt-1 font-sans text-[16px] font-semibold text-[#F4EEE4]">
                    {ticket.seatCategoryLabel}
                  </p>
                </div>

                <div className="border-[#C6A36B]/20 sm:border-l sm:pl-4">
                  <p className="font-sans text-[10px] font-semibold tracking-[0.14em] text-[#A39C94] uppercase">
                    Seat
                  </p>
                  <p className="mt-1 break-words font-sans text-[16px] font-semibold text-[#F4EEE4]">
                    {ticket.seatCodes.join(", ")}
                  </p>
                </div>

                <div className="border-[#C6A36B]/20 sm:border-l sm:pl-4">
                  <p className="font-sans text-[10px] font-semibold tracking-[0.14em] text-[#A39C94] uppercase">
                    Tickets
                  </p>
                  <p className="mt-1 font-sans text-[16px] font-semibold text-[#F4EEE4]">
                    {ticket.seatCodes.length}
                  </p>
                </div>

                <div className="border-[#C6A36B]/20 sm:border-l sm:pl-4">
                  <p className="font-sans text-[10px] font-semibold tracking-[0.14em] text-[#A39C94] uppercase">
                    Total
                  </p>
                  <p className="mt-1 font-sans text-[16px] font-semibold tabular-nums text-[#F4EEE4]">
                    {formatInrFromPaise(ticket.totalPaise)}
                  </p>
                </div>
              </div>
            </div>
          </div>

          <p className="mt-6 text-center font-sans text-[11px] font-medium tracking-[0.22em] text-[#C6A36B]/85 uppercase sm:text-left">
            DEMO TICKET — NOT VALID FOR ADMISSION
          </p>
        </div>

        {/* Perforation + Right QR Stub */}
        <div className="relative flex flex-col items-center justify-center border-t border-dashed border-[#C6A36B]/45 bg-[#120A0E]/60 px-6 py-6 md:border-l md:border-t-0">
          {/* Desktop top/bottom semicircular cutouts */}
          <span
            aria-hidden="true"
            className="hidden md:block absolute -left-[13px] -top-[13px] h-[26px] w-[26px] rounded-full border border-[#C6A36B]/55 bg-[#080808]"
          />
          <span
            aria-hidden="true"
            className="hidden md:block absolute -bottom-[13px] -left-[13px] h-[26px] w-[26px] rounded-full border border-[#C6A36B]/55 bg-[#080808]"
          />

          <div className="flex h-[156px] w-[156px] items-center justify-center rounded-[12px] bg-[#F4EEE4] p-2.5 shadow-inner">
            {qrDataUrl ? (
              <Image
                src={qrDataUrl}
                width={320}
                height={320}
                unoptimized
                alt={`Demo ticket QR code ${ticket.bookingRef}`}
                className="h-full w-full object-contain"
                style={{ imageRendering: "pixelated" }}
              />
            ) : (
              <span className="font-sans text-[11px] text-[#080808]">QR</span>
            )}
          </div>

          <p className="mt-4 font-sans text-[10px] font-semibold tracking-[0.18em] text-[#A39C94] uppercase">
            Booking ID
          </p>
          <p className="mt-1 font-mono text-[15px] font-semibold tracking-[0.06em] text-[#F4EEE4]">
            {ticket.bookingRef}
          </p>
        </div>
      </div>
    </div>
  );
}
