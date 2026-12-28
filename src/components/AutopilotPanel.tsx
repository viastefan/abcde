"use client";

/**
 * Autopilot bei Ausfall (Stefan, 15.12.2026): Was soll passieren, wenn sich
 * jemand krank meldet? Nichts, Ersatz vorschlagen (Plus) oder selbst umplanen
 * (Ultra). Darunter jeder Ausfall mit allen Einsätzen: wer fehlt, wer übernimmt,
 * warum genau diese Person. Ein Tipp tauscht, ein Tipp nimmt alles zurück.
 * `today`: nur die Karte für „Heute", und nur wenn gerade jemand ausfällt.
 */
import { useCallback, useEffect, useState } from "react";
import type { AutopilotEvent, Move } from "@/lib/autopilot";
import { useT } from "@/lib/i18n/client";
import type { SickMode } from "@/lib/types";
import Avatar from "./Avatar";
import Iris from "./Iris";
import { MARKET_ON } from "@/lib/market-switch";
import MarketCover from "./MarketCover";
import ObjectIcon from "./ObjectIcon";

type Person = { name: string; email: string; avatarUrl?: string };
type Data = { mode: SickMode; weekPlan: boolean; tarif: "free" | "team" | "ultra"; canSet: boolean; today: string; events: AutopilotEvent[]; people: Person[] };
const MODES: { id: SickMode; needs: "free" | "team" | "ultra" }[] = [
  { id: "aus", needs: "free" },
  { id: "vorschlag", needs: "team" },
  { id: "auto", needs: "ultra" },
];
const RANK = { free: 0, team: 1, ultra: 2 };
const first = (n: string) => n.split(" ")[0];
const send = (url: string, method: string, body: unknown) => fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);

