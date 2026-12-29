"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import Logo from "@/components/Logo";
import { KONTAKT_MAIL, WHATSAPP_NUMMER, openSiteChat } from "@/components/KontaktActions";
import { useT } from "@/lib/i18n/client";
import { TEAM_PREIS_EUR_PRO_PERSON, ULTRA_PREIS_EUR_PRO_PERSON } from "@/lib/tarif";

/**
 * Anfrage im Typeform-Stil (Stefan, 17.12.2026): eine Frage pro Schritt, seit 28.12.2026 nur noch drei (Thema, Nachricht, Name und Kontakt), große Antwort-Kacheln,
 * Felder mit Platzhalter im Feld, der beim Antippen klein nach oben links wandert.
 * Zwei Wege: „passt" (Einstiegsfrage mit Tarif-Empfehlung) und „kontakt" (Anfrage an das Team).
 * Öffnen von überall: window.dispatchEvent(new CustomEvent("stundello:anfrage", { detail: { modus: "passt" } })).
 * Seit 26.12.2026 bildschirmfüllend auf weißem, fließendem Grund; ersetzt die alte Kontaktseite.
 * Gesendet wird an /api/leads; dort gehen Team-Mail und Bestätigung an den Interessenten über Resend raus.
 */
export function oeffneAnfrage(modus: "kontakt" | "passt" = "kontakt", thema?: string) {
  window.dispatchEvent(new CustomEvent("stundello:anfrage", { detail: { modus, thema } }));
}

