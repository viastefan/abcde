"use client";

import { useCallback, useEffect, useState } from "react";
import type {
  AssignmentRun,
  AvailabilityException,
  AvailabilityV2,
  PlanningSettings,
  StaffingDemand,
} from "@/lib/types";
import Avatar from "./Avatar";
import { EmptyState } from "./UiStates";

const inputCls =
  "rounded-xl bg-white px-3 py-2 text-[15px] outline-none ring-1 ring-line focus:ring-2 focus:ring-ink/70";
const DAY_NAMES = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];
const DAY_LONG = ["Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag", "Sonntag"];

type MemberStrip = {
  availability: AvailabilityV2 | null;
  exceptions: AvailabilityException[];
  days: { date: string; status: string; absenceKind?: string; windows?: { from: string; to: string }[] }[];
};

function fmtDate(d: string) {
  return new Date(`${d}T12:00:00`).toLocaleDateString("de-DE", { weekday: "short", day: "numeric", month: "short" });
}
function mondayOf(dateStr: string) {
  const d = new Date(`${dateStr}T12:00:00`);
  const wd = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - wd);
  return d.toISOString().slice(0, 10);
}
function addDays(dateStr: string, n: number) {
  const d = new Date(`${dateStr}T12:00:00`);
  d.setDate(d.getDate() + n);
  return d.toISOString().slice(0, 10);
}
function todayStr() {
  return new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Berlin" });
}

/**
 * Auto-Einteilung (Integrationsplan Phase 2+3): Bedarf pflegen,
 * Wochen-Läufe mit Vorschlägen erzeugen, Vorschläge bestätigen —
 * gebucht wird erst nach Admin-Entscheidung. Dazu die 14-Tage-
 * Verfügbarkeiten des Teams und die Planungs-Einstellungen.
 */
