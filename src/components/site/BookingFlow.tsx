"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useT } from "@/lib/i18n/client";

/**
 * Gespräch buchen im Typeform-Stil (Stefan, 13.12.2026, 22:30 Uhr): eine
 * Frage je Schritt, groß und ruhig, Enter geht weiter. Schritt 3 ist ein
 * Kalender mit Werktagen und Uhrzeiten (Europe/Berlin). Gesendet wird an
 * /api/leads (Thema „erstgespraech“) mit Wunschtermin; bestätigt wird
 * persönlich per Mail — die Seite verspricht nichts, was sie nicht weiß.
 */
type Step = "team" | "needs" | "when" | "who" | "done";
const STEPS: Step[] = ["team", "needs", "when", "who", "done"];
const TEAMS = ["1-5", "6-20", "21-50", "50+"] as const;
const NEEDS = ["planung", "zeiten", "kontrollen", "lohn", "wechsel", "ki"] as const;
const TIMES: [number, number][] = [
  [9, 0],
  [10, 0],
  [11, 0],
  [13, 30],
  [15, 0],
  [16, 30],
];

/** Uhrzeit in Berlin → ISO (UTC), unabhängig von der Zeitzone des Geräts. */
function berlinISO(y: number, m: number, d: number, h: number, mi: number): string {
  const guess = Date.UTC(y, m, d, h, mi);
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Europe/Berlin",
    hour12: false,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(new Date(guess));
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const asBerlin = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour") % 24, get("minute"));
  return new Date(guess - (asBerlin - guess)).toISOString();
}

function workdays(n: number): Date[] {
  const out: Date[] = [];
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  while (out.length < n) {
    d.setDate(d.getDate() + 1);
    const wd = d.getDay();
    const md = `${d.getMonth() + 1}-${d.getDate()}`;
    // Feste Feiertage (bundesweit + Bayern) und Heiligabend/Silvester frei.
    const frei = ["1-1", "1-6", "5-1", "8-15", "10-3", "11-1", "12-24", "12-25", "12-26", "12-31"].includes(md);
    if (wd !== 0 && wd !== 6 && !frei) out.push(new Date(d));
  }
  return out;
}

function icsFile(slotIso: string, title: string, text: string): string {
  const s = new Date(slotIso);
  const e = new Date(s.getTime() + 20 * 60_000);
  const f = (x: Date) => x.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Stundello//Gespraech//DE",
    "BEGIN:VEVENT",
    `UID:${f(s)}-stundello@stundello.de`,
    `DTSTAMP:${f(new Date())}`,
    `DTSTART:${f(s)}`,
    `DTEND:${f(e)}`,
    `SUMMARY:${title}`,
    `DESCRIPTION:${text}`,
    "STATUS:TENTATIVE",
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");
}

