import type { Metadata, Viewport } from "next";
import { Cormorant_Garamond, Manrope, Playfair_Display } from "next/font/google";
import { LocationProvider } from "@/features/location/LocationContext";
import "./globals.css";

const cormorant = Cormorant_Garamond({
  variable: "--font-display",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

const countdownFont = Playfair_Display({
  variable: "--font-countdown",
  preload: false,
  subsets: ["latin"],
  weight: ["500"],
  display: "swap",
});

const manrope = Manrope({
  variable: "--font-sans",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

export const viewport: Viewport = { viewportFit: "cover", interactiveWidget: "resizes-content" };

export const metadata: Metadata = {
  title: "CINEVERSE — Beyond the Screen",
  description: "An immersive private cinema experience.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${cormorant.variable} ${countdownFont.variable} ${manrope.variable} h-full bg-obsidian text-ivory antialiased`}
    >
      <body className="min-h-full bg-obsidian text-ivory font-sans selection:bg-burgundy selection:text-ivory">
        <LocationProvider>{children}</LocationProvider>
      </body>
    </html>
  );
}
