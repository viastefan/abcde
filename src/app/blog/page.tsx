import type { Metadata } from "next";
import { Kopf, Seite, Teil } from "@/components/neu/Seite";
import Wissen, { Erster } from "@/components/neu/Wissen";
import { StadtListe } from "@/components/site/StadtSeite";
import { ARTICLES, leseMinuten } from "@/lib/wissen";
import SeitenLd from "@/components/site/SeitenLd";

export const metadata: Metadata = {
  title: "Wissen & Anleitungen — Stundello",
  description: "Anleitungen und Vergleiche rund um Zeiterfassung, Planung und Reinigung, dazu eine Seite für jede große Stadt in Deutschland, Österreich und der Schweiz.",
  alternates: { canonical: "/blog" },
};

/** Wissen im neuen Stil (Stefan, 31.12.2026): neuester Beitrag groß, Themen als Filter, alle Städte. */
export default function BlogPage() {
  // Nur das Nötige für die Karten geht an den Browser, nicht der ganze Text.
  const [erster, ...liste] = [...ARTICLES].sort((a, b) => b.iso.localeCompare(a.iso)).map((a) => ({ slug: a.slug, title: a.title, text: a.text, img: a.img, tag: a.tag, date: a.date, min: leseMinuten(a) }));
  return (
    <Seite>
      <SeitenLd pfad="/blog" name="Blog" typ="Blog" />
      <Kopf h1="Wissen und Anleitungen." satz="Was Inhaber und Disponenten in der Gebäudereinigung wissen sollten: Lohn, Recht, Planung und Qualität. Jeden Tag ein neuer Beitrag, mit Quelle."><Erster a={erster} /></Kopf>
      <Teil h="Alle Beiträge." hell="Nach Thema." grau><Wissen liste={liste} /></Teil>
      <Teil h="Stundello in deiner Stadt" id="staedte"><StadtListe /></Teil>
    </Seite>
  );
}
