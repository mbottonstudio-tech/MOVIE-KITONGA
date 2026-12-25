import type { Metadata } from "next";
import Script from "next/script";
import "./globals.css";

const LOGO_URL = "/logo.png?v=2";
const SITE_TITLE = "MOVIE KITONGA — Single Movie, Season, Simulizi & Cartoon";
const SITE_DESCRIPTION =
  "Furahia Single Movie, Season za kusisimua, Simulizi zenye mguso, Cartoon na VIP kwa ubora wa 4K. Tazama au pakua kwa haraka mahali popote, wakati wowote.";

export const metadata: Metadata = {
  metadataBase: new URL("https://moviekitonga.com"),
  title: SITE_TITLE,
  description: SITE_DESCRIPTION,
  icons: {
    icon: [
      { url: LOGO_URL, sizes: "192x192", type: "image/png" },
      { url: LOGO_URL, sizes: "48x48", type: "image/png" },
    ],
    shortcut: LOGO_URL,
    apple: LOGO_URL,
  },
  openGraph: {
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    url: "https://moviekitonga.com",
    siteName: "MOVIE KITONGA",
    type: "website",
    images: [{ url: LOGO_URL }],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <Script
          async
          src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-6091449726657597"
          crossOrigin="anonymous"
          strategy="afterInteractive"
        />
      </head>
      <body className="antialiased">{children}</body>
    </html>
  );
}
