"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Star } from "@/components/MarketView";
import { useT } from "@/lib/i18n/client";
import { GIG_COLOR, type GigKind } from "@/lib/market-data";

/**
 * Der Marktplatz zum Anfassen (Website): dasselbe Radar wie in der App mit
 * ausgedachten Aufträgen. Umkreis ziehen, Punkt antippen, annehmen. Es wird
 * nichts gespeichert, unter dem Radar steht ehrlich „Beispiele".
 */
type Ex = { id: number; kind: GigKind; eur: number; h: number; km: number; a: number; city: string; day: 0 | 1 | 2 | 3; start: string; end: string; firm: string; stars: number; spots: number };
const GIGS: Ex[] = [
  { id: 1, kind: "unterhalt", eur: 72, h: 24, km: 3, a: 20, city: "Landshut", day: 0, start: "17:00", end: "20:00", firm: "Isar Objektservice", stars: 4.8, spots: 2 },
  { id: 2, kind: "glas", eur: 260, h: 0, km: 6, a: 128, city: "Ergolding", day: 1, start: "08:00", end: "14:00", firm: "Glanz und Klar", stars: 4.9, spots: 1 },
  { id: 3, kind: "treppenhaus", eur: 56, h: 22.5, km: 8, a: 235, city: "Altdorf", day: 1, start: "09:00", end: "11:30", firm: "Isar Objektservice", stars: 4.8, spots: 1 },
  { id: 4, kind: "bau", eur: 216, h: 27, km: 18, a: 305, city: "Moosburg", day: 2, start: "07:00", end: "15:00", firm: "Neubau Team Süd", stars: 4.6, spots: 4 },
  { id: 5, kind: "grund", eur: 190, h: 0, km: 21, a: 75, city: "Vilsbiburg", day: 3, start: "18:00", end: "22:00", firm: "Glanz und Klar", stars: 4.9, spots: 2 },
  { id: 6, kind: "sonder", eur: 90, h: 30, km: 29, a: 175, city: "Dingolfing", day: 3, start: "10:00", end: "13:00", firm: "Isar Objektservice", stars: 4.8, spots: 1 },
  { id: 7, kind: "unterhalt", eur: 88, h: 22, km: 44, a: 265, city: "Freising", day: 2, start: "06:00", end: "10:00", firm: "Domberg Service", stars: 4.5, spots: 3 },
  { id: 8, kind: "glas", eur: 140, h: 0, km: 47, a: 345, city: "Erding", day: 3, start: "13:00", end: "17:00", firm: "Klarsicht Erding", stars: 4.7, spots: 1 },
];

const MITTE = { lat: 48.5372, lng: 12.152 };
const KARTE_KEY = "schifta-karte";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type KartenHandle = { update: (d: any) => void; destroy: () => void };
type KartenWin = Window & { SchiftaMap?: (el: HTMLElement, onPick: (id: string) => void) => KartenHandle };
let kartenSkript: Promise<void> | null = null;
const ladeKarte = () => (kartenSkript ??= new Promise((ok) => {
  if ((window as unknown as KartenWin).SchiftaMap) return ok();
  const sk = document.createElement("script");
  sk.src = "/market-map.js?v=2"; sk.onload = () => ok(); sk.onerror = () => { kartenSkript = null; };
  document.head.appendChild(sk);
}));

/** Echte Google-Karte (dieselbe wie in der App), erst nach Klick geladen: vorher verbindet sich nichts mit Google. */
function Karte({ pins, km, onPick }: { pins: { id: number; lat: number; lng: number; label: string; title: string; color: string; top: boolean }[]; km: number; onPick: (id: number) => void }) {
  const el = useRef<HTMLDivElement>(null), h = useRef<KartenHandle | null>(null), pick = useRef(onPick);
  const [bereit, setBereit] = useState(false);
  pick.current = onPick;
  useEffect(() => {
    let aus = false;
    void ladeKarte().then(() => {
      const w = window as unknown as KartenWin;
      if (aus || !el.current || !w.SchiftaMap) return;
      h.current = w.SchiftaMap(el.current, (id) => pick.current(Number(id)));
      setBereit(true);
    });
    return () => { aus = true; h.current?.destroy(); h.current = null; };
  }, []);
  const sig = JSON.stringify(pins);
  useEffect(() => {
    if (!bereit) return;
    h.current?.update({ lat: MITTE.lat, lng: MITTE.lng, km, dark: document.documentElement.classList.contains("dark"), key: "", initials: "Du", pins: JSON.parse(sig) });
  }, [bereit, sig, km]);
  return <div ref={el} className="sr-karte" />;
}

