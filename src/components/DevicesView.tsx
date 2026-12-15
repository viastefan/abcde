"use client";

/**
 * Geräte (Bündel 10): Admin pflegt Name, Art, Objekt und
 * Wartungs-Termin; Kräfte sehen die Geräte ihrer Objekte. Fällige
 * Wartung steht als Chip an der Zeile (und als Hinweis im Admin-Heute).
 * Textarm: Name, Art, Objekt, Termin — mehr nicht.
 */
import { useCallback, useEffect, useState } from "react";
import PageAction from "./PageAction";
import PageHero from "./PageHero";
import ObjectIcon from "./ObjectIcon";
import { DEVICE_KINDS } from "@/lib/devices";
import type { Device, DeviceDueState, JobSite } from "@/lib/types";
import { EmptyState, ErrorNote, SkeletonRows } from "./UiStates";
import { DateInput } from "./TimeField";

type DeviceRow = Device & { due: DeviceDueState };

const inputCls =
  "w-full rounded-2xl bg-fill px-4 py-3 text-base outline-none placeholder:text-faint focus:ring-2 focus:ring-primary/60";
const labelCls = "mb-1.5 block text-[14px] font-semibold text-soft";

function dateLabel(iso?: string): string {
  if (!iso) return "—";
  return new Date(`${iso}T12:00:00`).toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" });
}

function DueChip({ due, date }: { due: DeviceDueState; date?: string }) {
  if (!date) return null;
  if (due === "faellig")
    return <span className="shrink-0 rounded-full px-2.5 py-1 text-[14px] font-bold tg tg-red">Wartung fällig</span>;
  if (due === "bald")
    return <span className="shrink-0 rounded-full px-2.5 py-1 text-[14px] font-bold tg tg-violet">Wartung bald</span>;
  return <span className="shrink-0 rounded-full bg-fill px-2.5 py-1 text-[14px] font-semibold text-soft">Wartung {dateLabel(date)}</span>;
}

