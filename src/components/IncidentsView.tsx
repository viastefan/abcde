"use client";

import { WordLoader } from "./Logo";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  INCIDENT_KINDS,
  INCIDENT_KIND_LABELS,
  INCIDENT_STATUS,
  INCIDENT_STATUS_LABELS,
  type Incident,
  type IncidentCare,
  type IncidentKind,
  type IncidentSeverity,
  type IncidentStatus,
} from "@/lib/types";
import PageHero from "./PageHero";
import { EmptyState } from "./UiStates";
import NelloFill, { str } from "./NelloFill";

/**
 * Unfall melden (Stefan, 17.12.2026): Verletzung oder Beinahe-Unfall mit Fotos und den Angaben, die eine Versicherung braucht.
 * Die Leitung bekommt sofort einen Hinweis, sieht alle Meldungen der Firma, setzt den Stand und öffnet einen druckbaren Bericht.
 * Die App dokumentiert nur und gibt keine Rechtsauskunft.
 */

type Row = Omit<Incident, "photos"> & { photoCount?: number };
type Me = { email: string; name: string; role: string };

const SEVERITY: { id: IncidentSeverity; label: string }[] = [
  { id: "leicht", label: "Leicht" },
  { id: "mittel", label: "Mittel" },
  { id: "schwer", label: "Schwer" },
];
const CARE: { id: IncidentCare; label: string }[] = [
  { id: "keine", label: "Nichts nötig" },
  { id: "erstehilfe", label: "Erste Hilfe" },
  { id: "arzt", label: "Beim Arzt" },
  { id: "krankenhaus", label: "Krankenhaus" },
];
const CARE_LABEL: Record<IncidentCare, string> = { keine: "Keine Versorgung", erstehilfe: "Erste Hilfe", arzt: "Arzt", krankenhaus: "Krankenhaus" };

function localNow(): string {
  const d = new Date();
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 16);
}

