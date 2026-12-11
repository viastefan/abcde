"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  DayGrid,
  EventCalendar,
  Interaction,
  List,
  ResourceTimeGrid,
  ResourceTimeline,
  TimeGrid,
} from "@event-calendar/react";
import "@event-calendar/react/index.css";
import { ABSENCE_LABELS, type Absence } from "@/lib/types";
import { siteColor } from "./LightMap";
import { EmptyState } from "./UiStates";

type CalEntry = {
  id: string;
  date: string;
  startTime: string;
  endTime?: string;
  title: string;
  label?: string;
  seriesId?: string;
};
type Member = { name: string; email: string; entries: CalEntry[] };
type Inspection = { id: string; site: string; byName: string; at: string };

const PLUGINS = [DayGrid, TimeGrid, List, ResourceTimeline, ResourceTimeGrid, Interaction];

function fmtDay(d: string) {
  return new Date(`${d}T12:00:00`).toLocaleDateString("de-DE", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
}
function addDaysStr(dateStr: string, n: number) {
  const d = new Date(`${dateStr}T12:00:00`);
  d.setDate(d.getDate() + n);
  return d.toISOString().slice(0, 10);
}
function todayStr() {
  return new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Berlin" });
}

/**
 * Kalender NEU (Stefan, 14:23 Uhr + Integrationsplan Phase 4):
 * EventCalendar (MIT) mit echten Tages-Zellen, Objekt-Farben +
 * Legende in Worten, Heute markiert, Tages-Detail beim Antippen.
 * Team-Modus: Ressourcen = Personen (Zeitachse zeigt, wer wann wo
 * arbeitet), Abwesenheiten als Tages-Bänder, Kontrollen als Marker.
 * Ziehen/Verlängern speichert serverseitig mit Konflikt-Check.
 */
export default function TeamCalendar({ mode }: { mode: "team" | "personal" }) {
  const [members, setMembers] = useState<Member[]>([]);
  const [absences, setAbsences] = useState<Absence[]>([]);
  const [inspections, setInspections] = useState<Inspection[]>([]);
  const [range, setRange] = useState<{ from: string; to: string } | null>(null);
  const [selectedDay, setSelectedDay] = useState<string>(todayStr());
  const [note, setNote] = useState("");
  const [loaded, setLoaded] = useState(false);
  const entryOwner = useRef(new Map<string, string>());

  const load = useCallback(async () => {
    if (mode === "team") {
      const from = range?.from || addDaysStr(todayStr(), -35);
      const to = range?.to || addDaysStr(todayStr(), 35);
      const res = await fetch(`/api/admin/calendar?from=${from}&to=${to}`, { cache: "no-store" }).catch(() => null);
      if (res?.ok) {
        const data = await res.json();
        setMembers(data.members || []);
      }
      const abs = await fetch("/api/absences", { cache: "no-store" }).catch(() => null);
      if (abs?.ok) {
        const d = await abs.json();
        setAbsences((d.absences || []).filter((a: Absence) => a.status !== "abgelehnt"));
      }
      const insp = await fetch("/api/inspections", { cache: "no-store" }).catch(() => null);
      if (insp?.ok) {
        const d = await insp.json();
        setInspections(d.inspections || []);
      }
    } else {
      const res = await fetch("/api/schedule", { cache: "no-store" }).catch(() => null);
      if (res?.ok) {
        const data = await res.json();
        setMembers([{ name: "Du", email: "me", entries: data.entries || [] }]);
      }
      const abs = await fetch("/api/absences", { cache: "no-store" }).catch(() => null);
      if (abs?.ok) {
        const d = await abs.json();
        setAbsences((d.absences || []).filter((a: Absence) => a.status !== "abgelehnt"));
      }
    }
    setLoaded(true);
  }, [mode, range]);

  useEffect(() => {
    void load();
  }, [load]);

  const { events, resources, sites } = useMemo(() => {
    const evts: Record<string, unknown>[] = [];
    const ownerMap = new Map<string, string>();
    const siteSet = new Set<string>();
    for (const m of members) {
      for (const e of m.entries) {
        const site = e.label || e.title;
        siteSet.add(site);
        ownerMap.set(e.id, m.email);
        evts.push({
          id: e.id,
          resourceId: m.email,
          start: `${e.date}T${e.startTime}`,
          end: e.endTime ? `${e.date}T${e.endTime}` : `${e.date}T${e.startTime}`,
          title: mode === "team" ? `${site} · ${m.name.split(" ")[0]}` : site,
          backgroundColor: siteColor(site),
          borderColor: siteColor(site),
          extendedProps: { kind: "entry", email: m.email, site },
        });
      }
    }
    entryOwner.current = ownerMap;
    for (const a of absences) {
      if (mode === "personal" || true) {
        evts.push({
          id: `abs-${a.id}`,
          start: a.from,
          end: addDaysStr(a.to, 1),
          allDay: true,
          display: "background",
          backgroundColor: a.kind === "krank" ? "#e5484d" : "#7763b4",
          extendedProps: { kind: "absence" },
        });
      }
    }
    for (const i of inspections) {
      const day = i.at.slice(0, 10);
      evts.push({
        id: `insp-${i.id}`,
        start: day,
        allDay: true,
        title: `Kontrolle: ${i.site}`,
        backgroundColor: "#171410",
        borderColor: "#171410",
        textColor: "#ffffff",
        extendedProps: { kind: "inspection" },
      });
    }
    const res = members.map((m) => ({ id: m.email, title: m.name }));
    return { events: evts, resources: res, sites: [...siteSet].sort() };
  }, [members, absences, inspections, mode]);

  const dayEntries = useMemo(() => {
    const list: { member: Member; entry: CalEntry }[] = [];
    for (const m of members) for (const e of m.entries) if (e.date === selectedDay) list.push({ member: m, entry: e });
    return list.sort((a, b) => a.entry.startTime.localeCompare(b.entry.startTime));
  }, [members, selectedDay]);
  const dayAbsences = absences.filter((a) => selectedDay >= a.from && selectedDay <= a.to);
  const dayInspections = inspections.filter((i) => i.at.slice(0, 10) === selectedDay);

  async function handleDropResize(raw: unknown) {
    const info = raw as { event: { id: string; start: Date; end: Date }; revert: () => void };
    const ev = info.event;
    const fmt = (d: Date) =>
      `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
    const date = ev.start.toLocaleDateString("sv-SE");
    const payload = { date, startTime: fmt(ev.start), endTime: fmt(ev.end) };
    let res: Response | null = null;
    if (mode === "team") {
      const email = entryOwner.current.get(ev.id);
      if (!email) return info.revert();
      res = await fetch("/api/admin/calendar", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, id: ev.id, ...payload }),
      }).catch(() => null);
    } else {
      res = await fetch("/api/schedule", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "move", id: ev.id, ...payload }),
      }).catch(() => null);
    }
    if (!res?.ok) {
      info.revert();
      const data = res ? await res.json().catch(() => ({})) : {};
      setNote(data.error || "Verschieben ging nicht — der Termin bleibt, wie er war.");
    } else {
      setNote("Termin verschoben.");
      void load();
    }
  }

  if (!loaded) return <p className="text-sm font-medium text-soft">Kalender lädt …</p>;

  return (
    <section className="schifta-calendar">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-headline font-bold tracking-tight">{mode === "team" ? "Team-Kalender" : "Mein Kalender"}</h2>
        <p className="text-[13.5px] font-medium text-soft">
          {mode === "team" ? "Wer arbeitet wann wo — Termine lassen sich ziehen." : "Deine Einsätze auf einen Blick."}
        </p>
      </div>

      {/* Legende in Worten statt Rätsel-Symbolen */}
      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-card bg-white px-4 py-3 ring-1 ring-line">
        <span className="text-[13px] font-bold">Legende:</span>
        {sites.slice(0, 6).map((s) => (
          <span key={s} className="flex items-center gap-1.5 text-[13px] font-semibold text-soft">
            <span className="h-3 w-3 rounded-[4px]" style={{ background: siteColor(s) }} aria-hidden />
            {s}
          </span>
        ))}
        <span className="flex items-center gap-1.5 text-[13px] font-semibold text-soft">
          <span className="h-3 w-3 rounded-[4px] bg-[#e5484d]" aria-hidden /> Abwesenheit: Krank
        </span>
        <span className="flex items-center gap-1.5 text-[13px] font-semibold text-soft">
          <span className="h-3 w-3 rounded-[4px] bg-[#7763b4]" aria-hidden /> Abwesenheit: Urlaub/Sonstiges
        </span>
        <span className="flex items-center gap-1.5 text-[13px] font-semibold text-soft">
          <span className="h-3 w-3 rounded-[4px] bg-[#171410]" aria-hidden /> Kontrolle
        </span>
      </div>

      <div className="mt-4 rounded-card bg-white p-3 ring-1 ring-line sm:p-4">
        <EventCalendar
          plugins={PLUGINS}
          options={{
            view: mode === "team" ? "dayGridMonth" : "dayGridMonth",
            buttonText: {
              today: "Heute",
              dayGridMonth: "Monat",
              timeGridWeek: "Woche",
              resourceTimelineWeek: "Team-Zeitachse",
              listWeek: "Liste",
            },
            headerToolbar:
              mode === "team"
                ? { start: "prev,next today", center: "title", end: "dayGridMonth,timeGridWeek,resourceTimelineWeek,listWeek" }
                : { start: "prev,next today", center: "title", end: "dayGridMonth,timeGridWeek,listWeek" },
            resources,
            events: events as never,
            firstDay: 1,
            locale: "de",
            editable: true,
            eventStartEditable: true,
            eventDurationEditable: true,
            nowIndicator: true,
            height: "auto",
            dateClick: (info: { dateStr: string }) => setSelectedDay(info.dateStr.slice(0, 10)),
            eventClick: (info: { event: { start: Date } }) =>
              setSelectedDay(info.event.start.toLocaleDateString("sv-SE")),
            datesSet: (info: { startStr: string; endStr: string }) =>
              setRange({ from: info.startStr.slice(0, 10), to: addDaysStr(info.endStr.slice(0, 10), -1) }),
            eventDrop: handleDropResize as never,
            eventResize: handleDropResize as never,
          }}
        />
      </div>
      {note && <p className="mt-2.5 text-[13.5px] font-semibold text-soft">{note}</p>}

      {/* Tages-Detail */}
      <div className="mt-5 rounded-card bg-white p-5 ring-1 ring-line">
        <h3 className="text-[16.5px] font-bold tracking-tight">{fmtDay(selectedDay)}</h3>
        {dayEntries.length === 0 && dayAbsences.length === 0 && dayInspections.length === 0 ? (
          <div className="mt-3">
            <EmptyState title="An dem Tag ist nichts geplant." sub="Neue Einsätze entstehen über Pläne, Bedarf oder die Auto-Einteilung." compact />
          </div>
        ) : (
          <ul className="mt-3 flex flex-col gap-2">
            {dayEntries.map(({ member, entry }) => (
              <li key={entry.id} className="flex items-center gap-3 rounded-2xl bg-paper px-4 py-3">
                <span className="h-9 w-1.5 shrink-0 rounded-full" style={{ background: siteColor(entry.label || entry.title) }} aria-hidden />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-bold tracking-tight">{entry.label || entry.title}</span>
                  <span className="mt-0.5 block text-[13px] font-medium text-soft">
                    {mode === "team" ? `${member.name} · ` : ""}
                    {entry.startTime}
                    {entry.endTime ? `–${entry.endTime}` : ""} Uhr
                    {entry.seriesId ? " · Serie" : ""}
                  </span>
                </span>
              </li>
            ))}
            {dayAbsences.map((a) => (
              <li key={a.id} className="flex items-center gap-3 rounded-2xl bg-paper px-4 py-3">
                <span className={`h-9 w-1.5 shrink-0 rounded-full ${a.kind === "krank" ? "bg-[#e5484d]" : "bg-[#7763b4]"}`} aria-hidden />
                <span className="text-[15px] font-bold tracking-tight">
                  Abwesenheit: {ABSENCE_LABELS[a.kind]}
                  {mode === "team" ? ` · ${a.userName}` : ""}{" "}
                  <span className="text-[13px] font-medium text-soft">({a.status})</span>
                </span>
              </li>
            ))}
            {dayInspections.map((i) => (
              <li key={i.id} className="flex items-center gap-3 rounded-2xl bg-paper px-4 py-3">
                <span className="h-9 w-1.5 shrink-0 rounded-full bg-[#171410]" aria-hidden />
                <span className="text-[15px] font-bold tracking-tight">
                  Kontrolle: {i.site} <span className="text-[13px] font-medium text-soft">von {i.byName}</span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
