"use client";

/**
 * Plus-Blatt wie in der App (Stefan, 15.12.2026): oben ein echtes Eingabefeld
 * für Aven, darunter große Kacheln mit 3D-Zeichen. Was zuerst kommt, hängt an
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

const META: Record<HubKind, { icon: string; key: string; tone: string }> = {
  task: { icon: "aufgaben", key: "hub.task", tone: "#4f8a6b" },
  plan: { icon: "kalender", key: "hub.plan", tone: "#4c74a8" },
  site: { icon: "home", key: "hub.site", tone: "#3f8c8c" },
  invite: { icon: "team", key: "hub.invite", tone: "#7a64a8" },
  absence: { icon: "sanduhr", key: "hub.absence", tone: "#b08a3c" },
  material: { icon: "putzmittel", key: "hub.material", tone: "#8a7360" },
  message: { icon: "chat", key: "hub.message", tone: "#c2581f" },
  note: { icon: "dokumente", key: "hub.note", tone: "#8a7360" },
  nachtrag: { icon: "uhr", key: "hub.nachtrag", tone: "#4c74a8" },
};

/** Reihenfolge je Seite; was die Person nicht darf, fällt weg. */
export function hubOrder(place: string, isAdmin: boolean): HubKind[] {
  const all: HubKind[] = isAdmin
    ? ["task", "plan", "site", "invite", "absence", "material", "message", "note"]
    : ["task", "absence", "material", "message", "nachtrag", "note"];
  const first: Record<string, HubKind[]> = {
    objects: ["site", "task", "plan"],
    admin: ["invite", "plan", "task"],
    assign: ["plan", "invite", "task"],
    schedule: isAdmin ? ["plan", "task", "absence"] : ["absence", "nachtrag", "task"],
    timesheet: ["nachtrag", "absence"],
    chat: ["message", "note"],
    inbox: ["message", "task"],
    materials: ["material", "message"],
    absences: ["absence", "nachtrag"],
    documents: ["note", "message"],
  };
  const lead = first[place] || [];
  return [...lead, ...all.filter((k) => !lead.includes(k))].slice(0, 8);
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
  /** Leerer Text öffnet Aven ohne Frage. */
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

  const order = hubOrder(place, isAdmin);
  // Seiten-Aktion breit oben; sonst bekommt bei ungerader Zahl die erste Kachel die Breite.
  const lead = pageAction ? null : order.length % 2 ? order[0] : null;
  const rest = lead ? order.slice(1) : pageAction && order.length % 2 ? order.slice(0, -1) : order;

  const send = () => onAsk(text.trim());
  const tile = (k: HubKind, wideTile = false) => (
    <button key={k} type="button" className={`ph-tile ${wideTile ? "is-wide" : ""}`} style={{ ["--tone" as string]: META[k].tone }} onClick={() => onPick(k)}>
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
