"use client";

import PhoneInput from "@/components/PhoneInput";
import { useEffect, useState, type ReactNode } from "react";
import Avatar from "../Avatar";
import { savedSiteLook } from "@/lib/site-look";
import SiteLookFields, { currentSiteLook, saveSiteLook, type SiteLookValue } from "../SiteLookFields";
import { SkeletonRows } from "../UiStates";
import Sheet from "../Sheet";
import { AmendForm } from "../Protection";
import { SITES_CHANGED_EVENT } from "../ProjectCreateSheet";
import { WEEKDAY_SHORT, type CleaningPlan } from "@/lib/types";
import type { ObjectBilling, ObjectContract, ObjectCustomer, ObjectHints } from "@/lib/objectfile";
import { BackButton, Chevron, Icon3d, Tag, fmtDate, fmtDay, type ObjectDetail } from "./shared";
import { DateInput, TimeInput } from "../TimeField";

export type EditPanel = "root" | "look" | "name" | "team" | "areas" | "task" | "rates" | "contract" | "hints" | "absence";

const TITLES: Record<EditPanel, string> = {
  root: "Objekt bearbeiten",
  look: "Bild, Zeichen, Anhänge",
  name: "Name & Adresse",
  team: "Wer arbeitet wann",
  areas: "Bereiche",
  task: "Neue Aufgabe",
  rates: "Lohn & Satz",
  contract: "Vertrag & Kunde",
  hints: "Material & Hinweise",
  absence: "Ausfälle & Vertretung",
};

async function call(url: string, method: string, body: unknown): Promise<{ ok: boolean; data: Record<string, unknown> }> {
  const res = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
  const data = res ? ((await res.json().catch(() => ({}))) as Record<string, unknown>) : {};
  return { ok: Boolean(res?.ok), data };
}

const changed = () => {
  window.dispatchEvent(new Event("schifta:objects-changed"));
};

/**
 * Bearbeiten-Sheet der Objekt-Akte (nur Admin): ein Drag-Sheet, in dem
 * alles zum Objekt direkt zu ändern ist. Erste Ebene = Liste der
 * Themen, jede Unterebene schiebt sich im selben Sheet herein (runder
 * Pfeil oben links zurück). Gespeichert wird über die bestehenden
 * Routen: company (Name/Adresse), admin/plans (Einteilung, Bereiche),
 * tasks (Aufgabe), admin/cover (Vertretung), objects (Vertrag, Satz,
 * Hinweise) — alle Rechte prüft der Server.
 */
export default function ObjectEditSheet({
  panel,
  onPanel,
  data,
  onSaved,
}: {
  panel: EditPanel | null;
  onPanel: (p: EditPanel | null) => void;
  data: ObjectDetail;
  onSaved: () => void;
}) {
  const [shown, setShown] = useState<EditPanel>("root");
  useEffect(() => {
    if (panel) setShown(panel);
  }, [panel]);
  const done = () => {
    changed();
    onSaved();
  };
  const back = () => onPanel("root");

  return (
    <Sheet open={panel !== null} onClose={() => onPanel(null)} label={TITLES[shown]} size="lg">
      <div className="obj-sheet px-1 pb-3">
        {shown !== "root" && (
          <div className="mb-4 flex items-center gap-3">
            <BackButton onClick={back} />
            <h2 className="min-w-0 flex-1 truncate text-[22px] font-extrabold tracking-tight">{TITLES[shown]}</h2>
          </div>
        )}
        <div key={shown} className="obj-panel-in">
          {shown === "root" && <Root data={data} go={onPanel} />}
          {shown === "look" && <LookPanel data={data} onDone={() => { done(); window.dispatchEvent(new Event(SITES_CHANGED_EVENT)); back(); }} />}
          {shown === "name" && <NamePanel data={data} onDone={() => { done(); window.dispatchEvent(new Event(SITES_CHANGED_EVENT)); back(); }} />}
          {shown === "team" && <TeamPanel data={data} onDone={done} />}
          {shown === "areas" && <AreasPanel data={data} onDone={done} />}
          {shown === "task" && <TaskPanel data={data} onDone={() => { done(); back(); }} />}
          {shown === "rates" && <RatesPanel data={data} onDone={done} />}
          {shown === "contract" && <ContractPanel data={data} onDone={() => { done(); back(); }} />}
          {shown === "hints" && <HintsPanel data={data} onDone={() => { done(); back(); }} />}
          {shown === "absence" && <AbsencePanel data={data} onDone={done} />}
        </div>
      </div>
    </Sheet>
  );
}

/* ── Erste Ebene ──────────────────────────────────────────────────── */

