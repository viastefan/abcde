"use client";

/**
 * Plus im Kopf (Stefan, 15.12.2026, wie in der App): öffnet das Blatt
 * `PlusHub` — Nello fragen und die Aktionen der aktuellen Seite. Notiz,
 * Nachricht und Nello laufen hier im Sheet weiter, alles andere führt die
 * AppShell über „schifta:create" aus.
 * Öffnen per window-Event „schifta:create-menu".
 */
import { NoteComposer, NotesList } from "./Notes";
import { useCallback, useEffect, useState } from "react";
import type { Shift } from "@/lib/types";
import Sheet from "./Sheet";
import AiControl from "./AiControl";
import PlusHub, { type HubKind } from "./PlusHub";
import { getPageAction, type PageActionDef } from "@/lib/pageAction";
import { useT } from "@/lib/i18n/client";

export const CREATE_MENU_EVENT = "schifta:create-menu";
export const CREATE_EVENT = "schifta:create";
export const SHIFTS_CHANGED_EVENT = "schifta:shifts-changed";
export const GO_TIMESHEET_EVENT = "schifta:go-timesheet";
export type CreateKind = "project" | "task" | "shift" | "invite" | "absence" | "material" | "nachtrag";

type Person = { name: string; email: string };
type View = "note" | "message" | "ki";

const inputCls =
  "sheet-tile w-full rounded-[18px] px-4 py-3 text-base outline-none placeholder:text-faint focus:ring-2 focus:ring-ink/70";

