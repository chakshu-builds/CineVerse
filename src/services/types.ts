export type AuditoriumType = "grand" | "imax" | "infinity" | "screenx";

export interface CinemaAuditoriumInfo {
  id: string;
  slug: AuditoriumType;
  name: string;
  chain: string;
  experience: string;
  city: string;
  totalSeats: number;
  formats: string[];
  pricingPaise: Record<string, number>;
}

export interface CheckoutLineItem {
  category: string;
  count: number;
  unitPricePaise: number;
  totalPaise: number;
  seatCodes: string[];
}

export interface CheckoutSessionPayload {
  checkoutId: string;
  auditoriumType: AuditoriumType;
  auditoriumId: string;
  auditoriumName: string;
  city: string;
  movieSlug: string;
  movieTitle: string;
  posterSrc: string;
  language: string;
  format: string;
  screeningId: string;
  screeningDate: string;
  showtime: string;
  seatIds: string[];
  seatCodes: string[];
  lineItems: CheckoutLineItem[];
  subtotalPaise: number;
  feePaise: number;
  totalPaise: number;
  isDemo: boolean;
  paymentMode: "demo";
  expiresAt: string;
  returnUrl: string;
  customer?: {
    fullName: string;
    email: string;
    phone: string;
  };
}

export interface ConfirmedTicketRecord {
  bookingRef: string;
  checkoutId: string;
  auditoriumType: AuditoriumType;
  auditoriumName: string;
  city: string;
  movieSlug: string;
  movieTitle: string;
  posterSrc: string;
  language: string;
  format: string;
  screeningDate: string;
  showtime: string;
  seatCodes: string[];
  seatCategoryLabel: string;
  lineItems: CheckoutLineItem[];
  subtotalPaise: number;
  feePaise: number;
  totalPaise: number;
  customerName: string;
  customerEmail?: string;
  paymentMethod: "upi" | "card" | "netbanking";
  isDemo: boolean;
  confirmedAt: string;
  returnUrl: string;
}

export interface MyBookingItem extends ConfirmedTicketRecord {
  screeningId?: string;
  seatIds?: string[];
  status: "CONFIRMED" | "CANCELLED";
  cancelledAt?: string | null;
  canCancel: boolean;
  classification: "upcoming" | "past" | "cancelled";
}

export interface LocalTicketItem {
  id: string;
  ticketCode: string;
  verificationToken: string;
  seatCode: string;
  category: string;
  qrDataUrl: string;
}
