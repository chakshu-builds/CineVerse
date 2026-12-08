import type { Metadata } from "next";
import {
  Bebas_Neue,
  Cinzel,
  Cormorant_Garamond,
  Plus_Jakarta_Sans,
} from "next/font/google";
import "./globals.css";

const cormorant = Cormorant_Garamond({
  variable: "--font-display",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

const cinzel = Cinzel({
  variable: "--font-cinzel",
  subsets: ["latin"],
  weight: ["500", "600", "700"],
});

const bebas = Bebas_Neue({
  variable: "--font-bebas",
  subsets: ["latin"],
  weight: ["400"],
});

const jakarta = Plus_Jakarta_Sans({
  variable: "--font-sans",
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700", "800"],
});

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
      className={`${cormorant.variable} ${cinzel.variable} ${bebas.variable} ${jakarta.variable} h-full bg-[#080808] text-[#F4EEE4] antialiased`}
    >
      <body className="min-h-full bg-[#080808] text-[#F4EEE4] font-sans selection:bg-[#650E24] selection:text-[#F4EEE4] overflow-x-hidden">
        {children}
      </body>
    </html>
  );
}
