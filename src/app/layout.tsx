import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "T-Max — Zeiterfassung ohne Zettelwirtschaft",
  description:
    "Einstempeln mit einem Tipp: Zeit und Standort erfasst, Pausen inklusive. Für Reinigung, Handwerk und alle, die unterwegs arbeiten.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="de">
      <body>{children}</body>
    </html>
  );
}
