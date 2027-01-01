import type { CSSProperties, ReactNode } from "react";
import Link from "next/link";
import type { Lang } from "@/lib/i18n/core";
import { getServerLang } from "@/lib/i18n/server";
import Grafik, { GRAFIKEN, type GrafikName } from "./Grafiken";
import Gesichter from "./Gesichter";
import SiteIcon from "@/components/site/SiteIcon";
import Ziffern from "./Ziffern";
import { gesicht } from "./Gesichter";
import g from "./seite.module.css";
import Gesicht from "./Gesicht";
import { LEUTE, TEAM } from "@/lib/menschen";
import { SFlach } from "@/components/Logo";
import s from "./motive.module.css";
import k3 from "./nachher.module.css";

/**
 * Kleine lebendige Szenen statt Symbol-Karten (Stefan, 31.12.2026: „alles viel geiler"). Jede zeigt genau das, wovon der Text darunter spricht: eine Sperre, die zugeht, eine Zeile, deren alter Stand stehen bleibt, ein Satz, aus dem ein Einsatz wird.
 * Alles HTML und CSS, keine Bilder zu laden, läuft nur im Bild (siehe motive.module.css). Namen, Orte und Zeiten sind Beispiele.
 */
type W = [de: string, en: string, ru: string, pl: string];
const WORT = {
  start: ["Start", "Start", "Начало", "Start"], ende: ["Ende", "End", "Конец", "Koniec"], dazwischen: ["Keine Ortung im Hintergrund", "No tracking in the background", "Без отслеживания в фоне", "Bez lokalizacji w tle"],
  zettel: ["Stundenzettel", "Timesheet", "Табель", "Karta czasu"], grund: ["Bus verpasst", "Missed the bus", "Опоздал автобус", "Spóźniony autobus"], frei: ["Freigegeben", "Approved", "Подтверждено", "Zatwierdzone"], offen: ["Offen", "Open", "Открыто", "Otwarte"],
  leitung: ["Leitung", "Manager", "Руководство", "Kierownictwo"], kraft: ["Kraft", "Cleaner", "Сотрудник", "Pracownik"], kunde: ["Auftraggeber", "Client", "Заказчик", "Zleceniodawca"], firma: ["Die ganze Firma", "The whole company", "Вся компания", "Cała firma"], eigene: ["Eigene Schichten", "Own shifts", "Свои смены", "Własne zmiany"], eigeneO: ["Eigene Objekte", "Own sites", "Свои объекты", "Własne obiekty"],
  satz: ["Lena morgen 6 bis 10 Uhr", "Lena tomorrow 6 to 10", "Лена завтра с 6 до 10", "Lena jutro od 6 do 10"], faellt: ["Petra fällt heute aus", "Petra is out today", "Петры сегодня не будет", "Petry dziś nie ma"], springt: ["Lena übernimmt", "Lena takes over", "Лена подменит", "Lena przejmuje"], dein: ["Dein Ja genügt", "Your yes is enough", "Достаточно вашего «да»", "Wystarczy Twoje „tak”"],
  bad: ["Bad", "Bathroom", "Ванная", "Łazienka"], kueche: ["Küche", "Kitchen", "Кухня", "Kuchnia"], flur: ["Flur", "Hallway", "Коридор", "Korytarz"], empfang: ["Empfang", "Reception", "Ресепшен", "Recepcja"], sauber: ["Sauber", "Clean", "Чисто", "Czysto"],
  doppelt: ["Doppelt", "Duplicate", "Дубль", "Duplikat"], zurueck: ["Import zurückgenommen", "Import undone", "Импорт отменён", "Import cofnięty"], lohn: ["Lohn", "Pay", "Зарплата", "Płaca"], gespeichert: ["Gespeichert", "Stored", "Сохранено", "Zapisane"], willkommen: ["ist dabei", "has joined", "в команде", "dołącza"],
  anfrage: ["Neue Anfrage", "New request", "Новый запрос", "Nowe zapytanie"], vonDir: ["Von dir, gerade eben", "From you, just now", "От вас, только что", "Od Ciebie, przed chwilą"], hallo: ["Hallo! Wann passt es dir?", "Hello! When suits you?", "Здравствуйте! Когда вам удобно?", "Cześć! Kiedy Ci pasuje?"], startklar: ["Startklar", "Ready to go", "Всё готово", "Gotowe"],
  schichten: ["Schichten", "Shifts", "Смены", "Zmiany"], aufgaben: ["Aufgaben", "Tasks", "Задачи", "Zadania"], hinweise: ["Hinweise", "Notices", "Уведомления", "Powiadomienia"], konto: ["Konto", "Account", "Аккаунт", "Konto"], push: ["Push-Kennung", "Push ID", "Push-идентификатор", "Identyfikator push"], geloescht: ["Gelöscht", "Deleted", "Удалено", "Usunięto"],
  taste: ["Schicht starten", "Start shift", "Начать смену", "Rozpocznij zmianę"],
} satisfies Record<string, W>;
type Wort = keyof typeof WORT;
export type MotivName = "standort" | "pruefid" | "historie" | "sperre" | "rollen" | "laden" | "glieder" | "satz" | "team" | "sprachen" | "objekte" | "spalten" | "rueckweg" | "code" | "akte" | "loeschen" | "gespraech" | "zwei" | "eingang" | "termin" | "startklar";

