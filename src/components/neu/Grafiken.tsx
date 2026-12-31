import type { CSSProperties, ReactNode } from "react";
import { LANG_LOCALE, translate, type Lang } from "@/lib/i18n/core";
import { getServerLang } from "@/lib/i18n/server";
import { SITE_DICT } from "@/lib/i18n/site";
import { SFlach } from "@/components/Logo";
import Iphone from "@/components/site/Iphone";
import Gesichter, { gesicht } from "./Gesichter";
import SchichtKarte from "./SchichtKarte";
import m from "./motion.module.css";
import s from "./grafik.module.css";

/**
 * Bewegte Grafiken aus echten Teilen der App, dieselbe Machart wie „Vom Plan bis zum Lohn" auf der Startseite (Stefan, 31.12.2026: „keine 3D-Icons, Motion Design wie Startseite").
 * Schichtkarte, Wochenplan, Monat, Stundenzettel, Bericht für den Kunden, Rundgang, Handy, Downloads, Freigabe. Reines CSS in em, ein Takt von acht Sekunden, ruht außerhalb des Bildes. Namen und Zahlen sind Beispiele.
 */
/* eslint-disable @next/next/no-img-element */
export type GrafikName = "schicht" | "plan" | "monat" | "zettel" | "kunde" | "rundgang" | "handy" | "dateien" | "frage" | "frankfurt" | "vertretung" | "material";
export const GRAFIKEN: GrafikName[] = ["schicht", "plan", "monat", "zettel", "kunde", "rundgang", "handy", "dateien", "frage", "frankfurt", "vertretung", "material"];
type W = [de: string, en: string, ru: string, pl: string];
const WORT = {
  satz: ["Lena morgen 6 bis 10 Uhr", "Lena tomorrow 6 to 10", "Лена завтра с 6 до 10", "Lena jutro od 6 do 10"], export: ["Lohn-Export", "Payroll export", "Экспорт для зарплаты", "Eksport płac"], protokoll: ["Arbeitsprotokoll", "Work log", "Журнал работы", "Dziennik pracy"],
  sicher: ["Verschlüsselt übertragen", "Encrypted in transit", "Передано в зашифрованном виде", "Przesłano w szyfrowaniu"], stadt: ["Frankfurt am Main", "Frankfurt, Germany", "Франкфурт-на-Майне", "Frankfurt nad Menem"],
  krank: ["Petra fällt heute aus", "Petra is out today", "Петра сегодня не выйдет", "Petra dziś nie przyjdzie"], frei: ["frei ab 06:00", "free from 06:00", "свободна с 06:00", "wolna od 06:00"], kennt: ["Kennt das Objekt", "Knows the site", "Знает объект", "Zna obiekt"], uebernimmt: ["Übernimmt", "Takes over", "Заменит", "Przejmuje"],
  mittel: ["Glasreiniger", "Glass cleaner", "Средство для стёкол", "Płyn do szyb"], rest: ["Noch eine Flasche da", "One bottle left", "Осталась одна бутылка", "Została jedna butelka"], bestellen: ["Bestellen", "Order", "Заказать", "Zamów"], bestellt: ["Bestellt, die Leitung weiß Bescheid", "Ordered, management knows", "Заказано, руководство в курсе", "Zamówione, kierownictwo wie"],
  angelegt: ["Angelegt", "Created", "Создано", "Zapisane"], weiss: ["Anna weiß Bescheid", "Anna knows", "Анна в курсе", "Anna już wie"], aufs: ["Mitteilung aufs Handy", "Notification on the phone", "Уведомление на телефон", "Powiadomienie na telefon"],
  bericht: ["Bericht von heute", "Today's report", "Отчёт за сегодня", "Raport z dzisiaj"], dabei: ["ist dabei", "has joined", "в команде", "dołącza"], fenster: ["Bitte heute auch die Fenster.", "Windows too today, please.", "Сегодня, пожалуйста, и окна.", "Dziś proszę też okna."], bewertet: ["Bewertet mit", "Rated", "Оценка", "Ocena"],
} satisfies Record<string, W>;
const i = (n: number) => ({ "--i": n }) as CSSProperties;
const Haken = () => <svg viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path pathLength={1} d="M2.8 6.3l2.2 2.2 4.3-4.7" /></svg>;
/** Ziffern auf Rollen, die an ihre Stelle laufen. */
const Rollen = ({ zahl }: { zahl: string }) => <>{[...zahl].map((z, x) => /\d/.test(z) ? <i key={x} className={s.rolle} style={{ "--z": Number(z), "--i": x } as CSSProperties}><u>{Array.from({ length: 10 }, (_, n) => <em key={n}>{n}</em>)}</u></i> : <span key={x}>{z === " " ? "\u00a0" : z}</span>)}</>;

