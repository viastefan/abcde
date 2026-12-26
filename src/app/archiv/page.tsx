import type { Metadata } from "next";
import ArchivOeffnen from "./ArchivOeffnen";

export const metadata: Metadata = { title: "Archiv öffnen", description: "Stundenzettel mit Kontonummer und Abrufcode als PDF laden.", robots: { index: false, follow: false }, referrer: "no-referrer" };

export default function Page() {
  return <ArchivOeffnen />;
}
