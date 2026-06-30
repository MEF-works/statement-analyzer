import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Kurv Statement Analyzer & Optimization Engine",
  description:
    "Merchant statement audit, processing cost analysis, and proposal generation engine for Kurv-style merchant services workflows.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body suppressHydrationWarning>{children}</body>
    </html>
  );
}
