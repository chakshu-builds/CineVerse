import type { Metadata } from "next";
import { PaymentView } from "@/features/booking/PaymentView";

export const metadata: Metadata = {
  title: "Payment — CineVerse",
  description: "Simulate payment and confirm your CineVerse demo cinema booking.",
};

export default function BookingPaymentPage() {
  return <PaymentView />;
}
