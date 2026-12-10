"use client";

import { useCallback, useEffect, useState } from "react";
import { suggestTaskIcon, TASK_ICONS, TaskIcon, taskIconColor, taskIconTint } from "@/lib/taskicons";
import { planDaysLabel, WEEKDAY_SHORT, type CleaningPlan } from "@/lib/types";

const inputCls =
  "w-full rounded-2xl bg-fill px-4 py-3 text-base outline-none placeholder:text-faint focus:ring-2 focus:ring-ink/70";

/** Schnell-Auswahl typischer Bereiche (Reinigung) — wie im Aufgaben-Editor. */
const QUICK_AREAS = ["Eingang", "Büros", "Klo", "Waschbecken", "Dusche", "Spiegel", "Fenster", "Küche", "Boden", "Müll", "Treppe", "Flur"];

type PlanInfo = CleaningPlan & { upcoming?: number };
type AreaDraft = { label: string; icon: string };
type Draft = {
  siteId: string;
  title: string;
  weekdays: number[];
  startTime: string;
  endTime: string;
  assigneeEmail: string;
  areas: AreaDraft[];
  note: string;
  startsOn: string;
  endsOn: string;
};

function todayStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function emptyDraft(sites: { id: string }[], members: { email: string }[]): Draft {
  return {
    siteId: sites[0]?.id || "",
    title: "",
    weekdays: [0, 1, 2, 3, 4],
    startTime: "08:00",
    endTime: "",
    assigneeEmail: members[0]?.email || "",
    areas: [],
    note: "",
    startsOn: todayStr(),
    endsOn: "",
  };
}

/**
 * Putzpläne des Betreibers: je Objekt ein wiederkehrender Plan
 * (Wochentage, Zeitfenster, Checkliste, verantwortliche Person).
 * Die kommenden Einsätze + Aufgaben entstehen automatisch daraus
 * und stehen bei der Arbeitskraft unter „Heute".
 */
