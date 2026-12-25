"use client";

/**
 * Plus-Blatt wie in der App (Stefan, 15.12.2026): oben ein echtes Eingabefeld
 * für Nello, darunter große Kacheln mit 3D-Zeichen. Was zuerst kommt, hängt an
 * der Seite, auf der man gerade ist (gleiche Reihenfolge wie HeaderPlus.swift).
 * Meldet die Seite eine eigene Aktion an (Hochladen, Neues Objekt …), steht sie
 * breit ganz oben. Am Handy ein Blatt von unten, am Desktop klappt es direkt
 * unter dem Plus auf.
 */
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useT } from "@/lib/i18n/client";
import type { PageActionDef } from "@/lib/pageAction";
import Iris from "./Iris";
import { VoiceButton } from "./AvenVoice";
import Sheet from "./Sheet";

export type HubKind = "task" | "plan" | "site" | "invite" | "absence" | "material" | "message" | "note" | "nachtrag";

const META: Record<HubKind, { icon: string; key: string }> = {
  task: { icon: "aufgaben", key: "hub.task" },
  plan: { icon: "kalender", key: "hub.plan" },
  site: { icon: "home", key: "hub.site" },
  invite: { icon: "team", key: "hub.invite" },
  absence: { icon: "sanduhr", key: "hub.absence" },
  material: { icon: "putzmittel", key: "hub.material" },
  message: { icon: "chat", key: "hub.message" },
  note: { icon: "dokumente", key: "hub.note" },
  nachtrag: { icon: "uhr", key: "hub.nachtrag" },
};

/**
 * Nur, was zur Seite gehört (Stefan, 16.12.2026): Im Team keine Aufgabe und kein
 * Objekt, das gibt es auf ihren Seiten. Gleiche Logik wie PlusPlace in HeaderPlus.swift.
 */
export function hubOrder(place: string, isAdmin: boolean): HubKind[] {
  const lead: Record<string, HubKind[]> = {
    objects: ["site", "task"],
    admin: ["invite", "absence", "message"],
    chat: ["message", "invite"],
    inbox: ["message", "note"],
    assign: ["plan", "absence"],
    schedule: ["plan", "absence"],
    timesheet: ["nachtrag", "absence"],
    tasks: ["task", "material"],
    materials: ["material"],
    absences: ["absence"],
    documents: ["note"],
  };
  const worker: Record<string, HubKind[]> = {
    admin: ["message"],
    chat: ["message"],
    inbox: ["message", "note"],
    schedule: ["absence", "nachtrag"],
    timesheet: ["nachtrag", "absence"],
    tasks: ["task", "material"],
    materials: ["material"],
    absences: ["absence"],
    documents: ["note"],
    objects: ["task", "note"],
  };
  return isAdmin ? lead[place] || ["task", "plan", "site", "invite"] : worker[place] || ["task", "absence", "material", "message"];
}

function useWide() {
  const [w, setW] = useState<boolean | null>(null);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const on = () => setW(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return w;
}

export default function PlusHub({
  open,
  onClose,
  place,
  isAdmin,
  pageAction,
  onPick,
  onAsk,
}: {
  open: boolean;
  onClose: () => void;
  place: string;
  isAdmin: boolean;
  pageAction: PageActionDef | null;
  onPick: (k: HubKind) => void;
  /** Leerer Text öffnet Nello ohne Frage. */
  onAsk: (text: string) => void;
}) {
  const { t } = useT();
  const wide = useWide();
  const [text, setText] = useState("");
  const [gone, setGone] = useState(true);
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) {
      setText("");
      setGone(false);
      return;
    }
    const id = window.setTimeout(() => setGone(true), 220);
    return () => window.clearTimeout(id);
  }, [open]);

  useEffect(() => {
    if (!open || !wide) return;
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", key);
    const id = window.setTimeout(() => boxRef.current?.querySelector<HTMLInputElement>("input")?.focus(), 60);
    return () => {
      document.removeEventListener("keydown", key);
      window.clearTimeout(id);
    };
  }, [open, wide, onClose]);

  // Hat die Seite schon ihre eigene Taste „Neues Objekt", steht das nicht zweimal da.
  const order = hubOrder(place, isAdmin).filter((k) => !(pageAction && place === "objects" && k === "site"));
  // Seiten-Aktion breit oben; sonst bekommt bei ungerader Zahl die erste Kachel die Breite.
  const lead = order.length % 2 ? order[0] : null;
  const rest = lead ? order.slice(1) : order;

  const send = () => onAsk(text.trim());
  const tile = (k: HubKind, wideTile = false) => (
    <button key={k} type="button" className={`ph-tile ${wideTile ? "is-wide" : ""}`} onClick={() => onPick(k)}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`/icons3d/${META[k].icon}.png`} alt="" aria-hidden />
      <span>{t(META[k].key)}</span>
    </button>
  );

  const body = (
    <div className="ph" ref={boxRef}>
      <form
        className={`ph-field ${text.trim() ? "has-text" : ""}`}
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
      >
        <button type="button" className="ph-iris" aria-label={t("hub.openAven")} onClick={() => onAsk("")}>
          <Iris size={44} tone="grau" state={text.trim() ? "listening" : "idle"} />
        </button>
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder={t("hub.ask")} aria-label={t("hub.ask")} enterKeyHint="send" maxLength={2000} />
        {!text.trim() && <VoiceButton className="ph-voice" size={19} />}
        {text.trim() && <button type="submit" aria-label={t("hub.send")}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M12 19V5M5.5 11.5 12 5l6.5 6.5" />
          </svg>
        </button>}
      </form>
      <div className="ph-grid">
        {pageAction && (
          <button
            type="button"
            className="ph-tile is-wide is-page"
            onClick={() => {
              onClose();
              window.setTimeout(() => pageAction.run(), 90);
            }}
          >
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              {pageAction.icon === "upload" ? <path d="M12 16V4.5M6.5 10 12 4.5l5.5 5.5M5 19.5h14" /> : <path d="M12 5v14M5 12h14" />}
            </svg>
            <span>{pageAction.label}</span>
          </button>
        )}
        {lead && tile(lead, true)}
        {rest.map((k) => tile(k))}
      </div>
    </div>
  );

  if (wide === null) return null;
  if (!wide)
    return (
      <Sheet open={open} onClose={onClose} label={t("hub.title")} title={t("hub.title")}>
        {body}
      </Sheet>
    );
  if (gone && !open) return null;
  return createPortal(
    <div className={`ph-layer ${open ? "is-open" : "is-closing"}`}>
      <button type="button" className="ph-shade" aria-label={t("common.close")} onClick={onClose} />
      <div className="ph-pop" role="dialog" aria-modal="true" aria-label={t("hub.title")}>
        {body}
      </div>
    </div>,
    document.body,
  );
}
