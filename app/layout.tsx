import type { Metadata } from "next";
import Script from "next/script";
import "./globals.css";

const LOGO_URL = "/logo.png?v=12";

const SITE_TITLE =
  "MOVIE KITONGA — Single Movie, Season, Simulizi & Cartoon";

const SITE_DESCRIPTION =
  "Furahia Single Movie, Season za kusisimua, Simulizi zenye mguso, Cartoon na VIP kwa ubora wa 4K. Tazama au pakua kwa haraka mahali popote, wakati wowote.";

export const metadata: Metadata = {
  metadataBase: new URL("https://moviekitonga.com"),
  title: SITE_TITLE,
  description: SITE_DESCRIPTION,
  applicationName: "MOVIE KITONGA",
  icons: {
    icon: [
      { url: LOGO_URL, type: "image/png", sizes: "1024x1024" },
      { url: LOGO_URL, type: "image/png", sizes: "32x32" },
    ],
    shortcut: [{ url: LOGO_URL, type: "image/png" }],
    apple: [{ url: LOGO_URL, type: "image/png", sizes: "1024x1024" }],
  },
  openGraph: {
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    url: "https://moviekitonga.com",
    siteName: "MOVIE KITONGA",
    type: "website",
    images: [
      {
        url: LOGO_URL,
        width: 1024,
        height: 1024,
        alt: "MOVIE KITONGA Logo",
      },
    ],
  },
  twitter: {
    card: "summary",
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    images: [LOGO_URL],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
    },
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="sw" suppressHydrationWarning>
      <head>
        <link rel="icon" href={LOGO_URL} type="image/png" />
        <link rel="shortcut icon" href={LOGO_URL} type="image/png" />
        <link rel="apple-touch-icon" href={LOGO_URL} />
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
