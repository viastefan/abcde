"use client";

/**
 * Vor Ort (Stefan, 15.12.2026): welche Reinigung hier gemacht wird, welche
 * Mittel da sind und wofür, welche Tuchfarbe wohin gehört, welche Geräte stehen.
 * Das Team liest, die Leitung pflegt. Steht am Objekt und im Einsatz.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import DeviceArt from "./DeviceArt";
import Sheet from "./Sheet";
import { CLOTHS, RHYTHMS, SERVICES, SUPPLY_TEMPLATES, type ClothColor, type OnSite as Data, type Service, type Supply } from "@/lib/onsite-data";
import { downscale } from "@/lib/photo";
import type { Device } from "@/lib/types";

const PH: Record<string, string> = { sauer: "Sauer, gegen Kalk", neutral: "Neutral", alkalisch: "Alkalisch, gegen Fett" };
const cloth = (id?: ClothColor) => CLOTHS.find((c) => c.id === id);

/** Das Tuch: gefaltet, in seiner Farbe. */
export function Cloth({ color, size = 46 }: { color: ClothColor; size?: number }) {
  return <span className="os-cloth" style={{ ["--c" as string]: cloth(color)!.hex, width: size, height: size }} aria-hidden><i /><i /></span>;
}
function Bottle({ s }: { s: Pick<Supply, "cloth" | "photoUrl"> }) {
  return s.photoUrl ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={s.photoUrl} alt="" className="os-photo" />
  ) : (
    <span className="os-bottle" style={{ ["--c" as string]: cloth(s.cloth)?.hex || "#b7aca2" }} aria-hidden><i /><b /></span>
  );
}