function Root({ data, go }: { data: ObjectDetail; go: (p: EditPanel) => void }) {
  const c = data.file?.contract;
  const rows: { key: EditPanel; icon: string; label: string; value: string; warn?: boolean }[] = [
    ...(data.absences.length
      ? [{
          key: "absence" as EditPanel,
          icon: "glocke",
          label: data.absences.length === 1 ? `${data.absences[0].userName.split(" ")[0]} fällt aus` : `${data.absences.length} Ausfälle`,
          value: "Vertretung wählen",
          warn: true,
        }]
      : []),
    { key: "look", icon: "wunsch", label: "Bild, Zeichen, Anhänge", value: "" },
    { key: "name", icon: "home", label: "Name & Adresse", value: data.site.address || "Adresse ergänzen" },
    {
      key: "team",
      icon: "kalender",
      label: "Wer arbeitet wann",
      value: data.plans.length ? `${data.plans.filter((p) => p.active).length} aktiv` : "noch kein Plan",
    },
    { key: "areas", icon: "kontrolle", label: "Bereiche", value: `${data.areas.length}` },
    { key: "task", icon: "aufgaben", label: "Neue Aufgabe", value: "" },
    {
      key: "rates",
      icon: "rechnung",
      label: "Lohn & Satz",
      value: c?.amount !== undefined ? `${c.amount.toLocaleString("de-DE")} €` : "",
    },
    { key: "contract", icon: "vertrag", label: "Vertrag & Kunde", value: c ? (c.term === "befristet" ? `bis ${fmtDate(c.endDate)}` : "unbefristet") : "ergänzen" },
    { key: "hints", icon: "geraet", label: "Material & Hinweise", value: data.file?.hints ? "hinterlegt" : "" },
  ];
  return (
    <div>
      <h2 className="mb-4 text-[24px] font-extrabold tracking-tight">{data.site.name}</h2>
      <ul className="flex flex-col gap-2">
        {rows.map((r) => (
          <li key={r.key}>
            <button
              type="button"
              onClick={() => go(r.key)}
              className={`press flex w-full items-center gap-3.5 rounded-[20px] px-4 py-3.5 text-left ${r.warn ? "obj-warn" : "obj-calm"}`}
            >
              <Icon3d name={r.icon} size={30} />
              <span className="max-w-[70%] shrink-0 truncate text-[16.5px] font-extrabold">{r.label}</span>
              <span className="min-w-0 flex-1 truncate text-right text-[15px] font-bold text-soft">{r.value}</span>
              <Chevron />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ── Bausteine ────────────────────────────────────────────────────── */

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-[15px] font-bold">{label}</span>
      {children}
    </label>
  );
}

function Input(props: React.InputHTMLAttributes<HTMLInputElement>) {
  const cls = `obj-input h-11 w-full rounded-[14px] px-3.5 text-[16px] font-semibold ${props.className || ""}`;
  // Uhrzeit/Datum immer deutsch, 24 h (13.12.2026).
  if (props.type === "time") { const { type: _t, ...rest } = props; void _t; return <TimeInput {...rest} className={cls} />; }
  if (props.type === "date") { const { type: _t, ...rest } = props; void _t; return <DateInput {...rest} className={cls} />; }
  return <input {...props} className={cls} />;
}

function Save({ busy, onClick, label = "Speichern", note }: { busy: boolean; onClick: () => void; label?: string; note?: string }) {
  return (
    <div className="mt-6 flex flex-wrap items-center gap-3">
      <button type="button" onClick={onClick} disabled={busy} className="press h-11 rounded-full bg-primary px-6 text-[15px] font-bold disabled:opacity-60">
        {busy ? "Speichert …" : label}
      </button>
      {note && <span className="text-[15px] font-bold">{note}</span>}
    </div>
  );
}

function Seg<T extends string>({ value, options, onChange }: { value: T | undefined; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div className="obj-seg flex flex-wrap gap-1 rounded-[16px] p-1">
      {options.map(([k, l]) => (
        <button
          key={k}
          type="button"
          onClick={() => onChange(k)}
          aria-pressed={value === k}
          className={`h-10 flex-1 whitespace-nowrap rounded-[12px] px-3 text-[14.5px] font-bold ${value === k ? "obj-seg-on" : "text-soft"}`}
        >
          {l}
        </button>
      ))}
    </div>
  );
}

function Days({ value, onChange }: { value: number[]; onChange: (v: number[]) => void }) {
  return (
    <div className="flex gap-1.5">
      {WEEKDAY_SHORT.map((d, i) => {
        const on = value.includes(i);
        return (
          <button
            key={d}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(on ? value.filter((x) => x !== i) : [...value, i].sort())}
            className={`press grid h-10 flex-1 place-items-center rounded-full text-[14.5px] font-extrabold ${on ? "obj-day-on" : "obj-calm"}`}
          >
            {d}
          </button>
        );
      })}
    </div>
  );
}

function PersonPick({ data, value, onChange }: { data: ObjectDetail; value: string; onChange: (email: string) => void }) {
  return (
    <div className="flex gap-2 overflow-x-auto pb-1" data-hscroll>
      {data.people.map((p) => {
        const on = p.email === value.toLowerCase();
        const absent = data.absences.some((a) => a.userEmail.toLowerCase() === p.email);
        return (
          <button
            key={p.email}
            type="button"
            onClick={() => onChange(p.email)}
            aria-pressed={on}
            className={`press flex shrink-0 items-center gap-2 rounded-full py-1.5 pl-1.5 pr-3.5 ${on ? "obj-day-on" : "obj-calm"}`}
          >
            <Avatar name={p.name} email={p.email} avatarUrl={p.avatarUrl} size={30} />
            <span className="text-[15px] font-bold">{p.name.split(" ")[0]}</span>
            {absent && <span className="obj-dot is-warn" aria-label="fällt aus" />}
          </button>
        );
      })}
    </div>
  );
}

/* ── Bild, Zeichen und Anhänge (gleich wie am iPhone) ─────────────── */

function LookPanel({ data, onDone }: { data: ObjectDetail; onDone: () => void }) {
  const name = data.site.name;
  const [v, setV] = useState<SiteLookValue | null>(null);
  const [image, setImage] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  useEffect(() => {
    void savedSiteLook(name).then((raw) => { setImage(raw?.imageUrl); setV(currentSiteLook(name, raw)); });
  }, [name]);
  if (!v) return <SkeletonRows rows={2} />;
  async function save() {
    if (!v || busy) return;
    setBusy(true);
    setNote("");
    try {
      await saveSiteLook(name, v, undefined, (id) => setV((x) => x && { ...x, files: x.files.filter((f) => f.id !== id) }));
      onDone();
    } catch (e) {
      setNote(e instanceof Error ? e.message : "Speichern hat nicht geklappt.");
    }
    setBusy(false);
  }
  return (
    <div>
      <SiteLookFields name={name} value={v} savedImage={image} onChange={setV} />
      <Save busy={busy} onClick={() => void save()} note={note} />
    </div>
  );
}

/* ── Name & Adresse ───────────────────────────────────────────────── */

function NamePanel({ data, onDone }: { data: ObjectDetail; onDone: () => void }) {
  const s = data.site;
  const [name, setName] = useState(s.name);
  const [street, setStreet] = useState(s.street || "");
  const [zip, setZip] = useState(s.zip || "");
  const [city, setCity] = useState(s.city || data.city || "");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  async function save() {
    setBusy(true);
    const r = await call("/api/company", "POST", {
      action: "site.update",
      siteId: s.id,
      name,
      street,
      zip,
      city,
      lat: s.lat,
      lng: s.lng,
      radiusM: s.radiusM,
    });
    setBusy(false);
    if (r.ok) onDone();
    else setNote(String(r.data.error || "Speichern hat nicht geklappt."));
  }
  return (
    <div className="flex flex-col gap-4">
      <Field label="Name">
        <Input value={name} onChange={(e) => setName(e.target.value)} />
      </Field>
      <Field label="Straße und Hausnummer">
        <Input value={street} onChange={(e) => setStreet(e.target.value)} autoComplete="street-address" />
      </Field>
      <div className="grid grid-cols-[120px_1fr] gap-3">
        <Field label="PLZ">
          <Input value={zip} onChange={(e) => setZip(e.target.value)} inputMode="numeric" />
        </Field>
        <Field label="Ort">
          <Input value={city} onChange={(e) => setCity(e.target.value)} />
        </Field>
      </div>
      <Save busy={busy} onClick={() => void save()} note={note} />
    </div>
  );
}

/* ── Einteilung (Schnellzugriff wie ein Kalender) ─────────────────── */

type PlanDraft = { assigneeEmail: string; weekdays: number[]; startTime: string; endTime: string; active: boolean };

function TeamPanel({ data, onDone }: { data: ObjectDetail; onDone: () => void }) {
  const [openId, setOpenId] = useState<string | null>(data.plans[0]?.id || "new");
  return (
    <div className="flex flex-col gap-3">
      {data.plans.map((p) => (
        <PlanEditor key={p.id} data={data} plan={p} open={openId === p.id} onToggle={() => setOpenId(openId === p.id ? null : p.id)} onDone={onDone} />
      ))}
      <PlanEditor data={data} open={openId === "new"} onToggle={() => setOpenId(openId === "new" ? null : "new")} onDone={onDone} />
    </div>
  );
}

function PlanEditor({
  data,
  plan,
  open,
  onToggle,
  onDone,
}: {
  data: ObjectDetail;
  plan?: CleaningPlan;
  open: boolean;
  onToggle: () => void;
  onDone: () => void;
}) {
  const [d, setD] = useState<PlanDraft>(() => ({
    assigneeEmail: (plan?.assigneeEmail || data.people[0]?.email || "").toLowerCase(),
    weekdays: plan?.weekdays || [0, 2, 4],
    startTime: plan?.startTime || "07:00",
    endTime: plan?.endTime || "",
    active: plan?.active ?? true,
  }));
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const person = data.people.find((p) => p.email === d.assigneeEmail);
  async function save() {
    if (!d.weekdays.length) {
      setNote("Mindestens einen Tag wählen.");
      return;
    }
    setBusy(true);
    setNote("");
    const r = plan
      ? await call("/api/admin/plans", "PATCH", {
          action: "update",
          id: plan.id,
          assigneeEmail: d.assigneeEmail,
          weekdays: d.weekdays,
          startTime: d.startTime,
          endTime: d.endTime || null,
        })
      : await call("/api/admin/plans", "POST", {
          siteId: data.site.id,
          assigneeEmail: d.assigneeEmail,
          weekdays: d.weekdays,
          startTime: d.startTime,
          endTime: d.endTime || undefined,
          areas: (data.areas.length ? data.areas : ["Grundreinigung"]).map((label) => ({ label })),
        });
    if (r.ok && plan && d.active !== plan.active) {
      await call("/api/admin/plans", "PATCH", { action: "toggle", id: plan.id, active: d.active });
    }
    setBusy(false);
    if (r.ok) {
      setNote("Gespeichert.");
      onDone();
    } else setNote(String(r.data.error || "Speichern hat nicht geklappt."));
  }
  return (
    <div className={`rounded-[22px] ${open ? "obj-calm p-4" : ""}`}>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className={`press flex w-full items-center gap-3 text-left ${open ? "" : "obj-calm rounded-[20px] px-4 py-3"}`}
      >
        {plan ? (
          <Avatar name={person?.name || plan.assigneeName} email={plan.assigneeEmail} avatarUrl={person?.avatarUrl} size={38} />
        ) : (
          <span className="obj-round grid h-[38px] w-[38px] place-items-center rounded-full text-[22px] font-bold" aria-hidden>+</span>
        )}
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[16px] font-extrabold">{plan ? person?.name || plan.assigneeName : "Neue Einteilung"}</span>
          {plan && (
            <span className="block truncate text-[15px] font-bold text-soft">
              {plan.weekdays.map((x) => WEEKDAY_SHORT[x]).join(", ")}, {plan.startTime}
              {plan.endTime ? `–${plan.endTime}` : ""}
            </span>
          )}
        </span>
        {plan && !plan.active && <Tag>pausiert</Tag>}
        <span className={`transition-transform ${open ? "rotate-90" : ""}`}>
          <Chevron />
        </span>
      </button>
      {open && (
        <div className="mt-4 flex flex-col gap-4">
          <PersonPick data={data} value={d.assigneeEmail} onChange={(e) => setD({ ...d, assigneeEmail: e })} />
          <Days value={d.weekdays} onChange={(w) => setD({ ...d, weekdays: w })} />
          <div className="grid grid-cols-2 gap-3">
            <Field label="Beginn">
              <Input type="time" value={d.startTime} onChange={(e) => setD({ ...d, startTime: e.target.value })} />
            </Field>
            <Field label="Ende">
              <Input type="time" value={d.endTime} onChange={(e) => setD({ ...d, endTime: e.target.value })} />
            </Field>
          </div>
          {plan && (
            <Seg value={d.active ? "an" : "aus"} options={[["an", "Läuft"], ["aus", "Pausiert"]]} onChange={(v) => setD({ ...d, active: v === "an" })} />
          )}
          <Save busy={busy} onClick={() => void save()} note={note} label={plan ? "Speichern" : "Einteilen"} />
        </div>
      )}
    </div>
  );
}

/* ── Bereiche ─────────────────────────────────────────────────────── */

function AreasPanel({ data, onDone }: { data: ObjectDetail; onDone: () => void }) {
  if (!data.plans.length) {
    return <p className="obj-calm rounded-[18px] px-4 py-3.5 text-[15.5px] font-bold">Bereiche hängen am Plan — lege zuerst fest, wer hier wann arbeitet.</p>;
  }
  return (
    <div className="flex flex-col gap-5">
      {data.plans.map((p) => (
        <AreaEditor key={p.id} plan={p} showTitle={data.plans.length > 1} onDone={onDone} />
      ))}
    </div>
  );
}

function AreaEditor({ plan, showTitle, onDone }: { plan: CleaningPlan; showTitle: boolean; onDone: () => void }) {
  const [areas, setAreas] = useState(plan.areas.map((a) => a.label));
  const [add, setAdd] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const dirty = areas.join("|") !== plan.areas.map((a) => a.label).join("|");
  async function save() {
    if (!areas.length) {
      setNote("Mindestens ein Bereich.");
      return;
    }
    setBusy(true);
    const r = await call("/api/admin/plans", "PATCH", {
      action: "update",
      id: plan.id,
      areas: areas.map((label) => ({ label, icon: plan.areas.find((a) => a.label === label)?.icon })),
    });
    setBusy(false);
    setNote(r.ok ? "Gespeichert." : String(r.data.error || "Speichern hat nicht geklappt."));
    if (r.ok) onDone();
  }
  const move = (i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= areas.length) return;
    const next = [...areas];
    [next[i], next[j]] = [next[j], next[i]];
    setAreas(next);
  };
  return (
    <div>
      {showTitle && <p className="mb-2 text-[16px] font-extrabold">{plan.title}</p>}
      <ul className="flex flex-col gap-1.5">
        {areas.map((a, i) => (
          <li key={a} className="obj-calm flex items-center gap-2 rounded-[16px] py-2 pl-4 pr-2">
            <span className="min-w-0 flex-1 truncate text-[15.5px] font-bold">{a}</span>
            <IconBtn label="Nach oben" onClick={() => move(i, -1)} d="M6 15l6-6 6 6" />
            <IconBtn label="Nach unten" onClick={() => move(i, 1)} d="M6 9l6 6 6-6" />
            <IconBtn label="Entfernen" onClick={() => setAreas(areas.filter((x) => x !== a))} d="M6 6l12 12M18 6 6 18" />
          </li>
        ))}
      </ul>
      <form
        className="mt-2 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          const v = add.trim();
          if (v && !areas.includes(v)) setAreas([...areas, v]);
          setAdd("");
        }}
      >
        <Input value={add} onChange={(e) => setAdd(e.target.value)} placeholder="Bereich hinzufügen" />
        <button type="submit" className="obj-soft press h-11 shrink-0 rounded-full px-4 text-[15px] font-bold">Dazu</button>
      </form>
      {dirty && <Save busy={busy} onClick={() => void save()} note={note} />}
      {!dirty && note && <p className="mt-3 text-[15px] font-bold">{note}</p>}
    </div>
  );
}

