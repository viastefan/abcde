"use client";

import { useEffect, useRef, useState } from "react";
import Sheet from "./Sheet";
import { useT } from "@/lib/i18n/client";
import { everyActive } from "@/lib/active";
import css from "./farstart.module.css";

/**
 * „Du bist nicht am Objekt. Was ist los?" (Stefan, 29.12.2026). Der Server startet die Schicht nur am Objekt
 * (lib/startgate). Dieses Blatt fragt mit fertigen Antworten nach und zeigt je Antwort genau einen Weg:
 * warten, Punkt richtigstellen, Leitung fragen oder ein anderes Objekt wählen. Gestartet wird immer mit einem Tipp.
 * App: FarStartSheet.swift, Android: FarStart.kt.
 */
export type FarInfo = {
  reason: "too-far" | "need-location" | "not-today";
  label: string;
  site?: string;
  distanceM?: number;
  limitM?: number;
  lead?: boolean;
  /** Tag des geplanten Einsatzes (not-today). */
  date?: string;
};
type Why = "unterwegs" | "punkt" | "woanders" | "objekt";
type Geo = { lat: number; lng: number; accuracy?: number };

export const farText = (m: number) => (m < 950 ? `${Math.max(10, Math.round(m / 10) * 10)} m` : `${(m / 1000).toFixed(m < 9950 ? 1 : 0).replace(".", ",")} km`);