export function ServicePicker({ value, onChange }: { value: Service[]; onChange: (v: Service[]) => void }) {
  return (
    <ul className="os-pick">
      {SERVICES.map((s) => {
        const on = value.find((v) => v.id === s.id);
        return (
          <li key={s.id} className={on ? "is-on" : ""}>
            <button type="button" aria-pressed={Boolean(on)} onClick={() => onChange(on ? value.filter((v) => v.id !== s.id) : [...value, { id: s.id }])}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/icons3d/${s.icon}.png`} alt="" aria-hidden />
              <span><b>{s.name}</b>{s.text}</span>
            </button>
            {on && (
              <div role="group" aria-label={`Wie oft: ${s.name}`}>
                {RHYTHMS.map((r) => <button key={r} type="button" aria-pressed={on.rhythm === r} onClick={() => onChange(value.map((v) => (v.id === s.id ? { ...v, rhythm: v.rhythm === r ? undefined : r } : v)))}>{r}</button>)}
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

export default function OnSite({ site }: { site: string }) {
  const [d, setD] = useState<{ onsite: Data; canEdit: boolean } | null>(null);
  const [devices, setDevices] = useState<Device[]>([]);
  const [panel, setPanel] = useState<"services" | "cloths" | null>(null);
  const [sup, setSup] = useState<Supply | null>(null);
  const [edit, setEdit] = useState<Partial<Supply> | null>(null);
  const [services, setServices] = useState<Service[]>([]);
  const [cloths, setCloths] = useState<Record<string, string>>({});
  const [err, setErr] = useState("");

  const load = useCallback(async () => {
    const r = await fetch(`/api/onsite?site=${encodeURIComponent(site)}`, { cache: "no-store" }).catch(() => null);
    if (r?.ok) setD(await r.json());
    const g = await fetch("/api/devices", { cache: "no-store" }).then((x) => (x.ok ? x.json() : null)).catch(() => null);
    setDevices(((g?.devices || []) as Device[]).filter((x) => (x.loan && !x.loan.returnedAt ? x.loan.siteName : x.siteName) === site));
  }, [site]);
  useEffect(() => void load(), [load]);

  async function put(body: Record<string, unknown>) {
    setErr("");
    const r = await fetch("/api/onsite", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ site, ...body }) }).catch(() => null);
    const j = await r?.json().catch(() => null);
    if (!r?.ok) return setErr(j?.error || "Das hat nicht geklappt."), false;
    setD((cur) => cur && { ...cur, onsite: j.onsite });
    window.dispatchEvent(new Event("schifta:onsite"));
    return true;
  }
  if (!d) return null;
  const { onsite, canEdit } = d;
  if (!canEdit && !onsite.services.length && !onsite.supplies.length && !devices.length) return null;

  return (
    <div className="os">
      <div className="os-h"><h3>Reinigungsart</h3>{canEdit && <button type="button" onClick={() => { setServices(onsite.services); setPanel("services"); }}>{onsite.services.length ? "Ändern" : "Festlegen"}</button>}</div>
      {onsite.services.length ? (
        <ul className="os-services">
          {onsite.services.map((v) => {
            const s = SERVICES.find((x) => x.id === v.id)!;
            // eslint-disable-next-line @next/next/no-img-element
            return <li key={v.id}><img src={`/icons3d/${s.icon}.png`} alt="" aria-hidden /><span><b>{s.name}</b>{v.rhythm || s.text}</span></li>;
          })}
        </ul>
      ) : (
        <p className="os-miss">{canEdit ? "Noch offen. Dein Team sieht hier, was an diesem Objekt gemacht wird." : "Noch nicht festgelegt."}</p>
      )}

      <div className="os-h"><h3>Tücher und Wischbezüge</h3>{canEdit && <button type="button" onClick={() => { setCloths(onsite.cloths); setPanel("cloths"); }}>Ändern</button>}</div>
      <ul className="os-cloths">{CLOTHS.map((c) => <li key={c.id}><Cloth color={c.id} /><span><b>{c.name}</b>{onsite.cloths[c.id]}</span></li>)}</ul>

      <div className="os-h"><h3>Putzmittel</h3>{canEdit && <button type="button" onClick={() => setEdit({})}>Hinzufügen</button>}</div>
      {onsite.supplies.length ? (
        <ul className="os-sup">
          {onsite.supplies.map((s) => (
            <li key={s.id}><button type="button" onClick={() => setSup(s)}><Bottle s={s} /><span><b>{s.name}</b>{s.use}</span>{s.cloth && <Cloth color={s.cloth} size={30} />}</button></li>
          ))}
        </ul>
      ) : (
        <p className="os-miss">{canEdit ? "Noch keins. Tipp auf Hinzufügen, die üblichen Mittel sind schon vorbereitet." : "Noch keins hinterlegt."}</p>
      )}

      {devices.length > 0 && (
        <>
          <div className="os-h"><h3>Geräte</h3></div>
          <ul className="os-sup">
            {devices.map((x) => (
              <li key={x.id}>
                <button type="button" onClick={() => window.dispatchEvent(new CustomEvent("schifta:device", { detail: { id: x.id } }))}>
                  <span className="os-dev">{x.photoUrl
                    // eslint-disable-next-line @next/next/no-img-element
                    ? <img src={x.photoUrl} alt="" /> : <DeviceArt kind={x.kind} />}</span>
                  <span><b>{x.name}</b>{x.loan && !x.loan.returnedAt ? `Geliehen, zurück am ${new Date(`${x.loan.until}T12:00:00`).toLocaleDateString("de-DE", { day: "numeric", month: "short" })}` : (x.count || 1) > 1 ? `${x.count} Stück` : x.kind}</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}

      <Sheet open={panel === "services"} onClose={() => setPanel(null)} label="Reinigungsart" size="lg">
        <h2 className="os-t">Was macht ihr hier?</h2>
        <ServicePicker value={services} onChange={setServices} />
        {err && <p className="rg-hint text-danger">{err}</p>}
        <button type="button" className="wk-go" disabled={!services.length} onClick={async () => { if (await put({ services })) setPanel(null); }}>Speichern</button>
      </Sheet>
      <Sheet open={panel === "cloths"} onClose={() => setPanel(null)} label="Farben der Tücher">
        <h2 className="os-t">Welche Farbe wofür?</h2>
        <div className="dv-f">
          {CLOTHS.map((c) => <label key={c.id} className="os-cr"><Cloth color={c.id} /><input value={cloths[c.id] || ""} onChange={(e) => setCloths((x) => ({ ...x, [c.id]: e.target.value }))} aria-label={c.name} /></label>)}
        </div>
        <button type="button" className="wk-go" onClick={async () => { if (await put({ cloths })) setPanel(null); }}>Speichern</button>
      </Sheet>
      <Sheet open={Boolean(sup)} onClose={() => setSup(null)} label={sup?.name || ""}>
        {sup && (
          <div className="os-one">
            <Bottle s={sup} />
            <h2>{sup.name}</h2>
            <p>{sup.use}</p>
            <ul className="os-tags">
              {sup.cloth && <li><Cloth color={sup.cloth} size={28} />{cloth(sup.cloth)!.name}es Tuch</li>}
              {sup.ph && <li>{PH[sup.ph]}</li>}
              {sup.place && <li>{sup.place}</li>}
            </ul>
            {sup.how.length > 0 && <ol className="dv-steps is-one">{sup.how.map((h, i) => <li key={i}><b>{i + 1}</b><span>{h}</span></li>)}</ol>}
            {sup.caution && <p className="dv-safe">{sup.caution}</p>}
            {canEdit && (
              <div className="dv-acts">
                <button type="button" onClick={() => { setEdit(sup); setSup(null); }}>Ändern</button>
                <button type="button" className="is-quiet" onClick={async () => { if (await put({ supplies: onsite.supplies.filter((x) => x.id !== sup.id) })) setSup(null); }}>Entfernen</button>
              </div>
            )}
          </div>
        )}
      </Sheet>
      <Sheet open={Boolean(edit)} onClose={() => setEdit(null)} label="Putzmittel" size="lg">
        {edit && <SupplyForm start={edit} have={onsite.supplies.map((s) => s.name)} error={err} onSave={async (s) => { const list = s.id ? onsite.supplies.map((x) => (x.id === s.id ? { ...x, ...s } : x)) : [...onsite.supplies, s]; if (await put({ supplies: list })) setEdit(null); }} />}
      </Sheet>
    </div>
  );
}

function SupplyForm({ start, have, error, onSave }: { start: Partial<Supply>; have: string[]; error: string; onSave: (s: Partial<Supply> & { photo?: string }) => void }) {
  const [s, setS] = useState<Partial<Supply> & { photo?: string }>(start);
  const [how, setHow] = useState((start.how || []).join("\n"));
  const [hint, setHint] = useState("");
  const [busy, setBusy] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const set = (p: Partial<typeof s>) => setS((c) => ({ ...c, ...p }));
  async function read(f?: File) {
    if (!f) return;
    const photo = await downscale(f).catch(() => "");
    if (!photo) return setHint("Das Foto ließ sich nicht öffnen.");
    set({ photo });
    setBusy(true);
    setHint("");
    const r = await fetch("/api/devices/ai", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "supply", photo }) }).catch(() => null);
    const j = await r?.json().catch(() => null);
    setBusy(false);
    if (!r?.ok) return setHint(j?.error || "Nello konnte das Etikett nicht lesen.");
    const { how: h, ...rest } = j;
    set(rest);
    setHow((h || []).join("\n"));
  }
  const shown = s.photo || s.photoUrl;
  return (
    <div className="dv-f">
      <h2>{start.id ? "Putzmittel ändern" : "Neues Putzmittel"}</h2>
      {!start.id && (
        <div className="dv-kinds">
          {SUPPLY_TEMPLATES.filter((t) => !have.includes(t.name)).map((t) => <button key={t.name} type="button" aria-checked={s.name === t.name} role="radio" onClick={() => { setS(t); setHow(t.how.join("\n")); }}>{t.name}</button>)}
        </div>
      )}
      <button type="button" className={`dv-cam ${shown ? "has-img" : ""}`} onClick={() => file.current?.click()}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {shown && <img src={shown} alt="" />}
        <span>{busy ? "Nello liest das Etikett …" : shown ? "Anderes Foto" : "Etikett fotografieren"}</span>
      </button>
      <input ref={file} type="file" accept="image/*" className="sr-only" aria-label="Etikett fotografieren" onChange={(e) => { void read(e.target.files?.[0]); e.target.value = ""; }} />
      {hint && <p>{hint}</p>}
      <input value={s.name || ""} onChange={(e) => set({ name: e.target.value })} placeholder="Name" aria-label="Name" />
      <input value={s.use || ""} onChange={(e) => set({ use: e.target.value })} placeholder="Wofür nimmt man es?" aria-label="Wofür" />
      <div className="os-cpick" role="radiogroup" aria-label="Tuchfarbe">
        {CLOTHS.map((c) => <button key={c.id} type="button" role="radio" aria-checked={s.cloth === c.id} onClick={() => set({ cloth: s.cloth === c.id ? undefined : c.id })}><Cloth color={c.id} size={34} />{c.name}</button>)}
      </div>
      <div className="dv-kinds" role="radiogroup" aria-label="Art">{Object.entries(PH).map(([k, l]) => <button key={k} type="button" role="radio" aria-checked={s.ph === k} onClick={() => set({ ph: s.ph === k ? undefined : (k as Supply["ph"]) })}>{l}</button>)}</div>
      <label className="dv-l">Anleitung, ein Schritt pro Zeile<textarea rows={4} value={how} onChange={(e) => setHow(e.target.value)} /></label>
      <input value={s.caution || ""} onChange={(e) => set({ caution: e.target.value })} placeholder="Warnung" aria-label="Warnung" />
      <input value={s.place || ""} onChange={(e) => set({ place: e.target.value })} placeholder="Wo steht es?" aria-label="Wo steht es?" />
      {error && <p className="text-danger">{error}</p>}
      <button type="button" className="wk-go" disabled={busy || !s.name?.trim()} onClick={() => onSave({ ...s, how: how.split("\n").map((x) => x.trim()).filter(Boolean) })}>Speichern</button>
    </div>
  );
}
