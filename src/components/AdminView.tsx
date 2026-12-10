"use client";

import { useEffect, useState } from "react";
import { taskProgress, type Source, type Task } from "@/lib/types";
import { sourceLabel } from "@/lib/source";
import AdminPlanning from "./AdminPlanning";
import CleaningPlans from "./CleaningPlans";
import MemberAccess from "./MemberAccess";
import OperatorStart from "./OperatorStart";
import TaskEditor, { type TaskDraft } from "./TaskEditor";
import TeamCalendarView from "./TeamCalendarView";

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

type SiteInfo = { id: string; name: string; lat: number; lng: number; radiusM: number; clientEmail?: string };
type CompanyInfo = { id: string; name: string; inviteCode: string; ownerEmail?: string; sites?: SiteInfo[] };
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
  breaks?: { startAt: string; endAt?: string }[];
  offline?: boolean;
  approval?: { status: "freigegeben" | "zurueck"; byName?: string; at: string; comment?: string };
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
  dataBackend: "memory" | "blob";
  dataDurable: boolean;
  authSecretSet: boolean;
  mailConfigured: boolean;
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

  // Einsatzorte (Standort-Radius)
  const [siteName, setSiteName] = useState("");
  const [siteLat, setSiteLat] = useState("");
  const [siteLng, setSiteLng] = useState("");
  const [siteRadius, setSiteRadius] = useState("200");
  const [siteNote, setSiteNote] = useState("");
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
  const [automations, setAutomations] = useState<AutomationInfo | null>(null);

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
      setHint("Firma konnte nicht angelegt werden.");
    }
    setBusy(false);
  }

  /* ── Einsatzorte ───────────────────────────────────────────────────── */

  function useMyLocation() {
    if (!("geolocation" in navigator)) {
      setSiteNote("Dieses Gerät gibt keinen Standort frei.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setSiteLat(pos.coords.latitude.toFixed(6));
        setSiteLng(pos.coords.longitude.toFixed(6));
        setSiteNote("Aktueller Standort übernommen — Name eintragen und speichern.");
      },
      () => setSiteNote("Standort wurde nicht freigegeben."),
      { enableHighAccuracy: true, timeout: 8000 },
    );
  }

  async function addSite() {
    if (!siteName.trim() || !siteLat.trim() || !siteLng.trim()) return;
    setBusy(true);
    setSiteNote("");
    const res = await fetch("/api/company", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "site.add", name: siteName, lat: siteLat, lng: siteLng, radiusM: Number(siteRadius) || 200 }),
    }).catch(() => null);
    const data = res ? await res.json().catch(() => ({})) : {};
    if (res?.ok) {
      setCompany((c) => (c ? { ...c, sites: data.sites || [] } : c));
      setSiteName("");
      setSiteLat("");
      setSiteLng("");
      setSiteNote("Einsatzort gespeichert. Stempel mit diesem Ort im Feld Ort/Kunde werden ab jetzt geprüft.");
    } else {
      setSiteNote(data.error || "Speichern hat nicht geklappt.");
    }
    setBusy(false);
  }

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
        data.mailSent
          ? `Einladung an ${inviteEmail} ist raus.`
          : "Versand ausstehend — der Mail-Schlüssel ist im Projekt noch nicht hinterlegt. Teile den Code einfach direkt.",
      );
      setInviteEmail("");
    } else {
      const data = res ? await res.json().catch(() => ({})) : {};
      setInviteNote(data.error || "Einladung hat nicht geklappt.");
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
      setInviteNote(
        role === "client"
          ? "Auftraggeber-Link erstellt und kopiert — einfach weiterleiten. Wer ihn öffnet, wird Client deiner Firma."
          : "Mitarbeiter-Link erstellt und kopiert — einfach weiterleiten. Wer ihn öffnet, gehört zu deiner Firma.",
      );
    } else {
      setInviteNote(data.error || "Link konnte nicht erstellt werden.");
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
        data.mailSent
          ? `Client-Einladung an ${clientEmail} ist raus. Sobald die Person beitritt, sieht sie nur ihre Objekte + Kontrollen.`
          : "Client vorgemerkt — der Mail-Versand ist noch ausstehend (kein Mail-Schlüssel im Projekt). Teile den Einladungs-Code direkt; beim Beitritt gilt automatisch die Client-Rolle.",
      );
      setClientEmail("");
      await load();
    } else {
      const data = res ? await res.json().catch(() => ({})) : {};
      setClientNote(data.error || "Client-Einladung hat nicht geklappt.");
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
      setTaskHint("Aufgabe ist erstellt und steht beim Mitarbeiter unter „Heute“.");
      await load();
      window.dispatchEvent(new Event("schifta:tasks-changed"));
    } else {
      const data = res ? await res.json().catch(() => ({})) : {};
      setTaskHint(data.error || "Aufgabe konnte nicht erstellt werden.");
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
      setTimesNote(data.error || "Das hat nicht geklappt.");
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

  async function createSingle() {
    if (!memberEmail || !title.trim()) return;
    setBusy(true);
    setHint("");
    const ok = await assignSchedule([date], { startTime, endTime: endTime || undefined, title, label }, memberEmail);
    setHint(ok ? "Einsatz wurde geplant." : "Das hat nicht geklappt.");
    if (ok) {
      setTitle("");
      setLabel("");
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
    setHint(res?.ok ? `Vertrag für den Mitarbeiter angelegt.` : "Das hat nicht geklappt.");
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
        <p className="mt-3 text-[15px] text-soft">
          Dieser Bereich ist für Admins. Wer sich direkt registriert, ist Firmen-Inhaber (Admin) — Mitarbeiter
          und Auftraggeber kommen nur per Einladung dazu.
        </p>
      </section>
    );
  }

  const memberName = (email: string) => members.find((m) => m.email === email)?.name || email;
  const todaysTasks = tasks.filter((t) => t.date === todayStr());
  const otherTasks = tasks.filter((t) => t.date !== todayStr());

  return (
    <section>
      <div className="flex items-center gap-2.5">
        <h2 className="text-headline font-bold tracking-tight">Team</h2>
        <span className="rounded-full bg-ink px-2.5 py-1 text-[11px] font-semibold text-white">Admin-Bereich</span>
      </div>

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
          <p className="mt-2 text-sm text-faint">Einen Moment …</p>
        ) : !company ? (
          <>
            <p className="mt-2 text-[15px] leading-[1.5] text-soft">
              Lege deine Firma an — danach lädst du deine Leute per Code ein und gibst ihnen Einsätze und Aufgaben.
            </p>
            <div className="mt-4 flex gap-2">
              <input
                value={companyNameInput}
                onChange={(e) => setCompanyNameInput(e.target.value)}
                placeholder="Firmenname, z. B. Reinigung Berger"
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
            <p className="mt-2 text-[13px] text-faint">
              Diesen Code teilst du mit deinen Leuten — wer ihn nach der Anmeldung eingibt, gehört zu deiner Firma.
            </p>
            <div className="mt-4 flex gap-2">
              <input
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                placeholder="Oder per E-Mail einladen …"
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
            <div className="mt-5 border-t border-divider pt-5">
              <h4 className="text-[15px] font-semibold tracking-tight">Einladungslink</h4>
              <p className="mt-1.5 text-[15px] leading-[1.5] text-soft">
                Ein Link für alles: Wer ihn öffnet, landet direkt bei deiner Firma — als Mitarbeiter oder als
                Auftraggeber. Gültig 14 Tage, jederzeit widerrufbar.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  onClick={() => createInviteLink("worker")}
                  disabled={busy}
                  className="rounded-full bg-ink px-5 py-3 text-sm font-semibold text-white transition hover:bg-ink/70 disabled:opacity-50"
                >
                  Link für Mitarbeiter erstellen
                </button>
                <button
                  onClick={() => createInviteLink("client")}
                  disabled={busy}
                  className="rounded-full bg-white px-5 py-3 text-sm font-semibold ring-1 ring-line transition hover:bg-fill disabled:opacity-50"
                >
                  Link für Auftraggeber erstellen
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

      {/* ── Einsatzorte mit Stempel-Radius ─────────────────────────── */}
      {company && (
        <div id="start-objekte" className="mt-6 scroll-mt-24 rounded-card p-5 ring-1 ring-line">
          <h3 className="text-base font-semibold tracking-tight">Einsatzorte</h3>
          <p className="mt-1.5 text-[15px] leading-[1.5] text-soft">
            Je Ort ein Radius: Stempelt jemand mit diesem Ort im Feld „Ort oder Kunde" außerhalb, bekommt die
            Schicht eine Markierung und du einen Hinweis — blockiert wird nichts.
          </p>
          {(company.sites || []).length > 0 && (
            <ul className="mt-4 flex flex-col gap-2">
              {(company.sites || []).map((s) => (
                <li key={s.id} className="rounded-2xl bg-fill px-4 py-3">
                  <div className="flex items-center justify-between gap-3">
                    <span className="min-w-0">
                      <span className="block truncate text-[15px] font-semibold">{s.name}</span>
                      <span className="block text-[12px] text-faint">
                        {s.lat.toFixed(5)}, {s.lng.toFixed(5)} · Radius {s.radiusM} m
                      </span>
                    </span>
                    <button
                      onClick={() => removeSite(s.id)}
                      disabled={busy}
                      className="shrink-0 rounded-full px-3 py-1.5 text-[13px] font-medium text-danger transition hover:bg-danger/10 disabled:opacity-50"
                    >
                      Entfernen
                    </button>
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
                    <p className="mt-1.5 text-[12px] text-faint">
                      Noch keine Clients — unten einen Auftraggeber einladen, dann hier zuordnen.
                    </p>
                  )}
                </li>
              ))}
            </ul>
          )}
          <div className="mt-4 grid gap-2 sm:grid-cols-[1fr_auto]">
            <input
              value={siteName}
              onChange={(e) => setSiteName(e.target.value)}
              placeholder="Name des Orts, z. B. Fitnessstudio Landshut"
              className={inputCls}
              aria-label="Name des Einsatzorts"
            />
            <button
              onClick={useMyLocation}
              className="rounded-full bg-white px-5 py-3 text-sm font-semibold ring-1 ring-line transition hover:bg-fill"
            >
              Meinen Standort übernehmen
            </button>
          </div>
          <div className="mt-2 grid grid-cols-3 gap-2">
            <input
              value={siteLat}
              onChange={(e) => setSiteLat(e.target.value)}
              placeholder="Breitengrad"
              inputMode="decimal"
              className={inputCls}
              aria-label="Breitengrad"
            />
            <input
              value={siteLng}
              onChange={(e) => setSiteLng(e.target.value)}
              placeholder="Längengrad"
              inputMode="decimal"
              className={inputCls}
              aria-label="Längengrad"
            />
            <input
              value={siteRadius}
              onChange={(e) => setSiteRadius(e.target.value)}
              placeholder="Radius (m)"
              inputMode="numeric"
              className={inputCls}
              aria-label="Radius in Metern"
            />
          </div>
          <button
            onClick={addSite}
            disabled={busy || !siteName.trim() || !siteLat.trim() || !siteLng.trim()}
            className="mt-3 rounded-full bg-ink px-5 py-3 text-sm font-semibold text-white transition hover:bg-ink/70 disabled:opacity-50"
          >
            Einsatzort speichern
          </button>
          {siteNote && <p className="mt-2 text-[13px] text-soft">{siteNote}</p>}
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

      {/* ── Clients (Auftraggeber) ────────────────────────────────── */}
      {company && (
        <div className="mt-6 rounded-card p-5 ring-1 ring-line">
          <h3 className="text-base font-semibold tracking-tight">Clients — Auftraggeber</h3>
          <p className="mt-1.5 text-[15px] leading-[1.5] text-soft">
            Lade deinen Auftraggeber als Client ein: Er sieht nur seine Objekte und deren Kontroll-Historie — und
            trägt seine eigenen Abnahmen selbst ein, z. B. die wöchentliche Kontrolle der Reinigung. Deine
            Team-Daten sieht er nicht.
          </p>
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
              Als Client einladen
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
                      {m.memberRole === "client" ? "Zum Mitarbeiter machen" : "Zum Client machen"}
                    </button>
                  </li>
                ))}
            </ul>
          )}
        </div>
      )}

      {/* ── Team-Kalender (Arbeitgeber-Hauptansicht) ──────────────── */}
      {company && <TeamCalendarView />}

      {/* ── Team ──────────────────────────────────────────────────── */}
      {company && members.length <= 1 ? (
        <p className="mt-6 text-[15px] text-faint">
          Noch keine Teammitglieder — teile den Einladungs-Code oben, damit deine Leute beitreten.
        </p>
      ) : company ? (
        <ul className="mt-6 flex flex-col gap-3 lg:grid lg:grid-cols-2 lg:items-start">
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
                  ? `Eingestempelt seit ${timeLabel(m.active.startAt)} Uhr${m.active.label ? ` · ${m.active.label}` : ""}${m.active.status === "paused" ? " (Pause)" : ""}`
                  : "Nicht eingestempelt"}
              </p>
              {m.todayPlan.length > 0 && (
                <p className="mt-1 text-sm text-soft">
                  Heute geplant:{" "}
                  {m.todayPlan.map((p) => `${p.startTime}${p.endTime ? `–${p.endTime}` : ""} Uhr ${p.title}`).join(" · ")}
                </p>
              )}
              {m.todayShifts.length > 0 && (
                <p className="mt-1 text-sm text-soft">
                  Heute gestempelt:{" "}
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
                  Aufgaben heute:{" "}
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
              Aufgabe erstellen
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
                        {t.dueTime ? ` · bis ${t.dueTime} Uhr` : ""} · {t.areas.map((a) => a.label).join(", ")}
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

          {/* ── Manuelle Zuweisung ────────────────────────────────── */}
          <div className="mt-10 flex flex-col gap-2 rounded-card p-5 ring-1 ring-line">
            <h3 className="text-base font-semibold tracking-tight">Für Mitarbeiter einstellen</h3>
            <select value={memberEmail} onChange={(e) => setMemberEmail(e.target.value)} className={inputCls} aria-label="Mitarbeiter">
              {members.map((m) => (
                <option key={m.email} value={m.email}>
                  {m.name} ({m.email})
                </option>
              ))}
            </select>
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Einsatz, z. B. Fitnessstudio putzen" className={inputCls} />
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={inputCls} aria-label="Datum" />
            <div className="grid grid-cols-2 gap-2">
              <input type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} className={inputCls} aria-label="Start" />
              <input type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} className={inputCls} aria-label="Ende" />
            </div>
            <input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Einsatzort (optional)" className={inputCls} />
            <button
              onClick={createSingle}
              disabled={busy || !memberEmail || !title.trim()}
              className="mt-1 rounded-full bg-ink px-6 py-3 text-base font-semibold text-white transition hover:bg-ink/70 disabled:opacity-50"
            >
              Einsatz für Mitarbeiter planen
            </button>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <input value={client} onChange={(e) => setClient(e.target.value)} placeholder="Vertrag: Kunde" className={inputCls} />
              <input value={rate} onChange={(e) => setRate(e.target.value)} inputMode="decimal" placeholder="Satz €/Std." className={inputCls} aria-label="Stundensatz" />
            </div>
            <button
              onClick={createContract}
              disabled={busy || !memberEmail || !client.trim() || !rate.trim()}
              className="rounded-full bg-white px-6 py-3 text-base font-semibold ring-1 ring-line transition hover:bg-fill disabled:opacity-50"
            >
              Vertrag für Mitarbeiter anlegen
            </button>
            {hint && <p className="text-[13px] text-soft">{hint}</p>}
          </div>
        </>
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
              <p className="mt-3 text-[15px] text-faint">Keine offenen Zeiten — alles entschieden.</p>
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
                            className="flex flex-wrap items-center justify-between gap-2 border-b border-divider py-2.5 last:border-0"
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
                              {row.offline && <span className="text-faint"> · offline erfasst</span>}
                              {(row.breaks || []).length > 0 && (
                                <span className="block text-[13px] font-medium text-pause">
                                  {(row.breaks || [])
                                    .map(
                                      (b) =>
                                        `❚❚ Pause ${timeLabel(b.startAt)}–${b.endAt ? timeLabel(b.endAt) : "…"} Uhr`,
                                    )
                                    .join("  ·  ")}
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
                                    : setTimesNote("Zum Zurückschicken bitte unten einen Kommentar eintragen.")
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
                        placeholder="Kommentar zum Zurückschicken (Pflicht dafür)"
                        className="mt-3 w-full rounded-2xl bg-fill px-4 py-2.5 text-sm outline-none placeholder:text-faint focus:ring-2 focus:ring-ink/70"
                      />
                      <div className="mt-3 flex gap-2">
                        <button
                          onClick={() => void decideTimes(group.rows.map((r) => r.id), "freigegeben")}
                          disabled={busy}
                          className="flex-1 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-primary/80 disabled:opacity-50"
                        >
                          Alle von {group.name.split(" ")[0]} freigeben
                        </button>
                        <button
                          onClick={() =>
                            comment
                              ? void decideTimes(group.rows.map((r) => r.id), "zurueck", comment)
                              : setTimesNote("Zum Zurückschicken bitte einen Kommentar eintragen.")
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
                  <li key={row.id} className="border-b border-divider py-2.5 text-sm text-soft">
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
                      <span className="font-semibold text-live">freigegeben</span>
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
              {
                key: "shiftReminder" as const,
                title: "Schicht-Erinnerungen",
                text: "Hinweis in der App, wenn ein geplanter Start seit 10 Minuten ohne Stempel verstrichen ist.",
              },
              {
                key: "weeklyReport" as const,
                title: "Freitags-Wochenberichte",
                text: "Wochenbericht per Mail an die eigene Adresse — Versand nur mit hinterlegtem Mail-Schlüssel.",
              },
              {
                key: "invoiceReminder" as const,
                title: "Rechnungs-Erinnerungen",
                text: "Hinweis an dich bei lange offenen Rechnungen. An Kunden geht nie etwas ohne deine Freigabe.",
              },
            ]
          ).map((row) => (
            <li key={row.key} className="flex items-center justify-between gap-4 border-b border-divider py-4">
              <span>
                <span className="block text-[15px] font-semibold leading-[1.35]">{row.title}</span>
                <span className="mt-0.5 block text-sm leading-[1.45] text-soft">{row.text}</span>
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
        <p className="mt-3 text-[15px] text-faint">Noch keine Einträge.</p>
      ) : (
        <ul className="mt-2 flex flex-col">
          {audit.map((e) => (
            <li key={e.id} className="border-b border-divider py-3.5">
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
          <li className="flex items-baseline justify-between gap-3 border-b border-divider py-3.5">
            <span className="text-[15px]">Daten</span>
            <span className="text-right text-[15px] font-semibold">
              {system.dataDurable ? "Vercel Blob — dauerhaft" : "Server-Speicher — Vorschau"}
            </span>
          </li>
          <li className="flex items-baseline justify-between gap-3 border-b border-divider py-3.5">
            <span className="text-[15px]">Google-Anmeldung</span>
            <span className="text-[15px] font-semibold">{system.oauth.google ? "Eingerichtet" : "Nicht eingerichtet"}</span>
          </li>
          <li className="flex items-baseline justify-between gap-3 border-b border-divider py-3.5">
            <span className="text-[15px]">Apple-Anmeldung</span>
            <span className="text-[15px] font-semibold">{system.oauth.apple ? "Eingerichtet" : "Nicht eingerichtet"}</span>
          </li>
          <li className="flex items-baseline justify-between gap-3 border-b border-divider py-3.5">
            <span className="text-[15px]">Mail-Versand</span>
            <span className="text-[15px] font-semibold">{system.mailConfigured ? "Eingerichtet" : "Nicht eingerichtet"}</span>
          </li>
          <li className="flex items-baseline justify-between gap-3 border-b border-divider py-3.5">
            <span className="text-[15px]">Session-Schlüssel</span>
            <span className="text-[15px] font-semibold">{system.authSecretSet ? "Gesetzt" : "Standard (unsicher)"}</span>
          </li>
          <li className="flex items-baseline justify-between gap-3 border-b border-divider py-3.5">
            <span className="text-[15px]">App-URL (Links in Mails, Social Login)</span>
            <span className="text-[15px] font-semibold">{system.appUrlSet ? "Gesetzt" : "Nicht gesetzt"}</span>
          </li>
          <li className="flex items-baseline justify-between gap-3 border-b border-divider py-3.5">
            <span className="text-[15px]">Festag-Anbindung</span>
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