function IconBtn({ label, onClick, d }: { label: string; onClick: () => void; d: string }) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick} className="press grid h-9 w-9 place-items-center rounded-full">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d={d} />
      </svg>
    </button>
  );
}

/* ── Neue Aufgabe ─────────────────────────────────────────────────── */

function TaskPanel({ data, onDone }: { data: ObjectDetail; onDone: () => void }) {
  const [title, setTitle] = useState("");
  const [forEmail, setForEmail] = useState(data.people.find((p) => p.assigned)?.email || data.people[0]?.email || "");
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [areas, setAreas] = useState<string[]>(data.areas.slice(0, 3));
  const [add, setAdd] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const all = [...new Set([...data.areas, ...areas])];
  async function save() {
    if (!title.trim() || !areas.length) {
      setNote("Titel und mindestens ein Bereich.");
      return;
    }
    setBusy(true);
    const r = await call("/api/tasks", "POST", {
      title,
      forEmail,
      date,
      siteName: data.site.name,
      areas: areas.map((label) => ({ label })),
    });
    setBusy(false);
    if (r.ok) onDone();
    else setNote(String(r.data.error || "Anlegen hat nicht geklappt."));
  }
  return (
    <div className="flex flex-col gap-4">
      <Field label="Was ist zu tun?">
        <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="z. B. Grundreinigung Küche" />
      </Field>
      <PersonPick data={data} value={forEmail} onChange={setForEmail} />
      <Field label="Tag">
        <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
      </Field>
      <div className="flex flex-wrap gap-2">
        {all.map((a) => {
          const on = areas.includes(a);
          return (
            <button
              key={a}
              type="button"
              aria-pressed={on}
              onClick={() => setAreas(on ? areas.filter((x) => x !== a) : [...areas, a])}
              className={`press h-10 rounded-full px-4 text-[15px] font-bold ${on ? "obj-day-on" : "obj-calm"}`}
            >
              {a}
            </button>
          );
        })}
      </div>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          const v = add.trim();
          if (v && !areas.includes(v)) setAreas([...areas, v]);
          setAdd("");
        }}
      >
        <Input value={add} onChange={(e) => setAdd(e.target.value)} placeholder="Weiterer Bereich" />
        <button type="submit" className="obj-soft press h-11 shrink-0 rounded-full px-4 text-[15px] font-bold">Dazu</button>
      </form>
      <Save busy={busy} onClick={() => void save()} note={note} label="Aufgabe anlegen" />
    </div>
  );
}

