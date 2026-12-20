import type { Metadata } from "next";
import "./globals.css";

const LOGO_URL = "/logo.png?v=2";

export const metadata: Metadata = {
  metadataBase: new URL("https://moviekitonga.com"),
  title: "MOVIE KITONGA — Single Movie, Season, Simulizi & Cartoon",
  description:
    "Furahia Single Movie, Season za kusisimua, Simulizi zenye mguso, Cartoon na VIP kwa ubora wa 4K. Tazama au pakua kwa haraka mahali popote, wakati wowote.",
  icons: {
    icon: [
      { url: LOGO_URL, sizes: "192x192", type: "image/png" },
      { url: LOGO_URL, sizes: "48x48", type: "image/png" },
    ],
    shortcut: LOGO_URL,
    apple: LOGO_URL,
  },
  openGraph: {
    title: "MOVIE KITONGA — Single Movie, Season, Simulizi & Cartoon",
    description:
      "Furahia Single Movie, Season za kusisimua, Simulizi zenye mguso, Cartoon na VIP kwa ubora wa 4K. Tazama au pakua kwa haraka mahali popote, wakati wowote.",
    images: [{ url: LOGO_URL }],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