export default function CreateMenuSheet({ place = "home" }: { /** Bereich, in dem die Person gerade ist. */ place?: string }) {
  const { t: tr } = useT();
  const [hub, setHub] = useState(false);
  const [pageAct, setPageAct] = useState<PageActionDef | null>(null);
  const [question, setQuestion] = useState("");
  /** Der Satz steht nur im Feld, geschickt wird er erst mit dem Tipp. */
  const [draft, setDraft] = useState(false);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const off = () => setOpen(false);
    window.addEventListener("schifta:close-create", off);
    return () => window.removeEventListener("schifta:close-create", off);
  }, []);
  const [view, setView] = useState<View>("ki");
  /** Aus dem Plus-Blatt geöffnet: dann führt der Pfeil dorthin zurück. */
  const [fromHub, setFromHub] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [activeShift, setActiveShift] = useState<Shift | null>(null);
  const [people, setPeople] = useState<Person[]>([]);
  const [msgTo, setMsgTo] = useState("");
  const [msgText, setMsgText] = useState("");
  const [msgBusy, setMsgBusy] = useState(false);
  const [feedback, setFeedback] = useState("");

  const load = useCallback(async () => {
    const [g, sh, c] = await Promise.all([
      fetch("/api/greeting", { cache: "no-store" }).catch(() => null),
      fetch("/api/shifts", { cache: "no-store" }).catch(() => null),
      fetch("/api/chat", { cache: "no-store" }).catch(() => null),
    ]);
    if (g?.ok) setIsAdmin(Boolean((await g.json().catch(() => null))?.isAdmin));
    if (sh?.ok) {
      const list = ((await sh.json().catch(() => null))?.shifts || []) as Shift[];
      setActiveShift(list.find((x) => x.status === "running" || x.status === "paused") || null);
    }
    if (c?.ok) {
      const convos = ((await c.json().catch(() => null))?.conversations || []) as { person: Person }[];
      setPeople(convos.map((x) => x.person));
    }
  }, []);
  // Rolle und Team schon vor dem ersten Tipp, damit das Blatt nicht nachspringt.
  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    // detail: direkt in die gewählte Ansicht springen bzw. sofort den Ablauf starten.
    const on = (e: Event) => {
      const d = (e as CustomEvent<string | undefined>).detail;
      setFeedback("");
      if (typeof d === "string" && d.startsWith("create:")) {
        window.dispatchEvent(new CustomEvent<CreateKind>(CREATE_EVENT, { detail: d.slice(7) as CreateKind }));
        return;
      }
      // „Nello fragen" aus dem Problem-Pop-up: der Satz wird gleich gestellt. „say:" steht nur im Feld bereit (NelloHint).
      if (typeof d === "string" && /^(ask|say):/.test(d)) {
        setDraft(d.startsWith("say:"));
        setHub(false);
        setQuestion(d.slice(4));
        setFromHub(false);
        setView("ki");
        setOpen(true);
        return;
      }
      setQuestion("");
      setDraft(false);
      setFromHub(false);
      if (d === "ki" || d === "note" || d === "message") {
        setView(d);
        setOpen(true);
      } else {
        setPageAct(getPageAction());
        setHub(true);
      }
      void load();
    };
    window.addEventListener(CREATE_MENU_EVENT, on);
    return () => window.removeEventListener(CREATE_MENU_EVENT, on);
  }, [load]);

  const show = (v: View) => {
    setFromHub(true);
    setHub(false);
    setFeedback("");
    setView(v);
    window.setTimeout(() => setOpen(true), 120);
  };
  function pick(k: HubKind) {
    if (k === "note" || k === "message") return show(k);
    setHub(false);
    const kind: CreateKind = k === "site" ? "project" : k === "plan" ? "shift" : k;
    window.setTimeout(() => window.dispatchEvent(new CustomEvent<CreateKind>(CREATE_EVENT, { detail: kind })), 120);
  }

  async function sendMessage() {
    if (!msgText.trim() || msgBusy) return;
    if (msgTo !== "broadcast" && !msgTo) {
      setFeedback(tr("create.pickPersonPlease"));
      return;
    }
    setMsgBusy(true);
    const res = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(
        msgTo === "broadcast" ? { broadcast: true, body: msgText } : { toEmail: msgTo, body: msgText },
      ),
    }).catch(() => null);
    setMsgBusy(false);
    if (res?.ok) {
      setMsgText("");
      window.dispatchEvent(new Event(SHIFTS_CHANGED_EVENT));
      setFeedback(tr("create.messageSent"));
    } else {
      const d = res ? await res.json().catch(() => null) : null;
      setFeedback((d as { error?: string } | null)?.error || tr("create.sendFailed"));
    }
  }

  const head = (text: string) => <h2 className="mb-5 text-[22px] font-bold tracking-tight">{text}</h2>;

  const primaryBtn =
    "mt-3 w-full rounded-full bg-primary py-3.5 text-[15.5px] font-bold text-white transition active:scale-[0.99] disabled:opacity-50";

  return (
    <>
    <PlusHub
      open={hub}
      onClose={() => setHub(false)}
      place={place}
      isAdmin={isAdmin}
      pageAction={pageAct}
      onPick={pick}
      onAsk={(q) => {
        setQuestion(q);
        setDraft(false);
        show("ki");
      }}
    />
    <Sheet
      open={open}
      onClose={() => setOpen(false)}
      label={tr("create.new")}
      onBack={fromHub ? () => { setOpen(false); setHub(true); } : undefined}
      title={view === "ki" ? "Nello" : view === "note" ? tr("create.note") : tr("create.message")}
    >
      <div className="pb-1">
        {view === "ki" ? (
          <AiControl key={draft ? `say:${question}` : "ki"} isAdmin={isAdmin} initial={draft ? undefined : question || undefined} draft={draft ? question : undefined} />
        ) : view === "note" ? (
          <>
            {head(tr("plus.note"))}
            {/* Paket ki (13.12.2026): Notizen als System — Art, Bezug, Foto,
                offline mit Original-Zeit; darunter die Übersicht mit Filtern. */}
            <NoteComposer
              preset={
                activeShift
                  ? { type: "schicht", id: activeShift.id, siteName: activeShift.label, label: activeShift.label ? `${tr("create.runningJob")}: ${activeShift.label}` : tr("create.runningJob") }
                  : undefined
              }
            />
            <div className="mt-8">
              <NotesList limit={12} />
            </div>
          </>
        ) : (
          <>
            {head(tr("plus.message"))}
            <select
              value={msgTo}
              onChange={(e) => setMsgTo(e.target.value)}
              className={`${inputCls} appearance-none`}
              aria-label={tr("create.pickRecipient")}
            >
              <option value="">{tr("create.pickPerson")}</option>
              {isAdmin && <option value="broadcast">{tr("create.wholeTeam")}</option>}
              {people.map((p) => (
                <option key={p.email} value={p.email}>
                  {p.name}
                </option>
              ))}
            </select>
            <textarea
              value={msgText}
              onChange={(e) => setMsgText(e.target.value)}
              rows={4}
              placeholder={tr("create.yourMessage")}
              className={`${inputCls} mt-2 resize-none`}
              aria-label={tr("create.message")}
            />
            <button type="button" onClick={() => void sendMessage()} disabled={msgBusy || !msgText.trim()} className={primaryBtn}>
              {msgBusy ? tr("create.sending") : tr("create.sendMessage")}
            </button>
            {feedback && <p className="mt-3 text-[14px] font-medium text-soft">{feedback}</p>}
            {people.length === 0 && !isAdmin && (
              <p className="mt-3 text-[14px] font-medium text-soft">{tr("create.noMembers")}</p>
            )}
          </>
        )}
      </div>
    </Sheet>
    </>
  );
}
