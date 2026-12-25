"use client";

import { useRef, useState } from "react";
import { downscale } from "@/lib/photo";
import { uploadSiteFile } from "@/lib/site-files";
import { guessColor, guessKind, SITE_COLORS, SITE_KINDS } from "@/lib/site-look";
import ObjectIcon, { KindIcon } from "./ObjectIcon";

/**
 * Bild, Zeichen mit Farbe und Anhänge eines Objekts, gleich wie am iPhone
 * (SiteCover, SiteLookSheet, SiteFiles; Stefan, 16.12.2026). Anlegen und
 * Bearbeiten benutzen beide diese Felder und speichern mit `saveSiteLook`.
 */
export type SiteLookValue = {
  /** saved = was schon da ist, auto = Nello sucht eins, none = nur das Zeichen, sonst eigenes Bild. */
  image: "saved" | "auto" | "none" | { dataUrl: string };
  icon: string;
  color: string;
  files: { id: string; file: File; team: boolean }[];
};
export const newSiteLook = (): SiteLookValue => ({ image: "auto", icon: "", color: SITE_COLORS[0], files: [] });

/** Speichert Aussehen und Anhänge. Was geklappt hat, verschwindet über `onFile` aus der Liste. */
export async function saveSiteLook(name: string, v: SiteLookValue, address?: string, onFile?: (id: string) => void): Promise<void> {
  const body: Record<string, unknown> = { name, color: v.color, ...(address ? { address } : {}) };
  const icon = v.icon || guessKind(name);
  if (icon) body.icon = icon;
  if (typeof v.image === "object") body.imageDataUrl = v.image.dataUrl;
  else if (v.image !== "saved") body.image = v.image;
  const res = await fetch("/api/sites", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
  if (!res?.ok) throw new Error(((await res?.json().catch(() => null)) as { error?: string } | null)?.error || "Bild und Zeichen ließen sich nicht speichern.");
  for (const f of v.files) {
    await uploadSiteFile(f.file, name, f.team ? "team" : "lead");
    onFile?.(f.id);
  }
}

const size = (n: number) => (n < 1e6 ? `${Math.max(1, Math.round(n / 1000))} KB` : `${(n / 1e6).toLocaleString("de-DE", { maximumFractionDigits: 1 })} MB`);

export default function SiteLookFields({ name, value: v, savedImage, onChange }: { name: string; value: SiteLookValue; savedImage?: string; onChange: (v: SiteLookValue) => void }) {
  const [look, setLook] = useState(false);
  const [note, setNote] = useState("");
  const pic = useRef<HTMLInputElement>(null);
  const docs = useRef<HTMLInputElement>(null);
  const set = (p: Partial<SiteLookValue>) => onChange({ ...v, ...p });
  const kind = v.icon || guessKind(name);
  const shown = typeof v.image === "object" ? v.image.dataUrl : v.image === "saved" ? savedImage : undefined;

  async function take(f?: File) {
    if (!f) return;
    const d = f.type.startsWith("image/") ? await downscale(f, 1600, 0.82).catch(() => null) : null;
    if (d) { setNote(""); set({ image: { dataUrl: d } }); } else setNote("Dieses Bild geht nicht. Nimm ein anderes Foto.");
  }

  return (
    <div className="slf">
      <div className="slf-cover">
        {shown ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={shown} alt="" />
        ) : (
          <span className="slf-ph"><ObjectIcon name={name || "Objekt"} size={64} plain kind={kind} color={v.color} /><small>{v.image === "none" ? "Ohne Bild" : "Nello sucht ein Bild vom Ort"}</small></span>
        )}
        <div className="slf-acts">
          <button type="button" aria-pressed={v.image === "auto"} onClick={() => set({ image: "auto" })}>Von Nello</button>
          <button type="button" aria-pressed={typeof v.image === "object"} onClick={() => pic.current?.click()}>Eigenes Bild</button>
          <button type="button" aria-pressed={v.image === "none"} onClick={() => set({ image: "none" })}>Ohne Bild</button>
        </div>
        <input ref={pic} type="file" accept="image/*" hidden onChange={(e) => { void take(e.target.files?.[0]); e.target.value = ""; }} />
      </div>

      <button type="button" className="slf-row" aria-expanded={look} onClick={() => setLook(!look)}>
        <ObjectIcon name={name || "Objekt"} size={44} plain kind={kind} color={v.color} />
        <b>Zeichen und Farbe</b>
        <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden className={look ? "is-up" : ""}><path d="M3 5l4 4 4-4" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </button>
      {look && (
        <div className="slf-look">
          <div className="slf-colors" role="radiogroup" aria-label="Farbe">
            {SITE_COLORS.map((c) => <button key={c} type="button" role="radio" aria-checked={v.color.toLowerCase() === c.toLowerCase()} aria-label={c} style={{ background: c }} onClick={() => set({ color: c })} />)}
          </div>
          <div className="slf-kinds" role="radiogroup" aria-label="Zeichen">
            {SITE_KINDS.map((k) => (
              <button key={k.id} type="button" role="radio" aria-checked={kind === k.id} onClick={() => set({ icon: k.id })}><KindIcon kind={k.id} size={26} /><span>{k.title}</span></button>
            ))}
          </div>
        </div>
      )}

      <button type="button" className="slf-row" onClick={() => docs.current?.click()}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icons3d/dokumente.png" alt="" width={40} height={40} />
        <b>Anhänge</b>
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden><path d="M8 2v12M2 8h12" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" /></svg>
      </button>
      <input ref={docs} type="file" multiple hidden onChange={(e) => { const add = [...(e.target.files || [])].map((file) => ({ id: crypto.randomUUID(), file, team: false })); e.target.value = ""; if (add.length) set({ files: [...v.files, ...add] }); }} />
      {v.files.length > 0 && (
        <ul className="slf-files">
          {v.files.map((f) => (
            <li key={f.id}>
              <span><b>{f.file.name}</b><small>{size(f.file.size)}</small></span>
              <button type="button" aria-pressed={f.team} onClick={() => set({ files: v.files.map((x) => (x.id === f.id ? { ...x, team: !x.team } : x)) })}>{f.team ? "Ganzes Team" : "Nur Leitung"}</button>
              <button type="button" aria-label={`${f.file.name} entfernen`} onClick={() => set({ files: v.files.filter((x) => x.id !== f.id) })}><svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden><path d="M2 2l8 8M10 2l-8 8" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" /></svg></button>
            </li>
          ))}
        </ul>
      )}
      {note && <p className="pcs-note">{note}</p>}
    </div>
  );
}

/** Aussehen, wie es gerade gespeichert ist, als Ausgangspunkt zum Bearbeiten. */
export function currentSiteLook(name: string, raw?: { icon?: string; color?: string; imageUrl?: string; imageOff?: boolean }): SiteLookValue {
  return { image: raw?.imageUrl ? "saved" : raw?.imageOff ? "none" : "auto", icon: raw?.icon || "", color: raw?.color || guessColor(name), files: [] };
}
