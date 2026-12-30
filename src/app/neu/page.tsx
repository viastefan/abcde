import type { Metadata } from "next";
import NeuHero from "@/components/neu/NeuHero";

/** Neue Startseite im Aufbau (30.12.2026). Die alte unter / bleibt, hier führt noch kein Link hin. */
export const metadata: Metadata = { title: "Stundello (neue Startseite, Entwurf)", robots: { index: false, follow: false } };

export default function Neu() {
  return (
    <main>
      <NeuHero />
    </main>
  );
}