/* ── Lohn & Satz ──────────────────────────────────────────────────── */

function RatesPanel({ data, onDone }: { data: ObjectDetail; onDone: () => void }) {
  const people = [...data.people].sort((a, b) => Number(b.assigned) - Number(a.assigned));
  const c = data.file?.contract;
  const [billing, setBilling] = useState<ObjectBilling | undefined>(c?.billing);
  const [amount, setAmount] = useState(c?.amount !== undefined ? String(c.amount).replace(".", ",") : "");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  async function saveObjectRate() {
    setBusy(true);
    const r = await call("/api/objects", "POST", {
      action: "file.save",
      siteId: data.site.id,
      contract: { ...(c || {}), billing, amount: amount.trim() ? amount : undefined },
    });
    setBusy(false);
    setNote(r.ok ? "Gespeichert." : String(r.data.error || "Speichern hat nicht geklappt."));
    if (r.ok) onDone();
  }
  return (
    <div className="flex flex-col gap-6">
      <div>
        <p className="mb-3 text-[17px] font-extrabold">Satz für dieses Objekt</p>
        <Seg
          value={billing}
          options={[["pauschale", "Monat"], ["einsatz", "Einsatz"], ["stunde", "Stunde"]]}
          onChange={setBilling}
        />
        <div className="mt-3 flex items-center gap-2">
          <Input value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" placeholder="Betrag" className="max-w-[180px]" />
          <span className="text-[16px] font-bold">€</span>
        </div>
        <Save busy={busy} onClick={() => void saveObjectRate()} note={note} />
      </div>
      <div>
        <p className="mb-3 text-[17px] font-extrabold">Stundenlohn je Person</p>
        <ul className="flex flex-col gap-2">
          {people.map((p) =>
            p.owner ? <OwnRateRow key={p.email} person={p} onDone={onDone} /> : <RateRow key={p.email} person={p} onDone={onDone} />,
          )}
        </ul>
      </div>
    </div>
  );
}

