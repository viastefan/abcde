"use client";

import { useEffect, useState } from "react";
import { taskProgress, type Source, type Task, type TimeCorrection } from "@/lib/types";
import { coordsText, osmPointUrl } from "@/lib/geo";
import { sourceLabel } from "@/lib/source";
import AdminPlanning from "./AdminPlanning";
import ComplianceHints from "./ComplianceHints";
import CleaningPlans from "./CleaningPlans";
import LiveOverview from "./LiveOverview";
import ClientReports from "./ClientReports";
import MemberAccess from "./MemberAccess";
import OperatorStart from "./OperatorStart";
import TaskEditor, { type TaskDraft } from "./TaskEditor";
import TeamCalendar from "./TeamCalendar";
import Sheet from "./Sheet";
import ProjectCreateSheet from "./ProjectCreateSheet";
import ImageEditor from "./ImageEditor";
import { EmptyState } from "./UiStates";

import { IrisLoader } from "./IrisMoments";
const inputCls =
  "w-full rounded-2xl bg-fill px-4 py-3 text-base outline-none placeholder:text-faint focus:ring-2 focus:ring-ink/70";

type GeoFlagInfo = { siteName: string; distanceM: number; radiusM: number; at: "start" | "stop" };
type Member = {
  name: string;
  email: string;
  role: string;
  memberRole?: string;
  /** Herkunft bei Registrierung/Beitritt (Lead-Messung) — darf fehlen. */
  source?: Source;
  active: { status: string; startAt: string; label?: string } | null;
  todayShifts: { startAt: string; endAt?: string; status: string; label?: string; geoFlag?: GeoFlagInfo }[];
  todayPlan: { startTime: string; endTime?: string; title: string; label?: string }[];
  tasksToday: { title: string; done: number; total: number }[];
};

type SiteInfo = { id: string; name: string; address?: string; street?: string; zip?: string; city?: string; lat: number; lng: number; radiusM: number; clientEmail?: string };
type CompanyInfo = { id: string; name: string; inviteCode: string; ownerEmail?: string; sites?: SiteInfo[]; logoUrl?: string };
type InviteInfo = {
  token: string;
  role: "worker" | "client";
  createdAt: string;
  expiresAt: string;
  revokedAt?: string;
  status: "ok" | "expired" | "revoked";
  usedBy: { email: string; name: string; at: string }[];
};

function timeLabel(iso: string): string {
  return new Date(iso).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });
}
function dateTimeLabel(iso: string): string {
  const d = new Date(iso);
  return `${d.toLocaleDateString("de-DE", { day: "numeric", month: "short" })} · ${timeLabel(iso)} Uhr`;
}
function todayStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

type TimeRowInfo = {
  id: string;
  userEmail: string;
  userName: string;
  startAt: string;
  endAt?: string;
  label?: string;
  netMinutes: number;
  breakMinutes: number;
  /** Start-Standorte (Bündel 11) — wo ein-/beendet wurde. */
  startGeo?: { lat: number; lng: number; accuracy?: number };
  endGeo?: { lat: number; lng: number; accuracy?: number };
  breaks?: { startAt: string; endAt?: string; startGeo?: { lat: number; lng: number } }[];
  offline?: boolean;
  /** Nachtrag (Bündel 10): Schicht aus freigegebenem Zeit-Nachtrag. */
  lateEntry?: boolean;
  approval?: { status: "freigegeben" | "zurueck"; byName?: string; at: string; comment?: string };
  /** Freigabe-Prüfung gegen den Schnappschuss (Sicherheits-Runde). */
  approvalCheck?: "ok" | "abweichung" | "ohne-pruefsumme" | "offen";
  correctsShiftId?: string;
  correctionReason?: string;
  /** Arbeitsschein (Bündel 8): Zeitstempel der Unterschriften, falls vorhanden. */
  signedEmployee?: string;
  signedCustomer?: string;
};

type AutomationInfo = { shiftReminder: boolean; weeklyReport: boolean; invoiceReminder: boolean };

type AuditItem = {
  id: string;
  at: string;
  actorName: string;
  actorEmail: string;
  targetEmail: string;
  summary: string;
};

type SystemStatus = {
  appVersion?: string;
  dataBackend: "memory" | "blob" | "file";
  dataDurable: boolean;
  authSecretSet: boolean;
  authSecretStrong?: boolean;
  mailConfigured: boolean;
  mailQueue?: { pending: number; sent: number; failed: number } | null;
  cronConfigured?: boolean;
  lastJobRun?: { at: string; ok: boolean; errors: number } | null;
  oauth: { google: boolean; apple: boolean };
  appUrlSet: boolean;
  festagConfigured: boolean;
};

