import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

// Inter lastes ned ved bygging og serveres fra vår egen server (ingen kall til Google fra brukeren).
const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });

export const metadata: Metadata = {
  title: { default: "Varselvakt", template: "%s – Varselvakt" },
  description: "Meld endringer og få dem godkjent. For bygg og anlegg.",
  applicationName: "Varselvakt",
  appleWebApp: { capable: true, title: "Varselvakt", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  themeColor: "#f5f5f7",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="nb" className={inter.variable}>
      <body>{children}</body>
    </html>
  );
}
