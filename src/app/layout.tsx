import type { Metadata, Viewport } from "next";
import { Cormorant_Garamond, Manrope, Playfair_Display } from "next/font/google";
import { LocationProvider } from "@/features/location/LocationContext";
import { siteDescription, siteTitle, siteUrl, socialImage } from "@/config/site";
import { parseVideoCdn } from "@/config/videoCdn.mjs";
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
  metadataBase: new URL(siteUrl),
  title: siteTitle,
  description: siteDescription,
  openGraph: {
    title: siteTitle,
    description: siteDescription,
    url: siteUrl,
    type: "website",
    siteName: "CineVerse",
    images: [{ url: socialImage, width: 1200, height: 630, alt: "CineVerse auditorium and branding" }],
  },
  twitter: {
    card: "summary_large_image",
    title: siteTitle,
    description: siteDescription,
    images: [socialImage],
  },
};

const videoOrigin = parseVideoCdn(process.env.NEXT_PUBLIC_VIDEO_CDN_URL)?.origin;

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
      {videoOrigin && <head><link rel="preconnect" href={videoOrigin} crossOrigin="anonymous" /></head>}
      <body className="min-h-full bg-obsidian text-ivory font-sans selection:bg-burgundy selection:text-ivory">
        <LocationProvider>{children}</LocationProvider>
      </body>
    </html>
  );
}
