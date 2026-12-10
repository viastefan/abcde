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
import TaskEditor, { type TaskDraft } from "./TaskEditor";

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
  const [success, setSuccess] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [showExamples, setShowExamples] = useState(false);
  const [phraseIdx, setPhraseIdx] = useState(0);
  const [reduceMotion, setReduceMotion] = useState(false);
  const membersRef = useRef<TeamMemberLite[] | null>(null);
  const parsedTextRef = useRef("");
  const areaRef = useRef<HTMLTextAreaElement>(null);

  const phrases = isAdmin ? ADMIN_PHRASES : USER_PHRASES;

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
  }

  async function submit() {
    const value = text.trim();
    if (!value || busy) return;
    setSuccess("");
    setNote("");
    setBusy(true);
    parsedTextRef.current = value;
    const members = await loadMembers();

    // ── Stufe 2 (für alle): Abwesenheit entscheiden ist Admin-Sache ──
    if (looksLikeAbsenceDecision(value)) {
      clearPreviews();
      if (!isAdmin) {
        setNote("Über Abwesenheiten entscheidet dein Admin — du kannst hier deinen eigenen Antrag stellen, z. B. „Beantrage Urlaub vom 12. bis 16. Januar“.");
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
        setNote("Zeiten gibt dein Admin frei — deine entschiedenen Zeiten siehst du in deiner Woche-Ansicht.");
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
        setNote("Automationen stellt dein Admin ein — du siehst sie oben im Admin-Bereich.");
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
        setNote("Die Entscheidungen konnte ich gerade nicht laden.");
      }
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
      // Ehrlich: Einsätze und Aufgaben fürs Team stellt der Admin ein — kein Fake-Parsing.
      clearPreviews();
      setNote("Einsätze und Aufgaben fürs Team plant dein Admin über dieses Feld. Für dich gehen hier: Urlaub/Krank melden, Schicht tauschen, Verfügbarkeit eintragen, offene Entscheidungen ansehen.");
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
      setNote(data.error || "Einladung hat nicht geklappt.");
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
      setNote(data.error || "Änderung hat nicht geklappt.");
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
      setNote("Übernahme hat nicht geklappt — gehört die Person zu deiner Firma?");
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
      setNote(data.error || "Aufgabe konnte nicht erstellt werden.");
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
        setNote(data.error || "Entscheidung hat nicht geklappt.");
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
          `${ABSENCE_KIND_LABEL[parsed.kind]} beantragt: ${dateLong(parsed.from)}${parsed.to !== parsed.from ? ` bis ${dateLong(parsed.to)}` : ""}. Dein Admin entscheidet — du wirst hier benachrichtigt.`,
        );
        setAbsence(null);
        setText((t) => (t === parsedTextRef.current ? "" : t));
        window.dispatchEvent(new Event("schifta:absences-changed"));
      } else {
        const data = res ? await res.json().catch(() => ({})) : {};
        setNote(data.error || "Antrag hat nicht geklappt — gehörst du zu einer Firma?");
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
          ? `„${entry.title}" am ${dateLong(entry.date)} steht jetzt zum Tausch — dein Team sieht das Angebot.`
          : `Übernahme angefragt: „${entry.title}" am ${dateLong(entry.date)} — die Freigabe macht dein Admin.`,
      );
      setSwap(null);
      setText((t) => (t === parsedTextRef.current ? "" : t));
      window.dispatchEvent(new Event("schifta:assignments-changed"));
    } else {
      const data = res ? await res.json().catch(() => ({})) : {};
      setNote(data.error || "Das hat nicht geklappt.");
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
      setNote(data.error || "Speichern hat nicht geklappt.");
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
      setNote(data.error || "Freigabe hat nicht geklappt.");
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
      setNote(data.error || "Das hat nicht geklappt.");
    }
    setBusy(false);
  }

  function startVoice() {
    setNote("");
    const w = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        start: () => void;
        onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
        onerror: (() => void) | null;
      };
      webkitSpeechRecognition?: unknown;
    };
    const Ctor = w.SpeechRecognition || (w.webkitSpeechRecognition as typeof w.SpeechRecognition);
    if (!Ctor) {
      setNote("Spracheingabe wird von diesem Browser nicht unterstützt.");
      return;
    }
    try {
      const rec = new Ctor();
      rec.lang = "de-DE";
      rec.interimResults = false;
      rec.onresult = (e) => {
        const transcript = e.results?.[0]?.[0]?.transcript || "";
        if (transcript) setText((t) => (t ? `${t} ${transcript}` : transcript));
      };
      rec.onerror = () => setNote("Spracheingabe hat nicht geklappt.");
      rec.start();
    } catch {
      setNote("Spracheingabe hat nicht geklappt.");
    }
  }

  const hasText = text.trim().length > 0;
  const HONEST = "Regelbasierte Auswertung — gespeichert wird erst nach deiner Bestätigung.";

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 bg-gradient-to-t from-white via-white/95 to-transparent px-4 pb-[max(0.7rem,env(safe-area-inset-bottom))] pt-3 lg:left-72">
      <div className="pointer-events-auto mx-auto w-full max-w-xl lg:max-w-3xl">
        {/* Vorschau-Karte: Schichtplan */}
        {preview && (
          <div className="mb-2 rounded-sheet bg-white p-5 shadow-pop ring-1 ring-line">
            <h3 className="text-base font-semibold tracking-tight">Vorschau — bitte prüfen</h3>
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
                  {preview.dates.length} Einsätze in den nächsten 4 Wochen.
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
            <p className="mt-3 text-[11px] text-faint">{HONEST}</p>
          </div>
        )}

        {/* Vorschau-Karte: Einladung */}
        {inviteEmail && (
          <div className="mb-2 rounded-sheet bg-white p-5 shadow-pop ring-1 ring-line">
            <h3 className="text-base font-semibold tracking-tight">Einladung — bitte prüfen</h3>
            <p className="mt-2 text-[15px] leading-[1.5]">
              <strong>{inviteEmail}</strong> zu deiner Firma einladen. Die Person erhält den
              Einladungs-Code per E-Mail — oder du teilst ihn direkt.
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
            <p className="mt-3 text-[11px] text-faint">{HONEST}</p>
          </div>
        )}

        {/* Vorschau-Karte: Schicht ändern / streichen */}
        {change && (
          <div className="mb-2 rounded-sheet bg-white p-5 shadow-pop ring-1 ring-line">
            <h3 className="text-base font-semibold tracking-tight">
              {change.parsed.mode === "delete" ? "Einsatz streichen — bitte prüfen" : "Einsatz ändern — bitte prüfen"}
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
                    An dem Tag sind {change.existingCount} Einsätze eingetragen — geändert wird der erste.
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
            <p className="mt-3 text-[11px] text-faint">{HONEST}</p>
          </div>
        )}

        {/* Vorschau-Karte: Aufgabe mit Bereichen (noch änderbar) */}
        {taskDraft && (
          <div className="mb-2 max-h-[62dvh] overflow-y-auto rounded-sheet bg-white p-5 shadow-pop ring-1 ring-line">
            <h3 className="text-base font-semibold tracking-tight">Aufgabe — bitte prüfen</h3>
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
            <p className="mt-3 text-[11px] text-faint">{HONEST}</p>
          </div>
        )}

        {/* Vorschau-Karte: Abwesenheit (Stufe 2 — beantragen oder entscheiden) */}
        {absence && (
          <div className="mb-2 rounded-sheet bg-white p-5 shadow-pop ring-1 ring-line">
            <h3 className="text-base font-semibold tracking-tight">
              {absence.parsed.mode === "decide"
                ? absence.parsed.decision === "genehmigt"
                  ? "Antrag genehmigen — bitte prüfen"
                  : "Antrag ablehnen — bitte prüfen"
                : "Abwesenheit — bitte prüfen"}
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
                <p className="mt-1 text-sm text-soft">
                  Der Antrag geht an deinen Admin — entschieden wird dort, du wirst hier benachrichtigt.
                </p>
                {absence.parsed.member && (
                  <p className="mt-1 text-sm text-warn">
                    Du hast {absence.parsed.member.name} genannt — Abwesenheiten beantragt aber jede Person für sich
                    selbst. Dieser Antrag würde für DICH angelegt.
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
            <p className="mt-3 text-[11px] text-faint">{HONEST}</p>
          </div>
        )}

        {/* Vorschau-Karte: Tausch (Stufe 2) */}
        {swap && (
          <div className="mb-2 rounded-sheet bg-white p-5 shadow-pop ring-1 ring-line">
            <h3 className="text-base font-semibold tracking-tight">
              {swap.parsed.mode === "offer" ? "Schicht zum Tausch anbieten — bitte prüfen" : "Schicht übernehmen — bitte prüfen"}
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
                <p className="mt-1 text-sm text-soft">
                  {swap.parsed.mode === "offer"
                    ? "Dein Team sieht das Angebot in der Tausch-Börse. Wer übernehmen will, fragt an — die Freigabe macht der Admin."
                    : "Deine Anfrage geht an den Admin — erst mit seiner Freigabe gehört der Einsatz dir."}
                </p>
                {swap.entryCount > 1 && (
                  <p className="mt-1 text-sm text-soft">
                    An dem Tag gibt es {swap.entryCount} passende Einsätze — genommen wird der erste.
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
            <p className="mt-3 text-[11px] text-faint">{HONEST}</p>
          </div>
        )}

        {/* Vorschau-Karte: Verfügbarkeit (Stufe 2) */}
        {availability && (
          <div className="mb-2 rounded-sheet bg-white p-5 shadow-pop ring-1 ring-line">
            <h3 className="text-base font-semibold tracking-tight">Verfügbarkeit — bitte prüfen</h3>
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
                <p className="mt-1 text-sm text-soft">
                  Gilt wöchentlich für deine Planung — dein Admin sieht Konflikte damit sofort.
                </p>
                {availability.member && (
                  <p className="mt-1 text-sm text-warn">
                    Du hast {availability.member.name} genannt — Verfügbarkeiten trägt aber jede Person für sich
                    selbst ein. Gespeichert wird für DICH.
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
            <p className="mt-3 text-[11px] text-faint">{HONEST}</p>
          </div>
        )}

        {/* Vorschau-Karte: Zeit-Freigabe (Stufe 3 — 9.4) */}
        {timeApproval && (
          <div className="mb-2 rounded-sheet bg-white p-5 shadow-pop ring-1 ring-line">
            <h3 className="text-base font-semibold tracking-tight">
              {timeApproval.parsed.decision === "freigegeben"
                ? "Zeiten freigeben — bitte prüfen"
                : "Zeiten zurückschicken — bitte prüfen"}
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
                <p className="mt-1 text-sm text-soft">
                  {timeApproval.parsed.decision === "freigegeben"
                    ? "Freigegebene Zeiten sind die Grundlage für Rechnungen und die Lohn-Vorbereitung."
                    : "Die Schichten gehen an die Person zurück — sie sieht deinen Kommentar und kann korrigieren."}
                </p>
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
            <p className="mt-3 text-[11px] text-faint">{HONEST}</p>
          </div>
        )}

        {/* Vorschau-Karte: Automation (Stufe 3 — 9.5) */}
        {automation && (
          <div className="mb-2 rounded-sheet bg-white p-5 shadow-pop ring-1 ring-line">
            <h3 className="text-base font-semibold tracking-tight">Automation — bitte prüfen</h3>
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
                <p className="mt-1 text-sm text-soft">
                  {automation.parsed.key === "invoiceReminder"
                    ? "Erinnerungen an Kunden gehen nie automatisch raus — du bekommst nur hier in der App einen Hinweis."
                    : automation.parsed.key === "weeklyReport"
                      ? "Der Bericht geht freitags an die eigene Adresse — Versand nur mit hinterlegtem Mail-Schlüssel."
                      : "Der Hinweis erscheint hier in der App, wenn ein geplanter Start ohne Stempel verstreicht."}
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
            <p className="mt-3 text-[11px] text-faint">{HONEST}</p>
          </div>
        )}

        {/* Anzeige-Karte: offene Festag-Entscheidungen (Stufe 3 — 9.6, nur Anzeige) */}
        {decisions && (
          <div className="mb-2 rounded-sheet bg-white p-5 shadow-pop ring-1 ring-line">
            <h3 className="text-base font-semibold tracking-tight">Offene Entscheidungen</h3>
            {decisions.mode === "demo" && (
              <p className="mt-1 text-[13px] font-medium text-warn">
                Beispiel-Daten — Festag ist noch nicht live verbunden.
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
                      In Festag entscheiden →
                    </a>
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-3 text-sm text-soft">
              Entschieden wird in Festag — Schifta zeigt die Karten nur an und speichert keine Stände.
            </p>
            <button
              onClick={() => setDecisions(null)}
              className="mt-4 rounded-full bg-ink px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-ink/70"
            >
              Schließen
            </button>
          </div>
        )}

        {success && (
          <p className="mb-2 flex items-center gap-2 rounded-full bg-ink px-5 py-3 text-sm font-medium text-white">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M4 12.5l5 5L20 6.5" />
            </svg>
            {success}
          </p>
        )}
        {note &&
          !preview &&
          !taskDraft &&
          !inviteEmail &&
          !change &&
          !absence &&
          !swap &&
          !availability &&
          !timeApproval &&
          !automation &&
          !decisions && (
          <p className="mb-2 rounded-full bg-white px-5 py-3 text-sm text-soft shadow-pop ring-1 ring-line">
            {note}
          </p>
        )}

        {showExamples && (
          <div className="mb-2 flex flex-col gap-2">
            {(isAdmin
              ? [
                  "Anna arbeitet Mo bis Fr von 8 bis 16 Uhr im Fitnessstudio",
                  "Erstelle eine Aufgabe für Anna: Bad putzen mit Klo, Waschbecken und Boden",
                  "Ändere Annas Schicht am Freitag auf 9 bis 17 Uhr",
                  "Genehmige Annas Urlaub",
                  "Gib Annas Zeiten von letzter Woche frei",
                  "Schalte die Freitags-Berichte aus",
                  "Welche Entscheidungen sind offen?",
                  "Lade max@firma.de ein",
                ]
              : [
                  "Beantrage Urlaub vom 12. bis 16. Januar",
                  "Melde mich morgen krank",
                  "Biete meine Schicht am Freitag zum Tausch an",
                  "Ich kann samstags nicht",
                  "Welche Entscheidungen sind offen?",
                ]
            ).map((example) => (
              <button
                key={example}
                onClick={() => {
                  setText(example);
                  setShowExamples(false);
                  areaRef.current?.focus();
                }}
                className="rounded-full bg-white px-4 py-2 text-left text-[13px] font-medium ring-1 ring-line transition hover:bg-fill"
              >
                Beispiel: „{example}"
              </button>
            ))}
            <p className="px-2 text-[11px] text-faint">{HONEST}</p>
          </div>
        )}

        {/* Eingabe-Pille — schlank, eine Zeile im Grundzustand */}
        <div className="flex items-end gap-1.5 rounded-composer bg-white p-1.5 shadow-composer ring-1 ring-line/80">
          <button
            onClick={() => setShowExamples((v) => !v)}
            aria-label="Beispiele anzeigen"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-fill text-ink/70 transition hover:bg-line"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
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
              className="max-h-[96px] min-w-0 w-full resize-none bg-transparent px-2 py-2 text-base leading-snug outline-none"
            />
            {!text && (
              <span
                aria-hidden
                className="pointer-events-none absolute inset-0 flex items-center overflow-hidden px-2 text-base text-faint"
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
          {hasText ? (
            <button
              onClick={submit}
              disabled={busy}
              aria-label="Senden"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-accent text-white transition hover:brightness-110 disabled:opacity-50"
            >
              <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M12 19V5M5.5 11.5L12 5l6.5 6.5" />
              </svg>
            </button>
          ) : (
            <button
              onClick={startVoice}
              aria-label="Spracheingabe"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-soft transition hover:bg-fill"
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <rect x="9" y="3" width="6" height="11" rx="3" />
                <path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" />
              </svg>
            </button>
          )}
        </div>
      </div>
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
