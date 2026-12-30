import type { Metadata } from "next";
import NeuHero from "@/components/neu/NeuHero";
import NeuFotos from "@/components/neu/NeuFotos";
import NeuKarten from "@/components/neu/NeuKarten";
import NeuNello from "@/components/neu/NeuNello";
import NeuSchluss from "@/components/neu/NeuSchluss";
import NeuAppHinweis from "@/components/neu/NeuAppHinweis";
import NeuKopf from "@/components/neu/NeuKopf";
import Regie from "@/components/neu/Regie";
import NeuStreifen from "@/components/neu/NeuStreifen";
import SiteChat from "@/components/SiteChat";
import { SiteFooter } from "@/components/SiteChrome";
import { signQr } from "@/lib/signs-qr";
import { SITE_URL } from "@/lib/siteurl";
import s from "@/components/neu/neu.module.css";

const MUSTER = signQr(`${SITE_URL}/r/muster`);

/** Neue Startseite im Aufbau (30.12.2026). Die alte unter / bleibt, hier führt noch kein Link hin. */
export const metadata: Metadata = { title: "Stundello (neue Startseite, Entwurf)", robots: { index: false, follow: false } };

export default function Neu() {
  return (
    <main className={s.seite}>
      <NeuHero />
      <NeuStreifen />
      <NeuFotos />
      <NeuKarten />
      <NeuNello />
      <NeuSchluss qr={MUSTER} />
      <NeuKopf />
      <NeuAppHinweis />
      <Regie />
      <div className="site-scope" style={{ display: "contents" }}><SiteFooter /><SiteChat neu /></div>
    </main>
  );
}
