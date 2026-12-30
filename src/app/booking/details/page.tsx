import type { Metadata } from "next";
import { BookingDetailsView } from "@/features/booking/BookingDetailsView";

export const metadata: Metadata = {
  title: "Booking Details — CineVerse",
  description: "Confirm your contact details and review your cinema ticket summary.",
};

export default function BookingDetailsPage() {
  return <BookingDetailsView />;
}