const Strich = () => <svg viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path pathLength={1} d="M2.8 6.3l2.2 2.2 4.3-4.7" /></svg>;
const Schloss = () => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path data-buegel d="M8 11V8a4 4 0 0 1 8 0v3" /><rect x="5" y="11" width="14" height="9.5" rx="3" /></svg>;
const i = (n: number) => ({ "--i": n }) as CSSProperties;

/* eslint-disable @next/next/no-img-element */
export async function Motiv({ n, lang: fest }: { n: MotivName; /** feste Sprache auf rein deutschen Seiten, sonst die des Besuchers */ lang?: Lang }) {
  const lang = fest ?? (await getServerLang()), k = Math.max(0, ["de", "en", "ru", "pl"].indexOf(lang)), w = (x: Wort) => WORT[x][k];
  const teile: Record<MotivName, () => ReactNode> = {
    standort: () => <div className={s.ort}><svg viewBox="0 0 320 180" preserveAspectRatio="xMidYMid slice" fill="none"><path d="M-10 52h140l46 40h160M60-10v90l40 40v80M210-10v70l-34 32-20 100M-10 130h110M250 200l-20-60 100-30" stroke="#fff" strokeWidth="9" /><path data-bahn pathLength={1} d="M76 118C130 60 190 150 246 70" /></svg><i style={{ left: "24%", top: "65%" }}><u /></i><i data-b style={{ left: "77%", top: "39%" }}><u /></i><span style={{ left: "24%", top: "65%" }}>{w("start")} 06:02</span><span data-b style={{ left: "77%", top: "39%" }}>{w("ende")} 10:04</span><b>{w("dazwischen")}</b></div>,
    pruefid: () => <div className={s.blatt}><b>{w("zettel")}</b><i /><i /><i /><i /><code>ID 7F3A 91C2 04E8</code><u /></div>,
    historie: () => <div className={`${s.akte} ${s.verlauf}`}><p data-kopf><Gesichter wer={["Lena"]} size={34} /><b>Lena Beispiel</b></p>{([["uhr", "14:02", w("ende")], ["formular", "14:32", w("grund")], ["freigabe", "Petra", w("frei")]] as const).map(([z, a, e], y) => <p key={z} style={i(y)}><SiteIcon name={z} size={38} flach className={s.zeichen} /><b>{a}</b><em>{y === 2 && <Strich />}{e}</em></p>)}</div>,
    sperre: () => <div className={s.sperre}><p><span>Mo</span><b>6:02</b><b>10:04</b></p><p><span>Di</span><b>6:00</b><b>9:58</b></p><p><span>Mi</span><b>6:01</b><b>10:02</b></p><i><Schloss /></i><em>{w("frei")}</em></div>,
    rollen: () => <div className={`${s.akte} ${s.rollen}`}>{([["Petra", "leitung", "firma"], ["Lena", "kraft", "eigene"], ["Marco", "kunde", "eigeneO"]] as const).map(([p, a, b], x) => <p key={p} style={i(x)}><Gesichter wer={[p]} size={38} /><b>{w(a)}</b><em>{w(b)}</em></p>)}</div>,
    laden: () => <div className={s.laden}>{["PDF", "CSV", "PDF"].map((x, y) => <i key={y} style={i(y)}>{x}</i>)}<u /></div>,
    glieder: () => <div className={s.glieder}>{["d86573", "6254ae", "75a928"].map((x, y) => <i key={x} style={i(y)}><code>{x}</code></i>)}</div>,
    satz: () => <div className={s.satz}><p><span style={{ "--n": w("satz").length } as CSSProperties}>{w("satz")}</span></p><div><Gesichter wer={["Lena"]} size={26} /><b>06:00 – 10:00</b><i><Strich /></i></div></div>,
    team: () => <div className={s.team}>{["Petra", "Marco", "Lena", "Jonas", "Anna"].map((x, y) => <i key={x} style={{ ...gesicht(x), ...i(y) }} />)}<b>Anna {w("willkommen")}</b></div>,
    sprachen: () => <div className={s.sprachen}>{WORT.taste.map((x, y) => <p key={y} style={i(y)}>{x}<svg viewBox="0 0 12 12" fill="currentColor" aria-hidden><path d="M3.2 1.9v8.2a.6.6 0 0 0 .9.5l6.4-4.1a.6.6 0 0 0 0-1L4.1 1.4a.6.6 0 0 0-.9.5Z" /></svg></p>)}</div>,
    objekte: () => <div className={s.objekte}>{([["glasfassade", "Stadtpark 4"], ["buero-plan", "Praxis Dr. Sommer"], ["hotel-reinigung-1", "Hotel Lindenhof"]] as const).map(([b, x], y) => <i key={b} style={{ ...i(y), backgroundImage: `url(/photos/neu/${b}.webp)` }}><b>{x}</b></i>)}</div>,
    spalten: () => <div className={s.spalten}><p>{["Vorname", "Tel_1", "Std/Wo"].map((x) => <i key={x}>{x}</i>)}</p><svg viewBox="0 0 100 100" preserveAspectRatio="none" fill="none"><path pathLength={1} style={i(0)} d="M0 17C50 17 50 50 100 50" /><path pathLength={1} style={i(1)} d="M0 50C50 50 50 83 100 83" /><path pathLength={1} style={i(2)} d="M0 83C50 83 50 17 100 17" /></svg><p data-neu>{["30 h", "Ana", "+49 170"].map((x) => <i key={x}>{x}</i>)}</p></div>,
    rueckweg: () => <div className={s.rueckweg}>{[0, 1, 2].map((x) => <p key={x} style={i(x)}><i /><u /></p>)}<b><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M9 14L4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3" /></svg>{w("zurueck")}</b></div>,
    code: () => <div className={s.code}>{[..."482917"].map((x, y) => <i key={y} style={i(y)}><b>{x}</b></i>)}</div>,
    akte: () => <div className={s.akte}><p data-kopf><Gesichter wer={["Lena"]} size={34} /><b>Lena Beispiel</b></p>{([["uhr", "schichten", 128], ["aufgaben", "aufgaben", 46], ["glocke", "hinweise", 12]] as const).map(([z, x, n], y) => <p key={x} style={i(y)}><SiteIcon name={z} size={38} flach className={s.zeichen} /><b>{w(x)}</b><em>{n}</em></p>)}</div>,
    loeschen: () => <div className={`${s.akte} ${s.weg}`}><p data-kopf><Gesichter wer={["Lena"]} size={34} /><b>Lena Beispiel</b></p>{([["rolle-frei", "konto"], ["glocke", "hinweise"], ["geraet", "push"]] as const).map(([z, x], y) => <p key={x} style={i(y)}><SiteIcon name={z} size={38} flach className={s.zeichen} /><b>{w(x)}</b><em><Strich />{w("geloescht")}</em></p>)}</div>,
    zwei: () => <div className={s.zwei}>{LEUTE.map((x) => <span key={x}><Gesicht wer={x} size={72} /><b>{TEAM[x].vor}</b></span>)}</div>,
    // Nach der Anfrage (Kontaktseite; Stefan, 31.12.2026: „andere Sachen verbessern, auch attraktiver"): sie kommt bei beiden an, das Gespräch am Bildschirm, die ersten Objekte stehen.
    eingang: () => <div className={k3.eingang}><p className={k3.meldung}><i><SFlach /></i><span><b>{w("anfrage")}</b><small>{w("vonDir")}</small></span></p><div>{LEUTE.map((x, y) => <span key={x} style={i(y)}><Gesicht wer={x} size={64} /></span>)}<em>{w("hallo")}</em></div></div>,
    termin: () => <div className={k3.termin}><img src="/media/neu/app/heute.webp?v=4" alt="" width={1600} height={1000} loading="lazy" draggable={false} /><p>{LEUTE.map((x) => <Gesicht key={x} wer={x} size={38} />)}<u><i /><i /><i /><i /><i /></u><b>20:00</b></p></div>,
    startklar: () => <div className={k3.startklar}>{([["praxis", "Praxis Dr. Sommer"], ["buero", "Büro am Stadtpark"], ["kita", "Kita Sonnenhof"]] as const).map(([b, x], y) => <p key={b} style={i(y)}><img src={`/media/neu/app/raum-${b}.webp`} alt="" loading="lazy" draggable={false} /><b>{x}</b><i><Strich /></i></p>)}</div>,
    gespraech: () => <div className={s.gespraech}><p>{w("satz")}</p><p data-b><u /><u /><u /></p></div>,
  };
  return <div className={s.motiv} data-m={n} data-voll>{teile[n]()}</div>;
}

