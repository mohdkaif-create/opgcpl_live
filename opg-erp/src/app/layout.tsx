import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import "./globals.css";
import Busy from "@/components/Busy";

export const metadata: Metadata = { title: "OPG Working Panel — Construction ERP", description: "O.P. Gupta Constructions — Measurement, Survey, Dhandera Work, Accounts and Admin" };

// Without this a phone renders the page at ~980px and zooms out, which made every screen
// look tiny in the Android app. maximumScale is left alone so pinch-zoom still works.
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}<Suspense><Busy /></Suspense></body></html>;
}
