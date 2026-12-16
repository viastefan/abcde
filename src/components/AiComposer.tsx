"use client";

import { useEffect, useRef, useState } from "react";
import {
  looksLikeAbsence,
  looksLikeAbsenceDecision,
  looksLikeAutomationToggle,
  looksLikeAvailability,
  looksLikeDecisions,
  looksLikeInvite,
  looksLikeShiftChange,
  looksLikeSwap,
  looksLikeTask,
  looksLikeTimeApproval,
  parseAbsenceText,
  parseAdminText,
  parseAutomationText,
  parseAvailabilityText,
  parseInviteText,
  parseShiftChangeText,
  parseSwapText,
  parseTaskText,
  parseTimeApprovalText,
  WEEKDAY_LABEL,
  type ParsedAbsence,
  type ParsedAutomation,
  type ParsedAvailability,
  type ParsedPlan,
  type ParsedShiftChange,
  type ParsedSwap,
  type ParsedTimeApproval,
  type TeamMemberLite,
} from "@/lib/aiparse";
import type { FestagDecision } from "@/lib/types";
import { getChatTarget, looksLikeAiCommand, notifyChatSent, type ChatTarget } from "@/lib/chat-context";
import TaskEditor, { type TaskDraft } from "./TaskEditor";
import Sheet from "./Sheet";
import KiFigur from "./KiFigur";

const ABSENCE_KIND_LABEL: Record<string, string> = {
  urlaub: "Urlaub",
  krank: "Krankmeldung",
  sonstiges: "Abwesenheit",
};

/** Wochentage als Adverb (0 = Montag … 6 = Sonntag): „Samstags kannst du nicht". */
const WEEKDAY_ADVERB = ["Montags", "Dienstags", "Mittwochs", "Donnerstags", "Freitags", "Samstags", "Sonntags"];