export default function BookingFlow({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t, lang } = useT();
  const [step, setStep] = useState<Step>("team");
  const [team, setTeam] = useState("");
  const [needs, setNeeds] = useState<string[]>([]);
  const [day, setDay] = useState<number | null>(null);
  const [slot, setSlot] = useState("");
  const [name, setName] = useState("");
  const [company, setCompany] = useState("");
  const [contact, setContact] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const firstInput = useRef<HTMLInputElement | null>(null);
  const days = useMemo(() => (open ? workdays(10) : []), [open]);
  const locale = lang === "de" ? "de-DE" : lang === "pl" ? "pl-PL" : lang === "ru" ? "ru-RU" : "en-GB";

  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    if (!open) return;
    setStep("team");
    setError("");
    const esc = (e: KeyboardEvent) => e.key === "Escape" && closeRef.current();
    window.addEventListener("keydown", esc);
    document.documentElement.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", esc);
      document.documentElement.style.overflow = "";
    };
  }, [open]);
  useEffect(() => {
    if (step === "who") window.setTimeout(() => firstInput.current?.focus(), 350);
  }, [step]);
  // Wie bei Typeform: Buchstaben-Tasten wählen die Antwort.
  useEffect(() => {
    if (!open || (step !== "team" && step !== "needs")) return;
    const on = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const i = e.key.toUpperCase().charCodeAt(0) - 65;
      if (e.key.length !== 1 || i < 0) return;
      if (step === "team" && i < TEAMS.length) {
        setTeam(TEAMS[i]);
        window.setTimeout(() => setStep("needs"), 260);
      }
      if (step === "needs" && i < NEEDS.length) {
        const x = NEEDS[i];
        setNeeds((v) => (v.includes(x) ? v.filter((y) => y !== x) : [...v, x]));
      }
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, [open, step]);

  if (!open || typeof document === "undefined") return null;
  const idx = STEPS.indexOf(step);
  const go = (s: Step) => {
    setError("");
    setStep(s);
  };
  const contactOk = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(contact.trim()) || /^\+?[\d\s/()-]{6,}$/.test(contact.trim());
  const canNext = step === "team" ? !!team : step === "needs" ? needs.length > 0 : step === "when" ? !!slot : step === "who" ? name.trim().length > 1 && contactOk : false;
  const slotLabel = slot
    ? new Date(slot).toLocaleString(locale, { timeZone: "Europe/Berlin", weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })
    : "";

  async function submit() {
    setBusy(true);
    setError("");
    const res = await fetch("/api/leads", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        topic: "erstgespraech",
        lang,
        name: name.trim(),
        contact: contact.trim(),
        page: window.location.pathname,
        booking: { slot, team, needs, company: company.trim() },
      }),
    }).catch(() => null);
    setBusy(false);
    if (!res?.ok) {
      const d = (await res?.json().catch(() => null)) as { error?: string } | null;
      setError(d?.error || t("site.bk.fail"));
      return;
    }
    go("done");
  }

  function next() {
    if (!canNext || busy) return;
    if (step === "who") void submit();
    else go(STEPS[idx + 1]);
  }

  const ics = slot ? `data:text/calendar;charset=utf-8,${encodeURIComponent(icsFile(slot, t("site.bk.icsTitle"), t("site.bk.icsText")))}` : "";

  return createPortal(
    <div className="bk-root" role="dialog" aria-modal="true" aria-label={t("site.bk.label")}>
      <div className="bk-bar" aria-hidden>
        <span style={{ width: `${(Math.min(idx, 4) / 4) * 100}%` }} />
      </div>
      <div className="bk-top">
        {idx > 0 && step !== "done" ? (
          <button type="button" onClick={() => go(STEPS[idx - 1])} className="bk-icon" aria-label={t("site.bk.back")}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M15 5l-7 7 7 7" />
            </svg>
          </button>
        ) : (
          <span />
        )}
        <button type="button" onClick={onClose} className="bk-icon" aria-label={t("site.bk.close")}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden>
            <path d="M6 6l12 12M18 6 6 18" />
          </svg>
        </button>
      </div>

      <form
        className="bk-body"
        key={step}
        onSubmit={(e) => {
          e.preventDefault();
          next();
        }}
      >
        {step !== "done" && <p className="bk-count">{idx + 1} / 4</p>}

        {step === "team" && (
          <>
            <h2 className="bk-q">
              {t("site.bk.team")} <span className="lead-soft">{t("site.bk.teamSoft")}</span>
            </h2>
            <div className="bk-opts">
              {TEAMS.map((x, i) => (
                <button
                  key={x}
                  type="button"
                  className={`bk-opt ${team === x ? "is-on" : ""}`}
                  onClick={() => {
                    setTeam(x);
                    window.setTimeout(() => go("needs"), 260);
                  }}
                >
                  <kbd>{String.fromCharCode(65 + i)}</kbd>
                  {t(`site.bk.size.${x}`)}
                </button>
              ))}
            </div>
          </>
        )}

        {step === "needs" && (
          <>
            <h2 className="bk-q">
              {t("site.bk.needs")} <span className="lead-soft">{t("site.bk.needsSoft")}</span>
            </h2>
            <div className="bk-opts bk-opts-2">
              {NEEDS.map((x, i) => {
                const on = needs.includes(x);
                return (
                  <button key={x} type="button" aria-pressed={on} className={`bk-opt ${on ? "is-on" : ""}`} onClick={() => setNeeds((v) => (on ? v.filter((y) => y !== x) : [...v, x]))}>
                    <kbd>{String.fromCharCode(65 + i)}</kbd>
                    {t(`site.bk.need.${x}`)}
                  </button>
                );
              })}
            </div>
          </>
        )}

        {step === "when" && (
          <>
            <h2 className="bk-q">
              {t("site.bk.when")} <span className="lead-soft">{t("site.bk.whenSoft")}</span>
            </h2>
            <div className="bk-days" role="group" aria-label={t("site.bk.day")}>
              {days.map((d, i) => (
                <button key={i} type="button" aria-pressed={day === i} className={`bk-day ${day === i ? "is-on" : ""}`} onClick={() => { setDay(i); setSlot(""); }}>
                  <span className="bk-wd">{d.toLocaleDateString(locale, { weekday: "short" })}</span>
                  <span className="bk-dn">{d.getDate()}</span>
                  <span className="bk-mo">{d.toLocaleDateString(locale, { month: "short" })}</span>
                </button>
              ))}
            </div>
            {day !== null && (
              <div className="bk-times" role="group" aria-label={t("site.bk.time")}>
                {TIMES.map(([h, mi]) => {
                  const d = days[day];
                  const iso = berlinISO(d.getFullYear(), d.getMonth(), d.getDate(), h, mi);
                  return (
                    <button key={iso} type="button" aria-pressed={slot === iso} className={`bk-time ${slot === iso ? "is-on" : ""}`} onClick={() => setSlot(iso)}>
                      {String(h).padStart(2, "0")}:{String(mi).padStart(2, "0")}
                    </button>
                  );
                })}
              </div>
            )}
            <p className="bk-note">{t("site.bk.tz")}</p>
          </>
        )}

        {step === "who" && (
          <>
            <h2 className="bk-q">
              {t("site.bk.who")} <span className="lead-soft">{t("site.bk.whoSoft", { when: slotLabel })}</span>
            </h2>
            <div className="bk-fields">
              <label className="bk-field">
                <span>{t("site.bk.name")}</span>
                <input ref={firstInput} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" maxLength={80} />
              </label>
              <label className="bk-field">
                <span>{t("site.bk.company")}</span>
                <input value={company} onChange={(e) => setCompany(e.target.value)} autoComplete="organization" maxLength={80} />
              </label>
              <label className="bk-field">
                <span>{t("site.bk.contact")}</span>
                <input value={contact} onChange={(e) => setContact(e.target.value)} autoComplete="email" inputMode="email" maxLength={120} />
              </label>
            </div>
          </>
        )}

        {step === "done" && (
          <div className="bk-done">
            <span className="bk-check" aria-hidden>
              <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M5 12.5l4.5 4.5L19 7.5" />
              </svg>
            </span>
            <h2 className="bk-q">
              {t("site.bk.done")} <span className="lead-soft">{t("site.bk.doneSoft", { when: slotLabel })}</span>
            </h2>
            <div className="mt-8 flex flex-wrap gap-2">
              <a href={ics} download="stundello-gespraech.ics" className="bk-next">
                {t("site.bk.ics")}
              </a>
              <button type="button" onClick={onClose} className="bk-ghost">
                {t("site.bk.close")}
              </button>
            </div>
          </div>
        )}

        {error && (
          <p role="alert" className="bk-error">
            {error}
          </p>
        )}

        {step !== "done" && step !== "team" && (
          <div className="bk-actions">
            <button type="submit" disabled={!canNext || busy} className="bk-next">
              {busy ? t("site.bk.sending") : step === "who" ? t("site.bk.send") : t("site.bk.next")}
            </button>
            <span className="bk-hint" aria-hidden>
              {t("site.bk.enter")}
            </span>
          </div>
        )}
      </form>
    </div>,
    document.body,
  );
}