function stamp(iso: string): string {
  return new Date(iso).toLocaleString("de-DE", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

/** Foto verkleinern, damit die Meldung schnell hochgeladen ist. */
async function shrink(file: File): Promise<string | null> {
  try {
    const url = URL.createObjectURL(file);
    const img = await new Promise<HTMLImageElement>((ok, no) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = no;
      i.src = url;
    });
    const k = Math.min(1, 1400 / Math.max(img.width, img.height));
    const c = document.createElement("canvas");
    c.width = Math.round(img.width * k);
    c.height = Math.round(img.height * k);
    c.getContext("2d")?.drawImage(img, 0, 0, c.width, c.height);
    URL.revokeObjectURL(url);
    return c.toDataURL("image/jpeg", 0.75);
  } catch {
    return null;
  }
}

export default function IncidentsView() {
  const [me, setMe] = useState<Me | null>(null);
  const [sites, setSites] = useState<string[]>([]);
  const [rows, setRows] = useState<Row[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [hint, setHint] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [detail, setDetail] = useState<Incident | null>(null);
  const [note, setNote] = useState("");

  const [kind, setKind] = useState<IncidentKind>("unfall");
  const [when, setWhen] = useState(localNow());
  const [site, setSite] = useState("");
  const [place, setPlace] = useState("");
  const [what, setWhat] = useState("");
  const [injury, setInjury] = useState("");
  const [severity, setSeverity] = useState<IncidentSeverity>("leicht");
  const [care, setCare] = useState<IncidentCare>("keine");
  const [careName, setCareName] = useState("");
  const [unfit, setUnfit] = useState(false);
  const [witnesses, setWitnesses] = useState("");
  const [insurance, setInsurance] = useState("");
  const [photos, setPhotos] = useState<string[]>([]);
  const file = useRef<HTMLInputElement>(null);

  const isLead = me?.role === "lead";

  const load = useCallback(async () => {
    const res = await fetch("/api/incidents", { cache: "no-store" }).catch(() => null);
    const data = res?.ok ? await res.json().catch(() => null) : null;
    if (data) {
      setMe(data.me || null);
      setRows(data.incidents || []);
    }
    const o = await fetch("/api/company", { cache: "no-store" }).catch(() => null);
    const od = o?.ok ? await o.json().catch(() => null) : null;
    const names: string[] = (od?.company?.sites || []).map((s: { name?: string }) => s.name).filter(Boolean);
    if (names.length) setSites(names);
    setLoaded(true);
  }, []);
  useEffect(() => { void load(); }, [load]);

  async function addPhotos(list: FileList | null) {
    if (!list) return;
    const next: string[] = [];
    for (const f of Array.from(list).slice(0, 4 - photos.length)) {
      const d = await shrink(f);
      if (d) next.push(d);
    }
    setPhotos((p) => [...p, ...next].slice(0, 4));
    if (file.current) file.current.value = "";
  }

  async function send() {
    if (!what.trim() || busy) return;
    setBusy(true);
    setHint("");
    const res = await fetch("/api/incidents", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind, occurredAt: new Date(when).toISOString(), siteName: site, place, description: what, injury, severity, care,
        careName: care === "arzt" || care === "krankenhaus" ? careName : "", unfit, witnesses, insurance, photos,
      }),
    }).catch(() => null);
    setBusy(false);
    if (!res?.ok) {
      const data = res ? await res.json().catch(() => ({})) : {};
      setHint(data.error || "Das hat nicht geklappt.");
      return;
    }
    setWhat(""); setInjury(""); setPlace(""); setCareName(""); setWitnesses(""); setPhotos([]); setUnfit(false);
    setCare("keine"); setSeverity("leicht"); setWhen(localNow());
    setHint("Gemeldet. Die Leitung hat einen Hinweis bekommen.");
    void load();
  }

  async function toggle(id: string) {
    if (open === id) { setOpen(null); setDetail(null); return; }
    setOpen(id);
    setDetail(null);
    const res = await fetch(`/api/incidents?id=${encodeURIComponent(id)}`, { cache: "no-store" }).catch(() => null);
    const data = res?.ok ? await res.json().catch(() => null) : null;
    if (data?.incident) { setDetail(data.incident); setNote(data.incident.adminNote || ""); }
  }

  async function setStatus(id: string, status: IncidentStatus) {
    setBusy(true);
    await fetch("/api/incidents", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, status, adminNote: note }) }).catch(() => null);
    setBusy(false);
    void load();
    setDetail((d) => (d ? { ...d, status, adminNote: note } : d));
  }

  const newCount = rows.filter((r) => r.status === "neu").length;
  const needCare = care === "arzt" || care === "krankenhaus";

  return (
    <section>
      <PageHero
        icon="krank"
        tone="#48463f"
        title="Unfall melden"
        text={isLead && newCount > 0 ? `${newCount} ${newCount === 1 ? "neue Meldung wartet" : "neue Meldungen warten"} auf dich.` : "Verletzt oder fast passiert? Melde es mit Fotos. Die Leitung sieht es sofort."}
      />
      {/* Ruhiger und klarer (Stefan, 25.12.2026: „sieht scheiße aus"): jedes Feld mit eigener Beschriftung, leichte Auswahl-Kapseln, schlanke Felder. Stile: `.unf` in pages.css. */}
      <div className="mt2 unf">
        <div className="mt2-cart">
          <p className="text-[15px] font-semibold text-soft">Bei einem Notfall zuerst die 112 rufen. Danach meldest du es hier.</p>
          <NelloFill topic="unfall" example="Um 8 in der Praxis auf der nassen Treppe ausgerutscht, Handgelenk verstaucht, Kerstin war dabei" known={site ? { siteName: site } : undefined}
            onFields={(f) => {
              if (str(f, "kind")) setKind(str(f, "kind") as IncidentKind);
              const at = Date.parse(str(f, "occurredAt"));
              if (Number.isFinite(at) && at <= Date.now()) setWhen(new Date(at - new Date(at).getTimezoneOffset() * 60_000).toISOString().slice(0, 16));
              if (str(f, "siteName")) setSite(str(f, "siteName"));
              if (str(f, "place")) setPlace(str(f, "place"));
              if (str(f, "description")) setWhat(str(f, "description"));
              if (str(f, "injury")) setInjury(str(f, "injury"));
              if (str(f, "severity")) setSeverity(str(f, "severity") as IncidentSeverity);
              if (str(f, "care")) setCare(str(f, "care") as IncidentCare);
              if (str(f, "careName")) setCareName(str(f, "careName"));
              if (typeof f.unfit === "boolean") setUnfit(f.unfit);
              if (str(f, "witnesses")) setWitnesses(str(f, "witnesses"));
            }} />
          <h3>Art des Vorfalls</h3>
          <div className="nb-chips" role="radiogroup" aria-label="Art">
            {INCIDENT_KINDS.map((k) => (
              <button key={k} type="button" role="radio" aria-checked={kind === k} aria-pressed={kind === k} onClick={() => setKind(k)}>{INCIDENT_KIND_LABELS[k]}</button>
            ))}
          </div>
          <label className="unf-f"><span>Wann</span>
            <input type="datetime-local" value={when} max={localNow()} onChange={(e) => setWhen(e.target.value)} className="mat-row mt-1 w-full rounded-2xl px-4 py-3 text-[17px] font-semibold outline-none" />
          </label>
          {sites.length > 0 && (
            <div className="nb-chips mt2-sites" role="group" aria-label="Objekt">
              {sites.map((s) => <button key={s} type="button" aria-pressed={site === s} onClick={() => setSite(site === s ? "" : s)}>{s}</button>)}
            </div>
          )}
          <label className="unf-f"><span>Wo genau</span><input value={place} onChange={(e) => setPlace(e.target.value)} placeholder="Treppe, Raum, Straße …" className="mat-row mt-3 w-full rounded-2xl px-4 py-3.5 text-[17px] font-semibold outline-none placeholder:font-medium placeholder:text-faint" /></label>
          <label className="unf-f"><span>Was ist passiert</span><textarea value={what} onChange={(e) => setWhat(e.target.value)} rows={4} placeholder="Kurz in deinen Worten" className="mat-row mt-3 w-full rounded-2xl px-4 py-3.5 text-[17px] font-semibold outline-none placeholder:font-medium placeholder:text-faint" /></label>
          {kind !== "beinahe" && (
            <>
              <label className="unf-f"><span>Verletzung</span><input value={injury} onChange={(e) => setInjury(e.target.value)} placeholder="z. B. Handgelenk verstaucht" className="mat-row mt-3 w-full rounded-2xl px-4 py-3.5 text-[17px] font-semibold outline-none placeholder:font-medium placeholder:text-faint" /></label>
              <h3>Wie schlimm</h3>
              <div className="nb-chips" role="radiogroup" aria-label="Schwere">
                {SEVERITY.map((s) => <button key={s.id} type="button" role="radio" aria-checked={severity === s.id} aria-pressed={severity === s.id} onClick={() => setSeverity(s.id)}>{s.label}</button>)}
              </div>
              <h3>Versorgung</h3>
              <div className="nb-chips" role="radiogroup" aria-label="Versorgung">
                {CARE.map((c) => <button key={c.id} type="button" role="radio" aria-checked={care === c.id} aria-pressed={care === c.id} onClick={() => setCare(c.id)}>{c.label}</button>)}
              </div>
              {needCare && <label className="unf-f"><span>Arzt oder Klinik</span><input value={careName} onChange={(e) => setCareName(e.target.value)} placeholder="Name" className="mat-row mt-3 w-full rounded-2xl px-4 py-3.5 text-[17px] font-semibold outline-none placeholder:font-medium placeholder:text-faint" /></label>}
              <div className="nb-chips mt2-sites" role="group" aria-label="Arbeitsunfähig">
                <button type="button" aria-pressed={unfit} onClick={() => setUnfit(!unfit)}>Ich bin deswegen arbeitsunfähig</button>
              </div>
              <label className="unf-f"><span>Krankenkasse oder Berufsgenossenschaft</span><input value={insurance} onChange={(e) => setInsurance(e.target.value)} placeholder="Wenn bekannt" className="mat-row mt-3 w-full rounded-2xl px-4 py-3.5 text-[17px] font-semibold outline-none placeholder:font-medium placeholder:text-faint" /></label>
            </>
          )}
          <label className="unf-f"><span>Zeugen</span><input value={witnesses} onChange={(e) => setWitnesses(e.target.value)} placeholder="Name, wenn jemand dabei war" className="mat-row mt-3 w-full rounded-2xl px-4 py-3.5 text-[17px] font-semibold outline-none placeholder:font-medium placeholder:text-faint" /></label>

          <h3>Fotos</h3>
          <div className="flex flex-wrap gap-2">
            {photos.map((p, i) => (
              <div key={i} className="relative">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p} alt="" className="h-20 w-20 rounded-xl object-cover" />
                <button type="button" onClick={() => setPhotos((x) => x.filter((_, n) => n !== i))} aria-label="Foto entfernen" className="absolute -right-1.5 -top-1.5 grid h-6 w-6 place-items-center rounded-full bg-ink text-[14px] font-bold text-paper">×</button>
              </div>
            ))}
            {photos.length < 4 && (
              <button type="button" onClick={() => file.current?.click()} className="mat-row grid h-20 w-20 place-items-center rounded-xl text-[26px] font-bold text-soft" aria-label="Foto hinzufügen">+</button>
            )}
            <input ref={file} type="file" accept="image/*" multiple hidden onChange={(e) => void addPhotos(e.target.files)} />
          </div>
          <p className="mt-2 text-[14px] font-semibold text-soft">Verletzung, Unfallstelle, Gegenstand: bis zu 4 Fotos.</p>

          <button onClick={() => void send()} disabled={busy || !what.trim()} className="unf-send mt-6 w-full rounded-full px-5 transition active:scale-[.98] disabled:opacity-40">
            {busy ? "Sende …" : "Melden"}
          </button>
          {hint && <p role="status" className="mt-3 text-[16px] font-bold text-ink">{hint}</p>}
        </div>

        <h3 className="mt-6 px-1 text-[17px] font-extrabold">{isLead ? "Meldungen der Firma" : "Deine Meldungen"}</h3>
        {loaded && rows.length === 0 ? (
          <EmptyState title="Noch keine Meldung" sub="Hoffentlich bleibt es dabei." />
        ) : (
          <ul className="mt-2 flex flex-col gap-2">
            {rows.map((r) => (
              <li key={r.id} className="mat-row rounded-2xl p-3.5">
                <button type="button" onClick={() => void toggle(r.id)} className="flex w-full items-start justify-between gap-3 text-left" aria-expanded={open === r.id}>
                  <span>
                    <b className="block text-[17px]">{INCIDENT_KIND_LABELS[r.kind]}{isLead ? ` · ${r.userName}` : ""}</b>
                    <span className="block text-[14px] font-semibold text-soft">{[stamp(r.occurredAt), r.siteName, r.photoCount ? `${r.photoCount} Foto${r.photoCount > 1 ? "s" : ""}` : ""].filter(Boolean).join(" · ")}</span>
                  </span>
                  <span className="shrink-0 rounded-full bg-fill px-2.5 py-1 text-[13px] font-extrabold">{INCIDENT_STATUS_LABELS[r.status]}</span>
                </button>
                {open === r.id && (
                  <div className="mt-3 border-t pt-3 text-[16px]">
                    {!detail ? <WordLoader /> : (
                      <>
                        <p className="whitespace-pre-line font-semibold">{detail.description}</p>
                        <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-[15px]">
                          {([
                            ["Ort", detail.place],
                            ["Verletzung", detail.injury],
                            ["Schwere", detail.kind === "beinahe" ? "" : SEVERITY.find((s) => s.id === detail.severity)?.label],
                            ["Versorgung", detail.kind === "beinahe" ? "" : `${CARE_LABEL[detail.care]}${detail.careName ? `, ${detail.careName}` : ""}`],
                            ["Arbeitsunfähig", detail.unfit ? "ja" : ""],
                            ["Zeugen", detail.witnesses],
                            ["Versicherung", detail.insurance],
                            ["Notiz der Leitung", !isLead ? detail.adminNote : ""],
                          ] as [string, string | undefined][]).filter(([, v]) => v).map(([k, v]) => (
                            <div key={k} className="contents"><dt className="font-bold text-soft">{k}</dt><dd className="font-semibold">{v}</dd></div>
                          ))}
                        </dl>
                        {detail.photos && detail.photos.length > 0 && (
                          <div className="mt-3 flex flex-wrap gap-2">
                            {detail.photos.map((p, i) => (
                              <a key={i} href={p} target="_blank" rel="noreferrer">
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img src={p} alt={`Foto ${i + 1}`} className="h-24 w-24 rounded-xl object-cover" />
                              </a>
                            ))}
                          </div>
                        )}
                        {isLead && (
                          <div className="mt-3">
                            <div className="nb-chips" role="group" aria-label="Stand">
                              {INCIDENT_STATUS.map((s) => <button key={s} type="button" aria-pressed={detail.status === s} disabled={busy} onClick={() => void setStatus(detail.id, s)}>{INCIDENT_STATUS_LABELS[s]}</button>)}
                            </div>
                            <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Notiz (z. B. Aktenzeichen der Versicherung)" className="mat-row mt-2 w-full rounded-2xl px-4 py-3 text-[16px] font-semibold outline-none placeholder:font-medium placeholder:text-faint" />
                            <button type="button" onClick={() => void setStatus(detail.id, detail.status)} disabled={busy} className="mt-2 rounded-full px-3 py-2 text-[15px] font-bold text-soft hover:text-ink">Notiz speichern</button>
                          </div>
                        )}
                        <a href={`/api/incidents/report?id=${encodeURIComponent(detail.id)}`} target="_blank" rel="noreferrer" className="mt-3 inline-block rounded-full bg-fill px-4 py-2 text-[15px] font-extrabold">Bericht für die Versicherung</a>
                      </>
                    )}
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