/** Nur für die Inhaberin selbst: ihr eigener Rechenwert, kein Arbeitsvertrag. */
function OwnRateRow({ person, onDone }: { person: ObjectDetail["people"][number]; onDone: () => void }) {
  const [v, setV] = useState(person.hourlyRate !== null ? String(person.hourlyRate).replace(".", ",") : "");
  const [state, setState] = useState<"" | "busy" | "ok" | "err">("");
  const initial = person.hourlyRate !== null ? String(person.hourlyRate).replace(".", ",") : "";
  async function save() {
    setState("busy");
    const r = await call("/api/objects", "POST", { action: "rate.person", email: person.email, hourlyRate: v.trim() || null });
    setState(r.ok ? "ok" : "err");
    if (r.ok) onDone();
  }
  return (
    <li className="obj-calm flex items-center gap-3 rounded-[18px] px-3 py-2.5">
      <Avatar name={person.name} email={person.email} avatarUrl={person.avatarUrl} size={36} />
      <span className="min-w-0 flex-1 truncate text-[15.5px] font-extrabold">{person.name}</span>
      <Input
        value={v}
        onChange={(e) => {
          setV(e.target.value);
          setState("");
        }}
        onBlur={() => v !== initial && void save()}
        inputMode="decimal"
        placeholder="—"
        aria-label={`Stundenlohn ${person.name}`}
        className="!h-10 !w-[92px] text-right"
      />
      <span className="w-14 shrink-0 text-[15px] font-bold">{state === "ok" ? "✓ €/h" : state === "err" ? "Fehler" : "€/h"}</span>
    </li>
  );
}