export default function AdminView() {
  const [members, setMembers] = useState<Member[]>([]);
  const [company, setCompany] = useState<CompanyInfo | null>(null);
  const [companyLoaded, setCompanyLoaded] = useState(false);
  const [forbidden, setForbidden] = useState(false);
  const [busy, setBusy] = useState(false);
  const [hint, setHint] = useState("");

  // Firma
  const [companyNameInput, setCompanyNameInput] = useState("");
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteNote, setInviteNote] = useState("");
  const [copied, setCopied] = useState(false);
  const [invites, setInvites] = useState<InviteInfo[]>([]);
  const [copiedLink, setCopiedLink] = useState("");

  // Einsatzorte: Das Anlegen läuft über die eigene Komponente
  // ProjectCreateSheet (Stefan, 12.12.2026) — von hier, aus dem
  // Wechsler und aus dem Plus-Menü gleichermassen zu öffnen.
  const [projectSheetOpen, setProjectSheetOpen] = useState(false);
  const [editSite, setEditSite] = useState<SiteInfo | null>(null);
  const [logoEditFile, setLogoEditFile] = useState<File | null>(null);
  const [entryOpen, setEntryOpen] = useState(false);
  const [entryDays, setEntryDays] = useState<number[]>([]);
  const [clientEmail, setClientEmail] = useState("");
  const [clientNote, setClientNote] = useState("");

  // Aufgabe
  const [taskDraft, setTaskDraft] = useState<TaskDraft>({ title: "", forEmail: "", date: todayStr(), areas: [] });
  const [tasks, setTasks] = useState<Task[]>([]);
  const [taskHint, setTaskHint] = useState("");

  // Manuelle Zuweisung
  const [memberEmail, setMemberEmail] = useState("");
  const [date, setDate] = useState(todayStr());
  const [startTime, setStartTime] = useState("08:00");
  const [endTime, setEndTime] = useState("16:00");
  const [title, setTitle] = useState("");
  const [label, setLabel] = useState("");
  const [client, setClient] = useState("");
  const [rate, setRate] = useState("");
  const [audit, setAudit] = useState<AuditItem[]>([]);
  const [system, setSystem] = useState<SystemStatus | null>(null);

  // Zeit-Freigaben (9.4) + Automationen (9.5)
  const [times, setTimes] = useState<TimeRowInfo[]>([]);
  const [backComments, setBackComments] = useState<Record<string, string>>({});
  const [timesNote, setTimesNote] = useState("");
  // Korrektur-Vorgang für freigegebene (gesperrte) Schichten.
  const [fixRow, setFixRow] = useState<string | null>(null);
  const [fixForm, setFixForm] = useState({ start: "", end: "", pause: "0", reason: "" });
  const [automations, setAutomations] = useState<AutomationInfo | null>(null);

  // Zeit-Nachträge (Bündel 10): ausstehende Anträge über den Zeiten.
  const [corrections, setCorrections] = useState<TimeCorrection[]>([]);
  const [correctionNotes, setCorrectionNotes] = useState<Record<string, string>>({});
  const [correctionNote, setCorrectionNote] = useState("");

  async function load() {
    const res = await fetch("/api/admin/overview", { cache: "no-store" }).catch(() => null);
    if (res?.status === 403) {
      setForbidden(true);
      return;
    }
    if (res?.ok) {
      const data = await res.json();
      setMembers(data.members || []);
      setCompany(data.company || null);
      setInvites(data.invites || []);
      setCompanyLoaded(true);
      if (!memberEmail && data.members?.length) setMemberEmail(data.members[0].email);
      setTaskDraft((d) => (d.forEmail ? d : { ...d, forEmail: data.members?.[0]?.email || "" }));
    }
    const taskRes = await fetch("/api/tasks", { cache: "no-store" }).catch(() => null);
    if (taskRes?.ok) setTasks((await taskRes.json()).tasks || []);
    const timesRes = await fetch("/api/admin/times", { cache: "no-store" }).catch(() => null);
    if (timesRes?.ok) setTimes((await timesRes.json()).times || []);
    const corrRes = await fetch("/api/admin/corrections", { cache: "no-store" }).catch(() => null);
    if (corrRes?.ok) setCorrections((await corrRes.json()).corrections || []);
    const autoRes = await fetch("/api/automations", { cache: "no-store" }).catch(() => null);
    if (autoRes?.ok) setAutomations((await autoRes.json()).automations || null);
    const auditRes = await fetch("/api/admin/audit", { cache: "no-store" }).catch(() => null);
    if (auditRes?.ok) setAudit((await auditRes.json()).entries || []);
    const sysRes = await fetch("/api/admin/system", { cache: "no-store" }).catch(() => null);
    if (sysRes?.ok) setSystem(await sysRes.json());
  }
  useEffect(() => {
    void load();
    // Nach einer Übernahme aus dem AI-Eingabefeld die Übersicht auffrischen.
    const refresh = () => void load();
    window.addEventListener("schifta:assignments-changed", refresh);
    window.addEventListener("schifta:tasks-changed", refresh);
    window.addEventListener("schifta:times-changed", refresh);
    return () => {
      window.removeEventListener("schifta:assignments-changed", refresh);
      window.removeEventListener("schifta:tasks-changed", refresh);
      window.removeEventListener("schifta:times-changed", refresh);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* ── Firma ─────────────────────────────────────────────────────────── */

  async function createCompany() {
    if (!companyNameInput.trim()) return;
    setBusy(true);
    setHint("");
    const res = await fetch("/api/company", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "create", name: companyNameInput }),
    }).catch(() => null);
    if (res?.ok) {
      setCompanyNameInput("");
      await load();
      window.location.reload();
    } else {
      setHint("Anlegen fehlgeschlagen.");
    }
    setBusy(false);
  }

  /* ── Einsatzorte ───────────────────────────────────────────────────── */

  async function removeSite(siteId: string) {
    setBusy(true);
    const res = await fetch("/api/company", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "site.remove", siteId }),
    }).catch(() => null);
    const data = res ? await res.json().catch(() => ({})) : {};
    if (res?.ok) setCompany((c) => (c ? { ...c, sites: data.sites || [] } : c));
    setBusy(false);
  }

  async function copyCode() {
    if (!company) return;
    try {
      await navigator.clipboard.writeText(company.inviteCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  /** Firmen-Logo speichern (11.12.2026; Bild-Editor 23:50 Uhr): Das
      Bild kommt fertig zugeschnitten aus dem ImageEditor (512×512)
      und wird über die Firmen-Einstellungen gespeichert — erscheint
      danach im Header-Kreis und kann in Berichten genutzt werden. */
  async function uploadCompanyLogo(dataUrl: string) {
    if (!dataUrl) return;
    const res = await fetch("/api/company", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "update", logoUrl: dataUrl }),
    }).catch(() => null);
    if (res?.ok) {
      const data = await res.json();
      setCompany((c) => (c ? { ...c, logoUrl: data.company?.logoUrl } : c));
      window.dispatchEvent(new Event("schifta:company-changed"));
    }
  }

  async function inviteByEmail() {
    if (!inviteEmail.trim()) return;
    setBusy(true);
    setInviteNote("");
    const res = await fetch("/api/company", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "invite", email: inviteEmail }),
    }).catch(() => null);
    if (res?.ok) {
      const data = await res.json();
      setInviteNote(
        data.mailSent ? `Einladung an ${inviteEmail} ist raus.` : "Kein Mail-Schlüssel — Code direkt teilen.",
      );
      setInviteEmail("");
    } else {
      const data = res ? await res.json().catch(() => ({})) : {};
      setInviteNote(data.error || "Einladung fehlgeschlagen.");
    }
    setBusy(false);
  }

  /* ── Einladungslinks ───────────────────────────────────────────── */

  function inviteUrl(token: string): string {
    return `${window.location.origin}/einladung/${token}`;
  }

  async function createInviteLink(role: "worker" | "client") {
    setBusy(true);
    setInviteNote("");
    const res = await fetch("/api/company", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "invite.link", role }),
    }).catch(() => null);
    const data = res ? await res.json().catch(() => ({})) : {};
    if (res?.ok) {
      await load();
      // Frisch erstellten Link direkt in die Zwischenablage legen.
      if (data.token) {
        try {
          await navigator.clipboard.writeText(inviteUrl(data.token));
          setCopiedLink(data.token);
          setTimeout(() => setCopiedLink(""), 2500);
        } catch {
          /* Zwischenablage nicht verfügbar — Link steht in der Liste. */
        }
      }
      setInviteNote("Link kopiert.");
    } else {
      setInviteNote(data.error || "Link fehlgeschlagen.");
    }
    setBusy(false);
  }

  async function revokeInviteLink(token: string) {
    setBusy(true);
    const res = await fetch("/api/company", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "invite.revoke", token }),
    }).catch(() => null);
    if (res?.ok) await load();
    setBusy(false);
  }

  async function copyInviteLink(token: string) {
    try {
      await navigator.clipboard.writeText(inviteUrl(token));
      setCopiedLink(token);
      setTimeout(() => setCopiedLink(""), 2000);
    } catch {
      setCopiedLink("");
    }
  }

  /* ── Clients (Auftraggeber) ──────────────────────────────────────── */

  const clientMembers = members.filter((m) => m.memberRole === "client");

  async function inviteClient() {
    if (!clientEmail.trim()) return;
    setBusy(true);
    setClientNote("");
    const res = await fetch("/api/company", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "invite", email: clientEmail, client: true }),
    }).catch(() => null);
    if (res?.ok) {
      const data = await res.json();
      setClientNote(
        data.mailSent ? `Einladung an ${clientEmail} ist raus.` : "Kein Mail-Schlüssel — Code direkt teilen.",
      );
      setClientEmail("");
      await load();
    } else {
      const data = res ? await res.json().catch(() => ({})) : {};
      setClientNote(data.error || "Einladung fehlgeschlagen.");
    }
    setBusy(false);
  }

  async function setMemberRole(email: string, memberRole: "client" | "worker") {
    setBusy(true);
    const res = await fetch("/api/company", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "member.role", email, memberRole }),
    }).catch(() => null);
    if (res?.ok) await load();
    setBusy(false);
  }

  async function setSiteClient(siteId: string, clientEmail: string) {
    setBusy(true);
    const res = await fetch("/api/company", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "site.client", siteId, clientEmail: clientEmail || null }),
    }).catch(() => null);
    if (res?.ok) {
      const data = await res.json();
      setCompany((c) => (c ? { ...c, sites: data.sites || [] } : c));
    }
    setBusy(false);
  }

  /* ── Aufgaben ──────────────────────────────────────────────────────── */

  const taskValid =
    taskDraft.title.trim() &&
    taskDraft.forEmail &&
    taskDraft.areas.length > 0 &&
    taskDraft.areas.every((a) => a.label.trim());

  async function createTask() {
    if (!taskValid) return;
    setBusy(true);
    setTaskHint("");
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
      setTaskDraft({ title: "", forEmail: taskDraft.forEmail, date: todayStr(), areas: [] });
      setTaskHint("Aufgabe erstellt.");
      await load();
      window.dispatchEvent(new Event("schifta:tasks-changed"));
    } else {
      const data = res ? await res.json().catch(() => ({})) : {};
      setTaskHint(data.error || "Erstellen fehlgeschlagen.");
    }
    setBusy(false);
  }

  async function deleteTask(id: string) {
    setBusy(true);
    await fetch("/api/tasks", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, action: "delete" }),
    }).catch(() => undefined);
    await load();
    setBusy(false);
  }

  /* ── Zuweisungen ───────────────────────────────────────────────────── */

  async function assignSchedule(dates: string[], payload: { startTime: string; endTime?: string; title: string; label?: string }, email: string) {
    const res = await fetch("/api/admin/assign", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "schedule", forEmail: email, dates, ...payload }),
    }).catch(() => null);
    return Boolean(res?.ok);
  }

  /* ── Zeit-Freigaben (9.4) ─────────────────────────────────────────── */

  async function decideTimes(ids: string[], decision: "freigegeben" | "zurueck", comment?: string) {
    if (!ids.length) return;
    setBusy(true);
    setTimesNote("");
    const res = await fetch("/api/admin/times", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ decision, ids, comment }),
    }).catch(() => null);
    if (res?.ok) {
      setTimesNote(
        decision === "freigegeben"
          ? `${ids.length} ${ids.length === 1 ? "Schicht" : "Schichten"} freigegeben.`
          : `${ids.length} ${ids.length === 1 ? "Schicht" : "Schichten"} zurückgeschickt.`,
      );
      await load();
    } else {
      const data = res ? await res.json().catch(() => ({})) : {};
      setTimesNote(data.error || "Fehlgeschlagen.");
    }
    setBusy(false);
  }

  /** Korrektur einer freigegebenen Schicht als neuer, verweisender Eintrag. */
  async function submitFix(row: TimeRowInfo) {
    const day = row.startAt.slice(0, 10);
    const toIso = (t: string) => new Date(`${day}T${t}:00`).toISOString();
    let endIso = toIso(fixForm.end);
    if (fixForm.end <= fixForm.start) endIso = new Date(new Date(endIso).getTime() + 86400000).toISOString();
    setBusy(true);
    const res = await fetch("/api/admin/times", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        shiftId: row.id,
        startAt: toIso(fixForm.start),
        endAt: endIso,
        breakMinutes: Number(fixForm.pause) || 0,
        reason: fixForm.reason,
      }),
    }).catch(() => null);
    const data = res ? await res.json().catch(() => ({})) : {};
    if (res?.ok) {
      setTimesNote("Korrektur angelegt. Das Original bleibt lesbar.");
      setFixRow(null);
      await load();
    } else setTimesNote(data.error || "Fehlgeschlagen.");
    setBusy(false);
  }

  /* ── Zeit-Nachträge entscheiden (Bündel 10) ─────────────────────── */

  async function decideCorrection(c: TimeCorrection, decision: "freigegeben" | "abgelehnt") {
    const note = (correctionNotes[c.id] || "").trim();
    if (decision === "abgelehnt" && !note) {
      setCorrectionNote("Bei Ablehnung bitte einen Hinweis angeben.");
      return;
    }
    setBusy(true);
    setCorrectionNote("");
    const res = await fetch("/api/admin/corrections", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: c.id, decision, note: note || undefined }),
    }).catch(() => null);
    if (res?.ok) {
      setCorrectionNote(
        decision === "freigegeben"
          ? `Nachtrag von ${c.userName} freigegeben — steht jetzt im Stundenzettel.`
          : `Nachtrag von ${c.userName} abgelehnt.`,
      );
      await load();
    } else {
      const data = res ? await res.json().catch(() => ({})) : {};
      setCorrectionNote(data.error || "Fehlgeschlagen.");
    }
    setBusy(false);
  }

  /* ── Automationen (9.5) ───────────────────────────────────────────── */

  async function toggleAutomation(key: keyof AutomationInfo) {
    if (!automations) return;
    setBusy(true);
    const res = await fetch("/api/automations", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ [key]: !automations[key] }),
    }).catch(() => null);
    if (res?.ok) setAutomations((await res.json()).automations || automations);
    setBusy(false);
  }

  /** Alle Daten der Woche (Mo–So) des gewählten Datums, deren
      Wochentag gewählt ist — das gewählte Datum selbst ist immer dabei. */
  function entryDates(): string[] {
    const base = new Date(`${date}T12:00:00`);
    if (Number.isNaN(base.getTime())) return [date];
    const dow = (base.getDay() + 6) % 7; // Mo = 0
    const monday = new Date(base);
    monday.setDate(base.getDate() - dow);
    const wanted = new Set([dow, ...entryDays]);
    return [...wanted]
      .sort((a, b) => a - b)
      .map((d) => {
        const dt = new Date(monday);
        dt.setDate(monday.getDate() + d);
        return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
      });
  }

  /** Schicht eintragen (Stefan, 23:56 Uhr): schreibt über denselben
      Endpunkt + dasselbe Datenmodell wie die Auto-Einteilung
      (/api/admin/assign, kind "schedule") — die KI setzt später auf
      exakt diesem Ablauf auf. */
  async function createSingle() {
    if (!memberEmail || !title.trim()) return;
    setBusy(true);
    setHint("");
    const dates = entryDates();
    const ok = await assignSchedule(dates, { startTime, endTime: endTime || undefined, title, label }, memberEmail);
    setHint(ok ? (dates.length > 1 ? `${dates.length} Schichten geplant.` : "Schicht geplant.") : "Fehlgeschlagen.");
    if (ok) {
      setTitle("");
      setLabel("");
      setEntryDays([]);
      setEntryOpen(false);
      await load();
    }
    setBusy(false);
  }

  async function createContract() {
    if (!memberEmail || !client.trim() || !rate.trim()) return;
    setBusy(true);
    setHint("");
    const res = await fetch("/api/admin/assign", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "contract", forEmail: memberEmail, client, hourlyRate: rate }),
    }).catch(() => null);
    setHint(res?.ok ? "Vertrag angelegt." : "Fehlgeschlagen.");
    if (res?.ok) {
      setClient("");
      setRate("");
    }
    setBusy(false);
  }

  if (forbidden) {
    return (
      <section>
        <h2 className="text-headline font-bold tracking-tight">Team</h2>
        <p className="mt-3 text-[15px] text-soft">Nur für Admins.</p>
      </section>
    );
  }

  const memberName = (email: string) => members.find((m) => m.email === email)?.name || email;
  const todaysTasks = tasks.filter((t) => t.date === todayStr());
  const otherTasks = tasks.filter((t) => t.date !== todayStr());

  return (
    <section>
      <h2 className="text-headline font-bold tracking-tight">Team</h2>

      {/* Sprungmarken: die Team-Ansicht ist lang — oben direkt zu
          jedem Bereich (Stefan, 23:48 Uhr: viel übersichtlicher). */}
      <nav aria-label="Team-Bereiche" className="mt-4 flex flex-wrap gap-2">
        {[
          ["Firma", "#start-firma"],
          ["Projekte", "#start-objekte"],
          ["Pläne", "#start-plaene"],
          ["Kalender", "#team-kalender"],
          ["Mitglieder", "#team-liste"],
        ].map(([label, href]) => (
          <a
            key={href}
            href={href}
            className="rounded-full bg-fill px-4 py-2 text-sm font-semibold text-soft transition hover:bg-line hover:text-ink"
          >
            {label}
          </a>
        ))}
      </nav>

      {/* ── Live-Übersicht (Bündel 11): wer ist gerade wo im Einsatz ── */}
      <LiveOverview />

      {/* ── ArbZG-Hinweise (Pausen/Ruhezeit, laufender Monat) ── */}
      <ComplianceHints />

      {/* ── Betreiber-Start (geführte Einrichtung) ────────────────── */}
      <OperatorStart
        companyLoaded={companyLoaded}
        hasCompany={Boolean(company)}
        sitesCount={(company?.sites || []).length}
        memberCount={members.length}
      />

      {/* ── Firma ─────────────────────────────────────────────────── */}
      <div id="start-firma" className="mt-6 scroll-mt-24 rounded-card p-5 ring-1 ring-line">
        <h3 className="text-base font-semibold tracking-tight">Firma</h3>
        {!companyLoaded ? (
          <IrisLoader size={26} />
        ) : !company ? (
          <>
            <div className="mt-4 flex gap-2">
              <input
                value={companyNameInput}
                onChange={(e) => setCompanyNameInput(e.target.value)}
                placeholder="Firmenname"
                className="min-w-0 flex-1 rounded-2xl bg-fill px-4 py-3 text-base outline-none placeholder:text-faint focus:ring-2 focus:ring-ink/70"
                aria-label="Firmenname"
              />
              <button
                onClick={createCompany}
                disabled={busy || !companyNameInput.trim()}
                className="shrink-0 rounded-full bg-ink px-5 py-3 text-base font-semibold text-white transition hover:bg-ink/70 disabled:opacity-50"
              >
                Anlegen
              </button>
            </div>
          </>
        ) : (
          <>
            <p className="mt-1.5 text-[15px] text-soft">{company.name}</p>
            <div className="mt-4 flex items-center gap-3">
              {company.logoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={company.logoUrl} alt="Firmen-Logo" className="h-11 w-11 rounded-full object-cover ring-1 ring-line" />
              ) : (
                <span className="flex h-11 w-11 items-center justify-center rounded-full bg-fill text-[13px] font-bold text-soft">
                  {company.name.slice(0, 1).toUpperCase()}
                </span>
              )}
              <label className="cursor-pointer rounded-full bg-white px-4 py-2 text-sm font-semibold ring-1 ring-line transition hover:bg-fill">
                Logo {company.logoUrl ? "ändern" : "hochladen"}
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) setLogoEditFile(f);
                    e.target.value = "";
                  }}
                />
              </label>
            </div>
            <ImageEditor
              open={logoEditFile !== null}
              file={logoEditFile}
              title="Logo zuschneiden"
              onClose={() => setLogoEditFile(null)}
              onDone={(dataUrl) => {
                setLogoEditFile(null);
                void uploadCompanyLogo(dataUrl);
              }}
            />
            <div className="mt-4 flex items-center gap-2">
              <span className="flex-1 rounded-2xl bg-fill px-4 py-3 text-center text-xl font-bold tabular-nums tracking-[0.3em]">
                {company.inviteCode}
              </span>
              <button
                onClick={copyCode}
                className="shrink-0 rounded-full bg-ink px-5 py-3 text-sm font-semibold text-white transition hover:bg-ink/70"
              >
                {copied ? "Kopiert ✓" : "Code kopieren"}
              </button>
            </div>
            <p className="mt-2 text-[13px] text-faint">Beitritts-Code</p>
            <div className="mt-4 flex gap-2">
              <input
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                placeholder="E-Mail"
                inputMode="email"
                className="min-w-0 flex-1 rounded-2xl bg-fill px-4 py-3 text-base outline-none placeholder:text-faint focus:ring-2 focus:ring-ink/70"
                aria-label="E-Mail für die Einladung"
              />
              <button
                onClick={inviteByEmail}
                disabled={busy || !inviteEmail.trim()}
                className="shrink-0 rounded-full bg-white px-5 py-3 text-sm font-semibold ring-1 ring-line transition hover:bg-fill disabled:opacity-50"
              >
                Einladen
              </button>
            </div>
            {inviteNote && <p className="mt-2 text-[13px] text-soft">{inviteNote}</p>}

            {/* Einladungslinks: teilen statt Code eintippen lassen */}
            <div className="mt-5 pt-5">
              <h4 className="text-[15px] font-semibold tracking-tight">Einladungslink</h4>
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  onClick={() => createInviteLink("worker")}
                  disabled={busy}
                  className="rounded-full bg-ink px-5 py-3 text-sm font-semibold text-white transition hover:bg-ink/70 disabled:opacity-50"
                >
                  Mitarbeiter-Link
                </button>
                <button
                  onClick={() => createInviteLink("client")}
                  disabled={busy}
                  className="rounded-full bg-white px-5 py-3 text-sm font-semibold ring-1 ring-line transition hover:bg-fill disabled:opacity-50"
                >
                  Auftraggeber-Link
                </button>
              </div>
              {invites.length > 0 && (
                <ul className="mt-4 flex flex-col gap-2">
                  {invites.map((inv) => (
                    <li key={inv.token} className="rounded-2xl bg-fill px-4 py-3">
                      <div className="flex items-center justify-between gap-3">
                        <span className="min-w-0">
                          <span className="block truncate text-[15px] font-semibold">
                            {inv.role === "client" ? "Auftraggeber-Link" : "Mitarbeiter-Link"}
                          </span>
                          <span className="block text-[12px] text-faint">
                            {inv.status === "revoked"
                              ? "Widerrufen"
                              : inv.status === "expired"
                                ? "Abgelaufen"
                                : `Aktiv bis ${new Date(inv.expiresAt).toLocaleDateString("de-DE")}`}
                            {inv.usedBy.length > 0 &&
                              ` · ${inv.usedBy.length}× beigetreten (${inv.usedBy.map((u) => u.name).join(", ")})`}
                          </span>
                        </span>
                        {inv.status === "ok" && (
                          <span className="flex shrink-0 gap-1.5">
                            <button
                              onClick={() => copyInviteLink(inv.token)}
                              className="rounded-full bg-white px-3 py-1.5 text-[13px] font-semibold ring-1 ring-line transition hover:bg-paper"
                            >
                              {copiedLink === inv.token ? "Kopiert ✓" : "Kopieren"}
                            </button>
                            <button
                              onClick={() => revokeInviteLink(inv.token)}
                              disabled={busy}
                              className="rounded-full px-3 py-1.5 text-[13px] font-medium text-danger transition hover:bg-danger/10 disabled:opacity-50"
                            >
                              Widerrufen
                            </button>
                          </span>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </>
        )}
        {hint && !company && <p className="mt-2 text-[13px] text-danger">{hint}</p>}
      </div>

      {/* ── Mitarbeiter-Zugang (Anlegen + vorläufige Passwörter) ────── */}
      {company && <MemberAccess />}

      {/* ── Einsatzorte mit Start-Radius ─────────────────────────── */}
      {company && (
        <div id="start-objekte" className="mt-6 scroll-mt-24 rounded-card p-5 ring-1 ring-line">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-base font-semibold tracking-tight">Projekte</h3>
            <button
              onClick={() => setProjectSheetOpen(true)}
              className="shrink-0 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-primary/85"
            >
              Projekt anlegen
            </button>
          </div>
          {(company.sites || []).length > 0 && (
            <ul className="mt-4 flex flex-col gap-2">
              {(company.sites || []).map((s) => (
                <li key={s.id} className="rounded-2xl bg-fill px-4 py-3">
                  <div className="flex items-center justify-between gap-3">
                    <span className="min-w-0">
                      <span className="block truncate text-[15px] font-semibold">{s.name}</span>
                      {s.address && <span className="block truncate text-[13px] text-soft">{s.address}</span>}
                      {!s.address && (
                        <span className="block text-[13px] font-semibold text-danger">
                          Adresse fehlt — über „Bearbeiten" vervollständigen
                        </span>
                      )}
                      <span className="block text-[12px] text-faint">
                        {s.lat.toFixed(5)}, {s.lng.toFixed(5)} · Radius {s.radiusM} m
                      </span>
                    </span>
                    <span className="flex shrink-0 items-center gap-1.5">
                      <button
                        onClick={() => setEditSite(s)}
                        disabled={busy}
                        className="rounded-full bg-white px-3 py-1.5 text-[13px] font-semibold ring-1 ring-line transition hover:bg-fill disabled:opacity-50"
                      >
                        Bearbeiten
                      </button>
                      <button
                        onClick={() => removeSite(s.id)}
                        disabled={busy}
                        className="rounded-full px-3 py-1.5 text-[13px] font-medium text-danger transition hover:bg-danger/10 disabled:opacity-50"
                      >
                        Entfernen
                      </button>
                    </span>
                  </div>
                  <label className="mt-2.5 flex items-center gap-2 text-[13px] text-soft">
                    <span className="shrink-0 font-medium">Auftraggeber:</span>
                    <select
                      value={s.clientEmail || ""}
                      onChange={(e) => setSiteClient(s.id, e.target.value)}
                      disabled={busy}
                      className="min-w-0 flex-1 rounded-full bg-white px-3 py-1.5 text-[13px] font-semibold ring-1 ring-line outline-none disabled:opacity-50"
                      aria-label={`Auftraggeber für ${s.name}`}
                    >
                      <option value="">Keiner zugeordnet</option>
                      {clientMembers.map((m) => (
                        <option key={m.email} value={m.email}>
                          {m.name} ({m.email})
                        </option>
                      ))}
                    </select>
                  </label>
                  {clientMembers.length === 0 && (
                    <p className="mt-1.5 text-[12px] text-faint">Noch keine Clients.</p>
                  )}
                </li>
              ))}
            </ul>
          )}
          {(company.sites || []).length === 0 && (
            <p className="mt-3 text-[15px] text-soft">Noch kein Projekt — lege das erste an.</p>
          )}
          {/* Projekt + Objekt in EINEM Ablauf (Stefan, 23:48 Uhr):
              grosses Drag-Sheet; Speichern legt das Projekt samt
              Objekt an und es taucht sofort in Liste, Wechsler und
              Kopfzeile auf (company.sites aus der API-Antwort). */}
<ProjectCreateSheet open={projectSheetOpen} onClose={() => setProjectSheetOpen(false)} onCreated={() => void load()} />
<ProjectCreateSheet open={editSite !== null} site={editSite} onClose={() => setEditSite(null)} onCreated={() => void load()} />
        </div>
      )}

      {/* ── Putzpläne (Betreiber-Modus) ───────────────────────────── */}
      {company && (
        <div id="start-plaene" className="scroll-mt-24">
          <CleaningPlans
            sites={company.sites || []}
            members={members.map((m) => ({ name: m.name, email: m.email }))}
          />
        </div>
      )}

      {/* ── Kunden-Berichte (11.12.2026) ──────────────────────────── */}
      {company && <ClientReports sites={company.sites || []} />}

      {/* ── Clients (Auftraggeber) ────────────────────────────────── */}
      {company && (
        <div className="mt-6 rounded-card p-5 ring-1 ring-line">
          <h3 className="text-base font-semibold tracking-tight">Clients — Auftraggeber</h3>
          <div className="mt-4 grid gap-2 sm:grid-cols-[1fr_auto]">
            <input
              value={clientEmail}
              onChange={(e) => setClientEmail(e.target.value)}
              placeholder="E-Mail des Auftraggebers"
              type="email"
              className={inputCls}
              aria-label="E-Mail des Auftraggebers"
            />
            <button
              onClick={inviteClient}
              disabled={busy || !clientEmail.trim()}
              className="rounded-full bg-ink px-5 py-3 text-sm font-semibold text-white transition hover:bg-ink/70 disabled:opacity-50"
            >
              Einladen
            </button>
          </div>
          {clientNote && <p className="mt-2 text-[13px] leading-[1.5] text-soft">{clientNote}</p>}
          {members.filter((m) => m.email !== company.ownerEmail).length > 0 && (
            <ul className="mt-4 flex flex-col gap-2">
              {members
                .filter((m) => m.email !== company.ownerEmail)
                .map((m) => (
                  <li key={m.email} className="flex items-center justify-between gap-3 rounded-2xl bg-fill px-4 py-3">
                    <span className="min-w-0">
                      <span className="block truncate text-[15px] font-semibold">{m.name}</span>
                      <span className="block text-[12px] text-faint">
                        {m.email} · {m.memberRole === "client" ? "Client (Auftraggeber)" : "Mitarbeiter"}
                      </span>
                    </span>
                    <button
                      onClick={() => setMemberRole(m.email, m.memberRole === "client" ? "worker" : "client")}
                      disabled={busy}
                      className="shrink-0 rounded-full bg-white px-3 py-1.5 text-[13px] font-semibold ring-1 ring-line transition hover:bg-paper disabled:opacity-50"
                    >
                      {m.memberRole === "client" ? "Als Mitarbeiter" : "Als Client"}
                    </button>
                  </li>
                ))}
            </ul>
          )}
        </div>
      )}

      {/* ── Team-Kalender: DIESELBE Komponente wie im Plan-Tab
          (Stefan, 23:50 Uhr: ein Umschalter/Kalender überall). ── */}
      {company && (
        <div id="team-kalender" className="mt-6 scroll-mt-24">
          <TeamCalendar mode="team" />
        </div>
      )}

      {/* ── Team ──────────────────────────────────────────────────── */}
      {company && members.length <= 1 ? (
        <EmptyState title="Noch keine Teammitglieder." />
      ) : company ? (
        <ul id="team-liste" className="mt-6 flex scroll-mt-24 flex-col gap-3 lg:grid lg:grid-cols-2 lg:items-start">
          {members.map((m) => (
            <li key={m.email} className="rounded-card px-5 py-4 ring-1 ring-line">
              <div className="flex items-center justify-between gap-3">
                <span className="flex items-center gap-2 font-semibold tracking-tight">
                  <span
                    className={`h-2.5 w-2.5 rounded-full ${
                      m.active ? (m.active.status === "paused" ? "bg-pause" : "animate-pulse bg-live") : "bg-line"
                    }`}
                  />
                  {m.name}
                </span>
                <span className="rounded-full bg-fill px-2.5 py-1 text-[11px] font-semibold text-soft">
                  {m.role === "lead" ? "Admin" : "Mitarbeiter"}
                </span>
              </div>
              <p className="mt-1.5 text-sm text-soft">
                {m.active
                  ? `Schicht läuft seit ${timeLabel(m.active.startAt)} Uhr${m.active.label ? ` · ${m.active.label}` : ""}${m.active.status === "paused" ? " (Pause)" : ""}`
                  : "Nicht im Einsatz"}
              </p>
              {m.todayPlan.length > 0 && (
                <p className="mt-1 text-sm text-soft">
                  Plan:{" "}
                  {m.todayPlan.map((p) => `${p.startTime}${p.endTime ? `–${p.endTime}` : ""} Uhr ${p.title}`).join(" · ")}
                </p>
              )}
              {m.todayShifts.length > 0 && (
                <p className="mt-1 text-sm text-soft">
                  Gestartet:{" "}
                  {m.todayShifts
                    .map((s) => `${timeLabel(s.startAt)}${s.endAt ? `–${timeLabel(s.endAt)}` : "–…"} Uhr`)
                    .join(" · ")}
                </p>
              )}
              {m.todayShifts.some((s) => s.geoFlag) && (
                <p className="mt-1.5">
                  <span className="rounded-full bg-warn/10 px-2.5 py-0.5 text-[12px] font-semibold text-warn">
                    Standort-Hinweis:{" "}
                    {m.todayShifts
                      .filter((s) => s.geoFlag)
                      .map((s) => `${s.geoFlag!.distanceM} m von „${s.geoFlag!.siteName}"`)
                      .join(" · ")}
                  </span>
                </p>
              )}
              {m.tasksToday.length > 0 && (
                <p className="mt-1 text-sm text-soft">
                  Aufgaben:{" "}
                  {m.tasksToday.map((t) => `„${t.title}“ ${t.done}/${t.total}`).join(" · ")}
                </p>
              )}
              {sourceLabel(m.source) && (
                <p className="mt-1 text-[12px] text-faint">Quelle: {sourceLabel(m.source)}</p>
              )}
            </li>
          ))}
        </ul>
      ) : null}

      {company && (
        <>
          {/* ── Aufgabe erstellen ─────────────────────────────────── */}
          <div className="mt-10 rounded-card p-5 ring-1 ring-line">
            <h3 className="text-base font-semibold tracking-tight">Aufgabe erstellen</h3>
            <div className="mt-4">
              <TaskEditor draft={taskDraft} onChange={setTaskDraft} members={members} />
            </div>
            <button
              onClick={createTask}
              disabled={busy || !taskValid}
              className="mt-4 w-full rounded-full bg-ink px-6 py-3 text-base font-semibold text-white transition hover:bg-ink/70 disabled:opacity-50"
            >
              Erstellen
            </button>
            {taskHint && <p className="mt-2 text-[13px] text-soft">{taskHint}</p>}
          </div>

          {/* ── Aufgaben der Firma ────────────────────────────────── */}
          {(todaysTasks.length > 0 || otherTasks.length > 0) && (
            <>
              <h3 className="mt-10 text-section font-bold tracking-tight">Aufgaben</h3>
              <ul className="mt-3 flex flex-col gap-3 lg:grid lg:grid-cols-2 lg:items-start">
                {[...todaysTasks, ...otherTasks].map((t) => {
                  const p = taskProgress(t);
                  return (
                    <li key={t.id} className="rounded-card px-5 py-4 ring-1 ring-line">
                      <div className="flex items-baseline justify-between gap-3">
                        <span className="font-semibold tracking-tight">{t.title}</span>
                        <span className="shrink-0 text-[13px] tabular-nums text-faint">
                          {p.done}/{p.total} Bereiche
                        </span>
                      </div>
                      <p className="mt-1 text-sm text-soft">
                        {memberName(t.forEmail)} ·{" "}
                        {new Date(`${t.date}T12:00:00`).toLocaleDateString("de-DE", { weekday: "short", day: "numeric", month: "short" })}
                        {t.dueTime ? ` · bis ${t.dueTime} Uhr` : ""} · {(t.areas || []).map((a) => a.label).join(", ")}
                      </p>
                      <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-fill">
                        <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${p.total ? (p.done / p.total) * 100 : 0}%` }} />
                      </div>
                      <button
                        onClick={() => deleteTask(t.id)}
                        disabled={busy}
                        className="mt-2 text-[13px] font-medium text-faint transition hover:text-danger"
                      >
                        Löschen
                      </button>
                    </li>
                  );
                })}
              </ul>
            </>
          )}

          {/* ── Schichten eintragen (Stefan, 23:56 Uhr): moderner,
              schneller Ablauf im grossen Sheet — derselbe Endpunkt
              und dasselbe Datenmodell wie die Auto-Einteilung. ── */}
          <div className="mt-10 rounded-card p-5 ring-1 ring-line">
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-base font-semibold tracking-tight">Schichten</h3>
              <button
                onClick={() => setEntryOpen(true)}
                className="shrink-0 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-primary/85"
              >
                Schicht eintragen
              </button>
            </div>
            {hint && <p className="mt-3 text-[13px] text-soft">{hint}</p>}
          </div>
          <Sheet open={entryOpen} onClose={() => setEntryOpen(false)} label="Schicht eintragen" size="lg">
            <div className="px-1 pb-2 pt-1">
              <h3 className="text-headline font-bold tracking-tight">Schicht eintragen</h3>
              <p className="mt-4 text-[13px] font-semibold uppercase tracking-[0.02em] text-faint">Für wen?</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {members.map((m) => (
                  <button
                    key={m.email}
                    onClick={() => setMemberEmail(m.email)}
                    className={`rounded-full px-4 py-2.5 text-sm font-semibold transition ${
                      memberEmail === m.email ? "bg-primary text-white shadow-pop" : "bg-fill text-soft hover:bg-line"
                    }`}
                  >
                    {m.name}
                  </button>
                ))}
              </div>
              {(company?.sites || []).length > 0 && (
                <>
                  <p className="mt-5 text-[13px] font-semibold uppercase tracking-[0.02em] text-faint">Wo?</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {(company?.sites || []).map((s) => (
                      <button
                        key={s.id}
                        onClick={() => {
                          setLabel(s.name);
                          if (!title.trim()) setTitle(s.name);
                        }}
                        className={`rounded-full px-4 py-2.5 text-sm font-semibold transition ${
                          label === s.name ? "bg-primary text-white shadow-pop" : "bg-fill text-soft hover:bg-line"
                        }`}
                      >
                        {s.name}
                      </button>
                    ))}
                  </div>
                </>
              )}
              <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Einsatz, z. B. Fitnessstudio putzen" className={`${inputCls} mt-5`} aria-label="Einsatz" />
              <p className="mt-5 text-[13px] font-semibold uppercase tracking-[0.02em] text-faint">Wann?</p>
              <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={`${inputCls} mt-2`} aria-label="Datum" />
              <div className="mt-2 flex flex-wrap gap-2">
                {["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"].map((d, i) => {
                  const baseDow = (new Date(`${date}T12:00:00`).getDay() + 6) % 7;
                  const active = i === baseDow || entryDays.includes(i);
                  return (
                    <button
                      key={d}
                      onClick={() => i !== baseDow && setEntryDays((ds) => (ds.includes(i) ? ds.filter((x) => x !== i) : [...ds, i]))}
                      className={`h-11 w-11 rounded-full text-sm font-semibold transition ${
                        active ? "bg-primary text-white shadow-pop" : "bg-fill text-soft hover:bg-line"
                      }`}
                      aria-pressed={active}
                    >
                      {d}
                    </button>
                  );
                })}
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {[
                  ["06:00", "14:00"],
                  ["08:00", "16:00"],
                  ["14:00", "22:00"],
                ].map(([a, b]) => (
                  <button
                    key={a}
                    onClick={() => {
                      setStartTime(a);
                      setEndTime(b);
                    }}
                    className={`rounded-full px-4 py-2.5 text-sm font-semibold transition ${
                      startTime === a && endTime === b ? "bg-primary text-white shadow-pop" : "bg-fill text-soft hover:bg-line"
                    }`}
                  >
                    {a}–{b}
                  </button>
                ))}
              </div>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <input type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} className={inputCls} aria-label="Start" />
                <input type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} className={inputCls} aria-label="Ende" />
              </div>
              <button
                onClick={createSingle}
                disabled={busy || !memberEmail || !title.trim()}
                className="mt-6 w-full rounded-full bg-primary py-3.5 text-base font-semibold text-white transition hover:bg-primary/85 disabled:opacity-50"
              >
                {busy ? "Trägt ein …" : entryDates().length > 1 ? `${entryDates().length} Schichten eintragen` : "Schicht eintragen"}
              </button>
            </div>
          </Sheet>

          {/* ── Vertrag anlegen ───────────────────────────────────── */}
          <div className="mt-6 flex flex-col gap-2 rounded-card p-5 ring-1 ring-line">
            <h3 className="text-base font-semibold tracking-tight">Vertrag anlegen</h3>
            <select value={memberEmail} onChange={(e) => setMemberEmail(e.target.value)} className={inputCls} aria-label="Mitarbeiter">
              {members.map((m) => (
                <option key={m.email} value={m.email}>
                  {m.name} ({m.email})
                </option>
              ))}
            </select>
            <div className="grid grid-cols-2 gap-2">
              <input value={client} onChange={(e) => setClient(e.target.value)} placeholder="Kunde" className={inputCls} />
              <input value={rate} onChange={(e) => setRate(e.target.value)} inputMode="decimal" placeholder="Satz €/Std." className={inputCls} aria-label="Stundensatz" />
            </div>
            <button
              onClick={createContract}
              disabled={busy || !memberEmail || !client.trim() || !rate.trim()}
              className="rounded-full bg-white px-6 py-3 text-base font-semibold ring-1 ring-line transition hover:bg-fill disabled:opacity-50"
            >
              Vertrag anlegen
            </button>
          </div>
        </>
      )}

      {/* ── Zeit-Nachträge (Bündel 10) ───────────────────────────────── */}
      {corrections.some((c) => c.status === "ausstehend") && (
        <>
          <h3 className="mt-12 text-section font-bold tracking-tight">Nachträge</h3>
          <div className="mt-3 flex flex-col gap-4">
            {corrections
              .filter((c) => c.status === "ausstehend")
              .map((c) => (
                <div key={c.id} className="rounded-card p-5 ring-1 ring-secondary/40">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="text-base font-semibold tracking-tight">{c.userName}</p>
                    <span className="rounded-full bg-secondary-soft px-2.5 py-1 text-[11px] font-bold text-secondary">
                      Nachtrag
                    </span>
                  </div>
                  <p className="mt-1.5 text-[15px] leading-[1.45]">
                    {new Date(`${c.date}T12:00:00`).toLocaleDateString("de-DE", {
                      weekday: "short",
                      day: "numeric",
                      month: "short",
                    })}{" "}
                    · {c.label || "Schicht"} · {c.startTime}–{c.endTime} Uhr
                    {c.breakMinutes > 0 && (
                      <span className="font-bold text-pause"> · Pause {c.breakMinutes} Min.</span>
                    )}
                  </p>
                  <p className="mt-0.5 text-sm text-soft">Grund: „{c.reason}"</p>
                  <input
                    value={correctionNotes[c.id] || ""}
                    onChange={(e) => setCorrectionNotes((prev) => ({ ...prev, [c.id]: e.target.value }))}
                    placeholder="Hinweis (Pflicht bei Ablehnung)"
                    className="mt-3 w-full rounded-2xl bg-fill px-4 py-2.5 text-sm outline-none placeholder:text-faint focus:ring-2 focus:ring-ink/70"
                  />
                  <div className="mt-3 flex gap-2">
                    <button
                      onClick={() => void decideCorrection(c, "freigegeben")}
                      disabled={busy}
                      className="flex-1 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-primary/80 disabled:opacity-50"
                    >
                      Freigeben
                    </button>
                    <button
                      onClick={() => void decideCorrection(c, "abgelehnt")}
                      disabled={busy}
                      className="flex-1 rounded-full bg-white px-5 py-2.5 text-sm font-semibold ring-1 ring-line transition hover:bg-fill disabled:opacity-50"
                    >
                      Ablehnen
                    </button>
                  </div>
                </div>
              ))}
          </div>
          {correctionNote && <p className="mt-3 text-[13px] text-soft">{correctionNote}</p>}
        </>
      )}
      {corrections.every((c) => c.status !== "ausstehend") && correctionNote && (
        <p className="mt-12 text-[13px] text-soft">{correctionNote}</p>
      )}

      {/* ── Zeit-Freigaben (9.4) ─────────────────────────────────────── */}
      <h3 className="mt-12 text-section font-bold tracking-tight">Zeiten freigeben</h3>
      {(() => {
        const open = times.filter((t) => !t.approval);
        const decided = times.filter((t) => t.approval).slice(0, 6);
        const groups = new Map<string, { name: string; rows: TimeRowInfo[] }>();
        for (const row of open) {
          const g = groups.get(row.userEmail) || { name: row.userName, rows: [] };
          g.rows.push(row);
          groups.set(row.userEmail, g);
        }
        const fmtMin = (m: number) => `${Math.floor(m / 60)} Std. ${String(m % 60).padStart(2, "0")} Min.`;
        return (
          <>
            {open.length === 0 ? (
              <p className="mt-3 text-[15px] text-faint">Keine offenen Zeiten.</p>
            ) : (
              <div className="mt-3 flex flex-col gap-4">
                {[...groups.entries()].map(([email, group]) => {
                  const total = group.rows.reduce((s, r) => s + r.netMinutes, 0);
                  const totalBreak = group.rows.reduce((s, r) => s + (r.breakMinutes || 0), 0);
                  const comment = (backComments[email] || "").trim();
                  return (
                    <div key={email} className="rounded-card p-5 ring-1 ring-line">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <p className="text-base font-semibold tracking-tight">{group.name}</p>
                        <p className="text-sm text-soft">
                          {group.rows.length} offen · Arbeit {fmtMin(total)}
                          {totalBreak > 0 && (
                            <>
                              {" · "}
                              <span className="font-bold text-pause">Pause {fmtMin(totalBreak)}</span>
                            </>
                          )}
                        </p>
                      </div>
                      <ul className="mt-2 flex flex-col">
                        {group.rows.slice(0, 10).map((row) => (
                          <li
                            key={row.id}
                            className="flex flex-wrap items-center justify-between gap-2 py-2.5 last:border-0"
                          >
                            <span className="text-[15px] leading-[1.4]">
                              {new Date(`${row.startAt.slice(0, 10)}T12:00:00`).toLocaleDateString("de-DE", {
                                weekday: "short",
                                day: "numeric",
                                month: "short",
                              })}{" "}
                              · {row.label || "Schicht"} · {timeLabel(row.startAt)}–
                              {row.endAt ? timeLabel(row.endAt) : "…"} Uhr · Arbeit {fmtMin(row.netMinutes)}
                              {(row.breakMinutes || 0) > 0 && (
                                <span className="font-bold text-pause"> · Pause {fmtMin(row.breakMinutes)}</span>
                              )}
                              {row.offline && <span className="text-faint"> · offline</span>}
                              {row.lateEntry && (
                                <span className="font-semibold text-secondary"> · Nachtrag</span>
                              )}
                              {row.signedEmployee && (
                                <span className="font-semibold text-live"> · unterschrieben</span>
                              )}
                              {row.signedCustomer && <span className="text-soft"> · Kunde ✓</span>}
                              {(row.breaks || []).length > 0 && (
                                <span className="block text-[13px] font-medium text-pause">
                                  {(row.breaks || [])
                                    .map(
                                      (b) =>
                                        `❚❚ Pause ${timeLabel(b.startAt)}–${b.endAt ? timeLabel(b.endAt) : "…"} Uhr${b.startGeo ? " · Standort ✓" : ""}`,
                                    )
                                    .join("  ·  ")}
                                </span>
                              )}
                              {(row.startGeo || row.endGeo) && (
                                <span className="block text-[13px] text-faint">
                                  {row.startGeo && (
                                    <>
                                      Start: {coordsText(row.startGeo)}{" "}
                                      <a
                                        href={osmPointUrl(row.startGeo.lat, row.startGeo.lng)}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="font-semibold text-soft underline decoration-line underline-offset-2 transition hover:text-ink"
                                      >
                                        Karte
                                      </a>
                                    </>
                                  )}
                                  {row.startGeo && row.endGeo ? " · " : ""}
                                  {row.endGeo && (
                                    <>
                                      Stopp: {coordsText(row.endGeo)}{" "}
                                      <a
                                        href={osmPointUrl(row.endGeo.lat, row.endGeo.lng)}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="font-semibold text-soft underline decoration-line underline-offset-2 transition hover:text-ink"
                                      >
                                        Karte
                                      </a>
                                    </>
                                  )}
                                </span>
                              )}
                            </span>
                            <span className="flex gap-1.5">
                              <button
                                onClick={() => void decideTimes([row.id], "freigegeben")}
                                disabled={busy}
                                className="rounded-full bg-primary px-3.5 py-1.5 text-[13px] font-semibold text-white transition hover:bg-primary/80 disabled:opacity-50"
                              >
                                Freigeben
                              </button>
                              <button
                                onClick={() =>
                                  comment
                                    ? void decideTimes([row.id], "zurueck", comment)
                                    : setTimesNote("Kommentar fehlt.")
                                }
                                disabled={busy}
                                className="rounded-full bg-white px-3.5 py-1.5 text-[13px] font-semibold ring-1 ring-line transition hover:bg-fill disabled:opacity-50"
                              >
                                Zurück
                              </button>
                            </span>
                          </li>
                        ))}
                        {group.rows.length > 10 && (
                          <li className="py-2 text-sm text-faint">… und {group.rows.length - 10} weitere</li>
                        )}
                      </ul>
                      <input
                        value={backComments[email] || ""}
                        onChange={(e) => setBackComments((prev) => ({ ...prev, [email]: e.target.value }))}
                        placeholder="Kommentar (Pflicht)"
                        className="mt-3 w-full rounded-2xl bg-fill px-4 py-2.5 text-sm outline-none placeholder:text-faint focus:ring-2 focus:ring-ink/70"
                      />
                      <div className="mt-3 flex gap-2">
                        <button
                          onClick={() => void decideTimes(group.rows.map((r) => r.id), "freigegeben")}
                          disabled={busy}
                          className="flex-1 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-primary/80 disabled:opacity-50"
                        >
                          Alle freigeben
                        </button>
                        <button
                          onClick={() =>
                            comment
                              ? void decideTimes(group.rows.map((r) => r.id), "zurueck", comment)
                              : setTimesNote("Kommentar fehlt.")
                          }
                          disabled={busy}
                          className="flex-1 rounded-full bg-white px-5 py-2.5 text-sm font-semibold ring-1 ring-line transition hover:bg-fill disabled:opacity-50"
                        >
                          Alle zurückschicken
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
            {timesNote && <p className="mt-3 text-[13px] text-soft">{timesNote}</p>}
            {decided.length > 0 && (
              <ul className="mt-4 flex flex-col">
                {decided.map((row) => (
                  <li key={row.id} className=" py-2.5 text-sm text-soft">
                    {row.userName} ·{" "}
                    {new Date(`${row.startAt.slice(0, 10)}T12:00:00`).toLocaleDateString("de-DE", {
                      day: "numeric",
                      month: "short",
                    })}{" "}
                    · {row.label || "Schicht"} · Arbeit {fmtMin(row.netMinutes)}
                    {(row.breakMinutes || 0) > 0 && (
                      <span className="font-semibold text-pause"> · Pause {fmtMin(row.breakMinutes)}</span>
                    )}{" "}
                    —{" "}
                    {row.approval?.status === "freigegeben" ? (
                      <>
                        <span className="font-semibold text-live">
                          {row.correctsShiftId ? "korrigiert und gesperrt" : "freigegeben und gesperrt"}
                        </span>
                        {row.approvalCheck === "abweichung" && (
                          <span className="font-semibold text-warn"> · weicht vom freigegebenen Stand ab</span>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            const hm = (iso?: string) =>
                              iso ? new Date(iso).toTimeString().slice(0, 5) : "";
                            setFixForm({ start: hm(row.startAt), end: hm(row.endAt), pause: String(row.breakMinutes || 0), reason: "" });
                            setFixRow(fixRow === row.id ? null : row.id);
                          }}
                          className="ml-2 rounded-full bg-fill px-3 py-1 text-sm font-semibold text-ink"
                        >
                          Korrigieren
                        </button>
                        {fixRow === row.id && (
                          <span className="mt-3 flex flex-wrap items-center gap-2">
                            <input type="time" value={fixForm.start} onChange={(e) => setFixForm({ ...fixForm, start: e.target.value })} className="h-10 rounded-xl bg-fill px-3 text-[15px] text-ink" aria-label="Start" />
                            <input type="time" value={fixForm.end} onChange={(e) => setFixForm({ ...fixForm, end: e.target.value })} className="h-10 rounded-xl bg-fill px-3 text-[15px] text-ink" aria-label="Ende" />
                            <input type="number" min={0} value={fixForm.pause} onChange={(e) => setFixForm({ ...fixForm, pause: e.target.value })} className="h-10 w-24 rounded-xl bg-fill px-3 text-[15px] text-ink" aria-label="Pause in Minuten" />
                            <input value={fixForm.reason} onChange={(e) => setFixForm({ ...fixForm, reason: e.target.value })} placeholder="Grund der Korrektur" className="h-10 min-w-[200px] flex-1 rounded-xl bg-fill px-3 text-[15px] text-ink" />
                            <button
                              type="button"
                              disabled={busy || fixForm.reason.trim().length < 3 || !fixForm.start || !fixForm.end}
                              onClick={() => void submitFix(row)}
                              className="h-10 rounded-full bg-ink px-4 text-sm font-semibold text-white disabled:opacity-40"
                            >
                              Korrektur anlegen
                            </button>
                          </span>
                        )}
                      </>
                    ) : (
                      <span className="font-semibold text-warn">
                        zurückgeschickt{row.approval?.comment ? `: „${row.approval.comment}"` : ""}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </>
        );
      })()}

      {/* ── Automationen (9.5) ───────────────────────────────────────── */}
      <h3 className="mt-12 text-section font-bold tracking-tight">Automationen</h3>
      {automations && (
        <ul className="mt-2 flex flex-col">
          {(
            [
              { key: "shiftReminder" as const, title: "Schicht-Erinnerungen" },
              { key: "weeklyReport" as const, title: "Wochenberichte" },
              { key: "invoiceReminder" as const, title: "Rechnungs-Erinnerungen" },
            ]
          ).map((row) => (
            <li key={row.key} className="flex items-center justify-between gap-4 py-4">
              <span>
                <span className="block text-[15px] font-semibold leading-[1.35]">{row.title}</span>
              </span>
              <button
                role="switch"
                aria-checked={automations[row.key]}
                aria-label={row.title}
                onClick={() => void toggleAutomation(row.key)}
                disabled={busy}
                className={`relative h-8 w-[52px] shrink-0 rounded-full transition disabled:opacity-50 ${
                  automations[row.key] ? "bg-live" : "bg-line"
                }`}
              >
                <span
                  className={`absolute top-1 h-6 w-6 rounded-full bg-white shadow transition-all ${
                    automations[row.key] ? "left-[24px]" : "left-1"
                  }`}
                />
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="lg:grid lg:grid-cols-2 lg:items-start lg:gap-x-14">
      <div>
      {/* Verlauf (Audit-Log) */}
      <h3 className="mt-12 text-section font-bold tracking-tight">Verlauf</h3>
      {audit.length === 0 ? (
        <EmptyState title="Noch keine Einträge." />
      ) : (
        <ul className="mt-2 flex flex-col">
          {audit.map((e) => (
            <li key={e.id} className=" py-3.5">
              <p className="text-[15px] leading-snug">{e.summary}</p>
              <p className="mt-0.5 text-[13px] text-faint">
                {e.actorName} → {e.targetEmail} · {dateTimeLabel(e.at)}
              </p>
            </li>
          ))}
        </ul>
      )}

      </div>

      <div>
      {/* System (Diagnose) */}
      <h3 className="mt-12 text-section font-bold tracking-tight">System</h3>
      {system && (
        <ul className="mt-2 flex flex-col">
          <li className="flex items-baseline justify-between gap-3 py-3.5">
            <span className="text-[15px]">Daten</span>
            <span className="text-right text-[15px] font-semibold">
              {system.dataDurable
                ? system.dataBackend === "file"
                  ? "Dateien — dauerhaft"
                  : "Vercel Blob — dauerhaft"
                : "Server-Speicher — flüchtig"}
            </span>
          </li>
          <li className="flex items-baseline justify-between gap-3 py-3.5">
            <span className="text-[15px]">Google-Anmeldung</span>
            <span className="text-[15px] font-semibold">{system.oauth.google ? "Eingerichtet" : "Nicht eingerichtet"}</span>
          </li>
          <li className="flex items-baseline justify-between gap-3 py-3.5">
            <span className="text-[15px]">Apple-Anmeldung</span>
            <span className="text-[15px] font-semibold">{system.oauth.apple ? "Eingerichtet" : "Nicht eingerichtet"}</span>
          </li>
          <li className="flex items-baseline justify-between gap-3 py-3.5">
            <span className="text-[15px]">Mail-Versand</span>
            <span className="text-[15px] font-semibold">{system.mailConfigured ? "Aktiv" : "Nicht eingerichtet"}</span>
          </li>
          <li className="flex items-baseline justify-between gap-3 py-3.5">
            <span className="text-[15px]">Mail-Warteschlange</span>
            <span className="text-[15px] font-semibold">
              {system.mailQueue
                ? `${system.mailQueue.pending} wartend · ${system.mailQueue.failed} fehlgeschlagen`
                : "—"}
            </span>
          </li>
          <li className="flex items-baseline justify-between gap-3 py-3.5">
            <span className="text-[15px]">Hintergrund-Jobs</span>
            <span className="text-[15px] font-semibold">
              {!system.cronConfigured
                ? "Nicht eingerichtet"
                : system.lastJobRun
                  ? `Zuletzt ${new Date(system.lastJobRun.at).toLocaleString("de-DE")} — ${system.lastJobRun.ok ? "ok" : "mit Fehlern"}`
                  : "Eingerichtet — noch kein Lauf"}
            </span>
          </li>
          <li className="flex items-baseline justify-between gap-3 py-3.5">
            <span className="text-[15px]">Session-Schlüssel</span>
            <span className="text-[15px] font-semibold">
              {system.authSecretStrong ? "Gesetzt (stark)" : system.authSecretSet ? "Gesetzt (schwach)" : "Standard (unsicher)"}
            </span>
          </li>
          <li className="flex items-baseline justify-between gap-3 py-3.5">
            <span className="text-[15px]">App-URL</span>
            <span className="text-[15px] font-semibold">{system.appUrlSet ? "Gesetzt" : "Nicht gesetzt"}</span>
          </li>
          <li className="flex items-baseline justify-between gap-3 py-3.5">
            <span className="text-[15px]">Entscheidungen</span>
            <span className="text-[15px] font-semibold">{system.festagConfigured ? "Live" : "Demo-Daten"}</span>
          </li>
        </ul>
      )}
      </div>
      </div>
      <AdminPlanning />
    </section>
  );
}