export default function AssignView() {
  const [tarif, setTarif] = useState<string | null>(null);
  const [members, setMembers] = useState<{ name: string; email: string; avatarUrl?: string }[]>([]);
  const [demands, setDemands] = useState<StaffingDemand[]>([]);
  const [runs, setRuns] = useState<AssignmentRun[]>([]);
  const [planning, setPlanning] = useState<PlanningSettings | null>(null);
  const [strips, setStrips] = useState<Record<string, MemberStrip>>({});
  const [weekStart, setWeekStart] = useState(() => mondayOf(todayStr()));
  const [busy, setBusy] = useState(false);
  const [hint, setHint] = useState("");
  const [form, setForm] = useState({ siteName: "", startTime: "08:00", endTime: "12:00", headcount: 1, weekdays: [0, 1, 2, 3, 4] as number[] });

  useEffect(() => {
    fetch("/api/admin/overview", { cache: "no-store" })
      .then((x) => (x.ok ? x.json() : null))
      .then((data) => {
        const list = (data?.people || data?.members || []) as { name: string; email: string; avatarUrl?: string }[];
        setMembers(list.filter((p) => p.email));
      })
      .catch(() => undefined);
    fetch("/api/company", { cache: "no-store" })
      .then((x) => (x.ok ? x.json() : null))
      .then((data) => setTarif(data?.company?.tarif === "ultra" ? "ultra" : data?.company ? "andere" : null))
      .catch(() => undefined);
  }, []);

  const load = useCallback(async () => {
    const [d, r, p] = await Promise.all([
      fetch("/api/admin/demands", { cache: "no-store" }).then((x) => (x.ok ? x.json() : null)).catch(() => null),
      fetch("/api/admin/assignment-runs", { cache: "no-store" }).then((x) => (x.ok ? x.json() : null)).catch(() => null),
      fetch("/api/admin/planning-settings", { cache: "no-store" }).then((x) => (x.ok ? x.json() : null)).catch(() => null),
    ]);
    if (d) setDemands(d.demands || []);
    if (r) setRuns(r.runs || []);
    if (p) setPlanning(p.planning || { restHours: 11, weeklyCapHours: 48, absenceMode: "reduzieren", roundingDurationMinutes: 5 });
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const out: Record<string, MemberStrip> = {};
      for (const m of members) {
        const res = await fetch(`/api/admin/members/${encodeURIComponent(m.email)}/availability`, { cache: "no-store" }).catch(() => null);
        if (res?.ok) out[m.email] = await res.json();
      }
      if (!cancelled) setStrips(out);
    })();
    return () => {
      cancelled = true;
    };
  }, [members]);

  async function autoPlan() {
    setBusy(true);
    setHint("");
    const res = await fetch("/api/admin/assignment-runs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "auto", from: weekStart, to: addDays(weekStart, 6) }),
    }).catch(() => null);
    setBusy(false);
    if (res?.ok) {
      const data = await res.json();
      setHint(
        data.booked > 0
          ? `Plan erstellt: ${data.booked} Einsatz${data.booked === 1 ? "" : "e"} automatisch eingeteilt${data.open ? `, ${data.open} ohne verfügbare Person offen` : ""}. Das Team wurde informiert.`
          : "Keine offenen Slots in dieser Woche — alles besetzt oder kein Bedarf aktiv.",
      );
      void load();
    } else setHint("Automatischer Plan ging nicht — bitte nochmal versuchen.");
  }

  async function createRun() {
    setBusy(true);
    setHint("");
    const res = await fetch("/api/admin/assignment-runs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ from: weekStart, to: addDays(weekStart, 6) }),
    }).catch(() => null);
    setBusy(false);
    if (res?.ok) {
      const data = await res.json();
      setHint(
        data.run.proposals.length
          ? `${data.run.proposals.length} Vorschläge erstellt — bitte unten prüfen und bestätigen.`
          : "Keine offenen Slots in dieser Woche — alles besetzt oder kein Bedarf aktiv.",
      );
      void load();
    } else setHint("Lauf ging nicht — bitte nochmal versuchen.");
  }

  async function decide(runId: string, proposalId: string, decision: "bestaetigt" | "abgelehnt" | "offen-geblieben", chosenEmail?: string) {
    setBusy(true);
    const res = await fetch("/api/admin/assignment-runs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "decide", runId, proposalId, decision, chosenEmail }),
    }).catch(() => null);
    setBusy(false);
    if (res?.ok) void load();
    else setHint("Entscheidung ging nicht durch.");
  }

  async function addDemand() {
    if (!form.siteName.trim()) return;
    setBusy(true);
    const res = await fetch("/api/admin/demands", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    }).catch(() => null);
    setBusy(false);
    if (res?.ok) {
      setForm((f) => ({ ...f, siteName: "" }));
      void load();
    } else setHint("Bedarf ging nicht — Objekt, Tage und Zeiten prüfen.");
  }

  async function derive() {
    setBusy(true);
    const res = await fetch("/api/admin/demands", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "derive" }),
    }).catch(() => null);
    setBusy(false);
    if (res?.ok) {
      const data = await res.json();
      setHint(data.created ? `${data.created} Bedarf aus Putzplänen abgeleitet.` : "Alle Putzpläne haben schon einen Bedarf.");
      void load();
    }
  }

  async function savePlanning() {
    if (!planning) return;
    setBusy(true);
    await fetch("/api/admin/planning-settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(planning),
    }).catch(() => null);
    setBusy(false);
    setHint("Planungs-Einstellungen gespeichert.");
  }

  const openRuns = runs.filter((r) => r.status !== "abgeschlossen");

  // Tarif-Gate (Stefan, 11.12.2026, 20:27 Uhr): Die Auto-Einteilung
  // ist Ultra-exklusiv — niedrigere Pläne sehen die Upgrade-Fläche.
  if (tarif !== null && tarif !== "ultra") {
    return (
      <section>
        <div className="rounded-card bg-primary p-6 text-white">
          <p className="text-[12px] font-bold uppercase tracking-[0.08em] text-white/70">Schifta Ultra</p>
          <h3 className="mt-1.5 text-[24px] font-bold leading-[1.08] tracking-tight">
            Der Plan entsteht von selbst.
          </h3>
          <p className="mt-2 max-w-md text-[15px] font-medium leading-[1.55] text-white/90">
            Die Auto-Einteilung mischt die Verfügbarkeiten deines Teams, erstellt den Einsatzplan
            automatisch und schiebt bei Ausfällen den Nächsten nach, der kann — inklusive
            Nachricht an den Ersatz und Meldung an dich.
          </p>
          <ul className="mt-4 flex flex-col gap-1.5">
            {[
              "Plan automatisch aus Verfügbarkeiten + Pensum",
              "Ausfall-Ersatz automatisch, mit Benachrichtigung",
              "Auto-Switch ins passende Projekt",
            ].map((f) => (
              <li key={f} className="flex items-start gap-2 text-[14.5px] font-medium leading-snug text-white/95">
                <span aria-hidden className="mt-0.5 font-bold">✓</span>
                {f}
              </li>
            ))}
          </ul>
          <p className="mt-4 text-[13.5px] font-medium text-white/75">
            Ultra aktivierst du über das Preise-Symbol in der Seitenleiste.
          </p>
        </div>
      </section>
    );
  }

  return (
    <section>
      {/* Kein eigener Titel hier: Die Shell zeigt „Auto-Einteilung"
          bereits als Abschnitts-Überschrift — nichts doppelt
          (Stefan, 15:24 Uhr: Icon/Titel je Stelle nur einmal). */}
      <p className="max-w-lg text-[15px] leading-[1.5] text-soft">
        Shifta mischt die Verfügbarkeiten deines Teams und erstellt den Plan automatisch —
        geprüft gegen Abwesenheiten, Ruhezeiten, Wochenstunden und das Pensum jeder Person.
        Bei einem Ausfall wird der Nächste, der kann, automatisch nachgeschoben.
      </p>

      {/* Woche + Lauf */}
      <div className="mt-6 flex flex-wrap items-end gap-3 rounded-card bg-white p-4 ring-1 ring-line">
        <label className="flex flex-col gap-1 text-[13px] font-semibold text-soft">
          Woche ab
          <input type="date" value={weekStart} onChange={(e) => setWeekStart(mondayOf(e.target.value || todayStr()))} className={inputCls} />
        </label>
        <button type="button" onClick={() => void autoPlan()} disabled={busy} className="btn-gradient rounded-full px-6 py-2.5 text-[14.5px] font-semibold text-white transition disabled:opacity-50">
          {busy ? "Plant …" : "Plan automatisch erstellen"}
        </button>
        <button type="button" onClick={() => void createRun()} disabled={busy} className="rounded-full bg-fill px-5 py-2.5 text-[14.5px] font-semibold text-ink transition hover:bg-line disabled:opacity-50">
          Nur Vorschläge erstellen
        </button>
        <button type="button" onClick={() => void derive()} disabled={busy} className="rounded-full bg-fill px-5 py-2.5 text-[14.5px] font-semibold text-ink transition hover:bg-line disabled:opacity-50">
          Bedarf aus Putzplänen ableiten
        </button>
        {hint && <p className="w-full text-[13.5px] font-medium text-soft">{hint}</p>}
      </div>

      {/* Offene Vorschläge */}
      <h3 className="mt-8 text-section font-bold tracking-tight">Vorschläge</h3>
      {openRuns.length === 0 ? (
        <div className="mt-3">
          <EmptyState title="Keine offenen Vorschläge." sub="Erstelle oben einen Lauf für die Woche — die Vorschläge erscheinen hier." compact />
        </div>
      ) : (
        openRuns.map((run) => (
          <div key={run.id} className="mt-3 flex flex-col gap-2.5">
            <p className="text-[13.5px] font-semibold text-soft">
              {run.trigger === "absence" ? "Krank-Ersatz" : "Wochenlauf"} · {fmtDate(run.from)} – {fmtDate(run.to)} ·{" "}
              {run.proposals.filter((p) => p.status === "bestaetigt").length}/{run.proposals.length} bestätigt
            </p>
            {run.proposals.map((p) => (
              <div key={p.id} className="rounded-card bg-white p-4 ring-1 ring-line">
                <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
                  <span className="text-[15.5px] font-bold tracking-tight">{p.siteName}</span>
                  <span className="text-[13.5px] font-medium text-soft">
                    {fmtDate(p.date)} · {p.startTime}–{p.endTime} Uhr
                  </span>
                  <span className={`ml-auto rounded-full px-2.5 py-1 text-[12px] font-bold ${p.status === "bestaetigt" ? "bg-live/15 text-live" : p.status === "abgelehnt" ? "bg-danger/10 text-danger" : p.status === "offen-geblieben" ? "bg-fill text-soft" : "bg-primary-faint text-primary"}`}>
                    {p.status === "bestaetigt" ? "Bestätigt" : p.status === "abgelehnt" ? "Abgelehnt" : p.status === "offen-geblieben" ? "Offen gelassen" : "Vorschlag offen"}
                  </span>
                </div>
                {p.status === "vorgeschlagen" && (
                  <>
                    {p.candidates.length === 0 ? (
                      <p className="mt-2 text-[14px] font-medium text-danger">
                        Niemand verfügbar — Verfügbarkeiten prüfen oder den Slot offen lassen.
                      </p>
                    ) : (
                      <div className="mt-3 flex flex-col gap-2">
                        {p.candidates.map((c) => (
                          <div key={c.email} className="flex flex-wrap items-center gap-2.5 rounded-2xl bg-paper px-3.5 py-2.5">
                            <Avatar name={c.name} avatarUrl={members.find((m) => m.email.toLowerCase() === c.email.toLowerCase())?.avatarUrl} size={30} />
                            <span className="text-[14.5px] font-bold">{c.name}</span>
                            <span className="flex flex-wrap gap-1.5">
                              {c.reasons.map((r) => (
                                <span key={r} className="rounded-full bg-white px-2 py-0.5 text-[12px] font-semibold text-soft ring-1 ring-line">{r}</span>
                              ))}
                            </span>
                            <button type="button" disabled={busy} onClick={() => void decide(run.id, p.id, "bestaetigt", c.email)} className="ml-auto rounded-full bg-primary px-4 py-1.5 text-[13px] font-semibold text-white transition hover:bg-primary/85 disabled:opacity-50">
                              Übernehmen
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                    <div className="mt-3 flex gap-2">
                      <button type="button" disabled={busy} onClick={() => void decide(run.id, p.id, "offen-geblieben")} className="rounded-full bg-fill px-4 py-1.5 text-[13px] font-semibold text-ink">
                        Offen lassen
                      </button>
                      <button type="button" disabled={busy} onClick={() => void decide(run.id, p.id, "abgelehnt")} className="rounded-full px-4 py-1.5 text-[13px] font-semibold text-danger">
                        Ablehnen
                      </button>
                    </div>
                  </>
                )}
                {p.status === "bestaetigt" && p.chosenEmail && (
                  <p className="mt-1.5 text-[13.5px] font-medium text-soft">
                    Eingeteilt: {members.find((m) => m.email.toLowerCase() === p.chosenEmail?.toLowerCase())?.name || p.chosenEmail} — Einsatz steht im Plan.
                  </p>
                )}
              </div>
            ))}
          </div>
        ))
      )}

      {/* Bedarf */}
      <h3 className="mt-10 text-section font-bold tracking-tight">Bedarf je Objekt</h3>
      {demands.length === 0 ? (
        <div className="mt-3">
          <EmptyState title="Noch kein Bedarf." sub="Lege unten fest, welches Objekt wann wie viele Kräfte braucht — oder leite ihn aus den Putzplänen ab." compact />
        </div>
      ) : (
        <ul className="mt-3 flex flex-col gap-2">
          {demands.map((d) => (
            <li key={d.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-card bg-white px-4 py-3 ring-1 ring-line">
              <span className="text-[15px] font-bold tracking-tight">{d.siteName}</span>
              <span className="text-[13.5px] font-medium text-soft">
                {d.weekdays.map((w) => DAY_NAMES[w]).join(" · ")} · {d.startTime}–{d.endTime} Uhr · {d.headcount} {d.headcount === 1 ? "Person" : "Personen"}
              </span>
              {!d.active && <span className="rounded-full bg-fill px-2 py-0.5 text-[12px] font-bold text-soft">Pausiert</span>}
              <button
                type="button"
                className="ml-auto text-[13px] font-semibold text-danger"
                onClick={async () => {
                  await fetch(`/api/admin/demands?id=${encodeURIComponent(d.id)}`, { method: "DELETE" }).catch(() => null);
                  void load();
                }}
              >
                Löschen
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-3 flex flex-wrap items-end gap-2 rounded-card bg-white p-4 ring-1 ring-line">
        <input value={form.siteName} onChange={(e) => setForm((f) => ({ ...f, siteName: e.target.value }))} placeholder="Objekt-Name" className={`${inputCls} min-w-[160px] flex-1`} />
        <input type="time" value={form.startTime} onChange={(e) => setForm((f) => ({ ...f, startTime: e.target.value }))} className={inputCls} aria-label="Von" />
        <input type="time" value={form.endTime} onChange={(e) => setForm((f) => ({ ...f, endTime: e.target.value }))} className={inputCls} aria-label="Bis" />
        <label className="flex items-center gap-1.5 text-[13px] font-semibold text-soft">
          Personen
          <input type="number" min={1} max={20} value={form.headcount} onChange={(e) => setForm((f) => ({ ...f, headcount: Number(e.target.value) || 1 }))} className={`${inputCls} w-20`} />
        </label>
        <div className="flex flex-wrap gap-1.5">
          {DAY_LONG.map((label, i) => (
            <button
              key={label}
              type="button"
              aria-label={label}
              aria-pressed={form.weekdays.includes(i)}
              onClick={() => setForm((f) => ({ ...f, weekdays: f.weekdays.includes(i) ? f.weekdays.filter((x) => x !== i) : [...f.weekdays, i] }))}
              className={`rounded-full px-3 py-1.5 text-[13px] font-semibold ${form.weekdays.includes(i) ? "bg-ink text-white" : "bg-fill text-soft"}`}
            >
              {DAY_NAMES[i]}
            </button>
          ))}
        </div>
        <button type="button" onClick={() => void addDemand()} disabled={busy || !form.siteName.trim()} className="rounded-full bg-ink px-5 py-2.5 text-[14px] font-semibold text-white transition hover:bg-ink/75 disabled:opacity-50">
          Bedarf hinzufügen
        </button>
      </div>

      {/* Team-Verfügbarkeit 14 Tage */}
      <h3 className="mt-10 text-section font-bold tracking-tight">Team-Verfügbarkeit · 14 Tage</h3>
      <div className="mt-3 flex flex-col gap-2">
        {members.map((m) => {
          const strip = strips[m.email];
          return (
            <div key={m.email} className="rounded-card bg-white p-4 ring-1 ring-line">
              <div className="flex items-center gap-2.5">
                <Avatar name={m.name} avatarUrl={m.avatarUrl} size={30} />
                <span className="text-[15px] font-bold tracking-tight">{m.name}</span>
              </div>
              <div className="mt-3 grid grid-cols-7 gap-1.5">
                {(strip?.days || []).map((d) => (
                  <div
                    key={d.date}
                    title={`${fmtDate(d.date)}: ${d.status === "abwesend" ? `Abwesend (${d.absenceKind || ""})` : d.status === "verfuegbar" ? d.windows?.map((w) => `${w.from}–${w.to}`).join(", ") : d.status === "off" ? "Nicht verfügbar" : "Nicht hinterlegt"}`}
                    className={`rounded-lg px-1 py-1.5 text-center text-[11px] font-bold leading-tight ${
                      d.status === "verfuegbar" ? "bg-live/15 text-live" : d.status === "abwesend" ? "bg-danger/10 text-danger" : d.status === "off" ? "bg-fill text-faint" : "bg-paper text-soft ring-1 ring-line"
                    }`}
                  >
                    {new Date(`${d.date}T12:00:00`).toLocaleDateString("de-DE", { weekday: "narrow" })}
                    <br />
                    {new Date(`${d.date}T12:00:00`).getDate()}
                  </div>
                ))}
                {!strip && <p className="col-span-full text-[13px] font-medium text-soft">Lädt …</p>}
              </div>
            </div>
          );
        })}
      </div>
      <p className="mt-2.5 text-[12.5px] font-medium text-soft">
        Grün = verfügbar · Rot = abwesend · Grau = nicht verfügbar · Hell = noch nichts hinterlegt.
      </p>

      {/* Planungs-Einstellungen */}
      {planning && (
        <>
          <h3 className="mt-10 text-section font-bold tracking-tight">Planungs-Regeln</h3>
          <div className="mt-3 flex flex-wrap items-end gap-3 rounded-card bg-white p-4 ring-1 ring-line">
            <label className="flex flex-col gap-1 text-[13px] font-semibold text-soft">
              Ruhezeit (Stunden)
              <input type="number" min={0} max={24} value={planning.restHours} onChange={(e) => setPlanning({ ...planning, restHours: Number(e.target.value) || 0 })} className={`${inputCls} w-28`} />
            </label>
            <label className="flex flex-col gap-1 text-[13px] font-semibold text-soft">
              Wochen-Cap (Stunden)
              <input type="number" min={0} max={80} value={planning.weeklyCapHours} onChange={(e) => setPlanning({ ...planning, weeklyCapHours: Number(e.target.value) || 0 })} className={`${inputCls} w-28`} />
            </label>
            <label className="flex flex-col gap-1 text-[13px] font-semibold text-soft">
              Fehlzeiten-Modus
              <select value={planning.absenceMode} onChange={(e) => setPlanning({ ...planning, absenceMode: e.target.value as PlanningSettings["absenceMode"] })} className={inputCls}>
                <option value="reduzieren">Reduzieren (Krank füllt nur auf)</option>
                <option value="kompensieren">Kompensieren (Fehlzeit = volle Gutschrift)</option>
              </select>
            </label>
            <label className="flex flex-col gap-1 text-[13px] font-semibold text-soft">
              Rundung (Minuten)
              <select value={planning.roundingDurationMinutes} onChange={(e) => setPlanning({ ...planning, roundingDurationMinutes: Number(e.target.value) })} className={inputCls}>
                {[0, 1, 5, 10, 15].map((n) => (
                  <option key={n} value={n}>{n === 0 ? "Keine" : n}</option>
                ))}
              </select>
            </label>
            <button type="button" onClick={() => void savePlanning()} disabled={busy} className="rounded-full bg-ink px-5 py-2.5 text-[14px] font-semibold text-white transition hover:bg-ink/75 disabled:opacity-50">
              Regeln speichern
            </button>
          </div>
        </>
      )}
    </section>
  );
}