type Lang = "de" | "en" | "pl" | "ru";
const TX: Record<string, Record<Lang, string>> = {
  passtH: { de: "Passt Stundello zu deinem Betrieb?", en: "Is Stundello right for your business?", pl: "Czy Stundello pasuje do Twojej firmy?", ru: "Подходит ли Stundello вашей фирме?" },
  q1: { de: "Wie viele arbeiten bei dir im Einsatz?", en: "How many people work in the field?", pl: "Ile osób pracuje u Ciebie w terenie?", ru: "Сколько человек работает у вас на объектах?" },
  q2: { de: "Wie plant ihr heute?", en: "How do you plan today?", pl: "Jak dziś planujecie?", ru: "Как вы планируете сейчас?" },
  q3: { de: "Was soll Stundello vor allem lösen?", en: "What should Stundello solve first?", pl: "Co Stundello ma przede wszystkim rozwiązać?", ru: "Что Stundello должен решить в первую очередь?" },
  mehr: { de: "Mehrere möglich", en: "Choose several", pl: "Można wybrać kilka", ru: "Можно выбрать несколько" },
  zettel: { de: "Zettel oder WhatsApp", en: "Paper or WhatsApp", pl: "Kartki lub WhatsApp", ru: "Бумага или WhatsApp" },
  excel: { de: "Excel", en: "Excel", pl: "Excel", ru: "Excel" },
  app: { de: "Eine andere App", en: "Another app", pl: "Inna aplikacja", ru: "Другое приложение" },
  nix: { de: "Noch gar nicht", en: "Not yet", pl: "Jeszcze wcale", ru: "Пока никак" },
  planung: { de: "Schichten planen", en: "Plan shifts", pl: "Planowanie zmian", ru: "Планировать смены" },
  zeiten: { de: "Zeiten erfassen", en: "Track time", pl: "Rejestrowanie czasu", ru: "Учёт времени" },
  kontrollen: { de: "Kontrollen und Aufgaben", en: "Checks and tasks", pl: "Kontrole i zadania", ru: "Проверки и задачи" },
  lohn: { de: "Lohn und Export", en: "Payroll and export", pl: "Wynagrodzenia i eksport", ru: "Зарплата и экспорт" },
  wechsel: { de: "Wechsel von einem Tool", en: "Switch from a tool", pl: "Przejście z innego narzędzia", ru: "Переход с другого сервиса" },
  ki: { de: "Planen mit KI", en: "Planning with AI", pl: "Planowanie z AI", ru: "Планирование с ИИ" },
  weiter: { de: "Weiter", en: "Continue", pl: "Dalej", ru: "Далее" },
  zurueck: { de: "Zurück", en: "Back", pl: "Wstecz", ru: "Назад" },
  schliessen: { de: "Schließen", en: "Close", pl: "Zamknij", ru: "Закрыть" },
  empf: { de: "Unsere Empfehlung", en: "Our recommendation", pl: "Nasza rekomendacja", ru: "Наша рекомендация" },
  free: { de: "Free reicht für den Start.", en: "Free is enough to start.", pl: "Free wystarczy na start.", ru: "Для старта хватит Free." },
  freeP: { de: "Kostenlos, für immer. Wenn dein Team wächst, wechselst du mit einem Klick.", en: "Free forever. Switch with one click when your team grows.", pl: "Za darmo, na zawsze. Gdy zespół urośnie, zmienisz plan jednym kliknięciem.", ru: "Бесплатно навсегда. Когда команда вырастет, переход в один клик." },
  plus: { de: "Plus passt zu euch.", en: "Plus fits you.", pl: "Plus do Was pasuje.", ru: "Вам подойдёт Plus." },
  plusP: { de: "{p} € je Mitarbeiter im Monat, mit Nello, Lohn-Export und Kunden-Rolle.", en: "€{p} per employee a month, with Nello, payroll export and client role.", pl: "{p} € za pracownika miesięcznie, z Nello, eksportem płac i rolą klienta.", ru: "{p} € за сотрудника в месяц, с Nello, экспортом зарплат и ролью клиента." },
  ultra: { de: "Ultra passt zu euch.", en: "Ultra fits you.", pl: "Ultra do Was pasuje.", ru: "Вам подойдёт Ultra." },
  ultraP: { de: "{p} € je Mitarbeiter im Monat. Nello plant ganze Wochen und springt bei Ausfällen ein.", en: "€{p} per employee a month. Nello plans whole weeks and covers absences.", pl: "{p} € za pracownika miesięcznie. Nello planuje całe tygodnie i reaguje na nieobecności.", ru: "{p} € за сотрудника в месяц. Nello планирует целые недели и закрывает пропуски." },
  start: { de: "Kostenlos starten", en: "Start for free", pl: "Zacznij za darmo", ru: "Начать бесплатно" },
  sprechen: { de: "Lieber kurz sprechen", en: "Rather talk briefly", pl: "Wolę krótko porozmawiać", ru: "Лучше коротко поговорить" },
  kontaktH: { de: "Schreib uns.", en: "Write to us.", pl: "Napisz do nas.", ru: "Напишите нам." },
  worum: { de: "Worum geht es?", en: "What is it about?", pl: "O co chodzi?", ru: "О чём речь?" },
  "t-erstgespraech": { de: "Erstgespräch, 20 Minuten", en: "Intro call, 20 minutes", pl: "Rozmowa wstępna, 20 minut", ru: "Знакомство, 20 минут" },
  "t-wechsel-check": { de: "Wechsel-Check", en: "Switch check", pl: "Sprawdzenie przejścia", ru: "Проверка перехода" },
  "t-app-testen": { de: "App testen", en: "Try the app", pl: "Przetestuj aplikację", ru: "Попробовать приложение" },
  "t-frage": { de: "Frage zur App", en: "Question about the app", pl: "Pytanie o aplikację", ru: "Вопрос о приложении" },
  "t-support": { de: "Hilfe mit der App", en: "Help with the app", pl: "Pomoc z aplikacją", ru: "Помощь с приложением" },
  hilfeF: { de: "Was klappt nicht?", en: "What is not working?", pl: "Co nie działa?", ru: "Что не работает?" },
  frageF: { de: "Was möchtest du wissen?", en: "What would you like to know?", pl: "Co chcesz wiedzieć?", ru: "Что вы хотите узнать?" },
  nachricht: { de: "Deine Nachricht", en: "Your message", pl: "Twoja wiadomość", ru: "Ваше сообщение" },
  name: { de: "Dein Name", en: "Your name", pl: "Twoje imię", ru: "Ваше имя" },
  wie: { de: "Wie erreichen wir dich?", en: "How do we reach you?", pl: "Jak się z Tobą skontaktować?", ru: "Как с вами связаться?" },
  kontakt: { de: "E-Mail oder Telefon", en: "Email or phone", pl: "E-mail lub telefon", ru: "E-mail или телефон" },
  notizF: { de: "Was sollen wir vorher wissen?", en: "What should we know beforehand?", pl: "Co powinniśmy wiedzieć wcześniej?", ru: "Что нам стоит знать заранее?" },
  notiz: { de: "Deine Nachricht (optional)", en: "Your message (optional)", pl: "Twoja wiadomość (opcjonalnie)", ru: "Ваше сообщение (необязательно)" },
  skip: { de: "Überspringen", en: "Skip", pl: "Pomiń", ru: "Пропустить" },
  direkt: { de: "Oder direkt:", en: "Or directly:", pl: "Lub bezpośrednio:", ru: "Или напрямую:" },
  mail: { de: "E-Mail", en: "Email", pl: "E-mail", ru: "E-mail" },
  chat: { de: "Chat", en: "Chat", pl: "Czat", ru: "Чат" },
  wirP: { de: "Stefan und Ramon antworten dir persönlich.", en: "Stefan and Ramon reply to you personally.", pl: "Stefan i Ramon odpowiadają osobiście.", ru: "Стефан и Рамон ответят вам лично." },
  senden: { de: "Absenden", en: "Send", pl: "Wyślij", ru: "Отправить" },
  sendet: { de: "Sendet …", en: "Sending …", pl: "Wysyłanie …", ru: "Отправка …" },
  danke: { de: "Danke. Wir melden uns.", en: "Thanks. We'll get back to you.", pl: "Dziękujemy. Odezwiemy się.", ru: "Спасибо. Мы свяжемся с вами." },
  dankeMail: { de: "Wir antworten dir persönlich an {k}, meist am selben Werktag. Schau auch im Spam nach.", en: "We will reply personally to {k}, usually the same working day. Please check your spam folder too.", pl: "Odpowiemy osobiście na {k}, zwykle tego samego dnia roboczego. Sprawdź też spam.", ru: "Мы лично ответим на {k}, обычно в тот же рабочий день. Проверьте и папку «Спам»." },
  dankeTel: { de: "Wir melden uns persönlich unter {k}, meist am selben Werktag.", en: "We will contact you personally at {k}, usually the same working day.", pl: "Odezwiemy się osobiście pod numerem {k}, zwykle tego samego dnia roboczego.", ru: "Мы лично свяжемся с вами по номеру {k}, обычно в тот же рабочий день." },
  fehler: { de: "Das hat nicht geklappt. Bitte prüf Name und Kontakt.", en: "That didn't work. Please check name and contact.", pl: "Nie udało się. Sprawdź imię i kontakt.", ru: "Не получилось. Проверьте имя и контакт." },
};

