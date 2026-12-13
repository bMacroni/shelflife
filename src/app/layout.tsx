import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";
import { ServiceWorker } from "@/components/ServiceWorker";

const interTight = localFont({ src: "./fonts/InterTight.woff2", weight: "400 700", variable: "--font-inter-tight", display: "swap" });
const unbounded = localFont({ src: "./fonts/Unbounded.woff2", weight: "500 800", variable: "--font-unbounded", display: "swap" });

export const metadata: Metadata = {
  title: "Shelf Life",
  description: "Plan the week's dinners, save recipes from links, and shop one list split by store.",
  manifest: "/manifest.webmanifest",
  icons: { icon: "/icon.svg" },
};

export const viewport: Viewport = {
  themeColor: "#0d0d0f",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${interTight.variable} ${unbounded.variable}`}>
      <body>
        {children}
        <ServiceWorker />
      </body>
    </html>
  );
}
