import Image from "next/image";
import Link from "next/link";

export const GUIDES = [
  {
    href: "/funktionen",
    img: "/screens/kalender.png",
    tag: "Anleitung",
    title: "Planen ohne Zettel: So schreibt sich der Dienstplan selbst",
    date: "Dezember 2026",
  },
  {
    href: "/vergleich",
    img: "/screens/pause.png",
    tag: "Vergleich",
    title: "Schifta oder Pland? Der ehrliche Vergleich — ohne erfundene Preise",
    date: "Dezember 2026",
  },
  {
    href: "/konnektoren",
    img: "/screens/chat.png",
    tag: "KI & Konnektoren",
    title: "Schifta per MCP mit deiner KI verbinden — in drei Schritten",
    date: "Dezember 2026",
  },
  {
    href: "/reinigung",
    img: "/photos/reinigung-einsatz.jpg",
    tag: "Reinigung",
    title: "Rundgänge mit Foto-Bericht: Qualität, die Auftraggeber sehen",
    date: "Dezember 2026",
  },
];

/**
 * Wissens-Karten (Stefan, 15:09 Uhr, claude.com-Ressourcen-Muster):
 * Bild, Kategorie, Titel, Datum — verlinkt auf echte Inhalte der
 * Website (keine Fake-Artikel).
 */
export default function BlogGrid({ limit }: { limit?: number }) {
  const items = limit ? GUIDES.slice(0, limit) : GUIDES;
  return (
    <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
      {items.map((g) => (
        <Link
          key={g.href}
          href={g.href}
          className="group overflow-hidden rounded-card bg-paper ring-1 ring-line transition duration-300 hover:-translate-y-1 hover:shadow-card"
        >
          <div className="relative aspect-[16/10] overflow-hidden bg-fill">
            <Image src={g.img} alt="" width={640} height={400} className="h-full w-full object-cover object-top transition duration-500 group-hover:scale-[1.04]" />
          </div>
          <div className="p-5">
            <p className="text-[12px] font-bold uppercase tracking-wide text-primary">{g.tag}</p>
            <h3 className="mt-2 text-[16.5px] font-bold leading-snug tracking-tight">{g.title}</h3>
            <p className="mt-3 text-[13px] font-medium text-faint">{g.date}</p>
          </div>
        </Link>
      ))}
    </div>
  );
}
