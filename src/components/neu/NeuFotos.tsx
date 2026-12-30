import { getServerT } from "@/lib/i18n/server";
import s from "./abschnitte.module.css";

/** Zwei Fotoreihen, die gegeneinander laufen (Stefan, 30.12.2026). Symbolbilder aus public/photos, für die Reihen auf 680 px Höhe gerechnet; keine Kunden. Die Zahl ist die Breite geteilt durch die Höhe. */
const REIHEN: [string, number][][] = [
  [["einsatz-anfahrt-1", 0.68], ["fenster-reinigung-1", 1.5], ["schicht-start-mann", 1.62], ["reinigungswagen-1", 0.68], ["team-einsatz-1", 1.5], ["glas-reinigung-1", 1.32]],
  [["team-ruecken-1", 1.53], ["hotel-reinigung-2", 0.68], ["restaurant-reinigung-1", 1.48], ["team-eingang", 1.62], ["sanitaer-detail-1", 0.68], ["hotel-reinigung-1", 1.5], ["kueche-reinigung-1", 1.5]],
];

export default async function NeuFotos() {
  const { t } = await getServerT();
  return (
    <section className={s.fotos} aria-labelledby="neu-fotos">
      <h2 id="neu-fotos">{t("site.menschen.h2a")}<br /><span>{t("site.menschen.h2b")}</span></h2>
      {REIHEN.map((r, i) => (
        <div key={i} className={s.band} aria-hidden>
          {[0, 1].map((k) => (
            <div key={k}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {r.map(([n, b]) => <img key={n} src={`/photos/neu/${n}.webp?v=1`} alt="" loading="lazy" draggable={false} style={{ aspectRatio: b }} />)}
            </div>
          ))}
        </div>
      ))}
    </section>
  );
}