export default function SiteRadar() {
  const { t, locale } = useT();
  const [km, setKm] = useState(25);
  const [open, setOpen] = useState<Ex | null>(null);
  const [won, setWon] = useState(false);
  const [echt, setEcht] = useState(false);
  useEffect(() => { try { if (localStorage.getItem(KARTE_KEY) === "1") setEcht(true); } catch { /* ohne Speicher: erst nach Klick */ } }, []);
  const eur = (n: number) => n.toLocaleString(locale, { style: "currency", currency: "EUR", maximumFractionDigits: n % 1 ? 2 : 0 });
  const list = GIGS.filter((g) => g.km <= km);
  const day = (n: number) => (n === 0 ? t("mk.today") : n === 1 ? t("mk.tomorrow") : new Date(Date.now() + n * 864e5).toLocaleDateString(locale, { weekday: "long" }));
  const pins = useMemo(() => GIGS.filter((g) => g.km <= km).map((g, i) => ({
    id: g.id, lat: MITTE.lat + (g.km * Math.sin((g.a * Math.PI) / 180)) / 111.2, lng: MITTE.lng + (g.km * Math.cos((g.a * Math.PI) / 180)) / (111.2 * Math.cos((MITTE.lat * Math.PI) / 180)),
    label: g.eur.toLocaleString(locale, { style: "currency", currency: "EUR", maximumFractionDigits: 0 }), title: `${g.city}, ${g.km} km`, color: GIG_COLOR[g.kind], top: i === 0,
  })), [km, locale]);
  const pick = (g: Ex | null) => { setWon(false); setOpen(g); };
  return (
    <div className="site-keep sr">
      <div className="mk-radar">
        {echt ? (
          <div className="mk-sky sr-echt"><Karte pins={pins} km={km} onPick={(id) => pick(GIGS.find((g) => g.id === id) ?? null)} /></div>
        ) : (
        <div className="mk-sky">
          {[1, 0.66, 0.33].map((s) => <i key={s} style={{ inset: `${(1 - s) * 46 + 4}%` }} />)}
          <span className="mk-sweep" aria-hidden />
          <span className="mk-me sr-me" aria-hidden />
          {list.map((g, i) => {
            const r = 17 + 27 * Math.sqrt(g.km / km), x = 50 + Math.cos((g.a * Math.PI) / 180) * r, y = 50 - Math.sin((g.a * Math.PI) / 180) * r;
            return <button key={g.id} type="button" onClick={() => pick(g)} aria-label={`${t(`ctr.s.${g.kind}`)}, ${g.city}, ${eur(g.eur)}`} className={open?.id === g.id ? "is-open" : ""} style={{ left: `${x}%`, top: `${y}%`, ["--c" as string]: GIG_COLOR[g.kind], animationDelay: `${i * 70}ms` }}>{eur(g.eur)}</button>;
          })}
          <button type="button" className="sr-laden" onClick={() => { try { localStorage.setItem(KARTE_KEY, "1"); } catch { /* egal */ } setEcht(true); }}>{t("site.mp.karte")}</button>
        </div>
        )}
        <div className="mk-count"><b key={list.length}>{list.length}</b><p>{t(list.length === 1 ? "mk.count1" : "mk.countN")}<span>{t("mk.around", { km, city: "Landshut" })}</span></p></div>
        <div className="mk-km" role="radiogroup" aria-label={t("mk.radius")}>{[10, 25, 50].map((r) => <button key={r} type="button" role="radio" aria-checked={km === r} onClick={() => { setKm(r); if (open && open.km > r) pick(null); }}>{t("mk.km", { n: r })}</button>)}</div>

        {open && (
          <div className={`sr-card ${won ? "is-won" : ""}`} key={`${open.id}${won}`} style={{ ["--c" as string]: GIG_COLOR[open.kind] }} role="dialog" aria-label={t(`ctr.s.${open.kind}`)}>
            <button type="button" className="sr-x" onClick={() => pick(null)} aria-label={t("site.mp.close")}>×</button>
            {won ? (
              <>
                <span className="mk-yes" aria-hidden><svg viewBox="0 0 52 52"><path d="M15 27l8 8 15-17" /></svg></span>
                <strong>{t("mk.won")}</strong>
                <p>{t("site.mp.wonP", { firm: open.firm })}</p>
              </>
            ) : (
              <>
                <em>{t(`ctr.s.${open.kind}`)}</em>
                <strong>{eur(open.eur)}</strong>
                <p>{day(open.day)}, {open.start} {t("absence.until")} {open.end}<br />{open.city}, {t("mk.km", { n: open.km })}<br />{open.firm} <Star size={15} />{open.stars.toLocaleString(locale)}</p>
                <button type="button" className="sr-go" onClick={() => setWon(true)}>{t("mk.take")}</button>
              </>
            )}
          </div>
        )}
      </div>
      <p className="sr-note">{t("site.mp.example")}{!echt && <small>{t("site.mp.karteHint")}</small>}</p>
    </div>
  );
}
