import type { Metadata } from "next";
import { BookingSuccessView } from "@/features/booking/BookingSuccessView";

export const metadata: Metadata = {
  title: "Booking Confirmed — CineVerse",
  description: "Your CineVerse demo booking confirmation and digital cinema ticket.",
};

export default async function BookingSuccessPage(props: {
  params: Promise<{ bookingId: string }>;
}) {
  const { bookingId } = await props.params;
  return <BookingSuccessView bookingId={decodeURIComponent(bookingId)} />;
}
