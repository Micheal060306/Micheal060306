import type { Metadata, Viewport } from "next";
import "./globals.css";
import { PwaRegister } from "@/components/install-app";
import { themeScript } from "@/components/theme";

export const metadata: Metadata = {
  title: "Bolt People",
  description: "HR, attendance, timesheets and leave for the Bolt Academy team",
  applicationName: "Bolt People",
  icons: { icon: "/favicon.png", apple: "/icons/apple-touch-icon.png" },
  appleWebApp: { capable: true, title: "Bolt People", statusBarStyle: "black-translucent" },
  formatDetection: { telephone: false },
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } }, // a private company app: keep it out of search engines
};

export const viewport: Viewport = {
  themeColor: [{ media: "(prefers-color-scheme: light)", color: "#FF7F00" }, { media: "(prefers-color-scheme: dark)", color: "#0a0a0a" }],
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