function dateLong(iso: string): string {
  return new Date(`${iso}T12:00:00`).toLocaleDateString("de-DE", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
}

/**
 * Das AI-Eingabefeld im ChatGPT-Stil — fest unten in allen Hauptansichten,
 * bewusst schlank (eine Zeile im Grundzustand). Im leeren Feld rotiert
 * immer EIN Beispiel-Satz als Platzhalter. Angeschlossen ist die
 * regelbasierte Admin-Auswertung (src/lib/aiparse.ts): Schichtpläne und
 * Aufgaben werden erkannt, als VORSCHAU gezeigt (Bereiche dort noch
 * änderbar) und erst nach Bestätigung gespeichert. Keine stille Automatik.
 */

const ADMIN_PHRASES = [
  "Anna arbeitet morgen von 8 bis 16 Uhr …",
  "Erstelle eine Aufgabe für Anna: Bad putzen …",
  "Genehmige Annas Urlaub …",
  "Gib Annas Zeiten von letzter Woche frei …",
  "Ändere Annas Schicht am Freitag auf 9 bis 17 Uhr …",
  "Schalte die Freitags-Berichte aus …",
];
const USER_PHRASES = [
  "Beantrage Urlaub vom 12. bis 16. Januar …",
  "Melde mich morgen krank …",
  "Biete meine Schicht am Freitag zum Tausch an …",
  "Ich kann samstags nicht …",
  "Welche Entscheidungen sind offen? …",
];

export default function AiComposer({ isAdmin }: { isAdmin: boolean }) {
  const [text, setText] = useState("");
  const [focused, setFocused] = useState(false);
  const [preview, setPreview] = useState<ParsedPlan | null>(null);
  const [inviteEmail, setInviteEmail] = useState<string | null>(null);
  const [change, setChange] = useState<{
    parsed: ParsedShiftChange;
    existing: { id: string; title: string; startTime: string; endTime?: string } | null;
    existingCount: number;
    lookupDone: boolean;
  } | null>(null);
  const [taskDraft, setTaskDraft] = useState<TaskDraft | null>(null);
  const [taskProblems, setTaskProblems] = useState<string[]>([]);
  const [absence, setAbsence] = useState<{
    parsed: ParsedAbsence;
    open: { id: string; kind: string; from: string; to: string; userName: string } | null;
    lookupDone: boolean;
  } | null>(null);
  const [swap, setSwap] = useState<{
    parsed: ParsedSwap;
    entry: { id: string; title: string; date: string; startTime: string; endTime?: string; ownerEmail?: string } | null;
    entryCount: number;
    lookupDone: boolean;
  } | null>(null);
  const [availability, setAvailability] = useState<ParsedAvailability | null>(null);
  const [timeApproval, setTimeApproval] = useState<{
    parsed: ParsedTimeApproval;
    rows: { id: string; startAt: string; endAt?: string; label?: string; netMinutes: number }[];
    lookupDone: boolean;
  } | null>(null);
  const [automation, setAutomation] = useState<{ parsed: ParsedAutomation; current: boolean | null } | null>(null);
  const [decisions, setDecisions] = useState<{ mode: "demo" | "live"; decisions: FestagDecision[] } | null>(null);
  // Bündel 12 (11.12.2026): Aktions-Schicht — Team-Nachricht, Material-
  // Bestellung, Objekt anlegen, Kunden-Bericht. Alles Entwürfe mit
  // sichtbarer Bestätigung, Ausführung über die vorhandenen APIs.
  const [teamMsg, setTeamMsg] = useState<{ text: string; toEmail?: string; toName?: string } | null>(null);
  const [materialDraft, setMaterialDraft] = useState<{ label: string; qty: string } | null>(null);
  const [siteDraft, setSiteDraft] = useState<{ name: string; lat: string; lng: string } | null>(null);
  const [reportDraft, setReportDraft] = useState<{ siteId: string; siteName: string; clientEmail: string } | null>(null);
  // Plus-Menü + Anhang (Datei/Foto/Kamera) — Pipeline wie Dokumente.
  const [plusOpen, setPlusOpen] = useState(false);
  const [attachment, setAttachment] = useState<{ name: string; dataUrl: string } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const photoRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const [success, setSuccess] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [phraseIdx, setPhraseIdx] = useState(0);
  const [reduceMotion, setReduceMotion] = useState(false);
  // Sprach-Modus (Feinschliff 11.12.2026): Tipp auf die Figur öffnet
  // ihn — Figur wächst über das Feld, Live-Erkennung läuft, das Finale
  // geht direkt in die Auswertung (submit mit dem gesprochenen Text).
  const [voiceOpen, setVoiceOpen] = useState(false);
  const [voiceHeard, setVoiceHeard] = useState("");
  const [voiceNote, setVoiceNote] = useState("");
  const [listening, setListening] = useState(false);
  const [voiceLevel, setVoiceLevel] = useState(0);
  const voiceMeterRef = useRef<{ stream: MediaStream; ctx: AudioContext; timer: number } | null>(null);

  /** Echter Stimmpegel für die Iris: ein paralleler Mikrofon-Strom mit
      Analyser (RMS, ~12×/s) — die Stimmbänder der Iris reagieren auf
      die tatsächliche Stimme. Läuft nur, solange das Panel zuhört. */
  const startVoiceMeter = async () => {
    try {
      if (!navigator.mediaDevices?.getUserMedia) return;
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const ctx = new AudioContext();
      const src = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      src.connect(analyser);
      const buf = new Uint8Array(analyser.fftSize);
      const timer = window.setInterval(() => {
        analyser.getByteTimeDomainData(buf);
        let sum = 0;
        for (let i = 0; i < buf.length; i++) {
          const v = (buf[i] - 128) / 128;
          sum += v * v;
        }
        const rms = Math.sqrt(sum / buf.length);
        setVoiceLevel(Math.min(1, rms * 3.2));
      }, 80);
      voiceMeterRef.current = { stream, ctx, timer };
    } catch {
      /* Kein Mikrofon-Zugriff für den Pegel — die Iris hört trotzdem zu. */
    }
  };
  const stopVoiceMeter = () => {
    const m = voiceMeterRef.current;
    if (!m) return;
    voiceMeterRef.current = null;
    window.clearInterval(m.timer);
    m.stream.getTracks().forEach((t) => t.stop());
    void m.ctx.close().catch(() => undefined);
    setVoiceLevel(0);
  };
  const recRef = useRef<{ stop: () => void } | null>(null);
  // ── Chat-Sheet (Ansage Stefan, 11.12.2026): Der KI-Chat ist ein
  // ziehbares Bottom-Sheet — kompakt (Griff + Eingabezeile) oder per
  // Ziehen/Tippen am Griff auf volle Seitenhöhe geöffnet, mit
  // Chat-Verlauf. Vorher gab es keine öffnende Fläche (der Chat
  // „öffnete sich gar nicht") — Verlauf + Sheet sind neu. ──────────
  const [sheetOpen, setSheetOpen] = useState(false);
  const [dragY, setDragY] = useState<number | null>(null);
  const dragStartY = useRef<number | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [thread, setThread] = useState<{ id: number; role: "user" | "ai"; text: string }[]>([]);
  const threadId = useRef(0);
  const pushThread = (role: "user" | "ai", textValue: string) => {
    const t = textValue.trim();
    if (!t) return;
    threadId.current += 1;
    const id = threadId.current;
    setThread((prev) => [...prev.slice(-60), { id, role, text: t }]);
  };
  // Ergebnisse (Erfolg/Hinweis) landen als KI-Nachricht im Verlauf.
  useEffect(() => {
    if (success) pushThread("ai", success);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [success]);
  useEffect(() => {
    if (note) pushThread("ai", note);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [note]);
  // Verlauf ans Ende scrollen, wenn er offen ist und Neues kommt.
  useEffect(() => {
    if (sheetOpen && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [thread, sheetOpen]);
  // Geöffnetes Sheet: Hintergrund-Scroll sperren + Escape schließt.
  useEffect(() => {
    if (!sheetOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSheetOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.documentElement.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.documentElement.style.overflow = "";
    };
  }, [sheetOpen]);
  const onHandlePointerDown = (e: React.PointerEvent) => {
    dragStartY.current = e.clientY;
    setDragY(0);
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
  };
  const onHandlePointerMove = (e: React.PointerEvent) => {
    if (dragStartY.current === null) return;
    // Desktop (Stefan, 11.12.2026, 15:58 Uhr): KEIN Ziehen — die
    // Leiste schaltet dort nur per Tipp um, geschlossen wird per X,
    // Hintergrund-Klick oder Escape.
    if (window.innerWidth >= 1024) return;
    const dy = e.clientY - dragStartY.current;
    setDragY(Math.max(-150, Math.min(150, dy)));
  };
  const onHandlePointerUp = () => {
    if (dragStartY.current === null) return;
    const dy = dragY ?? 0;
    dragStartY.current = null;
    setDragY(null);
    if (Math.abs(dy) < 6) {
      // Tipp: umschalten.
      setSheetOpen((v) => !v);
      if (!sheetOpen) setTimeout(() => areaRef.current?.focus(), 60);
    } else if (dy < -60) {
      setSheetOpen(true);
    } else if (dy > 60) {
      setSheetOpen(false);
    }
  };
  useEffect(() => () => {
    try {
      recRef.current?.stop();
    } catch {
      /* bereits beendet */
    }
    recRef.current = null;
  }, []);
  const membersRef = useRef<TeamMemberLite[] | null>(null);
  const parsedTextRef = useRef("");
  const areaRef = useRef<HTMLTextAreaElement>(null);

  // ── Chat-Kontext (Stefan, 11.12.2026): Es gibt nur DIESES eine
  // Eingabefeld. Ist eine Team-Chat-Unterhaltung offen, geht
  // Geschriebenes als Nachricht an diese Person — klare KI-Befehle
  // (lib/chat-context.ts) laufen weiter über die KI.
  const [chatTarget, setChatTargetState] = useState<ChatTarget | null>(null);
  useEffect(() => {
    setChatTargetState(getChatTarget());
    const onTarget = (e: Event) =>
      setChatTargetState((e as CustomEvent<ChatTarget | null>).detail ?? null);
    window.addEventListener("schifta:chat-target", onTarget);
    return () => window.removeEventListener("schifta:chat-target", onTarget);
  }, []);

  const phrases = chatTarget
    ? [`Nachricht an ${chatTarget.name.split(" ")[0]} …`]
    : isAdmin
      ? ADMIN_PHRASES
      : USER_PHRASES;

  useEffect(() => {
    setReduceMotion(window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }, []);

  // Mitgliederliste nicht ewig cachen: Nach Änderungen (z. B. neues
  // Teammitglied, neue Zuweisung) frisch laden, damit Namen im
  // Eingabefeld sofort erkannt werden.
  useEffect(() => {
    const invalidate = () => {
      membersRef.current = null;
    };
    window.addEventListener("schifta:assignments-changed", invalidate);
    window.addEventListener("schifta:tasks-changed", invalidate);
    return () => {
      window.removeEventListener("schifta:assignments-changed", invalidate);
      window.removeEventListener("schifta:tasks-changed", invalidate);
    };
  }, []);

  // Rotierender Beispiel-Satz — pausiert bei Fokus, Text oder offener Vorschau.
  const phraseActive =
    !chatTarget &&
    !text &&
    !focused &&
    !preview &&
    !taskDraft &&
    !inviteEmail &&
    !change &&
    !absence &&
    !swap &&
    !availability &&
    !timeApproval &&
    !automation &&
    !decisions &&
    !teamMsg &&
    !materialDraft &&
    !siteDraft &&
    !reportDraft &&
    !reduceMotion;
  useEffect(() => {
    if (!phraseActive) return;
    const t = setInterval(() => setPhraseIdx((i) => (i + 1) % phrases.length), 3600);
    return () => clearInterval(t);
  }, [phraseActive, phrases.length]);

  // Textarea wächst mehrzeilig mit, gedeckelt (Grundzustand: eine Zeile).
  useEffect(() => {
    const el = areaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 96)}px`;
  }, [text]);

  useEffect(() => {
    if (!success) return;
    const t = setTimeout(() => setSuccess(""), 5000);
    return () => clearTimeout(t);
  }, [success]);

  async function loadMembers(): Promise<TeamMemberLite[]> {
    if (membersRef.current) return membersRef.current;
    const res = await fetch("/api/admin/overview", { cache: "no-store" }).catch(() => null);
    const members: TeamMemberLite[] = res?.ok
      ? ((await res.json()).members || []).map((m: { name: string; email: string }) => ({ name: m.name, email: m.email }))
      : [];
    membersRef.current = members;
    return members;
  }

  function clearPreviews() {
    setPreview(null);
    setTaskDraft(null);
    setInviteEmail(null);
    setChange(null);
    setAbsence(null);
    setSwap(null);
    setAvailability(null);
    setTimeApproval(null);
    setAutomation(null);
    setDecisions(null);
    setTeamMsg(null);
    setMaterialDraft(null);
    setSiteDraft(null);
    setReportDraft(null);
  }

  /**
   * Kontext-Antwort der Iris (Stefan, 16:32 Uhr): Begrüßungen, Small-
   * talk und „Was steht heute an?" werden aus den ECHTEN Tagesdaten
   * beantwortet (eigene Einsätze, offene Aufgaben, laufende Schicht;
   * Admin: Team-Anwesenheit) — keine feste Wiederhol-Zeile mehr.
   * Aktionen laufen weiter über die bestehenden Bestätigungs-Karten.
   */
  async function answerWithToday(value: string, admin: boolean): Promise<string> {
    const v = value.toLowerCase();
    const hour = new Date().getHours();
    const greet = /^(hi|hallo|hey|guten (morgen|tag|abend)|was geht|na)\b/.test(v.trim());
    const salutation = hour < 11 ? "Guten Morgen" : hour < 17 ? "Guten Tag" : "Guten Abend";
    try {
      const today = new Date().toISOString().slice(0, 10);
      if (admin) {
        const res = await fetch("/api/projects/today", { cache: "no-store" }).catch(() => null);
        const data = res?.ok ? await res.json().catch(() => null) : null;
        const rows: { name: string; state: string }[] = data?.rows || data?.people || [];
        const present = rows.filter((r) => r.state && r.state !== "off").length;
        const base = rows.length
          ? `Heute sind ${present} von ${rows.length} im Einsatz.`
          : "Für heute liegen mir noch keine Einsätze vor.";
        return greet
          ? `${salutation}! ${base} Frag mich zu Einsätzen, Aufgaben oder Zeiten — oder schreib einen Auftrag, ich lege ihn dir zur Bestätigung vor.`
          : `${base} Wenn du etwas ändern willst (Einsatz, Aufgabe, Einladung), schreib es einfach — ich bereite es zur Bestätigung vor.`;
      }
      const [schedRes, taskRes, shiftRes] = await Promise.all([
        fetch("/api/schedule", { cache: "no-store" }).catch(() => null),
        fetch("/api/tasks", { cache: "no-store" }).catch(() => null),
        fetch("/api/shifts", { cache: "no-store" }).catch(() => null),
      ]);
      const sched = schedRes?.ok ? await schedRes.json().catch(() => null) : null;
      const tasks = taskRes?.ok ? await taskRes.json().catch(() => null) : null;
      const shifts = shiftRes?.ok ? await shiftRes.json().catch(() => null) : null;
      const mine = (sched?.entries || []).filter((e: { date: string }) => e.date === today);
      const open = (tasks?.tasks || []).filter((t: { status: string }) => t.status !== "done");
      const active = (shifts?.shifts || []).find((s: { status: string }) => s.status === "running" || s.status === "paused");
      const parts: string[] = [];
      if (active) parts.push(active.status === "paused" ? "Du bist gerade in Pause." : "Deine Schicht läuft.");
      if (mine.length) {
        const e = mine[0];
        parts.push(`Dein Einsatz heute: ${e.title} · ${e.startTime}${e.endTime ? `–${e.endTime}` : ""} Uhr.`);
      } else if (!active) {
        parts.push("Für heute ist kein Einsatz eingetragen.");
      }
      if (open.length) parts.push(`Offene Aufgaben: ${open.length}${open[0]?.title ? ` — zuerst „${open[0].title}"` : ""}.`);
      const facts = parts.join(" ");
      return greet
        ? `${salutation}! ${facts} Ich kann Urlaub/Krank eintragen, einen Tausch anbieten oder deine Verfügbarkeit ändern — schreib es einfach.`
        : `${facts} Willst du etwas eintragen oder ändern (Urlaub, Krank, Tausch, Verfügbarkeit)? Schreib es einfach — ich lege es dir zur Bestätigung vor.`;
    } catch {
      return greet
        ? `${salutation}! Schön, dass du da bist. Schreib mir einen Auftrag (Urlaub, Tausch, Verfügbarkeit) — ich lege ihn dir zur Bestätigung vor.`
        : "Dazu habe ich gerade keine Daten laden können. Aufträge wie Urlaub, Tausch oder Verfügbarkeit nehme ich gern entgegen — schreib sie einfach.";
    }
  }

  async function submit(spoken?: string) {
    const value = (spoken ?? text).trim();
    if (!value || busy) return;
    // Chat-Kontext: Nachricht an die offene Unterhaltung — außer bei
    // einem klaren KI-Befehl, der normal weiter unten läuft.
    if (chatTarget && !looksLikeAiCommand(value)) {
      setBusy(true);
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ toEmail: chatTarget.email, body: value }),
      }).catch(() => null);
      setBusy(false);
      if (res?.ok) {
        setText("");
        notifyChatSent();
      } else {
        setNote("Nachricht ging nicht raus — bitte gleich nochmal.");
      }
      return;
    }
    pushThread("user", value);
    setSuccess("");
    setNote("");
    setBusy(true);
    parsedTextRef.current = value;
    const members = await loadMembers();

    // ── Stufe 2 (für alle): Abwesenheit entscheiden ist Admin-Sache ──
    if (looksLikeAbsenceDecision(value)) {
      clearPreviews();
      if (!isAdmin) {
        setNote("Entscheidet dein Admin.");
        setBusy(false);
        return;
      }
      const parsed = parseAbsenceText(value, members);
      let open: { id: string; kind: string; from: string; to: string; userName: string } | null = null;
      if (parsed.member && !parsed.problems.length) {
        const res = await fetch("/api/absences", { cache: "no-store" }).catch(() => null);
        if (res?.ok) {
          const data = await res.json();
          const openList = (data.absences || []).filter(
            (a: { status: string; userEmail: string }) =>
              a.status === "beantragt" && a.userEmail === parsed.member?.email,
          );
          const matching =
            openList.find(
              (a: { kind: string; from: string; to: string }) =>
                (!parsed.kind || a.kind === parsed.kind) && (!parsed.from || (a.from === parsed.from && a.to === parsed.to)),
            ) || (openList.length === 1 ? openList[0] : null);
          open = matching || null;
          if (!open && openList.length > 1) {
            parsed.problems.push(
              `Es sind ${openList.length} Anträge von ${parsed.member.name} offen — bitte Art oder Zeitraum nennen, z. B. „Genehmige Annas Urlaub vom 12. bis 16. Januar“.`,
            );
          }
        }
      }
      setAbsence({ parsed, open, lookupDone: true });
      setBusy(false);
      return;
    }

    // ── Stufe 3 (9.4, Admin): Zeiten freigeben / zurückschicken ──
    if (looksLikeTimeApproval(value)) {
      clearPreviews();
      if (!isAdmin) {
        setNote("Gibt dein Admin frei.");
        setBusy(false);
        return;
      }
      const parsed = parseTimeApprovalText(value, members);
      let rows: { id: string; startAt: string; endAt?: string; label?: string; netMinutes: number }[] = [];
      if (parsed.member && !parsed.problems.length) {
        const query = new URLSearchParams({ email: parsed.member.email });
        if (parsed.from) query.set("from", parsed.from);
        if (parsed.to) query.set("to", parsed.to);
        const res = await fetch(`/api/admin/times?${query.toString()}`, { cache: "no-store" }).catch(() => null);
        if (res?.ok) {
          const data = await res.json();
          rows = (data.times || []).filter((t: { approval?: unknown }) => !t.approval);
        }
      }
      setTimeApproval({ parsed, rows, lookupDone: true });
      setBusy(false);
      return;
    }

    // ── Stufe 3 (9.5, Admin): Automation ein-/ausschalten ──
    if (looksLikeAutomationToggle(value)) {
      clearPreviews();
      if (!isAdmin) {
        setNote("Stellt dein Admin ein.");
        setBusy(false);
        return;
      }
      const parsed = parseAutomationText(value);
      let current: boolean | null = null;
      if (parsed.key) {
        const res = await fetch("/api/automations", { cache: "no-store" }).catch(() => null);
        if (res?.ok) {
          const data = await res.json();
          current = data.automations?.[parsed.key] ?? null;
        }
      }
      setAutomation({ parsed, current });
      setBusy(false);
      return;
    }

    // ── Stufe 3 (9.6, für alle): offene Festag-Entscheidungen anzeigen ──
    if (looksLikeDecisions(value)) {
      clearPreviews();
      const res = await fetch("/api/festag/decisions", { cache: "no-store" }).catch(() => null);
      if (res?.ok) {
        const data = await res.json();
        setDecisions({ mode: data.mode === "live" ? "live" : "demo", decisions: data.decisions || [] });
      } else {
        setNote("Laden fehlgeschlagen.");
      }
      setBusy(false);
      return;
    }

    // ── Bündel 12: Team-Nachricht (Rundnachricht = nur Admins) ──
    const teamMatch = /^(?:nachricht ans team|team-nachricht|nachricht an alle)[:\s]+(.+)/i.exec(value);
    if (teamMatch) {
      clearPreviews();
      if (!isAdmin) {
        setNote("Rundnachrichten schreibt dein Admin.");
        setBusy(false);
        return;
      }
      setTeamMsg({ text: teamMatch[1].trim() });
      setBusy(false);
      return;
    }
    // ── Bündel 12: Nachricht an eine Person (Chat-DM) ──
    const dmMatch = /^nachricht an ([a-zäöüß][a-zäöüß .'-]*?)[:\s]+(.+)/i.exec(value);
    if (dmMatch && !/^(alle|team)$/i.test(dmMatch[1].trim())) {
      clearPreviews();
      const first = dmMatch[1].trim().toLowerCase().split(/\s+/)[0];
      const target = members.find((m) => m.name.toLowerCase().split(/\s+/)[0] === first);
      if (!target) {
        setNote(`„${dmMatch[1].trim()}" nicht im Team gefunden.`);
        setBusy(false);
        return;
      }
      setTeamMsg({ text: dmMatch[2].trim(), toEmail: target.email, toName: target.name });
      setBusy(false);
      return;
    }

    // ── Bündel 12: Material bestellen ──
    const matMatch = /^(?:bestelle?|material bestellen)[:\s]+(.+)/i.exec(value);
    if (matMatch) {
      clearPreviews();
      const rest = matMatch[1].trim();
      const qtyMatch = /^(\d+)\s*(x|stk\.?|stück|rollen?|packungen?)?\s+(.+)$/i.exec(rest);
      setMaterialDraft(
        qtyMatch
          ? { qty: qtyMatch[1], label: qtyMatch[3].trim() }
          : { qty: "1", label: rest },
      );
      setBusy(false);
      return;
    }

    // ── Bündel 12 (Admin): Objekt anlegen ──
    const siteMatch = /^neues objekt[:\s]+(.+)/i.exec(value);
    if (siteMatch) {
      clearPreviews();
      if (!isAdmin) {
        setNote("Objekte legt dein Admin an.");
        setBusy(false);
        return;
      }
      const raw = siteMatch[1].trim();
      const coordMatch = /@\s*(-?\d{1,2}(?:[.,]\d+)?)\s*,\s*(-?\d{1,3}(?:[.,]\d+)?)\s*$/.exec(raw);
      setSiteDraft({
        name: coordMatch ? raw.slice(0, coordMatch.index).trim() : raw,
        lat: coordMatch ? coordMatch[1].replace(",", ".") : "",
        lng: coordMatch ? coordMatch[2].replace(",", ".") : "",
      });
      setBusy(false);
      return;
    }

    // ── Bündel 12 (Admin): Kunden-Bericht senden (Bestätigung nötig) ──
    const reportMatch = /^(?:kunden-?)?bericht (?:für |an )?(.+?) (?:senden|schicken|erstellen)$/i.exec(value.trim());
    if (reportMatch) {
      clearPreviews();
      if (!isAdmin) {
        setNote("Berichte sendet dein Admin.");
        setBusy(false);
        return;
      }
      const wanted = reportMatch[1].trim().toLowerCase();
      const res = await fetch("/api/company", { cache: "no-store" }).catch(() => null);
      const sites: { id: string; name: string; clientEmail?: string }[] = res?.ok
        ? (await res.json()).company?.sites || []
        : [];
      const site = sites.find((s) => s.name.toLowerCase().includes(wanted) || wanted.includes(s.name.toLowerCase()));
      if (!site) {
        setNote(`Objekt „${reportMatch[1].trim()}" nicht gefunden.`);
        setBusy(false);
        return;
      }
      if (!site.clientEmail) {
        setNote(`Am Objekt „${site.name}" fehlt die Kunden-Mail.`);
        setBusy(false);
        return;
      }
      setReportDraft({ siteId: site.id, siteName: site.name, clientEmail: site.clientEmail });
      setBusy(false);
      return;
    }

    // ── Stufe 2 (für alle): eigene Abwesenheit beantragen ──
    if (looksLikeAbsence(value)) {
      clearPreviews();
      setAbsence({ parsed: parseAbsenceText(value, members), open: null, lookupDone: false });
      setBusy(false);
      return;
    }

    // ── Stufe 2 (für alle): Schicht tauschen ──
    if (looksLikeSwap(value)) {
      clearPreviews();
      // Mitarbeiter sehen die Teamliste nicht — Namen für „übernehmen"
      // kommen dann aus den offenen Angeboten selbst.
      let swapMembers = members;
      type Offer = { id: string; title: string; date: string; startTime: string; endTime?: string; userEmail: string; ownerName: string };
      let allOffers: Offer[] | null = null;
      if (!isAdmin) {
        const res = await fetch("/api/swaps", { cache: "no-store" }).catch(() => null);
        if (res?.ok) {
          const data = await res.json();
          const offers: Offer[] = data.offers || [];
          allOffers = offers;
          const seen = new Map<string, TeamMemberLite>();
          for (const o of offers) {
            if (o.userEmail && !seen.has(o.userEmail)) seen.set(o.userEmail, { name: o.ownerName, email: o.userEmail });
          }
          swapMembers = [...seen.values()];
        }
      }
      const parsed = parseSwapText(value, swapMembers);
      let entry: { id: string; title: string; date: string; startTime: string; endTime?: string; ownerEmail?: string } | null = null;
      let entryCount = 0;
      if (!parsed.problems.length) {
        if (parsed.mode === "offer") {
          const res = await fetch("/api/schedule", { cache: "no-store" }).catch(() => null);
          if (res?.ok) {
            const data = await res.json();
            const mine = (data.entries || []).filter(
              (e: { date: string; swapOffer?: boolean }) => e.date === parsed.date && !e.swapOffer,
            );
            entryCount = mine.length;
            entry = mine[0] || null;
          }
        } else {
          if (!allOffers) {
            const res = await fetch("/api/swaps", { cache: "no-store" }).catch(() => null);
            if (res?.ok) allOffers = (await res.json()).offers || [];
          }
          const offers = (allOffers || []).filter(
            (o) => o.date === parsed.date && o.userEmail === parsed.member?.email,
          );
          entryCount = offers.length;
          const first = offers[0];
          entry = first
            ? { id: first.id, title: first.title, date: first.date, startTime: first.startTime, endTime: first.endTime, ownerEmail: first.userEmail }
            : null;
        }
      }
      setSwap({ parsed, entry, entryCount, lookupDone: true });
      setBusy(false);
      return;
    }

    // ── Stufe 2 (für alle): eigene Verfügbarkeit ──
    if (looksLikeAvailability(value)) {
      clearPreviews();
      setAvailability(parseAvailabilityText(value, members));
      setBusy(false);
      return;
    }

    if (!isAdmin) {
      // Kontext-Antwort statt fester Zeile (Stefan, 16:32 Uhr — Chat
      // wie bei Festag: echte Antworten aus den realen Daten).
      clearPreviews();
      setNote(await answerWithToday(value, false));
      setBusy(false);
      return;
    }
    // Begrüßung / „Was steht heute an?" auch beim Admin kontextbezogen
    // beantworten (echte Team-Daten statt Wiederhol-Text, 16:32 Uhr).
    if (/^(hi|hallo|hey|guten (morgen|tag|abend)|was geht|na)\b/i.test(value.trim()) || /was steht (heute )?an|was ist heute/i.test(value)) {
      clearPreviews();
      setNote(await answerWithToday(value, true));
      setBusy(false);
      return;
    }
    if (looksLikeInvite(value)) {
      const parsed = parseInviteText(value);
      clearPreviews();
      if (parsed.email) {
        setInviteEmail(parsed.email);
      } else {
        setInviteEmail(null);
        setNote(parsed.problems[0] || "Keine E-Mail-Adresse erkannt.");
      }
    } else if (looksLikeShiftChange(value)) {
      const parsed = parseShiftChangeText(value, members);
      clearPreviews();
      if (!parsed.member || parsed.problems.length) {
        setChange({ parsed, existing: null, existingCount: 0, lookupDone: false });
      } else {
        // Welcher Einsatz ist gemeint? Über den Team-Kalender auflösen.
        const res = await fetch(`/api/admin/calendar?from=${parsed.date}&to=${parsed.date}`, {
          cache: "no-store",
        }).catch(() => null);
        let existing: { id: string; title: string; startTime: string; endTime?: string } | null = null;
        let existingCount = 0;
        if (res?.ok) {
          const data = await res.json();
          const person = (data.members || []).find((m: { email: string }) => m.email === parsed.member?.email);
          const entries = person?.entries || [];
          existingCount = entries.length;
          existing = entries[0] || null;
        }
        setChange({ parsed, existing, existingCount, lookupDone: true });
      }
    } else if (looksLikeTask(value)) {
      const parsed = parseTaskText(value, members);
      clearPreviews();
      setTaskProblems(parsed.problems.filter((p) => !p.startsWith("Keine Person")));
      setTaskDraft({
        title: parsed.title,
        forEmail: parsed.member?.email || members[0]?.email || "",
        date: parsed.date,
        areas: parsed.areas,
      });
    } else {
      const parsed = parseAdminText(value, members);
      clearPreviews();
      setPreview(parsed);
    }
    setBusy(false);
  }

  async function confirmInvite() {
    if (!inviteEmail) return;
    setBusy(true);
    const res = await fetch("/api/company", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "invite", email: inviteEmail }),
    }).catch(() => null);
    if (res?.ok) {
      const data = await res.json();
      setSuccess(
        data.mailSent
          ? `Einladung an ${inviteEmail} ist raus.`
          : `Einladung für ${inviteEmail} angelegt — Versand ausstehend, der Mail-Schlüssel ist im Projekt noch nicht hinterlegt. Code: ${data.inviteCode}`,
      );
      setInviteEmail(null);
      setText((t) => (t === parsedTextRef.current ? "" : t));
    } else {
      const data = res ? await res.json().catch(() => ({})) : {};
      setNote(data.error || "Fehlgeschlagen.");
    }
    setBusy(false);
  }

  async function confirmChange() {
    const member = change?.parsed.member;
    const existing = change?.existing;
    if (!change || !member || !existing) return;
    const { parsed } = change;
    setBusy(true);
    const res = await fetch("/api/admin/assign", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(
        parsed.mode === "delete"
          ? { kind: "schedule.delete", forEmail: member.email, entryId: existing.id }
          : {
              kind: "schedule.update",
              forEmail: member.email,
              entryId: existing.id,
              startTime: parsed.startTime,
              endTime: parsed.endTime,
            },
      ),
    }).catch(() => null);
    if (res?.ok) {
      setSuccess(
        parsed.mode === "delete"
          ? `Einsatz „${existing.title}" für ${member.name} gestrichen.`
          : `Einsatz für ${member.name} geändert: ${parsed.startTime}–${parsed.endTime} Uhr.`,
      );
      setChange(null);
      setText((t) => (t === parsedTextRef.current ? "" : t));
      window.dispatchEvent(new Event("schifta:assignments-changed"));
    } else {
      const data = res ? await res.json().catch(() => ({})) : {};
      setNote(data.error || "Fehlgeschlagen.");
    }
    setBusy(false);
  }

  async function confirmPreview() {
    if (!preview?.member || preview.problems.length) return;
    setBusy(true);
    const res = await fetch("/api/admin/assign", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "schedule",
        forEmail: preview.member.email,
        dates: preview.dates,
        startTime: preview.startTime,
        endTime: preview.endTime,
        title: preview.location ? `Schicht ${preview.location}` : "Schicht",
        label: preview.location,
      }),
    }).catch(() => null);
    if (res?.ok) {
      setSuccess(`${preview.dates.length} Einsätze für ${preview.member.name} geplant.`);
      setPreview(null);
      setText((t) => (t === parsedTextRef.current ? "" : t));
      window.dispatchEvent(new Event("schifta:assignments-changed"));
    } else {
      setNote("Fehlgeschlagen.");
    }
    setBusy(false);
  }

  const taskValid =
    taskDraft &&
    taskDraft.title.trim() &&
    taskDraft.forEmail &&
    taskDraft.areas.length > 0 &&
    taskDraft.areas.every((a) => a.label.trim());

  async function confirmTask() {
    if (!taskDraft || !taskValid) return;
    setBusy(true);
    const res = await fetch("/api/tasks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: taskDraft.title.trim(),
        forEmail: taskDraft.forEmail,
        date: taskDraft.date,
        areas: taskDraft.areas.map((a) => ({ label: a.label.trim(), icon: a.icon })),
      }),
    }).catch(() => null);
    if (res?.ok) {
      const members = await loadMembers();
      const member = members.find((m) => m.email === taskDraft.forEmail);
      setSuccess(`Aufgabe „${taskDraft.title}" für ${member?.name || "das Team"} erstellt.`);
      setTaskDraft(null);
      setText((t) => (t === parsedTextRef.current ? "" : t));
      window.dispatchEvent(new Event("schifta:tasks-changed"));
      window.dispatchEvent(new Event("schifta:assignments-changed"));
    } else {
      const data = res ? await res.json().catch(() => ({})) : {};
      setNote(data.error || "Fehlgeschlagen.");
    }
    setBusy(false);
  }

  /* ── Stufe 2: Bestätigungen ─────────────────────────────────────── */

  async function confirmAbsence() {
    if (!absence) return;
    const { parsed, open } = absence;
    setBusy(true);
    if (parsed.mode === "decide") {
      if (!open || !parsed.decision) return setBusy(false);
      const res = await fetch("/api/absences", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "decide", id: open.id, decision: parsed.decision }),
      }).catch(() => null);
      if (res?.ok) {
        setSuccess(
          `Antrag von ${open.userName} (${ABSENCE_KIND_LABEL[open.kind] || "Abwesenheit"}, ${open.from} bis ${open.to}) ${parsed.decision}.`,
        );
        setAbsence(null);
        setText((t) => (t === parsedTextRef.current ? "" : t));
        window.dispatchEvent(new Event("schifta:absences-changed"));
      } else {
        const data = res ? await res.json().catch(() => ({})) : {};
        setNote(data.error || "Fehlgeschlagen.");
      }
    } else {
      if (!parsed.kind || !parsed.from || !parsed.to) return setBusy(false);
      const res = await fetch("/api/absences", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: parsed.kind, from: parsed.from, to: parsed.to }),
      }).catch(() => null);
      if (res?.ok) {
        setSuccess(
          `${ABSENCE_KIND_LABEL[parsed.kind]} beantragt: ${dateLong(parsed.from)}${parsed.to !== parsed.from ? ` bis ${dateLong(parsed.to)}` : ""}.`,
        );
        setAbsence(null);
        setText((t) => (t === parsedTextRef.current ? "" : t));
        window.dispatchEvent(new Event("schifta:absences-changed"));
      } else {
        const data = res ? await res.json().catch(() => ({})) : {};
        setNote(data.error || "Fehlgeschlagen.");
      }
    }
    setBusy(false);
  }

  async function confirmSwap() {
    if (!swap?.entry) return;
    const { parsed, entry } = swap;
    setBusy(true);
    const res = await fetch("/api/swaps", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(
        parsed.mode === "offer"
          ? { action: "offer", entryId: entry.id }
          : { action: "accept", entryId: entry.id, ownerEmail: entry.ownerEmail },
      ),
    }).catch(() => null);
    if (res?.ok) {
      setSuccess(
        parsed.mode === "offer"
          ? `„${entry.title}" am ${dateLong(entry.date)} angeboten.`
          : `Übernahme angefragt: „${entry.title}", ${dateLong(entry.date)}.`,
      );
      setSwap(null);
      setText((t) => (t === parsedTextRef.current ? "" : t));
      window.dispatchEvent(new Event("schifta:assignments-changed"));
    } else {
      const data = res ? await res.json().catch(() => ({})) : {};
      setNote(data.error || "Fehlgeschlagen.");
    }
    setBusy(false);
  }

  async function confirmAvailability() {
    if (!availability || availability.weekday === null || availability.problems.length) return;
    setBusy(true);
    // Bestehende Woche laden und nur den einen Tag ändern (PUT ersetzt komplett).
    const res = await fetch("/api/availability", { cache: "no-store" }).catch(() => null);
    const weekly: Record<string, { from: string; to: string } | "off"> = {};
    if (res?.ok) {
      const data = await res.json();
      for (const [k, v] of Object.entries(data.availability?.weekly || {})) {
        weekly[k] = v as { from: string; to: string } | "off";
      }
    }
    weekly[String(availability.weekday)] =
      availability.mode === "off" ? "off" : { from: availability.from, to: availability.to };
    const put = await fetch("/api/availability", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ weekly }),
    }).catch(() => null);
    if (put?.ok) {
      setSuccess(
        availability.mode === "off"
          ? `Verfügbarkeit gespeichert: ${WEEKDAY_ADVERB[availability.weekday]} kannst du nicht.`
          : `Verfügbarkeit gespeichert: ${WEEKDAY_ADVERB[availability.weekday]} ${availability.from}–${availability.to} Uhr.`,
      );
      setAvailability(null);
      setText((t) => (t === parsedTextRef.current ? "" : t));
      window.dispatchEvent(new Event("schifta:assignments-changed"));
    } else {
      const data = put ? await put.json().catch(() => ({})) : {};
      setNote(data.error || "Fehlgeschlagen.");
    }
    setBusy(false);
  }

  /* ── Stufe 3: Bestätigungen (9.4 + 9.5) ─────────────────────────── */

  async function confirmTimeApproval() {
    if (!timeApproval || !timeApproval.rows.length) return;
    const { parsed, rows } = timeApproval;
    setBusy(true);
    const res = await fetch("/api/admin/times", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ decision: parsed.decision, ids: rows.map((r) => r.id), comment: parsed.comment }),
    }).catch(() => null);
    if (res?.ok) {
      const totalMin = rows.reduce((sum, r) => sum + r.netMinutes, 0);
      setSuccess(
        parsed.decision === "freigegeben"
          ? `${rows.length} ${rows.length === 1 ? "Schicht" : "Schichten"} von ${parsed.member?.name} freigegeben (${Math.floor(totalMin / 60)} Std. ${String(totalMin % 60).padStart(2, "0")} Min.).`
          : `${rows.length} ${rows.length === 1 ? "Schicht" : "Schichten"} an ${parsed.member?.name} zurückgeschickt — mit deinem Kommentar.`,
      );
      setTimeApproval(null);
      setText((t) => (t === parsedTextRef.current ? "" : t));
      window.dispatchEvent(new Event("schifta:times-changed"));
      window.dispatchEvent(new Event("schifta:assignments-changed"));
    } else {
      const data = res ? await res.json().catch(() => ({})) : {};
      setNote(data.error || "Fehlgeschlagen.");
    }
    setBusy(false);
  }

  async function confirmAutomation() {
    if (!automation?.parsed.key) return;
    const { parsed } = automation;
    setBusy(true);
    const res = await fetch("/api/automations", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ [parsed.key as string]: parsed.enabled }),
    }).catch(() => null);
    if (res?.ok) {
      setSuccess(`${parsed.label} ${parsed.enabled ? "eingeschaltet" : "ausgeschaltet"}.`);
      setAutomation(null);
      setText((t) => (t === parsedTextRef.current ? "" : t));
      window.dispatchEvent(new Event("schifta:assignments-changed"));
    } else {
      const data = res ? await res.json().catch(() => ({})) : {};
      setNote(data.error || "Fehlgeschlagen.");
    }
    setBusy(false);
  }

  // ── Bündel 12: Bestätigungen der Aktions-Schicht ──────────────────
  async function confirmTeamMsg() {
    if (!teamMsg) return;
    setBusy(true);
    const res = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(
        teamMsg.toEmail ? { toEmail: teamMsg.toEmail, body: teamMsg.text } : { broadcast: true, body: teamMsg.text },
      ),
    }).catch(() => null);
    if (res?.ok) {
      setSuccess(teamMsg.toName ? `Nachricht an ${teamMsg.toName} gesendet.` : "Nachricht ans Team gesendet.");
      setTeamMsg(null);
      setText("");
    } else {
      const data = res ? await res.json().catch(() => ({})) : {};
      setNote(data.error || "Senden fehlgeschlagen.");
    }
    setBusy(false);
  }

  // Jede Bestellung gehört zu einem Objekt; die Leitung darf auch für alle bestellen (16.12.2026).
  const [matSites, setMatSites] = useState<string[]>([]);
  const [matSite, setMatSite] = useState("");
  useEffect(() => {
    if (!materialDraft) return;
    void fetch("/api/sites", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((d) => {
      const names = ((d?.sites || []) as { name: string }[]).map((x) => x.name).filter(Boolean);
      setMatSites(names);
      setMatSite((m) => (names.includes(m) ? m : names.length === 1 ? names[0] : ""));
    }).catch(() => undefined);
  }, [materialDraft]);

  async function confirmMaterial() {
    if (!materialDraft) return;
    setBusy(true);
    const res = await fetch("/api/materials", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ items: [{ label: materialDraft.label, qty: materialDraft.qty }], category: "material", siteName: matSite || undefined }),
    }).catch(() => null);
    if (res?.ok) {
      setSuccess(`Bestellt: ${materialDraft.qty} × ${materialDraft.label}.`);
      setMaterialDraft(null);
      setText("");
    } else {
      const data = res ? await res.json().catch(() => ({})) : {};
      setNote(data.error || "Bestellung fehlgeschlagen.");
    }
    setBusy(false);
  }

  async function confirmSite() {
    if (!siteDraft) return;
    const lat = parseFloat(siteDraft.lat);
    const lng = parseFloat(siteDraft.lng);
    if (!siteDraft.name.trim() || Number.isNaN(lat) || Number.isNaN(lng)) {
      setNote("Für das Objekt brauche ich Name und Standort (Breite, Länge).");
      return;
    }
    setBusy(true);
    const res = await fetch("/api/company", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "site.add", name: siteDraft.name.trim(), lat, lng, radiusM: 200 }),
    }).catch(() => null);
    if (res?.ok) {
      setSuccess(`Objekt „${siteDraft.name.trim()}" angelegt.`);
      setSiteDraft(null);
      setText("");
      window.dispatchEvent(new Event("schifta:company-changed"));
    } else {
      const data = res ? await res.json().catch(() => ({})) : {};
      setNote(data.error || "Anlegen fehlgeschlagen.");
    }
    setBusy(false);
  }

  async function confirmReport() {
    if (!reportDraft) return;
    setBusy(true);
    const now = new Date();
    const from = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-01`;
    const to = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
    const res = await fetch("/api/admin/reports", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ siteId: reportDraft.siteId, from, to }),
    }).catch(() => null);
    const data = res ? await res.json().catch(() => ({})) : {};
    if (res?.ok) {
      setSuccess(
        data.report?.mailStatus === "sent"
          ? `Bericht für „${reportDraft.siteName}" gesendet.`
          : `Bericht für „${reportDraft.siteName}" erstellt — Versand vorgemerkt (Mail-Schlüssel fehlt), liegt im Kunden-Login bereit.`,
      );
      setReportDraft(null);
      setText("");
    } else {
      setNote(data.error || "Bericht fehlgeschlagen.");
    }
    setBusy(false);
  }

  /** Anhang aus dem Plus-Menü (Datei/Foto/Kamera): gleiche Pipeline
      wie Dokumente (Typ + max. ~4 MB), als Data-URL ans Feld gehängt. */
  function onAttachFile(file: File | undefined) {
    setPlusOpen(false);
    if (!file) return;
    const okType = /^(image\/(jpeg|png|webp)|application\/pdf)$/.test(file.type);
    if (!okType) {
      setNote("Nur Bilder (JPG, PNG, WebP) oder PDF.");
      return;
    }
    if (file.size > 4_200_000) {
      setNote("Datei zu groß (max. 4 MB).");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setAttachment({ name: file.name, dataUrl: String(reader.result || "") });
    reader.onerror = () => setNote("Datei konnte nicht gelesen werden.");
    reader.readAsDataURL(file);
  }

  /* ── Sprach-Modus ───────────────────────────────────────────────
     Die Figur über dem Feld ist der Einstieg: Tipp öffnet den Modus
     und startet die Erkennung sofort (durchgehend + Zwischenergebnis,
     damit man der Figur beim Zuhören zusehen kann). Das finale
     Transkript geht ohne weiteren Tipp in die Auswertung. Ehrliche
     Fehlerzustände statt nackter Meldungen (Defekt 11.12.2026):
     blockiertes Mikrofon ist der häufigste Fall. */
  type SpeechRec = {
    lang: string;
    interimResults: boolean;
    continuous: boolean;
    start: () => void;
    stop: () => void;
    onresult: ((e: {
      resultIndex: number;
      results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }>;
    }) => void) | null;
    onerror: ((e: { error?: string }) => void) | null;
    onend: (() => void) | null;
  };

  function stopListening() {
    try {
      recRef.current?.stop();
    } catch {
      /* bereits beendet */
    }
    recRef.current = null;
    setListening(false);
  }

  function closeVoice() {
    stopListening();
    setVoiceOpen(false);
  }

  useEffect(() => {
    if (!voiceOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeVoice();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [voiceOpen]);

  function openVoice() {
    setVoiceNote("");
    setVoiceHeard("");
    setVoiceOpen(true);
    startListening();
  }

  function startListening() {
    setVoiceNote("");
    const w = window as unknown as {
      SpeechRecognition?: new () => SpeechRec;
      webkitSpeechRecognition?: new () => SpeechRec;
    };
    const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Ctor) {
      setVoiceNote("Dieser Browser kann keine Sprache erkennen (Chrome oder Safari können es) — bitte tippen.");
      return;
    }
    try {
      const rec = new Ctor();
      recRef.current = rec;
      rec.lang = "de-DE";
      rec.interimResults = true;
      rec.continuous = true;
      rec.onresult = (e) => {
        let interim = "";
        let finalText = "";
        for (let i = e.resultIndex; i < e.results.length; i++) {
          const r = e.results[i];
          if (r.isFinal) finalText += r[0]?.transcript || "";
          else interim += r[0]?.transcript || "";
        }
        if (finalText.trim()) {
          const value = finalText.trim();
          setVoiceHeard(value);
          stopListening();
          setVoiceOpen(false);
          void submit(value);
        } else if (interim) {
          setVoiceHeard(interim);
        }
      };
      rec.onerror = (e) => {
        const code = e?.error || "";
        if (code === "not-allowed" || code === "service-not-allowed") {
          setVoiceNote("Mikrofon ist blockiert — bitte im Browser erlauben und noch einmal tippen.");
        } else if (code === "no-speech") {
          setVoiceNote("Nichts gehört — bitte noch einmal sprechen.");
        } else if (code === "audio-capture") {
          setVoiceNote("Kein Mikrofon gefunden.");
        } else if (code === "network") {
          setVoiceNote("Spracheingabe braucht eine Internetverbindung.");
        } else if (code !== "aborted") {
          setVoiceNote("Spracheingabe hat nicht geklappt — bitte tippen.");
        }
        if (recRef.current === rec) recRef.current = null;
        setListening(false);
        stopVoiceMeter();
      };
      rec.onend = () => {
        if (recRef.current === rec) recRef.current = null;
        setListening(false);
        stopVoiceMeter();
      };
      rec.start();
      setListening(true);
      void startVoiceMeter();
    } catch {
      setVoiceNote("Spracheingabe hat nicht geklappt — bitte tippen.");
      setListening(false);
    }
  }

  /** Anhang (Plus-Menü) als Moment an die laufende Schicht hängen —
      der vorhandene Scan-/Doku-Ablauf (Session-Story). */
  async function attachToShift() {
    if (!attachment) return;
    setBusy(true);
    const res = await fetch("/api/shifts", { cache: "no-store" }).catch(() => null);
    const shifts: { id: string; status: string }[] = res?.ok ? (await res.json()).shifts || [] : [];
    const active = shifts.find((s) => s.status === "running" || s.status === "paused");
    if (!active) {
      setNote("Keine laufende Schicht — die Datei bleibt angehängt.");
      setBusy(false);
      return;
    }
    const patch = await fetch("/api/shifts", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: active.id, action: "addStory", note: text.trim() || undefined, photo: attachment.dataUrl }),
    }).catch(() => null);
    if (patch?.ok) {
      setSuccess("Datei an die Schicht gehängt.");
      setAttachment(null);
      setText("");
      window.dispatchEvent(new Event("schifta:assignments-changed"));
    } else {
      setNote("Anhängen hat nicht geklappt.");
    }
    setBusy(false);
  }

  /** Plus-Menü öffnen — in der nativen Hülle (Capacitor) das echte
      Aktionsblatt, im Web das ruhige Sheet im selben Muster. */
  function openPlusMenu() {
    const cap = (window as unknown as { Capacitor?: { Plugins?: { ActionSheet?: { showActions: (o: unknown) => Promise<{ index: number }> } } } }).Capacitor;
    const sheet = cap?.Plugins?.ActionSheet;
    if (sheet) {
      void sheet
        .showActions({
          title: "Hinzufügen",
          options: [
            { title: "Datei" },
            { title: "Foto" },
            { title: "Foto aufnehmen" },
            { title: "Abbrechen", style: "cancel" },
          ],
        })
        .then((r) => {
          if (r.index === 0) fileRef.current?.click();
          else if (r.index === 1) photoRef.current?.click();
          else if (r.index === 2) cameraRef.current?.click();
        })
        .catch(() => setPlusOpen(true));
      return;
    }
    setPlusOpen(true);
  }

  const hasText = text.trim().length > 0;
  const HONEST = "Regelbasiert — Speichern erst nach Bestätigung.";

  return (
    <div
      className={`sb-composer fixed inset-x-0 lg:left-72 ${
        sheetOpen ? "inset-y-0 z-40 bg-ink/25 pointer-events-auto" : "pointer-events-none bottom-0 z-30"
      }`}
      onClick={sheetOpen ? (e) => { if (e.target === e.currentTarget) setSheetOpen(false); } : undefined}
    >
      <div
        className={`pointer-events-auto relative mx-auto flex w-full max-w-xl flex-col lg:max-w-3xl ${
          sheetOpen
            ? "animate-sheet-in h-full bg-paper px-5 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-composer ring-1 ring-line lg:my-4 lg:h-[calc(100%-2rem)] lg:rounded-sheet"
            : "px-5 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-1"
        }`}
        style={
          dragY !== null
            ? { transform: `translateY(${dragY}px)`, transition: "none" }
            : { transition: "transform 300ms cubic-bezier(0.22,1,0.36,1)" }
        }
      >
        {/* Drag-Griff (11.12.2026): sichtbarer Griff oben am
            Chat-Bereich — ziehen öffnet das Sheet auf volle Höhe
            bzw. stellt die kompakte Leiste wieder her; Tippen
            schaltet um. */}
        <div
          role="button"
          aria-label={sheetOpen ? "Chat schließen" : "Chat öffnen"}
          aria-expanded={sheetOpen}
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              setSheetOpen((v) => !v);
            }
          }}
          onPointerDown={onHandlePointerDown}
          onPointerMove={onHandlePointerMove}
          onPointerUp={onHandlePointerUp}
          onPointerCancel={() => {
            dragStartY.current = null;
            setDragY(null);
          }}
          className={`flex w-full shrink-0 cursor-grab touch-none items-center justify-center active:cursor-grabbing lg:cursor-pointer ${
            sheetOpen ? "h-7" : "h-3"
          }`}
        >
          {/* Drag-Handle NUR im geöffneten Chat-Sheet (Stefan, 16:25 Uhr):
              In der geschlossenen Leiste liegt KEINE sichtbare Linie über
              dem Inhalt anderer Ansichten — dort bleibt nur eine
              unsichtbare Greif-Fläche für die Geste. Desktop: kein Griff. */}
          {sheetOpen && <span className="sheet-grip-bar lg:hidden" aria-hidden />}
        </div>
        {sheetOpen && (
          <button
            type="button"
            onClick={() => setSheetOpen(false)}
            aria-label="Chat schließen"
            className="absolute right-4 top-3 z-10 hidden h-9 w-9 items-center justify-center rounded-full bg-fill text-soft transition hover:bg-line hover:text-ink lg:flex"
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden>
              <path d="M5 5l14 14M19 5L5 19" />
            </svg>
          </button>
        )}

        {/* Scroll-Bereich: im offenen Sheet der Chat-Verlauf über den
            Karten; kompakt bleiben die Karten über dem Feld sichtbar
            (höhenbegrenzt + scrollbar statt die Seite zu überdecken). */}
        <div ref={scrollRef} className={sheetOpen ? "min-h-0 flex-1 overflow-y-auto" : "max-h-[46dvh] overflow-y-auto"}>
          {sheetOpen && (
            <div className="flex flex-col gap-3 pb-2 pt-1">
              {thread.length === 0 ? (
                <p className="px-2 py-6 text-center text-[15px] leading-relaxed text-faint">
                  Schreib unten eine Nachricht — ich plane, trage ein und antworte hier.
                </p>
              ) : (
                thread.map((m) =>
                  m.role === "user" ? (
                    <div
                      key={m.id}
                      className="animate-rise max-w-[85%] self-end rounded-3xl rounded-br-lg bg-primary px-4 py-2.5 text-[15px] leading-snug text-white"
                    >
                      {m.text}
                    </div>
                  ) : (
                    <div key={m.id} className="animate-rise flex max-w-[92%] items-start gap-2 self-start">
                      <KiFigur
                        variante="blau"
                        zustand="ruhig"
                        className="mt-0.5 h-6 w-6 shrink-0 drop-shadow-[0_2px_5px_rgba(23,20,16,0.18)]"
                      />
                      <p className="rounded-3xl rounded-bl-lg bg-fill px-4 py-2.5 text-[15px] leading-snug">{m.text}</p>
                    </div>
                  ),
                )
              )}
            </div>
          )}
        {/* Vorschau-Karte: Schichtplan */}
        {preview && (
          <div className="mb-2 rounded-sheet bg-white p-5 shadow-pop ring-1 ring-line">
            <h3 className="text-base font-semibold tracking-tight">Vorschau</h3>
            {preview.problems.length > 0 ? (
              <>
                <ul className="mt-2 flex flex-col gap-1 text-sm text-soft">
                  {preview.problems.map((p) => (
                    <li key={p}>• {p}</li>
                  ))}
                </ul>
                <button
                  onClick={() => setPreview(null)}
                  className="mt-4 rounded-full bg-ink px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-ink/70"
                >
                  Schließen
                </button>
              </>
            ) : (
              <>
                <p className="mt-2 text-[15px] leading-[1.5]">
                  <strong>{preview.member?.name}</strong> · {preview.weekdays.map((d) => WEEKDAY_LABEL[d]).join(", ")} ·{" "}
                  {preview.startTime}–{preview.endTime} Uhr
                  {preview.location ? ` · ${preview.location}` : ""}
                </p>
                <p className="mt-1 text-sm text-soft">
                  {preview.dates.length} Einsätze · 4 Wochen.
                </p>
                <div className="mt-4 flex gap-2">
                  <button
                    onClick={confirmPreview}
                    disabled={busy}
                    className="flex-1 rounded-full bg-ink px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-ink/70 disabled:opacity-50"
                  >
                    Übernehmen
                  </button>
                  <button
                    onClick={() => setPreview(null)}
                    className="flex-1 rounded-full bg-white px-5 py-2.5 text-sm font-semibold ring-1 ring-line transition hover:bg-fill"
                  >
                    Verwerfen
                  </button>
                </div>
              </>
            )}
            <p className="mt-3 text-[14px] text-faint">{HONEST}</p>
          </div>
        )}

        {/* Vorschau-Karte: Einladung */}
        {inviteEmail && (
          <div className="mb-2 rounded-sheet bg-white p-5 shadow-pop ring-1 ring-line">
            <h3 className="text-base font-semibold tracking-tight">Einladung</h3>
            <p className="mt-2 text-[15px] leading-[1.5]">
              <strong>{inviteEmail}</strong> einladen — Code per E-Mail oder direkt teilen.
            </p>
            <div className="mt-4 flex gap-2">
              <button
                onClick={confirmInvite}
                disabled={busy}
                className="flex-1 rounded-full bg-ink px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-ink/70 disabled:opacity-50"
              >
                Einladen
              </button>
              <button
                onClick={() => setInviteEmail(null)}
                className="flex-1 rounded-full bg-white px-5 py-2.5 text-sm font-semibold ring-1 ring-line transition hover:bg-fill"
              >
                Verwerfen
              </button>
            </div>
            <p className="mt-3 text-[14px] text-faint">{HONEST}</p>
          </div>
        )}

        {/* Vorschau-Karte: Schicht ändern / streichen */}
        {change && (
          <div className="mb-2 rounded-sheet bg-white p-5 shadow-pop ring-1 ring-line">
            <h3 className="text-base font-semibold tracking-tight">
              {change.parsed.mode === "delete" ? "Einsatz streichen" : "Einsatz ändern"}
            </h3>
            {change.parsed.problems.length > 0 ? (
              <>
                <ul className="mt-2 flex flex-col gap-1 text-sm text-soft">
                  {change.parsed.problems.map((p) => (
                    <li key={p}>• {p}</li>
                  ))}
                </ul>
                <button
                  onClick={() => setChange(null)}
                  className="mt-4 rounded-full bg-ink px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-ink/70"
                >
                  Schließen
                </button>
              </>
            ) : !change.lookupDone || !change.existing ? (
              <>
                <p className="mt-2 text-[15px] leading-[1.5]">
                  Für {change.parsed.member?.name} ist am{" "}
                  {new Date(`${change.parsed.date}T12:00:00`).toLocaleDateString("de-DE", {
                    weekday: "long",
                    day: "numeric",
                    month: "long",
                  })}{" "}
                  kein Einsatz eingetragen — es gibt nichts zu {change.parsed.mode === "delete" ? "streichen" : "ändern"}.
                </p>
                <button
                  onClick={() => setChange(null)}
                  className="mt-4 rounded-full bg-ink px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-ink/70"
                >
                  Schließen
                </button>
              </>
            ) : (
              <>
                <p className="mt-2 text-[15px] leading-[1.5]">
                  <strong>{change.parsed.member?.name}</strong> ·{" "}
                  {new Date(`${change.parsed.date}T12:00:00`).toLocaleDateString("de-DE", {
                    weekday: "long",
                    day: "numeric",
                    month: "long",
                  })}
                </p>
                <p className="mt-1 text-[15px] leading-[1.5]">
                  Bisher: „{change.existing.title}" · {change.existing.startTime}
                  {change.existing.endTime ? `–${change.existing.endTime}` : ""} Uhr
                  {change.parsed.mode === "update" && (
                    <>
                      {" "}
                      → Neu: {change.parsed.startTime}–{change.parsed.endTime} Uhr
                    </>
                  )}
                </p>
                {change.existingCount > 1 && (
                  <p className="mt-1 text-sm text-soft">
                    {change.existingCount} Einsätze an dem Tag — geändert wird der erste.
                  </p>
                )}
                <div className="mt-4 flex gap-2">
                  <button
                    onClick={confirmChange}
                    disabled={busy}
                    className="flex-1 rounded-full bg-ink px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-ink/70 disabled:opacity-50"
                  >
                    {change.parsed.mode === "delete" ? "Einsatz streichen" : "Änderung übernehmen"}
                  </button>
                  <button
                    onClick={() => setChange(null)}
                    className="flex-1 rounded-full bg-white px-5 py-2.5 text-sm font-semibold ring-1 ring-line transition hover:bg-fill"
                  >
                    Verwerfen
                  </button>
                </div>
              </>
            )}
            <p className="mt-3 text-[14px] text-faint">{HONEST}</p>
          </div>
        )}

        {/* Vorschau-Karte: Aufgabe mit Bereichen (noch änderbar) */}
        {taskDraft && (
          <div className="mb-2 max-h-[62dvh] overflow-y-auto rounded-sheet bg-white p-5 shadow-pop ring-1 ring-line">
            <h3 className="text-base font-semibold tracking-tight">Aufgabe</h3>
            {taskProblems.length > 0 && (
              <ul className="mt-2 flex flex-col gap-1 text-sm text-soft">
                {taskProblems.map((p) => (
                  <li key={p}>• {p}</li>
                ))}
              </ul>
            )}
            <div className="mt-3">
              <TaskEditorDraft draft={taskDraft} onChange={setTaskDraft} loadMembers={loadMembers} />
            </div>
            <div className="mt-4 flex gap-2">
              <button
                onClick={confirmTask}
                disabled={busy || !taskValid}
                className="flex-1 rounded-full bg-ink px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-ink/70 disabled:opacity-50"
              >
                Aufgabe erstellen
              </button>
              <button
                onClick={() => setTaskDraft(null)}
                className="flex-1 rounded-full bg-white px-5 py-2.5 text-sm font-semibold ring-1 ring-line transition hover:bg-fill"
              >
                Verwerfen
              </button>
            </div>
            <p className="mt-3 text-[14px] text-faint">{HONEST}</p>
          </div>
        )}

        {/* Vorschau-Karte: Abwesenheit (Stufe 2 — beantragen oder entscheiden) */}
        {absence && (
          <div className="mb-2 rounded-sheet bg-white p-5 shadow-pop ring-1 ring-line">
            <h3 className="text-base font-semibold tracking-tight">
              {absence.parsed.mode === "decide"
                ? absence.parsed.decision === "genehmigt"
                  ? "Antrag genehmigen"
                  : "Antrag ablehnen"
                : "Abwesenheit"}
            </h3>
            {absence.parsed.problems.length > 0 ? (
              <>
                <ul className="mt-2 flex flex-col gap-1 text-sm text-soft">
                  {absence.parsed.problems.map((p) => (
                    <li key={p}>• {p}</li>
                  ))}
                </ul>
                <button
                  onClick={() => setAbsence(null)}
                  className="mt-4 rounded-full bg-ink px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-ink/70"
                >
                  Schließen
                </button>
              </>
            ) : absence.parsed.mode === "decide" ? (
              absence.open ? (
                <>
                  <p className="mt-2 text-[15px] leading-[1.5]">
                    <strong>{absence.open.userName}</strong> · {ABSENCE_KIND_LABEL[absence.open.kind] || "Abwesenheit"}
                  </p>
                  <p className="mt-1 text-[15px] leading-[1.5]">
                    {dateLong(absence.open.from)}
                    {absence.open.to !== absence.open.from ? ` bis ${dateLong(absence.open.to)}` : ""}
                  </p>
                  <div className="mt-4 flex gap-2">
                    <button
                      onClick={confirmAbsence}
                      disabled={busy}
                      className="flex-1 rounded-full bg-ink px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-ink/70 disabled:opacity-50"
                    >
                      {absence.parsed.decision === "genehmigt" ? "Genehmigen" : "Ablehnen"}
                    </button>
                    <button
                      onClick={() => setAbsence(null)}
                      className="flex-1 rounded-full bg-white px-5 py-2.5 text-sm font-semibold ring-1 ring-line transition hover:bg-fill"
                    >
                      Verwerfen
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <p className="mt-2 text-[15px] leading-[1.5]">
                    Für {absence.parsed.member?.name} liegt kein offener Antrag vor, der dazu passt — es gibt nichts zu entscheiden.
                  </p>
                  <button
                    onClick={() => setAbsence(null)}
                    className="mt-4 rounded-full bg-ink px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-ink/70"
                  >
                    Schließen
                  </button>
                </>
              )
            ) : (
              <>
                <p className="mt-2 text-[15px] leading-[1.5]">
                  <strong>{ABSENCE_KIND_LABEL[absence.parsed.kind || "sonstiges"]}</strong> · {dateLong(absence.parsed.from)}
                  {absence.parsed.to !== absence.parsed.from ? ` bis ${dateLong(absence.parsed.to)}` : ""}
                </p>
                {absence.parsed.member && (
                  <p className="mt-1 text-sm text-warn">
                    Hinweis: Der Antrag würde für DICH angelegt.
                  </p>
                )}
                <div className="mt-4 flex gap-2">
                  <button
                    onClick={confirmAbsence}
                    disabled={busy}
                    className="flex-1 rounded-full bg-ink px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-ink/70 disabled:opacity-50"
                  >
                    Beantragen
                  </button>
                  <button
                    onClick={() => setAbsence(null)}
                    className="flex-1 rounded-full bg-white px-5 py-2.5 text-sm font-semibold ring-1 ring-line transition hover:bg-fill"
                  >
                    Verwerfen
                  </button>
                </div>
              </>
            )}
            <p className="mt-3 text-[14px] text-faint">{HONEST}</p>
          </div>
        )}

        {/* Vorschau-Karte: Tausch (Stufe 2) */}
        {swap && (
          <div className="mb-2 rounded-sheet bg-white p-5 shadow-pop ring-1 ring-line">
            <h3 className="text-base font-semibold tracking-tight">
              {swap.parsed.mode === "offer" ? "Tausch anbieten" : "Schicht übernehmen"}
            </h3>
            {swap.parsed.problems.length > 0 ? (
              <>
                <ul className="mt-2 flex flex-col gap-1 text-sm text-soft">
                  {swap.parsed.problems.map((p) => (
                    <li key={p}>• {p}</li>
                  ))}
                </ul>
                <button
                  onClick={() => setSwap(null)}
                  className="mt-4 rounded-full bg-ink px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-ink/70"
                >
                  Schließen
                </button>
              </>
            ) : !swap.entry ? (
              <>
                <p className="mt-2 text-[15px] leading-[1.5]">
                  {swap.parsed.mode === "offer"
                    ? `Für ${dateLong(swap.parsed.date)} ist bei dir kein Einsatz eingetragen, den du anbieten könntest.`
                    : `Von ${swap.parsed.member?.name} liegt für ${dateLong(swap.parsed.date)} kein offenes Tausch-Angebot vor.`}
                </p>
                <button
                  onClick={() => setSwap(null)}
                  className="mt-4 rounded-full bg-ink px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-ink/70"
                >
                  Schließen
                </button>
              </>
            ) : (
              <>
                <p className="mt-2 text-[15px] leading-[1.5]">
                  <strong>„{swap.entry.title}"</strong> · {dateLong(swap.entry.date)} · {swap.entry.startTime}
                  {swap.entry.endTime ? `–${swap.entry.endTime}` : ""} Uhr
                  {swap.parsed.mode === "accept" && swap.parsed.member ? ` · von ${swap.parsed.member.name}` : ""}
                </p>
                {swap.entryCount > 1 && (
                  <p className="mt-1 text-sm text-soft">
                    {swap.entryCount} passende Einsätze — genommen wird der erste.
                  </p>
                )}
                <div className="mt-4 flex gap-2">
                  <button
                    onClick={confirmSwap}
                    disabled={busy}
                    className="flex-1 rounded-full bg-ink px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-ink/70 disabled:opacity-50"
                  >
                    {swap.parsed.mode === "offer" ? "Zum Tausch anbieten" : "Übernahme anfragen"}
                  </button>
                  <button
                    onClick={() => setSwap(null)}
                    className="flex-1 rounded-full bg-white px-5 py-2.5 text-sm font-semibold ring-1 ring-line transition hover:bg-fill"
                  >
                    Verwerfen
                  </button>
                </div>
              </>
            )}
            <p className="mt-3 text-[14px] text-faint">{HONEST}</p>
          </div>
        )}

        {/* Vorschau-Karte: Verfügbarkeit (Stufe 2) */}
        {availability && (
          <div className="mb-2 rounded-sheet bg-white p-5 shadow-pop ring-1 ring-line">
            <h3 className="text-base font-semibold tracking-tight">Verfügbarkeit</h3>
            {availability.problems.length > 0 ? (
              <>
                <ul className="mt-2 flex flex-col gap-1 text-sm text-soft">
                  {availability.problems.map((p) => (
                    <li key={p}>• {p}</li>
                  ))}
                </ul>
                <button
                  onClick={() => setAvailability(null)}
                  className="mt-4 rounded-full bg-ink px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-ink/70"
                >
                  Schließen
                </button>
              </>
            ) : (
              <>
                <p className="mt-2 text-[15px] leading-[1.5]">
                  {availability.mode === "off" ? (
                    <>
                      <strong>{availability.weekday !== null ? WEEKDAY_ADVERB[availability.weekday] : ""}</strong> kannst
                      du nicht — der Tag wird als nicht verfügbar eingetragen.
                    </>
                  ) : (
                    <>
                      <strong>{availability.weekday !== null ? WEEKDAY_ADVERB[availability.weekday] : ""}</strong>{" "}
                      {availability.from}–{availability.to} Uhr verfügbar
                      {availability.from === "00:00" ? " (ab Tagesanfang)" : ""}.
                    </>
                  )}
                </p>
                {availability.member && (
                  <p className="mt-1 text-sm text-warn">
                    Hinweis: Gespeichert wird für DICH.
                  </p>
                )}
                <div className="mt-4 flex gap-2">
                  <button
                    onClick={confirmAvailability}
                    disabled={busy}
                    className="flex-1 rounded-full bg-ink px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-ink/70 disabled:opacity-50"
                  >
                    Speichern
                  </button>
                  <button
                    onClick={() => setAvailability(null)}
                    className="flex-1 rounded-full bg-white px-5 py-2.5 text-sm font-semibold ring-1 ring-line transition hover:bg-fill"
                  >
                    Verwerfen
                  </button>
                </div>
              </>
            )}
            <p className="mt-3 text-[14px] text-faint">{HONEST}</p>
          </div>
        )}

        {/* Vorschau-Karte: Zeit-Freigabe (Stufe 3 — 9.4) */}
        {timeApproval && (
          <div className="mb-2 rounded-sheet bg-white p-5 shadow-pop ring-1 ring-line">
            <h3 className="text-base font-semibold tracking-tight">
              {timeApproval.parsed.decision === "freigegeben"
                ? "Zeiten freigeben"
                : "Zeiten zurückschicken"}
            </h3>
            {timeApproval.parsed.problems.length > 0 ? (
              <>
                <ul className="mt-2 flex flex-col gap-1 text-sm text-soft">
                  {timeApproval.parsed.problems.map((p) => (
                    <li key={p}>• {p}</li>
                  ))}
                </ul>
                <button
                  onClick={() => setTimeApproval(null)}
                  className="mt-4 rounded-full bg-ink px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-ink/70"
                >
                  Schließen
                </button>
              </>
            ) : timeApproval.rows.length === 0 ? (
              <>
                <p className="mt-2 text-[15px] leading-[1.5]">
                  Für {timeApproval.parsed.member?.name} liegen {timeApproval.parsed.periodLabel} keine offenen
                  Zeiten vor — alles ist schon entschieden.
                </p>
                <button
                  onClick={() => setTimeApproval(null)}
                  className="mt-4 rounded-full bg-ink px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-ink/70"
                >
                  Schließen
                </button>
              </>
            ) : (
              <>
                <p className="mt-2 text-[15px] leading-[1.5]">
                  <strong>{timeApproval.parsed.member?.name}</strong> · {timeApproval.parsed.periodLabel} ·{" "}
                  {timeApproval.rows.length}{" "}
                  {timeApproval.rows.length === 1 ? "Schicht" : "Schichten"} ·{" "}
                  {Math.floor(timeApproval.rows.reduce((s, r) => s + r.netMinutes, 0) / 60)} Std.{" "}
                  {String(timeApproval.rows.reduce((s, r) => s + r.netMinutes, 0) % 60).padStart(2, "0")} Min.
                </p>
                <ul className="mt-2 flex flex-col gap-1 text-sm text-soft">
                  {timeApproval.rows.slice(0, 6).map((r) => (
                    <li key={r.id}>
                      {dateLong(r.startAt.slice(0, 10))} · {r.label || "Schicht"} ·{" "}
                      {Math.floor(r.netMinutes / 60)} Std. {String(r.netMinutes % 60).padStart(2, "0")} Min.
                    </li>
                  ))}
                  {timeApproval.rows.length > 6 && <li>… und {timeApproval.rows.length - 6} weitere</li>}
                </ul>
                {timeApproval.parsed.decision === "zurueck" && timeApproval.parsed.comment && (
                  <p className="mt-2 text-[15px] leading-[1.5]">
                    Kommentar: „{timeApproval.parsed.comment}"
                  </p>
                )}
                <div className="mt-4 flex gap-2">
                  <button
                    onClick={confirmTimeApproval}
                    disabled={busy}
                    className="flex-1 rounded-full bg-ink px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-ink/70 disabled:opacity-50"
                  >
                    {timeApproval.parsed.decision === "freigegeben" ? "Freigeben" : "Zurückschicken"}
                  </button>
                  <button
                    onClick={() => setTimeApproval(null)}
                    className="flex-1 rounded-full bg-white px-5 py-2.5 text-sm font-semibold ring-1 ring-line transition hover:bg-fill"
                  >
                    Verwerfen
                  </button>
                </div>
              </>
            )}
            <p className="mt-3 text-[14px] text-faint">{HONEST}</p>
          </div>
        )}

        {/* Vorschau-Karte: Automation (Stufe 3 — 9.5) */}
        {automation && (
          <div className="mb-2 rounded-sheet bg-white p-5 shadow-pop ring-1 ring-line">
            <h3 className="text-base font-semibold tracking-tight">Automation</h3>
            {automation.parsed.problems.length > 0 || !automation.parsed.key ? (
              <>
                <ul className="mt-2 flex flex-col gap-1 text-sm text-soft">
                  {(automation.parsed.problems.length
                    ? automation.parsed.problems
                    : ["Welche Automation meinst du?"]
                  ).map((p) => (
                    <li key={p}>• {p}</li>
                  ))}
                </ul>
                <button
                  onClick={() => setAutomation(null)}
                  className="mt-4 rounded-full bg-ink px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-ink/70"
                >
                  Schließen
                </button>
              </>
            ) : automation.current === automation.parsed.enabled ? (
              <>
                <p className="mt-2 text-[15px] leading-[1.5]">
                  Die {automation.parsed.label} sind bereits {automation.parsed.enabled ? "eingeschaltet" : "ausgeschaltet"} —
                  es ändert sich nichts.
                </p>
                <button
                  onClick={() => setAutomation(null)}
                  className="mt-4 rounded-full bg-ink px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-ink/70"
                >
                  Schließen
                </button>
              </>
            ) : (
              <>
                <p className="mt-2 text-[15px] leading-[1.5]">
                  <strong>{automation.parsed.label}</strong> werden{" "}
                  {automation.parsed.enabled ? "eingeschaltet" : "ausgeschaltet"}.
                </p>
                <div className="mt-4 flex gap-2">
                  <button
                    onClick={confirmAutomation}
                    disabled={busy}
                    className="flex-1 rounded-full bg-ink px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-ink/70 disabled:opacity-50"
                  >
                    {automation.parsed.enabled ? "Einschalten" : "Ausschalten"}
                  </button>
                  <button
                    onClick={() => setAutomation(null)}
                    className="flex-1 rounded-full bg-white px-5 py-2.5 text-sm font-semibold ring-1 ring-line transition hover:bg-fill"
                  >
                    Verwerfen
                  </button>
                </div>
              </>
            )}
            <p className="mt-3 text-[14px] text-faint">{HONEST}</p>
          </div>
        )}

        {/* Anzeige-Karte: offene Festag-Entscheidungen (Stufe 3 — 9.6, nur Anzeige) */}
        {decisions && (
          <div className="mb-2 rounded-sheet bg-white p-5 shadow-pop ring-1 ring-line">
            <h3 className="text-base font-semibold tracking-tight">Offene Entscheidungen</h3>
            {decisions.mode === "demo" && (
              <p className="mt-1 text-[14px] font-medium text-warn">
                Beispiel-Daten — noch nicht live verbunden.
              </p>
            )}
            {decisions.decisions.length === 0 ? (
              <p className="mt-2 text-[15px] leading-[1.5]">Gerade ist nichts offen.</p>
            ) : (
              <ul className="mt-3 flex flex-col gap-3">
                {decisions.decisions.map((d) => (
                  <li key={d.id} className="border-b border-divider pb-3 last:border-0 last:pb-0">
                    <p className="text-[15px] font-semibold leading-[1.4]">{d.title}</p>
                    <p className="mt-0.5 text-sm text-soft">
                      {d.project}
                      {d.dueLabel ? ` · ${d.dueLabel}` : ""}
                    </p>
                    {d.context && <p className="mt-0.5 text-sm text-soft">{d.context}</p>}
                    <a
                      href={d.url}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-1.5 inline-block text-sm font-semibold text-accent"
                    >
                      Entscheiden →
                    </a>
                  </li>
                ))}
              </ul>
            )}
            <button
              onClick={() => setDecisions(null)}
              className="mt-4 rounded-full bg-ink px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-ink/70"
            >
              Schließen
            </button>
          </div>
        )}

        {/* ── Bündel 12: Bestätigungs-Karten der Aktions-Schicht ── */}
        {teamMsg && (
          <div className="mb-2 rounded-sheet bg-white p-5 shadow-pop ring-1 ring-line">
            <h3 className="text-base font-semibold tracking-tight">
              {teamMsg.toName ? `Nachricht an ${teamMsg.toName}` : "Nachricht ans Team"}
            </h3>
            <p className="mt-2 text-[15px] leading-[1.5]">„{teamMsg.text}"</p>
            <div className="mt-4 flex gap-2">
              <button onClick={confirmTeamMsg} disabled={busy} className="rounded-full bg-ink px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-ink/70 disabled:opacity-50">
                Senden
              </button>
              <button onClick={() => setTeamMsg(null)} className="rounded-full bg-white px-5 py-2.5 text-sm font-semibold ring-1 ring-line transition hover:bg-fill">
                Abbrechen
              </button>
            </div>
          </div>
        )}
        {materialDraft && (
          <div className="mb-2 rounded-sheet bg-white p-5 shadow-pop ring-1 ring-line">
            <h3 className="text-base font-semibold tracking-tight">Material bestellen</h3>
            <p className="mt-2 text-[15px] leading-[1.5]">
              {materialDraft.qty} × {materialDraft.label}
            </p>
            {matSites.length > 0 && (
              <div className="nb-chips mt-3" role="group" aria-label="Objekt">
                {matSites.map((n) => <button key={n} type="button" aria-pressed={matSite === n} onClick={() => setMatSite(matSite === n ? "" : n)}>{n}</button>)}
              </div>
            )}
            <div className="mt-4 flex gap-2">
              <button onClick={confirmMaterial} disabled={busy} className="rounded-full bg-ink px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-ink/70 disabled:opacity-50">
                Bestellen
              </button>
              <button onClick={() => setMaterialDraft(null)} className="rounded-full bg-white px-5 py-2.5 text-sm font-semibold ring-1 ring-line transition hover:bg-fill">
                Abbrechen
              </button>
            </div>
          </div>
        )}
        {siteDraft && (
          <div className="mb-2 rounded-sheet bg-white p-5 shadow-pop ring-1 ring-line">
            <h3 className="text-base font-semibold tracking-tight">Objekt anlegen</h3>
            <p className="mt-2 text-[15px] font-medium">{siteDraft.name}</p>
            <div className="mt-3 flex gap-2">
              <input
                value={siteDraft.lat}
                onChange={(e) => setSiteDraft({ ...siteDraft, lat: e.target.value })}
                placeholder="Breite, z. B. 48.5442"
                inputMode="decimal"
                aria-label="Breitengrad"
                className="min-w-0 flex-1 rounded-2xl bg-fill px-4 py-2.5 text-sm outline-none placeholder:text-faint focus:ring-2 focus:ring-ink/70"
              />
              <input
                value={siteDraft.lng}
                onChange={(e) => setSiteDraft({ ...siteDraft, lng: e.target.value })}
                placeholder="Länge, z. B. 12.1467"
                inputMode="decimal"
                aria-label="Längengrad"
                className="min-w-0 flex-1 rounded-2xl bg-fill px-4 py-2.5 text-sm outline-none placeholder:text-faint focus:ring-2 focus:ring-ink/70"
              />
            </div>
            <p className="mt-2 text-[14px] text-faint">Standort für den Start-Bereich (Radius 200 m).</p>
            <div className="mt-4 flex gap-2">
              <button onClick={confirmSite} disabled={busy} className="rounded-full bg-ink px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-ink/70 disabled:opacity-50">
                Anlegen
              </button>
              <button onClick={() => setSiteDraft(null)} className="rounded-full bg-white px-5 py-2.5 text-sm font-semibold ring-1 ring-line transition hover:bg-fill">
                Abbrechen
              </button>
            </div>
          </div>
        )}
        {reportDraft && (
          <div className="mb-2 rounded-sheet bg-white p-5 shadow-pop ring-1 ring-line">
            <h3 className="text-base font-semibold tracking-tight">Kunden-Bericht senden</h3>
            <p className="mt-2 text-[15px] leading-[1.5]">
              Bericht für <strong>{reportDraft.siteName}</strong> (laufender Monat) an {reportDraft.clientEmail} — Zeiten,
              Rundgang-Doku und Abnahmen als PDF.
            </p>
            <div className="mt-4 flex gap-2">
              <button onClick={confirmReport} disabled={busy} className="rounded-full bg-ink px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-ink/70 disabled:opacity-50">
                Senden
              </button>
              <button onClick={() => setReportDraft(null)} className="rounded-full bg-white px-5 py-2.5 text-sm font-semibold ring-1 ring-line transition hover:bg-fill">
                Abbrechen
              </button>
            </div>
          </div>
        )}

        {success && !sheetOpen && (
          <p className="mb-2 flex items-center gap-2 rounded-full bg-ink px-5 py-3 text-sm font-medium text-white">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M4 12.5l5 5L20 6.5" />
            </svg>
            {success}
          </p>
        )}
        {note &&
          !sheetOpen &&
          !preview &&
          !taskDraft &&
          !inviteEmail &&
          !change &&
          !absence &&
          !swap &&
          !availability &&
          !timeApproval &&
          !automation &&
          !decisions &&
          !teamMsg &&
          !materialDraft &&
          !siteDraft &&
          !reportDraft && (
          <p className="mb-2 rounded-full bg-white px-5 py-3 text-sm text-soft shadow-pop ring-1 ring-line">
            {note}
          </p>
        )}

        {/* Chat-Kontext: Schnell-Antworten als Chips AN DIESEM Feld —
            sie füllen das eine Eingabefeld, gesendet wird wie immer. */}
        {chatTarget && !text && (
          <div className="mb-2 flex flex-wrap gap-1.5">
            {["Bin gleich da", "Alles erledigt ✓", "Foto folgt gleich"].map((chip) => (
              <button
                key={chip}
                type="button"
                onClick={() => {
                  setText(chip);
                  areaRef.current?.focus();
                }}
                className="rounded-full bg-white/85 px-3.5 py-1.5 text-[14px] font-medium ring-1 ring-white/70 backdrop-blur transition hover:bg-white"
              >
                {chip}
              </button>
            ))}
          </div>
        )}

        {/* Anhang-Chip (Plus-Menü): Datei hängt am Feld, mit Ablage an
            die laufende Schicht (Session-Story) als echtem Ablauf. */}
        {attachment && (
          <div className="mb-2 flex items-center gap-3 rounded-sheet bg-white/80 px-4 py-2.5 shadow-pop ring-1 ring-white/70 backdrop-blur-xl">
            <span className="min-w-0 flex-1 truncate text-sm font-medium">{attachment.name}</span>
            <button onClick={attachToShift} disabled={busy} className="shrink-0 text-sm font-semibold text-accent disabled:opacity-50">
              An Schicht hängen
            </button>
            <button
              onClick={() => setAttachment(null)}
              aria-label="Anhang entfernen"
              className="shrink-0 text-lg leading-none text-soft transition hover:text-ink"
            >
              ×
            </button>
          </div>
        )}

        {/* Sprach-Modus (Feinschliff 11.12.2026): Die Figur ist groß
            über dem Feld entfaltet — sie hört zu (Zustand „sprechen"),
            zeigt das Gehörte live und schließt sich nach dem finalen
            Satz von selbst (der Satz geht direkt in die Auswertung). */}
        {voiceOpen && (
          <div className="animate-voice-in mb-2 rounded-sheet bg-white/85 px-5 pb-5 pt-4 shadow-composer ring-1 ring-white/70 backdrop-blur-xl">
            <div className="flex justify-center">
              <span className="animate-voice-fig block">
                <KiFigur
                  variante="blau"
                  zustand={listening ? "hoeren" : busy ? "denken" : "ruhig"}
                  level={voiceLevel}
                  className="h-28 w-28 drop-shadow-[0_6px_16px_rgba(23,20,16,0.20)]"
                />
              </span>
            </div>
            <p className="mt-1 min-h-6 text-center text-[15px] font-medium leading-snug text-soft">
              {voiceNote || voiceHeard || (listening ? "Ich höre zu …" : "Tippe aufs Mikrofon und sprich.")}
            </p>
            <div className="mt-3 flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => (listening ? stopListening() : startListening())}
                aria-label={listening ? "Zuhören stoppen" : "Zuhören starten"}
                className={`flex h-14 w-14 items-center justify-center rounded-full text-white transition ${
                  listening ? "animate-pulse bg-ink" : "bg-primary hover:bg-primary/85"
                }`}
              >
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <rect x="9" y="3" width="6" height="11" rx="3" />
                  <path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" />
                </svg>
              </button>
              <button
                type="button"
                onClick={closeVoice}
                aria-label="Sprach-Modus schließen"
                className="flex h-11 w-11 items-center justify-center rounded-full bg-white text-soft ring-1 ring-line transition hover:text-ink"
              >
                <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden>
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              </button>
            </div>
          </div>
        )}

        </div>

        {/* Maskottchen: Die KI-Figur sitzt LINKS über dem Feld — fester
            Begleiter des Felds und Einstieg in den Sprach-Modus (Tipp).
            Ruhig im Normalzustand; solange eine Auswertung läuft (busy),
            wandern ihre Augen („denken"). Im Sprach-Modus ersetzt sie
            das große Panel oben. Die Figur ist die WEISSE Blob-Figur
            wie überall im System (Ansage Stefan, 11.12.2026 — keine
            blaue Scheibe mehr); ein feiner Schatten lässt sie auf dem
            hellen Grund sauber stehen. */}
        {!voiceOpen && (
          <div className="flex shrink-0 items-center pl-1.5">
            <button
              type="button"
              onClick={openVoice}
              aria-label="Mit der KI sprechen"
              className="grid h-11 w-11 place-items-center rounded-full transition active:scale-95"
            >
              <KiFigur
                variante="blau"
                zustand={busy ? "denken" : "ruhig"}
                className="h-9 w-9 drop-shadow-[0_3px_7px_rgba(23,20,16,0.22)]"
              />
            </button>
          </div>
        )}

        {/* Eingabe-Feld — Liquid Glass (11.12.2026): transluzent + Blur,
            feine Glas-Kante, flach (56 px = Tab-Leisten-Höhe), schwebend
            mit Seitenabstand. Plus ohne Container (nur Glyphe). */}
        <div
          data-ai-field
          className="flex h-14 shrink-0 items-center gap-1 rounded-full bg-white/90 px-1.5 shadow-composer ring-1 ring-line backdrop-blur-xl dark:bg-fill/90 dark:ring-line"
        >
          <button
            onClick={openPlusMenu}
            aria-label="Hinzufügen (Datei, Foto, Kamera)"
            className="flex h-11 w-9 shrink-0 items-center justify-center rounded-full text-ink/70 transition hover:text-ink"
          >
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden>
              <path d="M12 5v14M5 12h14" />
            </svg>
          </button>
          <div className="relative min-w-0 flex-1">
            <textarea
              ref={areaRef}
              value={text}
              onChange={(e) => setText(e.target.value)}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void submit();
                }
              }}
              rows={1}
              aria-label="Schicht, Plan, Aufgabe oder Frage eingeben"
              className="max-h-[96px] min-w-0 w-full resize-none bg-transparent px-1 py-2 text-base leading-snug outline-none"
            />
            {!text && (
              <span
                aria-hidden
                className="pointer-events-none absolute inset-0 flex items-center overflow-hidden px-1 text-base font-medium text-soft"
              >
                {phraseActive ? (
                  <span key={phraseIdx} className="animate-phrase block truncate">
                    {phrases[phraseIdx % phrases.length]}
                  </span>
                ) : (
                  <span className="block truncate">{focused ? "" : phrases[phraseIdx % phrases.length]}</span>
                )}
              </span>
            )}
          </div>
          {hasText && (
            <button
              onClick={() => setText("")}
              aria-label="Eingabe löschen"
              className="flex h-11 w-8 shrink-0 items-center justify-center text-soft transition hover:text-ink"
            >
              {/* X ohne Container — nur die Glyphe (Vorgabe 11.12.2026). */}
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden>
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
          )}
          {hasText ? (
            <button
              onClick={() => void submit()}
              disabled={busy}
              aria-label="Senden"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-accent text-white transition hover:brightness-110 disabled:opacity-50"
            >
              <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M12 19V5M5.5 11.5L12 5l6.5 6.5" />
              </svg>
            </button>
          ) : (
            <button
              onClick={openVoice}
              aria-label="Spracheingabe"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-soft transition hover:bg-white/60"
            >
              {/* Mikrofon mit kräftigerem Strich, exakt mittig (items-center). */}
              <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <rect x="9" y="3" width="6" height="11" rx="3" />
                <path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" />
              </svg>
            </button>
          )}
        </div>
      </div>

      {/* Plus-Menü (Web): ruhiges Sheet im Festag-Muster — Datei / Foto /
          Foto aufnehmen. In der nativen Hülle übernimmt Capacitor. */}
      <Sheet open={plusOpen} onClose={() => setPlusOpen(false)} label="Hinzufügen">
        <ul className="flex flex-col">
          {[
            { label: "Datei", run: () => fileRef.current?.click() },
            { label: "Foto", run: () => photoRef.current?.click() },
            { label: "Foto aufnehmen", run: () => cameraRef.current?.click() },
          ].map((item, i) => (
            <li key={item.label} className={i > 0 ? "border-t border-divider" : ""}>
              <button
                type="button"
                onClick={() => {
                  setPlusOpen(false);
                  item.run();
                }}
                className="flex w-full items-center py-4 text-left text-[17px] font-medium transition hover:opacity-70"
              >
                {item.label}
              </button>
            </li>
          ))}
        </ul>
      </Sheet>
      <input
        ref={fileRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,application/pdf"
        className="hidden"
        onChange={(e) => {
          onAttachFile(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      <input
        ref={photoRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          onAttachFile(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      <input
        ref={cameraRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => {
          onAttachFile(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
    </div>
  );
}

/** Lädt die Mitgliederliste einmalig und reicht sie an den Aufgaben-Editor. */
function TaskEditorDraft({
  draft,
  onChange,
  loadMembers,
}: {
  draft: TaskDraft;
  onChange: (d: TaskDraft) => void;
  loadMembers: () => Promise<TeamMemberLite[]>;
}) {
  const [members, setMembers] = useState<TeamMemberLite[]>([]);
  useEffect(() => {
    void loadMembers().then(setMembers);
  }, [loadMembers]);
  return <TaskEditor draft={draft} onChange={onChange} members={members} />;
}
