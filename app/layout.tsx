import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: {
    default: "MOVIE KITONGA — Filamu, Season, Simulizi & Cartoon",
    template: "%s | MOVIE KITONGA",
  },
  description:
    "Tazama na pakua filamu, season, simulizi, na cartoon kwenye Movie Kitonga. Streaming rahisi na ya haraka wakati wowote.",
  keywords: [
    "movie kitonga",
    "kitonga",
    "moviekitonga",
    "filamu mpya",
    "season mpya",
    "simulizi",
    "cartoon",
  ],
  alternates: {
    canonical: "https://moviekitonga.com",
  },
  openGraph: {
    title: "MOVIE KITONGA — Filamu, Season, Simulizi & Cartoon",
    description:
      "Tazama na pakua filamu, season, simulizi, na cartoon kwenye Movie Kitonga.",
    url: "https://moviekitonga.com",
    siteName: "MOVIE KITONGA",
    type: "website",
  },
  robots: {
    index: true,
    follow: true,
  },
};
export const metadata: Metadata = {
  title: "MOVIE KITONGA · Filamu, Season, Simulizi & Cartoon",
  description:
    "Tazama filamu, season, simulizi, cartoon, na maudhui ya VIP kwenye MOVIE KITONGA.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="sw"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-zinc-950 text-zinc-100">
        {children}
      </body>
    </html>
  );
}