export default function DevicesView() {
  const [devices, setDevices] = useState<DeviceRow[] | null>(null);
  const [sites, setSites] = useState<JobSite[]>([]);
  const [isAdmin, setIsAdmin] = useState(false);
  const [hasCompany, setHasCompany] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<DeviceRow | null>(null);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ name: "", kind: "Reinigungsmaschine", siteId: "", maintenanceDate: "", note: "" });

  const load = useCallback(async () => {
    const res = await fetch("/api/devices", { cache: "no-store" }).catch(() => null);
    if (!res?.ok) {
      setDevices([]);
      return;
    }
    const data = await res.json();
    setDevices(data.devices || []);
    setSites(data.company?.sites || []);
    setHasCompany(Boolean(data.company));
    setIsAdmin(data.me?.role === "lead");
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  function openNew() {
    setEditing(null);
    setForm({ name: "", kind: "Reinigungsmaschine", siteId: "", maintenanceDate: "", note: "" });
    setError(null);
    setShowForm(true);
  }

  function openEdit(d: DeviceRow) {
    setEditing(d);
    setForm({
      name: d.name,
      kind: d.kind,
      siteId: d.siteId || "",
      maintenanceDate: d.maintenanceDate || "",
      note: d.note || "",
    });
    setError(null);
    setShowForm(true);
  }

  async function save() {
    if (!form.name.trim() || busy) return;
    setBusy(true);
    setError(null);
    const payload = {
      name: form.name.trim(),
      kind: form.kind,
      siteId: form.siteId || undefined,
      maintenanceDate: form.maintenanceDate || undefined,
      note: form.note.trim() || undefined,
    };
    const res = editing
      ? await fetch("/api/devices", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "update", id: editing.id, ...payload }),
        }).catch(() => null)
      : await fetch("/api/devices", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }).catch(() => null);
    setBusy(false);
    if (!res?.ok) {
      setError((res && (await res.json().catch(() => null))?.error) || "Speichern ging nicht.");
      return;
    }
    setShowForm(false);
    await load();
  }

  async function remove(d: DeviceRow) {
    if (!window.confirm(`„${d.name}" entfernen?`)) return;
    await fetch("/api/devices", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "delete", id: d.id }),
    }).catch(() => undefined);
    await load();
  }

  if (!hasCompany && devices !== null) {
    return <EmptyState title="Noch keine Firma. Geräte gehören zu deiner Firma." />;
  }

  const dueN = (devices || []).filter((d) => d.due === "faellig").length;
  const soonN = (devices || []).filter((d) => d.due === "bald").length;

  return (
    <div>
      {devices && devices.length > 0 && (
        <div className="kpi-row">
          <div className="kpi is-hero">
            <span className="kpi-n">{devices.length}</span>
            <span className="kpi-l">{devices.length === 1 ? "Gerät im Einsatz" : "Geräte im Einsatz"}</span>
          </div>
          <div className={`kpi ${dueN ? "is-alert" : ""}`}>
            <span className="kpi-n">{dueN}</span>
            <span className="kpi-l">Wartung fällig</span>
          </div>
          <div className="kpi">
            <span className="kpi-n">{soonN}</span>
            <span className="kpi-l">Wartung bald</span>
          </div>
        </div>
      )}
      {isAdmin && !showForm && (
        <PageAction onClick={openNew} icon="plus">
          Gerät
        </PageAction>
      )}

      {showForm && isAdmin && (
        <section className="rounded-card p-5 ring-1 ring-line">
          <h3 className="text-section font-bold tracking-tight">{editing ? "Gerät ändern" : "Neues Gerät"}</h3>
          <div className="mt-4 flex flex-col gap-3.5">
            <div>
              <label className={labelCls} htmlFor="dv-name">Name</label>
              <input id="dv-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="z. B. Scheuersaugmaschine 1" className={inputCls} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={labelCls} htmlFor="dv-kind">Art</label>
                <select id="dv-kind" value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })} className={inputCls}>
                  {DEVICE_KINDS.map((k) => (
                    <option key={k} value={k}>{k}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelCls} htmlFor="dv-site">Objekt</label>
                <select id="dv-site" value={form.siteId} onChange={(e) => setForm({ ...form, siteId: e.target.value })} className={inputCls}>
                  <option value="">Kein Objekt</option>
                  {sites.map((s) => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label className={labelCls} htmlFor="dv-date">Wartung / Prüfung</label>
              <DateInput id="dv-date"  value={form.maintenanceDate} onChange={(e) => setForm({ ...form, maintenanceDate: e.target.value })} className={inputCls} />
            </div>
            <div>
              <label className={labelCls} htmlFor="dv-note">Notiz</label>
              <input id="dv-note" value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} placeholder="Optional" className={inputCls} />
            </div>
          </div>
          {error && <ErrorNote>{error}</ErrorNote>}
          <div className="mt-5 flex gap-2">
            <button onClick={() => setShowForm(false)} className="flex-1 rounded-full bg-fill py-3 text-base font-semibold transition hover:bg-line">
              Abbrechen
            </button>
            <button onClick={() => void save()} disabled={busy || !form.name.trim()} className="flex-1 rounded-full bg-ink py-3 text-base font-semibold text-paper transition hover:opacity-90 disabled:opacity-50">
              {busy ? "Speichert …" : "Speichern"}
            </button>
          </div>
        </section>
      )}

      <div className="mt-6 flex flex-col gap-3">
        {devices === null && <SkeletonRows rows={3} />}
        {devices?.length === 0 && <PageHero icon="geraet" title={isAdmin ? "Das erste Gerät" : "Noch keine Geräte"} text={isAdmin ? "Maschinen, Sauger, Leitern: Schifta erinnert dich, bevor die Wartung fällig ist." : "Für deine Objekte ist noch nichts hinterlegt."}>{isAdmin && !showForm && <button type="button" onClick={openNew}>Gerät anlegen</button>}</PageHero>}
        {devices && devices.length > 0 && (
        <ul className="dv-grid">
        {devices.map((d) => (
          <li key={d.id} className={`dv is-${d.due}`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/icons3d/geraet.png" alt="" aria-hidden />
            <DueChip due={d.due} date={d.maintenanceDate} />
            <b>{d.name}</b>
            <span>{[d.kind, d.note].filter(Boolean).join(", ")}</span>
            {d.siteName && <span className="dv-site"><ObjectIcon name={d.siteName} size={26} plain />{d.siteName}</span>}
            {isAdmin && (
              <div>
                <button type="button" onClick={() => openEdit(d)}>Ändern</button>
                <button type="button" className="is-quiet" onClick={() => void remove(d)}>Entfernen</button>
              </div>
            )}
          </li>
        ))}
        </ul>
        )}
      </div>
    </div>
  );
}