export default function AutopilotPanel({ today = false }: { today?: boolean }) {
  const { t, locale } = useT();
  const [d, setD] = useState<Data | null>(null);
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const [swap, setSwap] = useState("");

  const load = useCallback(async () => {
    const res = await fetch("/api/autopilot", { cache: "no-store" }).catch(() => null);
    if (res?.ok) setD(await res.json());
  }, []);
  useEffect(() => {
    void load();
    const again = () => void load();
    const names = ["schifta:live-tick", "schifta:absences-changed", "schifta:assignments-changed"];
    names.forEach((n) => window.addEventListener(n, again));
    return () => names.forEach((n) => window.removeEventListener(n, again));
  }, [load]);

  if (!d) return null;
  const face = (email?: string) => d.people.find((p) => p.email === email);
  const day = (iso: string) => (iso === d.today ? t("ap.today") : new Date(`${iso}T12:00:00`).toLocaleDateString(locale, { weekday: "short", day: "numeric", month: "short" }));

  async function act(body: Record<string, unknown>, key: string) {
    setBusy(key);
    setErr("");
    const res = await send("/api/autopilot", "POST", body);
    if (!res?.ok) setErr((await res?.json().catch(() => null))?.error || t("sd.failed"));
    setSwap("");
    await load();
    setBusy("");
    window.dispatchEvent(new Event("schifta:schedule-changed"));
  }
  async function setting(body: Record<string, unknown>, key: string) {
    setBusy(key);
    setErr("");
    const res = await send("/api/automations", "PUT", body);
    if (!res?.ok) setErr((await res?.json().catch(() => null))?.error || t("sd.failed"));
    await load();
    setBusy("");
  }

  const open = (e: AutopilotEvent) => !e.undoneAt && e.to >= d.today && e.moves.some((m) => m.entry.date >= d.today);
  const live = d.events.filter(open);
  const past = d.events.filter((e) => !open(e));
  if (today && !live.length) return null;

  const move = (e: AutopilotEvent, m: Move) => {
    const who = face(m.toEmail);
    const key = `${e.id}:${m.id}`;
    const site = m.entry.label || m.entry.title;
    const gone = m.entry.date < d.today;
    return (
      <li key={m.id} className={`ap-move is-${m.state}`}>
        <div className="ap-what">
          <ObjectIcon name={site} size={44} />
          <p className="min-w-0"><b>{site}</b>{day(m.entry.date)}, {m.entry.startTime}{m.entry.endTime ? `–${m.entry.endTime}` : ""}</p>
        </div>
        <svg className="ap-arrow" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M4 12h15M13 6l6 6-6 6" /></svg>
        <div className="ap-who">
          {m.toName && m.state !== "zurueck" ? (
            <>
              <Avatar name={m.toName} email={m.toEmail} avatarUrl={who?.avatarUrl} size={44} />
              <p className="min-w-0"><b>{first(m.toName)}</b>{m.state === "markt" ? t("ap.marketDone") : (m.reasons || []).slice(0, 2).join(", ")}</p>
            </>
          ) : (
            <p className="min-w-0"><b>{m.state === "zurueck" ? first(m.fromName) : t("ap.nobody")}</b>{m.state === "zurueck" ? t("ap.back") : m.gigId ? t("ap.marketWait") : t("ap.pick")}</p>
          )}
        </div>
        {!gone && !e.undoneAt && m.state !== "zurueck" && m.state !== "markt" && (
          <div className="ap-do">
            {m.state === "vorschlag" && <button type="button" className="is-main" disabled={Boolean(busy)} onClick={() => void act({ action: "confirm", event: e.id, move: m.id }, key)}>{t("ap.take")}</button>}
            <button type="button" disabled={Boolean(busy)} aria-expanded={swap === key} onClick={() => setSwap(swap === key ? "" : key)}>{m.state === "offen" ? t("ap.choose") : t("ap.other")}</button>
          </div>
        )}
        {MARKET_ON && !gone && !e.undoneAt && !m.gigId && m.entry.endTime && (m.state === "offen" || swap === key) && (
          <MarketCover need={{ site, date: m.entry.date, start: m.entry.startTime, end: m.entry.endTime, event: e.id, move: m.id }} auto={m.state === "offen"} onDone={() => void load()} />
        )}
        {swap === key && (
          <div className="ap-pick">
            {[...m.others, ...d.people.filter((p) => p.email !== e.personEmail && p.email !== m.toEmail && !m.others.some((o) => o.email.toLowerCase() === p.email)).map((p) => ({ ...p, reasons: [] as string[] }))]
              .filter((p) => p.email.toLowerCase() !== m.toEmail)
              .slice(0, 12)
              .map((p) => (
                <button key={p.email} type="button" disabled={Boolean(busy)} onClick={() => void act({ action: "confirm", event: e.id, move: m.id, email: p.email }, key)}>
                  <Avatar name={p.name} email={p.email} avatarUrl={face(p.email.toLowerCase())?.avatarUrl} size={34} />
                  <span><b>{first(p.name)}</b>{p.reasons[0] || (m.declined.includes(p.email.toLowerCase()) ? t("ap.declined") : t("ap.ask"))}</span>
                </button>
              ))}
          </div>
        )}
      </li>
    );
  };

  const event = (e: AutopilotEvent) => {
    const left = e.moves.filter((m) => m.state === "vorschlag").length;
    const none = e.moves.filter((m) => m.state === "offen").length;
    const done = e.moves.some((m) => m.state === "gebucht" && m.entry.date >= d.today);
    const when = (e.from === e.to ? day(e.from) : `${day(e.from)} ${t("absence.until")} ${day(e.to)}`).replace(/\.$/, "");
    const state = left ? t("ap.ready") : none ? t("ap.open", { n: none }) : t("ap.allSet");
    // Auf „Heute" nur noch eine Zeile, sobald alles besetzt ist.
    if (today && !left && !none)
      return (
        <button key={e.id} type="button" className="ap-event ap-line" onClick={() => window.dispatchEvent(new CustomEvent("schifta:go", { detail: { section: "assign" } }))}>
          <Avatar name={e.personName} email={e.personEmail} avatarUrl={face(e.personEmail)?.avatarUrl} size={48} noMenu />
          <span className="min-w-0 flex-1"><b>{t("ap.out", { name: first(e.personName) })}</b>{when}. {state}</span>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M9 5l7 7-7 7" /></svg>
        </button>
      );
    return (
      <article key={e.id} className="ap-event">
        <header>
          <Avatar name={e.personName} email={e.personEmail} avatarUrl={face(e.personEmail)?.avatarUrl} size={56} />
          <div className="min-w-0 flex-1">
            <h3>{t("ap.out", { name: first(e.personName) })}</h3>
            <p>{when}. {state}</p>
          </div>
        </header>
        <ul>{e.moves.map((m) => move(e, m))}</ul>
        {(left > 1 || done) && (
          <footer>
            {left > 1 && <button type="button" className="is-main" disabled={Boolean(busy)} onClick={() => void act({ action: "confirm", event: e.id }, e.id)}>{t("ap.takeAll", { n: left })}</button>}
            {done && <button type="button" disabled={Boolean(busy)} onClick={() => void act({ action: "undo", event: e.id }, e.id)}>{t("ap.undo")}</button>}
          </footer>
        )}
      </article>
    );
  };

  if (today) return <div className="ap is-today">{live.slice(0, 2).map(event)}{err && <p className="sd-err" role="alert">{err}</p>}</div>;

  return (
    <div className="ap">
      <section className="ap-set">
        <div className="ap-lead">
          <Iris size={84} />
          <h3>{t("ap.title")} <span>{t("ap.lead")}</span></h3>
        </div>
        <div className="ap-modes" role="radiogroup" aria-label={t("ap.title")}>
          {MODES.map((m) => {
            const locked = RANK[d.tarif] < RANK[m.needs];
            return (
              <button
                key={m.id}
                type="button"
                role="radio"
                aria-checked={d.mode === m.id}
                disabled={!d.canSet || Boolean(busy)}
                className={d.mode === m.id ? "is-on" : ""}
                onClick={() => (locked ? window.dispatchEvent(new Event("schifta:plans")) : void setting({ sickMode: m.id }, m.id))}
              >
                <i aria-hidden>{d.mode === m.id && <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>}</i>
                <b>{t(`ap.m.${m.id}`)}{m.needs !== "free" && <em className={`tarif-tag is-${m.needs}`}>{m.needs === "team" ? "Plus" : "Ultra"}</em>}</b>
                <span>{t(`ap.m.${m.id}Sub`)}</span>
              </button>
            );
          })}
        </div>
        <button type="button" role="switch" aria-checked={d.weekPlan} className="ap-week" disabled={!d.canSet || Boolean(busy)} onClick={() => (d.tarif !== "ultra" ? window.dispatchEvent(new Event("schifta:plans")) : void setting({ weekPlan: !d.weekPlan }, "week"))}>
          <span className="min-w-0 flex-1"><b>{t("ap.week")}<em className="tarif-tag is-ultra">Ultra</em></b>{t("ap.weekSub")}</span>
          <i aria-hidden />
        </button>
        {!d.canSet && <p className="ap-note">{t("ap.ownerOnly")}</p>}
        {err && <p className="sd-err" role="alert">{err}</p>}
      </section>
      {live.map(event)}
      {past.length > 0 && (
        <details className="ap-old">
          <summary>{t("ap.history")}</summary>
          {past.slice(0, 12).map((e) => (
            <p key={e.id}><b>{e.personName}</b>, {(e.to !== e.from ? `${day(e.from)} ${t("absence.until")} ${day(e.to)}` : day(e.from)).replace(/\.$/, "")}. {e.undoneAt ? t("ap.undone") : e.moves.filter((m) => m.toName).map((m) => `${m.entry.label || m.entry.title}: ${first(m.toName!)}`).join(", ") || t("ap.nobody")}</p>
          ))}
        </details>
      )}
    </div>
  );
}
