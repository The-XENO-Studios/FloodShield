import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { themeScript } from "@/components/hero/map-images";
import "lenis/dist/lenis.css";
import "./globals.css";

const anek = localFont({
  src: "../fonts/anek-latin.woff2",
  variable: "--font-anek",
  weight: "400 750",
  declarations: [{ prop: "font-stretch", value: "75% 100%" }],
});

// Only downloaded when the page is switched to Bangla.
const anekBangla = localFont({
  src: "../fonts/anek-bangla.woff2",
  variable: "--font-anek-bangla",
  weight: "400 750",
  preload: false,
  adjustFontFallback: false,
  declarations: [{ prop: "font-stretch", value: "75% 100%" }],
});

// 1 KB font holding just the letters of the word on the language button.
const anekLabel = localFont({
  src: "../fonts/anek-label.woff2",
  variable: "--font-anek-label",
  weight: "500",
  preload: false,
  adjustFontFallback: false,
});

export const metadata: Metadata = {
  title: "FloodShield: flood cover for farm loans",
  description:
    "FloodShield adds flood cover to farm loans. When satellites see the field under water, the payout starts by itself.",
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fcf6ea" },
    { media: "(prefers-color-scheme: dark)", color: "#0a1428" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      data-theme="light"
      suppressHydrationWarning
      className={`${anek.variable} ${anekBangla.variable} ${anekLabel.variable}`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      {/* browser extensions (e.g. Grammarly, ColorZilla) add attributes to <body> before React starts */}
      <body suppressHydrationWarning>{children}</body>
    </html>
  );
}