/** Der Lohn steht im Vertrag: hier nur sehen und eine Vertragsänderung vorschlagen. */
function RateRow({ person, onDone }: { person: ObjectDetail["people"][number]; onDone: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <li className="obj-calm flex items-center gap-3 rounded-[18px] px-3 py-2.5">
      <Avatar name={person.name} email={person.email} avatarUrl={person.avatarUrl} size={36} />
      <span className="min-w-0 flex-1 truncate text-[15.5px] font-extrabold">{person.name}</span>
      <span className="shrink-0 text-[15px] font-bold tabular-nums">{person.hourlyRate !== null ? `${person.hourlyRate.toLocaleString("de-DE", { minimumFractionDigits: 2 })} €` : "Kein Vertrag"}</span>
      {person.hourlyRate !== null && (
        <button type="button" onClick={() => setOpen(true)} className="shrink-0 rounded-full bg-paper px-3.5 py-1.5 text-[14.5px] font-bold">Ändern</button>
      )}
      <Sheet open={open} onClose={() => setOpen(false)} label={`Vertrag ändern: ${person.name}`}>
        {open && person.hourlyRate !== null && <AmendForm email={person.email} name={person.name} rate={person.hourlyRate} onDone={() => { setOpen(false); onDone(); }} />}
      </Sheet>
    </li>
  );
}

/* ── Vertrag & Kunde ──────────────────────────────────────────────── */