export default function CleaningPlans({
  sites,
  members,
}: {
  sites: { id: string; name: string }[];
  members: { name: string; email: string }[];
}) {
  const [plans, setPlans] = useState<PlanInfo[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [draft, setDraft] = useState<Draft>(() => emptyDraft(sites, members));
  const [editingId, setEditingId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");

  const load = useCallback(async () => {
    const res = await fetch("/api/admin/plans", { cache: "no-store" }).catch(() => null);
    if (res?.ok) setPlans((await res.json()).plans || []);
    setLoaded(true);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // Entwurf vorbelegen, sobald Objekte/Team da sind (nur solange unberührt).
  useEffect(() => {
    setDraft((d) =>
      d.siteId || d.assigneeEmail
        ? d
        : { ...d, siteId: sites[0]?.id || "", assigneeEmail: members[0]?.email || "" },
    );
  }, [sites, members]);

  function changed() {
    window.dispatchEvent(new Event("schifta:tasks-changed"));
    window.dispatchEvent(new Event("schifta:assignments-changed"));
  }

  function setArea(i: number, patch: Partial<AreaDraft>) {
    setDraft((d) => ({ ...d, areas: d.areas.map((a, idx) => (idx === i ? { ...a, ...patch } : a)) }));
  }
  function addArea(label = "") {
    setDraft((d) => ({
      ...d,
      areas: [...d.areas, { label, icon: label ? suggestTaskIcon(label) : "standard" }],
    }));
  }
  function removeArea(i: number) {
    setDraft((d) => ({ ...d, areas: d.areas.filter((_, idx) => idx !== i) }));
  }
  function toggleDay(day: number) {
    setDraft((d) => ({
      ...d,
      weekdays: d.weekdays.includes(day)
        ? d.weekdays.filter((x) => x !== day)
        : [...d.weekdays, day].sort((a, b) => a - b),
    }));
  }

  function startEdit(plan: PlanInfo) {
    setEditingId(plan.id);
    setNote("");
    setDraft({
      siteId: plan.siteId,
      title: plan.title,
      weekdays: plan.weekdays,
      startTime: plan.startTime,
      endTime: plan.endTime || "",
      assigneeEmail: plan.assigneeEmail,
      areas: plan.areas.map((a) => ({ label: a.label, icon: a.icon })),
      note: plan.note || "",
      startsOn: plan.startsOn,
      endsOn: plan.endsOn || "",
    });
    document.getElementById("putzplan-form")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function cancelEdit() {
    setEditingId(null);
    setDraft(emptyDraft(sites, members));
    setNote("");
  }

  async function save() {
    const areas = draft.areas.filter((a) => a.label.trim());
    if (!draft.siteId || draft.weekdays.length === 0 || !draft.startTime || !draft.assigneeEmail || areas.length === 0) {
      setNote("Objekt, Wochentage, Startzeit, Person und mindestens ein Bereich werden gebraucht.");
      return;
    }
    setBusy(true);
    setNote("");
    const payload = {
      siteId: draft.siteId,
      title: draft.title.trim(),
      weekdays: draft.weekdays,
      startTime: draft.startTime,
      endTime: draft.endTime || null,
      assigneeEmail: draft.assigneeEmail,
      areas: areas.map((a) => ({ label: a.label.trim(), icon: a.icon })),
      note: draft.note.trim(),
      startsOn: draft.startsOn || todayStr(),
      endsOn: draft.endsOn || null,
    };
    const res = editingId
      ? await fetch("/api/admin/plans", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "update", id: editingId, ...payload }),
        }).catch(() => null)
      : await fetch("/api/admin/plans", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }).catch(() => null);
    const data = res ? await res.json().catch(() => ({})) : {};
    if (res?.ok) {
      setNote(
        editingId
          ? "Putzplan gespeichert — die kommenden Einsätze wurden neu erzeugt."
          : `Putzplan angelegt — ${data.created ?? 0} Einsätze stehen jetzt bei ${members.find((m) => m.email === draft.assigneeEmail)?.name || "der Person"} unter „Heute".`,
      );
      setEditingId(null);
      setDraft(emptyDraft(sites, members));
      await load();
      changed();
    } else {
      setNote(data.error || "Speichern hat nicht geklappt.");
    }
    setBusy(false);
  }

  async function togglePlan(plan: PlanInfo) {
    setBusy(true);
    const res = await fetch("/api/admin/plans", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "toggle", id: plan.id, active: !plan.active }),
    }).catch(() => null);
    if (res?.ok) {
      await load();
      changed();
    }
    setBusy(false);
  }

  async function deletePlan(plan: PlanInfo) {
    setBusy(true);
    const res = await fetch("/api/admin/plans", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "delete", id: plan.id }),
    }).catch(() => null);
    if (res?.ok) {
      if (editingId === plan.id) setEditingId(null);
      await load();
      changed();
    }
    setBusy(false);
  }

  const siteName = (id: string) => sites.find((s) => s.id === id)?.name || "";

  return (
    <div className="mt-6 rounded-card p-5 ring-1 ring-line">
      <h3 className="text-base font-semibold tracking-tight">Putzpläne</h3>
      <p className="mt-1.5 text-[15px] leading-[1.5] text-soft">
        Ein Plan je Objekt: Wochentage, Zeitfenster, Checkliste und wer putzt. Die Einsätze erscheinen
        automatisch bei der Person unter „Heute" — du steuerst alles von hier.
      </p>

      {sites.length === 0 ? (
        <p className="mt-4 rounded-2xl bg-fill px-4 py-3 text-[15px] text-soft">
          Lege zuerst oben unter „Einsatzorte" ein Objekt an — darauf baut der Putzplan auf.
        </p>
      ) : (
        <>
          {/* Bestehende Pläne */}
          {loaded && plans.length > 0 && (
            <ul className="mt-4 flex flex-col gap-2">
              {plans.map((p) => (
                <li key={p.id} className="rounded-2xl bg-fill px-4 py-3">
                  <div className="flex items-start justify-between gap-3">
                    <span className="min-w-0">
                      <span className="block truncate text-[15px] font-semibold">{p.title}</span>
                      <span className="mt-0.5 block text-[13px] leading-[1.45] text-soft">
                        {p.siteName} · {planDaysLabel(p.weekdays)} · {p.startTime}
                        {p.endTime ? `–${p.endTime}` : ""} Uhr · {p.assigneeName} · {p.areas.length}{" "}
                        {p.areas.length === 1 ? "Bereich" : "Bereiche"}
                        {p.active
                          ? ` · ${p.upcoming ?? 0} Einsätze geplant`
                          : " · pausiert"}
                      </span>
                    </span>
                    <span
                      className={`mt-0.5 h-2.5 w-2.5 shrink-0 rounded-full ${p.active ? "bg-live" : "bg-line"}`}
                      aria-hidden
                    />
                  </div>
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    <button
                      onClick={() => startEdit(p)}
                      className="rounded-full bg-white px-3 py-1.5 text-[13px] font-semibold ring-1 ring-line transition hover:bg-paper"
                    >
                      Bearbeiten
                    </button>
                    <button
                      onClick={() => void togglePlan(p)}
                      disabled={busy}
                      className="rounded-full bg-white px-3 py-1.5 text-[13px] font-semibold ring-1 ring-line transition hover:bg-paper disabled:opacity-50"
                    >
                      {p.active ? "Pausieren" : "Aktivieren"}
                    </button>
                    <button
                      onClick={() => void deletePlan(p)}
                      disabled={busy}
                      className="rounded-full px-3 py-1.5 text-[13px] font-medium text-danger transition hover:bg-danger/10 disabled:opacity-50"
                    >
                      Löschen
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}

          {/* Formular: anlegen / bearbeiten */}
          <div id="putzplan-form" className="mt-5 border-t border-divider pt-5">
            <h4 className="text-[15px] font-semibold tracking-tight">
              {editingId ? "Putzplan bearbeiten" : "Neuer Putzplan"}
            </h4>
            <div className="mt-3 flex flex-col gap-2">
              <div className="grid gap-2 sm:grid-cols-2">
                <select
                  value={draft.siteId}
                  onChange={(e) => setDraft((d) => ({ ...d, siteId: e.target.value }))}
                  className={inputCls}
                  aria-label="Objekt"
                >
                  {sites.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
                <select
                  value={draft.assigneeEmail}
                  onChange={(e) => setDraft((d) => ({ ...d, assigneeEmail: e.target.value }))}
                  className={inputCls}
                  aria-label="Wer putzt?"
                >
                  {members.map((m) => (
                    <option key={m.email} value={m.email}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </div>
              <input
                value={draft.title}
                onChange={(e) => setDraft((d) => ({ ...d, title: e.target.value }))}
                placeholder={draft.siteId ? `Titel, z. B. Reinigung ${siteName(draft.siteId)}` : "Titel des Plans"}
                className={inputCls}
                aria-label="Titel des Putzplans"
              />

              {/* Wochentage */}
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Wochentage">
                {WEEKDAY_SHORT.map((label, day) => {
                  const on = draft.weekdays.includes(day);
                  return (
                    <button
                      key={label}
                      onClick={() => toggleDay(day)}
                      aria-pressed={on}
                      className={`rounded-full px-4 py-2.5 text-sm font-semibold transition ${
                        on ? "bg-ink text-white" : "bg-white ring-1 ring-line hover:bg-fill"
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <label className="block">
                  <span className="mb-1 block text-[13px] font-medium text-soft">Von</span>
                  <input
                    type="time"
                    value={draft.startTime}
                    onChange={(e) => setDraft((d) => ({ ...d, startTime: e.target.value }))}
                    className={inputCls}
                    aria-label="Startzeit"
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-[13px] font-medium text-soft">Bis (optional)</span>
                  <input
                    type="time"
                    value={draft.endTime}
                    onChange={(e) => setDraft((d) => ({ ...d, endTime: e.target.value }))}
                    className={inputCls}
                    aria-label="Endzeit"
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-[13px] font-medium text-soft">Ab Tag</span>
                  <input
                    type="date"
                    value={draft.startsOn}
                    onChange={(e) => setDraft((d) => ({ ...d, startsOn: e.target.value }))}
                    className={inputCls}
                    aria-label="Gültig ab"
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-[13px] font-medium text-soft">Bis Tag (optional)</span>
                  <input
                    type="date"
                    value={draft.endsOn}
                    onChange={(e) => setDraft((d) => ({ ...d, endsOn: e.target.value }))}
                    className={inputCls}
                    aria-label="Gültig bis"
                  />
                </label>
              </div>

              {/* Checkliste je Bereich */}
              <p className="mt-1 text-sm font-semibold tracking-tight">Checkliste je Bereich</p>
              <ul className="flex flex-col gap-2">
                {draft.areas.map((area, i) => (
                  <li key={i} className="flex items-center gap-2">
                    <span
                      className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full"
                      style={{ backgroundColor: taskIconTint(area.icon), color: taskIconColor(area.icon) }}
                    >
                      <TaskIcon icon={area.icon} size={21} />
                      <select
                        value={area.icon}
                        onChange={(e) => setArea(i, { icon: e.target.value })}
                        className="absolute inset-0 cursor-pointer opacity-0"
                        aria-label={`Icon für Bereich ${i + 1} wählen`}
                      >
                        {TASK_ICONS.map((def) => (
                          <option key={def.key} value={def.key}>
                            {def.label}
                          </option>
                        ))}
                      </select>
                    </span>
                    <input
                      value={area.label}
                      onChange={(e) => {
                        const label = e.target.value;
                        setArea(i, { label, icon: suggestTaskIcon(label) });
                      }}
                      placeholder="Bereich, z. B. Klo"
                      className="min-w-0 flex-1 rounded-2xl bg-fill px-4 py-3 text-base outline-none placeholder:text-faint focus:ring-2 focus:ring-ink/70"
                      aria-label={`Bereich ${i + 1}`}
                    />
                    <button
                      onClick={() => removeArea(i)}
                      aria-label={`Bereich ${i + 1} entfernen`}
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-faint transition hover:bg-fill hover:text-danger"
                    >
                      <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden>
                        <path d="M5 5l14 14M19 5L5 19" />
                      </svg>
                    </button>
                  </li>
                ))}
              </ul>
              <div className="flex flex-wrap gap-1.5">
                {QUICK_AREAS.filter((q) => !draft.areas.some((a) => a.label.toLowerCase() === q.toLowerCase())).map(
                  (q) => (
                    <button
                      key={q}
                      onClick={() => addArea(q)}
                      className="rounded-full bg-white px-3.5 py-2 text-[13px] font-medium ring-1 ring-line transition hover:bg-fill"
                    >
                      + {q}
                    </button>
                  ),
                )}
                <button
                  onClick={() => addArea("")}
                  className="rounded-full bg-white px-3.5 py-2 text-[13px] font-semibold ring-1 ring-line transition hover:bg-fill"
                >
                  + Eigener Bereich
                </button>
              </div>

              <input
                value={draft.note}
                onChange={(e) => setDraft((d) => ({ ...d, note: e.target.value }))}
                placeholder="Hinweis zum Plan (optional), z. B. Schlüssel im Tresor"
                className={inputCls}
                aria-label="Hinweis zum Plan"
              />

              <div className="mt-1 flex gap-2">
                <button
                  onClick={() => void save()}
                  disabled={busy}
                  className="rounded-full bg-ink px-5 py-3 text-sm font-semibold text-white transition hover:bg-ink/70 disabled:opacity-50"
                >
                  {editingId ? "Änderungen speichern" : "Putzplan anlegen"}
                </button>
                {editingId && (
                  <button
                    onClick={cancelEdit}
                    className="rounded-full bg-white px-5 py-3 text-sm font-semibold ring-1 ring-line transition hover:bg-fill"
                  >
                    Abbrechen
                  </button>
                )}
              </div>
              {note && <p className="text-[13px] text-soft">{note}</p>}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