/** Je Person fünf Tage. Der Dienstag von Lena kommt gerade dazu. */
const WOCHE: [string, string[]][] = [["Lena", ["06–10", "06–10", "", "06–10", ""]], ["Marco", ["11–15", "", "11–15", "11–15", "08–12"]], ["Petra", ["", "13–17", "13–17", "", "13–17"]], ["Anna", ["06–09", "", "06–09", "06–09", ""]]];
const STUNDEN = [7, 8, 6.5, 8, 7.5, 0, 0, 8, 7, 8, 6, 7.5, 0, 0, 8, 8, 7, 6.5, 8, 0, 0, 7, 8, 7.5];
const TAGE: [number, string[]?][] = [...[21, 22, 23, 24, 25, 26, 27].map((d): [number] => [d]), [28, ["Marco", "Petra"]], [29, ["Marco", "Lena"]], [30, ["Petra", "Lena"]], [31, ["Anna", "Lena"]], [1], [2], [3], [4, ["Lena"]], [5, ["Marco"]], [6], [7, ["Petra"]], [8], [9], [10], [11], [12], [13], [14], [15], [16], [17]];
const RUHE = [19, 20, 25, 26, 27];
const RAEUME: [string, string][] = [["/media/neu/app/raum-empfang", "09:41"], ["/media/neu/app/raum-praxis", "09:52"], ["/photos/neu/sanitaer-detail-1", "10:04"]];

