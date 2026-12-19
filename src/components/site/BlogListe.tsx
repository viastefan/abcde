import Link from "next/link";
import { ARTICLES, leseMinuten } from "@/lib/wissen";

/**
 * Wissen als Liste (Stefan, 19.12.2026, Muster forma-si.de/ressourcen): Themen mit Anzahl oben,
 * darunter alle Beiträge untereinander, neuester zuerst, mit Thema, Lesezeit, Datum, Titel, Anriss.
 * Neue Beiträge kommen in src/lib/wissen.ts oben in ARTICLES dazu.
 */
export default function BlogListe() {
  const liste = [...ARTICLES].sort((a, b) => b.iso.localeCompare(a.iso));
  const themen = [...new Set(liste.map((a) => a.tag))].map((t) => ({ t, n: liste.filter((a) => a.tag === t).length }));
  const id = (t: string) => "thema-" + t.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  return (
    <div className="bx">
      <nav className="bx-themen" aria-label="Themen">
        {themen.map(({ t, n }) => (
          <a key={t} href={`#${id(t)}`} className="bx-thema">{t} <span>{n}</span></a>
        ))}
      </nav>
      <ol className="bx-liste">
        {liste.map((a, i) => (
          <li key={a.slug} id={liste.findIndex((x) => x.tag === a.tag) === i ? id(a.tag) : undefined} className="bx-post">
            <p className="bx-meta">
              <span className="bx-tag">{a.tag}</span>
              <span>{leseMinuten(a)} Min.</span>
              <time dateTime={a.iso}>{a.date}</time>
              {i === 0 && <span className="bx-neu">Neu</span>}
            </p>
            <h2 className="bx-titel"><Link href={`/blog/${a.slug}`}>{a.title}</Link></h2>
            <p className="bx-text">{a.text}</p>
            <Link href={`/blog/${a.slug}`} className="bx-mehr" aria-label={`Weiterlesen: ${a.title}`}>Weiterlesen <span aria-hidden>→</span></Link>
          </li>
        ))}
      </ol>
    </div>
  );
}
