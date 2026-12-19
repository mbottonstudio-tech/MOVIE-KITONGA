import type { Metadata } from "next";
import "./globals.css";

const LOGO_URL = "/Gemini_Generated_Image_tx43s8tx43s8tx43_2.png";

export const metadata: Metadata = {
  metadataBase: new URL("https://moviekitonga.com"),
  title: "MOVIE KITONGA — Single Movie, Season, Simulizi & Cartoon",
  description:
    "Furahia Single Movie, Season za kusisimua, Simulizi zenye mguso, Cartoon na VIP kwa ubora wa 4K. Tazama au pakua kwa haraka mahali popote, wakati wowote.",
  icons: {
    icon: LOGO_URL,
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