export default async function Grafik({ n, frei, lang: fest, start }: { n: GrafikName; /** steht frei vor einem Foto, unten ausgerichtet und ohne Beschnitt */ frei?: boolean; /** feste Sprache auf rein deutschen Seiten, sonst die des Besuchers */ lang?: Lang; /** Schichtkarte: die Schicht beginnt gerade, um diese Uhrzeit */ start?: string }) {
  const lang = fest ?? (await getServerLang()), locale = LANG_LOCALE[lang], t = (x: string) => translate(SITE_DICT, lang, x), k = Math.max(0, ["de", "en", "ru", "pl"].indexOf(lang)), w = (x: keyof typeof WORT) => WORT[x][k];
  const tag = (d: number) => new Date(Date.UTC(2026, 11, 28 + d)).toLocaleDateString(locale, { weekday: "short", timeZone: "UTC" }).replace(".", "");
  const raeume = (fotos: boolean) => RAEUME.map(([b, z], x) => <div key={b} className={s.raumzeile} style={i(x)}>{fotos && <img src={`${b}.webp`} alt="" loading="lazy" draggable={false} />}<b>{t(`site.neu.sz.raum${x + 1}`)}</b><time>{z}</time><i className={s.haken}><Haken /></i></div>);
  const bild: Record<GrafikName, () => ReactNode> = {
    schicht: () => <div className={s.schicht}><SchichtKarte seit={t("site.neu.app.seit")} beenden={t("site.neu.app.beenden")} ok={t("site.schutz.g.ok")} start={start} /></div>,
    plan: () => <>
      <div className={s.sagt}><span style={{ "--n": w("satz").length } as CSSProperties}>{w("satz")}</span></div>
      <div className={`${s.blatt} ${s.woche}`}><header><b>{t("site.hb.plan")}</b><small>{t("site.neu.sz.woche")}</small></header>
        <div><span />{[0, 1, 2, 3, 4].map((d) => <small key={d} data-heute={d === 0 || undefined}>{tag(d)}</small>)}
          {WOCHE.map(([p, z], y) => [<Gesichter key={p} wer={[p]} size={26} />, ...z.map((u, d) => <u key={`${p}${d}`} data-voll={u ? y : undefined} data-neu={(!y && d === 1) || undefined} style={i(y + d)}>{u}</u>)])}</div></div>
    </>,
    monat: () => <div className={s.monat}><div className={m.monat}>
      <header><b>{t("site.neu.z.monat")}</b><em>2026</em>{["M7.5 2.5 4 6l3.5 3.5", "M4.5 2.5 8 6 4.5 9.5"].map((d) => <i key={d}><svg viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg></i>)}</header>
      <div>{[0, 1, 2, 3, 4, 5, 6].map((d) => <small key={d}>{tag(d)}</small>)}{TAGE.map(([d, wer], x) => <u key={d} data-heute={d === 28 || undefined} data-frei={(d > 20 ? d === 25 || d === 26 : d === 1 || d === 6) || undefined} data-spaeter={x > 10 || undefined}>{d}{wer ? <span>{wer.map((p) => <b key={p} data-neu={p === "Lena" || undefined} style={{ ...i(x - 8), ...gesicht(p) }} />)}</span> : x < 7 && !RUHE.includes(d) ? <Haken /> : null}</u>)}</div>
    </div></div>,
    zettel: () => <div className={`${s.blatt} ${s.zettel}`}>
      <header><Gesichter wer={["Lena"]} size={36} /><span><b>Lena Beispiel</b><small>{t("site.av2.zettel")} · {t("site.neu.z.monat")}</small></span></header>
      <div className={s.std}><b><Rollen zahl="142,5" /><span>&nbsp;h</span></b><div>{STUNDEN.map((h, x) => <i key={x} style={{ "--h": h / 8, "--i": x } as CSSProperties} />)}</div></div>
      <div className={s.wert}><small>{t("site.neu.z.wert")}</small><b><Rollen zahl="2.565,00 €" /></b></div>
    </div>,
    kunde: () => <div className={`${s.blatt} ${s.bericht}`}>
      <div className={s.foto}><img src="/media/neu/app/raum-empfang.webp?v=2" alt="" loading="lazy" draggable={false} /><span><b>Praxis Dr. Sommer</b><small>{w("bericht")}</small></span></div>
      <div className={s.sterne}><small>{w("bewertet")}</small><span>{[0, 1, 2, 3, 4].map((x) => <svg key={x} style={i(x)} viewBox="0 0 24 24"><path d="M12 3.2l2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 17l-5.4 2.9 1.1-6.1L3.2 9.6l6.1-.8z" /></svg>)}</span></div>
      {raeume(false)}
    </div>,
    rundgang: () => <div className={`${s.blatt} ${s.gang}`}><header><b>Praxis Dr. Sommer</b><Gesichter wer={["Lena"]} size={26} /></header>{raeume(true)}</div>,
    handy: () => <><Iphone src="/media/neu/app/handy-plan.webp?v=6" className={s.handy} /><div className={s.ruf} data-a><Gesichter wer={["Anna"]} size={30} /><b>Anna {w("dabei")}</b></div><div className={s.ruf} data-b><Gesichter wer={["Petra"]} size={30} /><span>{w("fenster")}</span></div></>,
    dateien: () => <div className={`${s.blatt} ${s.dateien}`}>{([["PDF", t("site.av2.zettel")], ["CSV", w("export")], ["PDF", w("protokoll")]] as const).map(([a, b], x) => <div key={b} style={i(x)}><em data-art={a}>{a}</em><span><b>{b}</b><u><i /></u></span><i className={s.haken}><Haken /></i></div>)}</div>,
    // Aus dem Vorschlag wird ein Einsatz: Der Block wächst in den Tag, Nello prüft auf Konflikte, ein Tipp, die Taste zieht sich über die ganze Breite, der Block wird fest und Anna weiß Bescheid (Stefan, 31.12.2026: „geiler animieren“).
    frage: () => <>
      <div className={`${s.blatt} ${s.frage}`}>
        <header><Gesichter wer={["Anna"]} size={36} /><span><b>{t("site.av2.s3.q")}</b><small>Büro am Stadtpark · 06–10</small></span></header>
        <div className={s.tag}><p>{([["Anna", 1, 5, "06–10"], ["Marco", 6, 10, ""], ["Kerstin", 10, 13, ""]] as const).map(([x, a, z, u]) => <u key={x} data-neu={u ? "" : undefined} style={{ gridColumn: `${a} / ${z}` }}><Gesichter wer={[x]} size={22} />{u && <b>{u}</b>}</u>)}</p><small>{["06", "09", "12", "15", "18"].map((x) => <i key={x}>{x}</i>)}</small></div>
        <div className={s.wahl}><em><span>{t("site.av2.s3.ja")}</span><i><Haken />{w("angelegt")}</i><u /></em><em><span>{t("site.av2.s3.nein")}</span></em></div>
      </div>
      <div className={s.meldung}><Gesichter wer={["Anna"]} size={30} /><span><b>{w("weiss")}</b><small>{w("aufs")}</small></span></div>
    </>,
    vertretung: () => <div className={`${s.blatt} ${s.ersatz}`}><header><Gesichter wer={["Petra"]} size={36} /><span><b>{w("krank")}</b><small>Praxis Dr. Sommer · 06–10</small></span></header>{([["Anna", w("frei")], ["Marco", w("kennt")]] as const).map(([p, x], y) => <div key={p} data-an={!y || undefined}><Gesichter wer={[p]} size={36} /><span><b>{p}</b><small>{x}</small></span>{!y && <em><Haken />{w("uebernimmt")}</em>}</div>)}</div>,
    material: () => <div className={`${s.blatt} ${s.mittel}`}><header><i><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M9 9.500h5a2 2 0 0 1 2 2V19a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2v-7.500a2 2 0 0 1 2-2ZM9.500 9.500V6.500h4v3M9.500 6.500V3.500H14l2.500 2.500M7 14h9" /></svg></i><span><b>{w("mittel")}</b><small>{w("rest")}</small></span><p><u>{[1, 2, 3, 4].map((x) => <em key={x}>{x}</em>)}</u></p></header><div><span>{w("bestellen")}</span><span><Haken />{w("bestellt")}</span></div></div>,
    frankfurt: () => <div className={s.bahn}><div><Gesichter wer={["Lena"]} size={54} /><u><i /><i /><i /></u><b className={s.stadtS}><SFlach /></b></div><div className={s.stadt}><i><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path data-buegel d="M8 11V8a4 4 0 0 1 8 0v3" /><rect x="5" y="11" width="14" height="9.5" rx="3" /></svg></i><span><b>{w("stadt")}</b><small>{w("sicher")}</small></span></div></div>,
  };
  return <div className={s.raum} data-m={n} data-frei={frei}><div className={s.innen}>{bild[n]()}</div></div>;
}