function ContractPanel({ data, onDone }: { data: ObjectDetail; onDone: () => void }) {
  const [cu, setCu] = useState<ObjectCustomer>(data.file?.customer || {});
  const [c, setC] = useState<ObjectContract>(data.file?.contract || { term: "unbefristet", noticeUnit: "monate" });
  const [scope, setScope] = useState(c.scope || []);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  async function save() {
    setBusy(true);
    const r = await call("/api/objects", "POST", {
      action: "file.save",
      siteId: data.site.id,
      customer: cu,
      contract: { ...c, scope: scope.filter((l) => l.area.trim()) },
    });
    setBusy(false);
    if (r.ok) onDone();
    else setNote(String(r.data.error || "Speichern hat nicht geklappt."));
  }
  const set = (k: keyof ObjectContract, v: unknown) => setC({ ...c, [k]: v });
  return (
    <div className="flex flex-col gap-4">
      <p className="text-[17px] font-extrabold">Kunde</p>
      <Field label="Firma"><Input value={cu.company || ""} onChange={(e) => setCu({ ...cu, company: e.target.value })} /></Field>
      <Field label="Ansprechpartner"><Input value={cu.contactName || ""} onChange={(e) => setCu({ ...cu, contactName: e.target.value })} /></Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <div><span className="text-[15px] font-bold">Telefon</span><PhoneInput label="Telefon" value={cu.phone || ""} onChange={(v) => setCu({ ...cu, phone: v })} /></div>
        <Field label="E-Mail"><Input type="email" value={cu.email || ""} onChange={(e) => setCu({ ...cu, email: e.target.value })} /></Field>
      </div>
      <Field label="Rechnungs-Anschrift, falls abweichend">
        <Input value={cu.billingAddress || ""} onChange={(e) => setCu({ ...cu, billingAddress: e.target.value })} />
      </Field>

      <p className="mt-3 text-[17px] font-extrabold">Vertrag</p>
      <Field label="Beginn"><Input type="date" value={c.startDate || ""} onChange={(e) => set("startDate", e.target.value)} /></Field>
      <Seg value={c.term} options={[["unbefristet", "Unbefristet"], ["befristet", "Befristet"]]} onChange={(v) => set("term", v)} />
      {c.term === "befristet" && (
        <Field label="Läuft bis"><Input type="date" value={c.endDate || ""} onChange={(e) => set("endDate", e.target.value)} /></Field>
      )}
      <div className="grid grid-cols-[110px_1fr] items-end gap-3">
        <Field label="Kündigungsfrist">
          <Input
            inputMode="numeric"
            value={c.noticeAmount !== undefined ? String(c.noticeAmount) : ""}
            onChange={(e) => set("noticeAmount", e.target.value.trim() ? Number(e.target.value) : undefined)}
          />
        </Field>
        <Seg value={c.noticeUnit} options={[["tage", "Tage"], ["wochen", "Wochen"], ["monate", "Monate"]]} onChange={(v) => set("noticeUnit", v)} />
      </div>
      {c.term === "befristet" && (
        <>
          <Seg value={c.renewal || "keine"} options={[["keine", "Endet"], ["auto", "Verlängert sich"]]} onChange={(v) => set("renewal", v)} />
          {c.renewal === "auto" && (
            <Field label="Verlängerung um Monate">
              <Input inputMode="numeric" value={String(c.renewalMonths ?? 12)} onChange={(e) => set("renewalMonths", Number(e.target.value) || undefined)} />
            </Field>
          )}
        </>
      )}
      <p className="mt-3 text-[17px] font-extrabold">Abrechnung</p>
      <Seg value={c.billing} options={[["pauschale", "Pauschale/Monat"], ["einsatz", "pro Einsatz"], ["stunde", "pro Stunde"]]} onChange={(v) => set("billing", v)} />
      <div className="flex items-center gap-2">
        <Input
          inputMode="decimal"
          className="max-w-[180px]"
          placeholder="Betrag"
          value={c.amount !== undefined ? String(c.amount).replace(".", ",") : ""}
          onChange={(e) => set("amount", e.target.value.trim() ? e.target.value : undefined)}
        />
        <span className="text-[16px] font-bold">€</span>
      </div>

      <p className="mt-3 text-[17px] font-extrabold">Leistungsumfang</p>
      <ul className="flex flex-col gap-2">
        {scope.map((l, i) => (
          <li key={i} className="grid grid-cols-[1fr_1fr_auto] gap-2">
            <Input value={l.area} placeholder="Bereich" onChange={(e) => setScope(scope.map((x, j) => (j === i ? { ...x, area: e.target.value } : x)))} />
            <Input value={l.interval} placeholder="z. B. 2× pro Woche" onChange={(e) => setScope(scope.map((x, j) => (j === i ? { ...x, interval: e.target.value } : x)))} />
            <IconBtn label="Entfernen" onClick={() => setScope(scope.filter((_, j) => j !== i))} d="M6 6l12 12M18 6 6 18" />
          </li>
        ))}
      </ul>
      <div>
        <button type="button" onClick={() => setScope([...scope, { area: "", interval: "" }])} className="obj-soft press h-10 rounded-full px-4 text-[14.5px] font-bold">
          Zeile dazu
        </button>
      </div>
      <Field label="Besondere Vereinbarungen">
        <textarea
          value={c.special || ""}
          onChange={(e) => set("special", e.target.value)}
          rows={3}
          className="obj-input w-full rounded-[14px] px-3.5 py-3 text-[16px] font-semibold"
        />
      </Field>
      <Save busy={busy} onClick={() => void save()} note={note} />
    </div>
  );
}

/* ── Hinweise ─────────────────────────────────────────────────────── */

function HintsPanel({ data, onDone }: { data: ObjectDetail; onDone: () => void }) {
  const [h, setH] = useState<ObjectHints>(data.file?.hints || {});
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  async function save() {
    setBusy(true);
    const r = await call("/api/objects", "POST", { action: "file.save", siteId: data.site.id, hints: h });
    setBusy(false);
    if (r.ok) onDone();
    else setNote(String(r.data.error || "Speichern hat nicht geklappt."));
  }
  const area = (k: keyof ObjectHints, label: string, ph: string) => (
    <Field label={label}>
      <textarea
        value={h[k] || ""}
        onChange={(e) => setH({ ...h, [k]: e.target.value })}
        rows={2}
        placeholder={ph}
        className="obj-input w-full rounded-[14px] px-3.5 py-3 text-[16px] font-semibold"
      />
    </Field>
  );
  return (
    <div className="flex flex-col gap-4">
      {area("todo", "Was ist hier zu tun? (sieht die Kraft zuerst)", "z. B. Büros saugen, Küche wischen, Müll raus")}
      <Field label="WLAN-Name">
        <input value={h.wifiName || ""} onChange={(e) => setH({ ...h, wifiName: e.target.value })} placeholder="z. B. Gast-Netz" className="obj-input w-full rounded-[14px] px-3.5 py-3 text-[16px] font-semibold" />
      </Field>
      <Field label="WLAN-Passwort">
        <input value={h.wifiPassword || ""} onChange={(e) => setH({ ...h, wifiPassword: e.target.value })} placeholder="Passwort" autoCapitalize="off" autoCorrect="off" className="obj-input w-full rounded-[14px] px-3.5 py-3 text-[16px] font-semibold" />
      </Field>
      {area("access", "Zugang und Schlüssel", "z. B. Schlüssel im Tresor am Empfang")}
      {area("parking", "Parken", "z. B. Hof hinten, Besucherplatz 3")}
      {area("onSite", "Ansprechperson vor Ort", "z. B. Frau Meier, 0151 1234567")}
      {area("alarmHint", "Alarm (nur eingeteilte Kräfte sehen das)", "z. B. Anlage links neben der Tür, Code beim Inhaber")}
      {area("materials", "Material vor Ort", "z. B. Reinigungsmittel im Abstellraum")}
      <Save busy={busy} onClick={() => void save()} note={note} />
    </div>
  );
}