export default function FarStart({ info, busy, onClose, onStart, onOther, onNotify, onPlan, freshGeo }: {
  info: FarInfo | null;
  busy: boolean;
  onClose: () => void;
  /** Noch einmal starten: ohne Grund (Punkt gesetzt, Freigabe da, Standort an) oder mit eigenem Grund (Leitung). */
  onStart: (far?: { why: Why; note?: string }, opts?: { unplanned?: boolean }) => void;
  onOther: () => void;
  /** „Sag mir Bescheid, wenn ich da bin." */
  onNotify: () => void;
  onPlan: () => void;
  freshGeo: () => Promise<Geo | undefined>;
}) {
  const { t, locale } = useT();
  const [why, setWhy] = useState<Why | null>(null);
  const [note, setNote] = useState("");
  const [state, setState] = useState<"" | "work" | "asked" | "frei" | "nein" | "pinned">("");
  const [fail, setFail] = useState("");
  const [by, setBy] = useState("");
  const asked = useRef("");

  useEffect(() => {
    if (!info) return;
    setWhy(null); setNote(""); setState(""); setFail(""); setBy(""); asked.current = "";
    // Liegt von vorhin schon eine Bitte bei der Leitung, steht ihr Stand gleich da.
    if (info.reason === "too-far" && !info.lead) void look();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [info]);

  async function look() {
    const d = (await fetch("/api/shifts/release", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null)) as { mine?: { id: string; site: string; status: string; why: Why; byName?: string; usedAt?: string } | null } | null;
    const m = d?.mine;
    if (!m || !info || m.site.toLowerCase() !== (info.site || info.label).toLowerCase() || m.usedAt) return;
    asked.current = m.id;
    setWhy(m.why);
    setBy(m.byName || "");
    setState(m.status === "frei" ? "frei" : m.status === "nein" ? "nein" : "asked");
  }
  // Solange die Bitte offen ist und jemand hinsieht, alle 8 Sekunden nachsehen.
  useEffect(() => {
    if (state !== "asked" || !info) return;
    const id = everyActive(() => void look(), 8000, true);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, info]);

  async function ask() {
    if (!info || !why) return;
    setState("work"); setFail("");
    const geo = await freshGeo();
    const r = await fetch("/api/shifts/release", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ site: info.site || info.label, why, note: note.trim() || undefined, geo }) }).catch(() => null);
    const d = r ? await r.json().catch(() => ({})) : {};
    if (!r?.ok) { setState(""); setFail(d.error || t("weit.fail")); return; }
    asked.current = d.release?.id || "";
    setState("asked");
  }
  async function pin() {
    if (!info) return;
    setState("work"); setFail("");
    const geo = await freshGeo();
    if (!geo) { setState(""); setFail(t("weit.noGeo")); return; }
    const r = await fetch("/api/shifts/release", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ site: info.site || info.label, pin: true, geo }) }).catch(() => null);
    const d = r ? await r.json().catch(() => ({})) : {};
    if (!r?.ok) { setState(""); setFail(d.error || t("weit.fail")); return; }
    setState("pinned");
  }

  if (!info) return <Sheet open={false} onClose={onClose} label="">{null}</Sheet>;
  const site = info.site || info.label;
  const working = busy || state === "work";

  if (info.reason === "need-location") {
    return (
      <Sheet open onClose={onClose} label={t("weit.loc.title")}>
        <div className={css.blatt}>
          <Pfeil />
          <h2>{t("weit.loc.title")}</h2>
          <p className={css.sub}>{t("weit.loc.sub")}</p>
          <div className={css.fuss}><button type="button" className={css.go} disabled={working} onClick={() => onStart()}>{t("weit.loc.again")}</button></div>
        </div>
      </Sheet>
    );
  }
  if (info.reason === "not-today") {
    const day = info.date ? new Date(`${info.date}T12:00:00Z`).toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }) : "";
    return (
      <Sheet open onClose={onClose} label={t("weit.day.title", { day })}>
        <div className={css.blatt}>
          <h2>{t("weit.day.title", { day })}</h2>
          <p className={css.sub}>{t("weit.day.sub")}</p>
          <div className={css.fuss}>
            <button type="button" className={css.go} onClick={onPlan}>{t("weit.day.plan")}</button>
            <button type="button" className={css.leise} disabled={working} onClick={() => onStart(undefined, { unplanned: true })}>{t("weit.day.now", { site })}</button>
          </div>
        </div>
      </Sheet>
    );
  }

  const answers: { id: Why; label: string }[] = [
    { id: "unterwegs", label: t("weit.a.unterwegs") },
    { id: "punkt", label: t("weit.a.punkt") },
    { id: "woanders", label: t("weit.a.woanders") },
    { id: "objekt", label: t("weit.a.objekt") },
  ];
  const settled = state === "asked" || state === "frei" || state === "nein" || state === "pinned";

  return (
    <Sheet open onClose={onClose} label={t("weit.title", { d: farText(info.distanceM || 0), site })}>
      <div className={css.blatt}>
        <div className={css.weg} aria-hidden>
          <span><i />{t("weit.you")}</span>
          <em><b>{farText(info.distanceM || 0)}</b></em>
          <span data-ziel><i />{site}</span>
        </div>
        <h2>{t(state === "frei" || state === "pinned" ? "weit.t.go" : state === "asked" ? "weit.t.wait" : info.limitM && info.limitM < 1000 ? "weit.subNear" : "weit.sub")}</h2>
        {!why && <p className={css.sub}>{t("weit.ask")}</p>}

        {/* Nach der Wahl bleibt nur die gewählte Antwort stehen: ein Tipp darauf zeigt wieder alle. */}
        {!settled && (
          <div className={css.liste} role="radiogroup" aria-label={t("weit.ask")}>
            {answers.filter((a) => !why || a.id === why).map((a) => (
              <button key={a.id} type="button" role="radio" aria-checked={why === a.id} disabled={working} onClick={() => { setWhy(why === a.id ? null : a.id); setFail(""); }}>
                <i aria-hidden />
                <span>{a.label}</span>
                {why === a.id && <em>{t("weit.change")}</em>}
              </button>
            ))}
          </div>
        )}

        {why === "woanders" && !settled && (
          <textarea className={css.feld} rows={2} maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} placeholder={t("weit.note")} aria-label={t("weit.note")} />
        )}

        {why && <p className={css.hin} data-art={state || "frage"} aria-live="polite">
          {state === "asked" ? t("weit.s.asked")
            : state === "frei" ? t("weit.s.frei", { name: by || t("weit.lead") })
            : state === "nein" ? t("weit.s.nein", { name: by || t("weit.lead") })
            : state === "pinned" ? t("weit.s.pinned", { site })
            : why === "unterwegs" ? t("weit.h.unterwegs")
            : why === "objekt" ? t("weit.h.objekt")
            : why === "punkt" ? t(info.lead ? "weit.h.punktLead" : "weit.h.punkt", { site })
            : t(info.lead ? "weit.h.woandersLead" : "weit.h.woanders")}
        </p>}
        {fail && <p className={css.fehler} role="alert">{fail}</p>}

        <div className={css.fuss}>
          {state === "frei" || state === "pinned" ? (
            <button type="button" className={css.go} disabled={working} onClick={() => onStart()}>{t("weit.b.start")}</button>
          ) : state === "asked" ? (
            <button type="button" className={css.leise} onClick={onClose}>{t("weit.b.wait")}</button>
          ) : state === "nein" ? (
            <button type="button" className={css.go} onClick={onNotify}>{t("weit.b.notify")}</button>
          ) : why === "unterwegs" ? (
            <button type="button" className={css.go} onClick={onNotify}>{t("weit.b.notify")}</button>
          ) : why === "objekt" ? (
            <button type="button" className={css.go} onClick={onOther}>{t("weit.b.other")}</button>
          ) : why === "punkt" ? (
            <button type="button" className={css.go} disabled={working} onClick={() => void (info.lead ? pin() : ask())}>{t(info.lead ? "weit.b.pin" : "weit.b.ask")}</button>
          ) : why === "woanders" ? (
            <button type="button" className={css.go} disabled={working} onClick={() => (info.lead ? onStart({ why: "woanders", note: note.trim() || undefined }) : void ask())}>{t(info.lead ? "weit.b.startWhy" : "weit.b.ask")}</button>
          ) : null}
        </div>
      </div>
    </Sheet>
  );
}

function Pfeil() {
  return (
    <div className={css.zeichen} aria-hidden>
      <svg viewBox="0 0 24 24" width="26" height="26"><path d="M20.3 3.2 3.9 10.1c-.9.4-.8 1.7.1 1.9l6.3 1.7 1.7 6.3c.2.9 1.5 1 1.9.1l6.9-16.4c.2-.4-.1-.7-.5-.5Z" fill="currentColor" /></svg>
    </div>
  );
}
