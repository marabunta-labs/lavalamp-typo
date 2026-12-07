import type { Metadata } from "next";
import { Press_Start_2P } from "next/font/google";
import ConsentBanner from "@/components/ConsentBanner";
import { DESCRIPTION, HUB_URL, SITE_NAME, SITE_URL, TITLE } from "@/lib/site";
import { coiny, fredoka } from "./fonts";
import "./globals.css";

const pressStart = Press_Start_2P({
  weight: "400",
  subsets: ["latin"],
  variable: "--font-pixel",
});

// The page is prerendered in Spanish, so the metadata is Spanish; once it has loaded, the
// page changes the title of the tab to the visitor's language (see LavatypeApp.tsx).
export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: TITLE, template: `%s | ${SITE_NAME}` },
  description: DESCRIPTION,
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    siteName: SITE_NAME,
    url: "/",
    title: TITLE,
    description: DESCRIPTION,
    locale: "es_ES",
  },
  twitter: { card: "summary_large_image" },
  authors: [{ name: "Marabunta Labs", url: HUB_URL }],
  verification: { google: "9E9qC957fjoZRJkZ-oF2MVGW07hf21zbklJXKRMtToY" },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es" className={`${pressStart.variable} ${coiny.variable} ${fredoka.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">
        {children}
        <ConsentBanner />
      </body>
    </html>
  );
}
