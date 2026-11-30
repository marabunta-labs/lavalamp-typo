import type { Metadata } from "next";
import { Press_Start_2P } from "next/font/google";
import { coiny, fredoka } from "./fonts";
import "./globals.css";

const pressStart = Press_Start_2P({
  weight: "400",
  subsets: ["latin"],
  variable: "--font-pixel",
});

// The title is set by the page, in the visitor's language (see page.tsx).
export const metadata: Metadata = {
  description:
    "Escribe un mensaje y la cera de una lámpara de lava se funde para formar cada letra. Una lámpara por letra o una sola con letras sucesivas, colores a tu gusto y exportación a GIF.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es" className={`${pressStart.variable} ${coiny.variable} ${fredoka.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
