import type { Metadata } from "next";
import NeuHero from "@/components/neu/NeuHero";
import NeuStreifen from "@/components/neu/NeuStreifen";
import SiteChat from "@/components/SiteChat";

/** Neue Startseite im Aufbau (30.12.2026). Die alte unter / bleibt, hier führt noch kein Link hin. */
export const metadata: Metadata = { title: "Stundello (neue Startseite, Entwurf)", robots: { index: false, follow: false } };

export default function Neu() {
  return (
    <main>
      <NeuHero />
      <NeuStreifen />
      <div className="site-scope" style={{ display: "contents" }}><SiteChat neu /></div>
    </main>
  );
}
