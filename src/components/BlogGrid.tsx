import Image from "next/image";
import Link from "next/link";
import { ARTICLES } from "@/lib/wissen";

export const GUIDES = [
  ...ARTICLES.map((a) => ({ href: `/blog/${a.slug}`, img: a.img, tag: a.tag, title: a.title, date: a.date })),
  { href: "/feiertage", img: "/photos/team-buero.jpg", tag: "Recht", title: "Feiertage 2027 nach Bundesland und Kanton", date: "Dezember 2026" },
  {
    href: "/funktionen",
    img: "/screens/kalender.png?v=11",
    tag: "Anleitung",
    title: "Planen ohne Zettel: So schreibt sich der Dienstplan selbst",
    date: "Dezember 2026",
  },
  {
    href: "/konnektoren",
    img: "/screens/chat.png?v=11",
    tag: "KI & Konnektoren",
    title: "Stundello per MCP in drei Schritten mit deiner KI verbinden",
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
    <div className={`blog-grid grid gap-5 sm:grid-cols-2 ${limit ? "lg:grid-cols-4" : "lg:grid-cols-3"}`}>
      {items.map((g) => (
        <Link prefetch={false}
          key={g.href}
          href={g.href}
          className="group overflow-hidden rounded-card bg-fill transition duration-300 hover:-translate-y-1 hover:shadow-card"
        >
          <div className="relative aspect-[16/10] overflow-hidden bg-fill">
            <Image src={g.img} alt="" width={640} height={400} className="h-full w-full object-cover object-top transition duration-500 group-hover:scale-[1.04]" />
          </div>
          <div className="p-5">
            <h3 className="text-[16.5px] font-bold leading-snug tracking-tight">{g.title}</h3>
            <p className="mt-3 text-[13px] font-medium text-faint">{g.date}</p>
          </div>
        </Link>
      ))}
    </div>
  );
}
