import type { Metadata, Viewport } from "next";
import "./globals.css";
import { PwaRegister } from "@/components/install-app";
import { themeScript } from "@/components/theme";

export const metadata: Metadata = {
  title: "Zera People",
  description: "HR, attendance, timesheets and leave for the Zeralytics team",
  applicationName: "Zera People",
  icons: { icon: "/favicon.png", apple: "/icons/apple-touch-icon.png" },
  appleWebApp: { capable: true, title: "Zera People", statusBarStyle: "black-translucent" },
  formatDetection: { telephone: false },
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } }, // a private company app: keep it out of search engines
};

export const viewport: Viewport = {
  themeColor: [{ media: "(prefers-color-scheme: light)", color: "#8B3DFF" }, { media: "(prefers-color-scheme: dark)", color: "#110c22" }],
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Sora:wght@400;600;700;800&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap"
        />
      </head>
      <body>{children}<PwaRegister /></body>
    </html>
  );
}