const TEAM = ["1-5", "6-20", "21-50", "50+"] as const;
const PLAN = ["zettel", "excel", "app", "nix"] as const;
const NEEDS = ["planung", "zeiten", "kontrollen", "lohn", "wechsel", "ki"] as const;
const THEMEN = ["erstgespraech", "wechsel-check", "app-testen", "frage", "support"] as const;

/** Eingabefeld: Platzhalter steht im Feld und wandert beim Antippen klein nach oben links. */
export function Feld({ label, value, onChange, type = "text", autoFocus, name, autoComplete }: { label: string; value: string; onChange: (v: string) => void; type?: string; autoFocus?: boolean; name?: string; autoComplete?: string }) {
  const id = useId();
  return (
    <div className={`af-feld${value ? " is-voll" : ""}`}>
      <input id={id} name={name} type={type} value={value} placeholder=" " autoFocus={autoFocus} autoComplete={autoComplete} onChange={(e) => onChange(e.target.value)} />
      <label htmlFor={id}>{label}</label>
    </div>
  );
}

export default function Anfrage({ seite = false }: { seite?: boolean } = {}) {
  const { lang } = useT();
  const L = (k: string, v?: Record<string, string | number>) => {
    let s = TX[k]?.[lang as Lang] ?? TX[k]?.de ?? k;
    if (v) for (const [a, b] of Object.entries(v)) s = s.replace(`{${a}}`, String(b));
    return s;
  };
  const [offen, setOffenRoh] = useState(seite);
  // Auf der Kontaktseite führt Schließen zur Startseite, sonst klappt das Fenster nur zu.
  const setOffen = (an: boolean) => { if (!an && seite) window.location.href = "/"; else setOffenRoh(an); };
  const [modus, setModus] = useState<"kontakt" | "passt">("kontakt");
  const [schritt, setSchritt] = useState(0);
  const [team, setTeam] = useState("");
  const [plan, setPlan] = useState("");
  const [needs, setNeeds] = useState<string[]>([]);
  const [thema, setThema] = useState("");
  const [name, setName] = useState("");
  const [kontakt, setKontakt] = useState("");
  const [notiz, setNotiz] = useState("");
  const [status, setStatus] = useState<"" | "sendet" | "ok" | "fehler">("");
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const on = (e: Event) => {
      const d = (e as CustomEvent<{ modus?: "kontakt" | "passt"; thema?: string }>).detail || {};
      setModus(d.modus === "passt" ? "passt" : "kontakt");
      setThema(d.thema && (THEMEN as readonly string[]).includes(d.thema) ? d.thema : "");
      setSchritt(d.thema ? 1 : 0);
      setStatus("");
      setOffen(true);
    };
    // Jeder Link auf /kontakt öffnet das Fenster (Stefan, 26.12.2026: Seite raus, Pop-up rein). Neuer Tab bleibt möglich.
    const link = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.('a[href="/kontakt"]');
      if (!a) return;
      e.preventDefault(); e.stopPropagation();
      on(new CustomEvent("stundello:anfrage", { detail: { modus: "kontakt" } }));
    };
    window.addEventListener("stundello:anfrage", on);
    document.addEventListener("click", link, true);
    return () => { window.removeEventListener("stundello:anfrage", on); document.removeEventListener("click", link, true); };
  }, []);

  useEffect(() => {
    if (!offen) return;
    const root = document.documentElement;
    root.style.overflow = "hidden";
    const key = (e: KeyboardEvent) => e.key === "Escape" && setOffen(false);
    document.addEventListener("keydown", key);
    return () => { root.style.overflow = ""; document.removeEventListener("keydown", key); };
  }, [offen]);

  if (!offen) return null;

  const empfehlung = (() => {
    if (team === "1-5" && !needs.includes("ki") && !needs.includes("lohn")) return "free";
    if (needs.includes("ki") || team === "50+") return "ultra";
    return "plus";
  })();

  const schritte = modus === "passt" ? 4 : 3;
  // Bei einer Frage oder einem Problem brauchen wir den Text, sonst ist er freiwillig.
  const textNoetig = thema === "frage" || thema === "support" || thema === "";
  const weiter = () => setSchritt((s) => Math.min(s + 1, schritte));
  const zuHilfe = () => { setModus("kontakt"); setThema("support"); setStatus(""); setSchritt(1); };
  const zuKontakt = () => { setModus("kontakt"); setThema("erstgespraech"); setSchritt(1); };

  const senden = async () => {
    setStatus("sendet");
    const r = await fetch("/api/leads", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        topic: thema || "frage",
        name,
        contact: kontakt,
        page: typeof window !== "undefined" ? window.location.pathname : "",
        source: "anfrage-dialog",
        lang,
        booking: { ...(team ? { team } : {}), ...(needs.length ? { needs } : {}), ...(notiz.trim() ? { note: notiz.trim() } : {}) },
      }),
    }).catch(() => null);
    if (r && r.ok) { setStatus("ok"); setSchritt(schritte); } else setStatus("fehler");
  };

  /** `eins`: ein Tipp wählt und geht weiter, deshalb eine Spitze statt eines Kästchens zum Ankreuzen. */
  const Kachel = ({ on, onClick, children, eins }: { on: boolean; onClick: () => void; children: React.ReactNode; eins?: boolean }) => (
    <button type="button" className={`af-k${on ? " is-on" : ""}${eins ? " is-eins" : ""}`} onClick={onClick}>
      {!eins && <span className="af-kh" aria-hidden>{on ? <svg viewBox="0 0 12 12" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M2.5 6.4l2.3 2.3 4.7-5" /></svg> : null}</span>}
      <span>{children}</span>
      {eins && <svg className="af-weiter" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M9 6l6 6-6 6" /></svg>}
    </button>
  );

  let inhalt: React.ReactNode = null;
  if (modus === "passt") {
    if (schritt === 0) inhalt = (<><h2>{L("q1")}</h2><div className="af-ks">{TEAM.map((x) => <Kachel key={x} eins on={team === x} onClick={() => { setTeam(x); setTimeout(weiter, 180); }}>{x}</Kachel>)}</div></>);
    else if (schritt === 1) inhalt = (<><h2>{L("q2")}</h2><div className="af-ks">{PLAN.map((x) => <Kachel key={x} eins on={plan === x} onClick={() => { setPlan(x); if (x === "app" && !needs.includes("wechsel")) setNeeds([...needs, "wechsel"]); setTimeout(weiter, 180); }}>{L(x)}</Kachel>)}</div></>);
    else if (schritt === 2) inhalt = (<><h2>{L("q3")}</h2><p className="af-hint">{L("mehr")}</p><div className="af-ks">{NEEDS.map((x) => <Kachel key={x} on={needs.includes(x)} onClick={() => setNeeds(needs.includes(x) ? needs.filter((n) => n !== x) : [...needs, x])}>{L(x)}</Kachel>)}</div><div className="af-acts"><button type="button" className="af-go" disabled={!needs.length} onClick={weiter}>{L("weiter")}</button></div></>);
    else inhalt = (
      <div className="af-erg is-empf">
        <p className="af-hint af-chip">{L("empf")}</p>
        <h2>{L(empfehlung)}</h2>
        <p className="af-text">{empfehlung === "free" ? L("freeP") : empfehlung === "plus" ? L("plusP", { p: TEAM_PREIS_EUR_PRO_PERSON ?? "" }) : L("ultraP", { p: ULTRA_PREIS_EUR_PRO_PERSON ?? "" })}</p>
        <div className="af-acts"><Link href={`/register?von=passt-${empfehlung}`} className="af-go" onClick={() => setOffen(false)}>{L("start")}</Link><button type="button" className="af-zweit" onClick={zuKontakt}>{L("sprechen")}</button></div>
      </div>
    );
  } else {
    if (status === "ok") inhalt = (<div className="af-erg"><span className="af-okring" aria-hidden><svg viewBox="0 0 12 12" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M2.5 6.4l2.3 2.3 4.7-5" /></svg></span><h2>{L("danke")}</h2><p className="af-text">{L(kontakt.includes("@") ? "dankeMail" : "dankeTel", { k: kontakt.trim() })}</p><div className="af-acts"><button type="button" className="af-go" onClick={() => setOffen(false)}>{L("schliessen")}</button></div></div>);
    else if (schritt === 0) inhalt = (<><h2>{L("worum")}</h2><div className="af-ks">{THEMEN.map((x) => <Kachel key={x} eins on={thema === x} onClick={() => { setThema(x); setTimeout(weiter, 180); }}>{L(`t-${x}`)}</Kachel>)}</div>
      <p className="af-direkt"><span>{L("direkt")}</span><a href={`https://wa.me/${WHATSAPP_NUMMER}`} target="_blank" rel="noopener noreferrer">WhatsApp</a><a href={`mailto:${KONTAKT_MAIL}`}>{L("mail")}</a><button type="button" onClick={() => { setOffenRoh(false); openSiteChat(); }}>{L("chat")}</button></p></>);
    else if (schritt === 1) inhalt = (<form onSubmit={(e) => { e.preventDefault(); if (notiz.trim() || !textNoetig) weiter(); }}><h2>{L(thema === "support" ? "hilfeF" : textNoetig ? "frageF" : "notizF")}</h2><div className="af-felder"><div className={`af-feld${notiz ? " is-voll" : ""}`}><textarea id="af-notiz" rows={4} maxLength={1200} autoFocus placeholder={L(textNoetig ? "nachricht" : "notiz")} aria-label={L("nachricht")} value={notiz} onChange={(e) => setNotiz(e.target.value)} /></div></div><div className="af-acts"><button type="submit" className="af-go" disabled={textNoetig && !notiz.trim()}>{notiz.trim() || textNoetig ? L("weiter") : L("skip")}</button></div></form>);
    else inhalt = (<form onSubmit={(e) => { e.preventDefault(); if (name.trim() && kontakt.trim()) senden(); }}><h2>{L("wie")}</h2><div className="af-felder"><Feld label={L("name")} value={name} onChange={setName} autoFocus name="name" autoComplete="name" /><Feld label={L("kontakt")} value={kontakt} onChange={setKontakt} name="contact" autoComplete="email" /></div>{status === "fehler" && <p className="af-err">{L("fehler")}</p>}<div className="af-acts"><button type="submit" className="af-go" disabled={!name.trim() || !kontakt.trim() || status === "sendet"}>{status === "sendet" ? L("sendet") : L("senden")}</button></div></form>);
  }

  const fortschritt = Math.min(1, (schritt + (status === "ok" ? 1 : 0)) / schritte);
  return (
    <div className="af af-voll" role="dialog" aria-modal="true" aria-label={modus === "passt" ? L("passtH") : L("kontaktH")}>
      <span className="af-fluss" aria-hidden><i /><i /><i /></span>
      <div ref={box} className="af-box" onClick={(e) => e.stopPropagation()}>
        <div className="af-kopf">
          <span className="af-bar" aria-hidden><i style={{ transform: `scaleX(${Math.max(0.06, fortschritt)})` }} /></span>
          <span className="af-titel"><Logo size={24} /></span>
          <button type="button" className="af-support" onClick={zuHilfe} aria-label={L("t-support")}><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden><rect x="3" y="5" width="18" height="14" rx="3" /><path d="M4 7.5l8 6 8-6" /></svg><span>Support</span></button>
          {schritt > 0 && status !== "ok" && <button type="button" className="af-ico" aria-label={L("zurueck")} onClick={() => setSchritt(schritt - 1)}><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M15 18l-6-6 6-6" /></svg></button>}
          <button type="button" className="af-ico" aria-label={L("schliessen")} onClick={() => setOffen(false)}><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg></button>
        </div>
        <div className="af-in" key={`${modus}-${schritt}-${status}`}>
          {status !== "ok" && !(modus === "passt" && schritt === 3) && <p className="af-nr">{schritt + 1} / 3</p>}
          {inhalt}
        </div>
        <p className="af-wir">{/* eslint-disable-next-line @next/next/no-img-element */}<img src="/images/stefan-480w.webp" alt="Stefan" width={28} height={28} />{/* eslint-disable-next-line @next/next/no-img-element */}<img src="/images/ramon-960w.webp" alt="Ramon" width={28} height={28} /><span>{L("wirP")}</span></p>
      </div>
    </div>
  );
}
