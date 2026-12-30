import Link from "next/link";
import BlogBild from "@/components/site/BlogBild";
import { readMinutes, type DocGroup, type DocPage } from "@/lib/docs";

/** Artikel-Karten der Hilfe: Bild, Titel, ein Satz. Dieselbe Karte wie im Blog (`bgk`). */
export default function DocsKarten({ seiten }: { seiten: (DocPage & { group: DocGroup })[] }) {
  return (
    <ul className="bgk dn-karten">
      {seiten.map((p) => (
        <li key={p.slug}>
          <Link prefetch={false} href={`/docs/${p.slug}`}>
            {p.bild && <BlogBild src={p.bild} />}
            <span className="bgk-tx">
              <b>{p.title}</b>
              <span className="dn-karten-p">{p.intro}</span>
              <small>{readMinutes(p)} Min. Lesezeit</small>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