/** Eine Szene nach Namen: Teile der App (Grafiken.tsx) oder kleine Motive. */
export const Szene = ({ m, lang }: { m: MotivName | GrafikName; lang?: Lang }) => ((GRAFIKEN as string[]).includes(m) ? <Grafik n={m as GrafikName} lang={lang} /> : <Motiv n={m as MotivName} lang={lang} />);
export type Stein = { m: MotivName | GrafikName; h: string; p?: ReactNode; /** Breite in Sechsteln */ b?: 2 | 3 | 4 | 6; /** Text neben der Szene statt darunter */ quer?: boolean; href?: string };
/** Mosaik: Karten verschiedener Breite, oben links Überschrift und Satz, darunter ohne eigenen Grund die Szene, unten von der Karte angeschnitten (Stefan, 31.12.2026: „cleaner, wirkt ruhiger"). */
export default function Mosaik({ steine, lang, children }: { steine: Stein[]; /** feste Sprache der Szenen, zum Beispiel "de" auf rein deutschen Seiten */ lang?: Lang; children?: ReactNode }) {
  return (
    <div className={s.mosaik}>
      {steine.map((x) => {
        const drin = <><div className={s.text}><h3>{x.h}</h3>{x.p && <p>{x.p}</p>}</div><div className={s.fenster} aria-hidden><Szene m={x.m} lang={lang} /></div></>, a = { className: `${g.karte} ${s.stein}`, "data-b": x.b ?? 2, "data-quer": x.quer || undefined };
        return x.href ? <Link key={x.h} prefetch={false} href={x.href} {...a}>{drin}</Link> : <article key={x.h} {...a}>{drin}</article>;
      })}
      {children}
    </div>
  );
}
