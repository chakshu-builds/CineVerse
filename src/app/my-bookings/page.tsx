import type { Metadata } from "next";
import { MyBookingsView } from "@/features/booking/MyBookingsView";

export const metadata: Metadata = {
  title: "My Bookings — CineVerse",
  description: "View your upcoming, past, and cancelled CineVerse cinema bookings.",
};

export default function MyBookingsPage() {
  return <MyBookingsView />;
}