/* ── Ausfälle & Vertretung ────────────────────────────────────────── */

type CoverOcc = {
  entry: { id: string; date: string; startTime: string; title: string };
  taskId: string | null;
  planTitle: string | null;
  siteName: string | null;
  suggestions: { email: string; name: string; reasons: string[] }[];
};

function AbsencePanel({ data, onDone }: { data: ObjectDetail; onDone: () => void }) {
  if (!data.absences.length) {
    return <p className="obj-calm rounded-[18px] px-4 py-3.5 text-[15.5px] font-bold">Niemand fällt aus — alles besetzt.</p>;
  }
  return (
    <div className="flex flex-col gap-5">
      {data.absences.map((a) => (
        <AbsenceBlock key={a.id} data={data} absence={a} onDone={onDone} />
      ))}
    </div>
  );
}

function AbsenceBlock({ data, absence, onDone }: { data: ObjectDetail; absence: ObjectDetail["absences"][number]; onDone: () => void }) {
  const [occ, setOcc] = useState<CoverOcc[] | null>(null);
  const [done, setDone] = useState<Record<string, string>>({});
  const [err, setErr] = useState("");
  const person = data.people.find((p) => p.email === absence.userEmail.toLowerCase());
  useEffect(() => {
    void (async () => {
      const res = await fetch(`/api/admin/cover?absenceId=${encodeURIComponent(absence.id)}`, { cache: "no-store" }).catch(() => null);
      if (!res?.ok) {
        setErr("Vorschläge konnten nicht geladen werden.");
        setOcc([]);
        return;
      }
      const d = await res.json();
      const planTitles = new Set(data.plans.map((p) => p.title));
      setOcc(
        ((d.occurrences || []) as CoverOcc[]).filter(
          (o) => (o.siteName && o.siteName.toLowerCase() === data.site.name.toLowerCase()) || (o.planTitle && planTitles.has(o.planTitle)),
        ),
      );
    })();
  }, [absence.id, data.plans, data.site.name]);

  async function take(o: CoverOcc, s: CoverOcc["suggestions"][number]) {
    const r = await call("/api/admin/cover", "POST", { absenceId: absence.id, entryId: o.entry.id, taskId: o.taskId || undefined, toEmail: s.email });
    if (r.ok) {
      setDone({ ...done, [o.entry.id]: s.name });
      onDone();
    } else setErr(String(r.data.error || "Übergabe hat nicht geklappt."));
  }

  return (
    <div className="obj-warn rounded-[22px] p-4">
      <div className="flex items-center gap-3">
        <Avatar name={absence.userName} email={absence.userEmail} avatarUrl={person?.avatarUrl} size={42} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[16.5px] font-extrabold">
            {absence.userName} {absence.kind === "krank" ? "ist krank" : absence.kind === "urlaub" ? "hat Urlaub" : "ist abwesend"}
          </span>
          <span className="block text-[15px] font-bold">
            {fmtDate(absence.from)} – {fmtDate(absence.to)}
            {absence.status === "beantragt" ? ", beantragt" : ""}
          </span>
        </span>
      </div>
      {err && <p className="mt-3 text-[15px] font-bold text-danger">{err}</p>}
      {occ === null ? (
        <p className="mt-3 text-[15px] font-bold">Vorschläge werden gesucht …</p>
      ) : occ.length === 0 ? (
        <p className="mt-3 text-[15px] font-bold">An diesem Objekt ist in der Zeit nichts eingeplant.</p>
      ) : (
        <ul className="mt-4 flex flex-col gap-3">
          {occ.map((o) => (
            <li key={o.entry.id} className="obj-calm rounded-[18px] p-3.5">
              <p className="text-[15.5px] font-extrabold">
                {fmtDay(o.entry.date)}, {o.entry.startTime}
              </p>
              {done[o.entry.id] ? (
                <p className="mt-2 text-[15px] font-bold">Übernimmt {done[o.entry.id]} ✓</p>
              ) : o.suggestions.length === 0 ? (
                <p className="mt-2 text-[15px] font-bold">Niemand ist frei — von Hand klären.</p>
              ) : (
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {o.suggestions.slice(0, 4).map((s, i) => {
                    const p = data.people.find((x) => x.email === s.email);
                    return (
                      <button
                        key={s.email}
                        type="button"
                        onClick={() => void take(o, s)}
                        className={`press flex items-center gap-2 rounded-full py-1.5 pl-1.5 pr-3.5 ${i === 0 ? "obj-day-on" : "obj-soft"}`}
                        title={s.reasons.join(", ")}
                      >
                        <Avatar name={s.name} email={s.email} avatarUrl={p?.avatarUrl} size={28} />
                        <span className="text-[15px] font-bold">{s.name.split(" ")[0]}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
