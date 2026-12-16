"use client";

import PageHero from "./PageHero";
import { EmptyState } from "./UiStates";
import { useCallback, useEffect, useState } from "react";
import ObjectIcon from "./ObjectIcon";
import Sheet from "./Sheet";

/**
 * Schlüsselverwaltung (Stefan, 14.12.2026): je Objekt Anzahl und Halter.
 * Leitung gibt Schlüssel aus und nimmt sie zurück; Mitarbeiter sehen die
 * Schlüssel, die sie halten. Zahlen und Verlauf kommen aus /api/keys.
 */
export const KEYS_EVENT = "schifta:keys";

type KeyEvent = { at: string; action: string; holderName?: string; byName: string };
type SiteKey = { id: string; siteName: string; label: string; holderEmail?: string; holderName?: string; issuedAt?: string; history: KeyEvent[] };
type Data = { role: "lead" | "member"; keys: SiteKey[]; people: { email: string; name: string }[]; sites: string[] };

const date = (iso?: string) => (iso ? new Date(iso).toLocaleDateString("de-DE", { day: "numeric", month: "short" }) : "");

export function KeyIcon({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <circle cx="8" cy="15" r="4.2" />
      <path d="M11 12l8.5-8.5M16 6.5l2.5 2.5M13.5 9l1.8 1.8" />
    </svg>
  );
}

export default function KeysPanel({ site }: { site?: string }) {
  const [data, setData] = useState<Data | null>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [newSite, setNewSite] = useState(site || "");
  const [label, setLabel] = useState("");
  const [count, setCount] = useState(1);
  const [pick, setPick] = useState<string | null>(null);

  const load = useCallback(async () => {
    const r = await fetch("/api/keys", { cache: "no-store" }).catch(() => null);
    if (!r?.ok) return;
    const d = (await r.json().catch(() => null)) as Data | null;
    if (d) {
      setData(d);
      setNewSite((cur) => cur || site || d.sites[0] || "");
    }
  }, [site]);
  useEffect(() => {
    void load();
  }, [load]);

  async function post(body: Record<string, unknown>) {
    setBusy(true);
    setErr("");
    const r = await fetch("/api/keys", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
    setBusy(false);
    if (!r?.ok) {
      const d = await r?.json().catch(() => null);
      setErr(d?.error || "Das hat nicht geklappt. Bitte erneut versuchen.");
      return false;
    }
    await load();
    return true;
  }

  if (!data) return <p className="text-[15px] text-soft">Lädt …</p>;
  const keys = site ? data.keys.filter((k) => k.siteName === site) : data.keys;

  if (data.role === "member") {
    return keys.length === 0 ? (
      <EmptyState title="Du hast gerade keinen Schlüssel." sub="Gibt dir die Leitung einen, steht er hier." icon="schluessel" />
    ) : (
      <ul className="divide-y divide-line">
        {keys.map((k) => (
          <li key={k.id} className="py-3">
            <p className="text-[16px] font-semibold">{k.siteName}</p>
            <p className="text-[14px] text-soft">{k.label}{k.issuedAt ? `, seit ${date(k.issuedAt)}` : ""}</p>
          </li>
        ))}
      </ul>
    );
  }

  const out = keys.filter((k) => k.holderEmail).length;
  const bySite = new Map<string, SiteKey[]>();
  for (const k of keys) bySite.set(k.siteName, [...(bySite.get(k.siteName) || []), k]);

  return (
    <div>
      <PageHero icon="schluessel" title={keys.length === 1 ? "1 Schlüssel" : `${keys.length} Schlüssel`} text={keys.length === 0 ? "Wer hat welchen Schlüssel? Hier siehst du es." : out === 0 ? "Alle hängen im Büro." : `${out} ${out === 1 ? "ist" : "sind"} ausgegeben.`} />
      {[...bySite.entries()].map(([name, list]) => (
        <section key={name} className="ky-board">
          {!site && <h3><ObjectIcon name={name} size={34} plain />{name}</h3>}
          <ul>
            {list.map((k) => (
              <li key={k.id} className={k.holderEmail ? "is-out" : ""}>
                <button type="button" aria-expanded={pick === k.id} disabled={busy} onClick={() => setPick(pick === k.id ? null : k.id)}>
                  <i aria-hidden />
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src="/icons3d/schluessel.png" alt="" aria-hidden />
                  <b>{k.label}</b>
                  <span>{k.holderName ? `${k.holderName.split(" ")[0]}, seit ${date(k.issuedAt)}` : "Im Büro"}</span>
                </button>
              </li>
            ))}
          </ul>
          {list.some((k) => k.id === pick) && (() => {
            const k = list.find((x) => x.id === pick)!;
            return (
              <div className="ky-do">
                <p>{k.holderEmail ? `${k.label} ist bei ${k.holderName}.` : `Wer bekommt ${k.label}?`}</p>
                <div>
                  {k.holderEmail ? (
                    <button type="button" className="is-main" disabled={busy} onClick={async () => { if (await post({ action: "return", id: k.id })) setPick(null); }}>Ist zurück</button>
                  ) : (
                    data.people.map((p) => (
                      <button key={p.email} type="button" disabled={busy} onClick={async () => { if (await post({ action: "issue", id: k.id, email: p.email })) setPick(null); }}>{p.name}</button>
                    ))
                  )}
                </div>
              </div>
            );
          })()}
        </section>
      ))}

      <div className="mt-6 rounded-[22px] bg-fill p-4">
        <p className="text-[16px] font-bold">Schlüssel anlegen</p>
        {!site && (
          <select value={newSite} onChange={(e) => setNewSite(e.target.value)} className="mt-3 h-12 w-full rounded-2xl bg-paper px-4 text-[16px] font-medium">
            {data.sites.map((s) => (<option key={s} value={s}>{s}</option>))}
          </select>
        )}
        <div className="mt-3 flex gap-2">
          <input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Bezeichnung" maxLength={80} className="h-12 min-w-0 flex-1 rounded-2xl bg-paper px-4 text-[16px] font-medium outline-none" />
          <input type="number" inputMode="numeric" min={1} max={20} value={count} onChange={(e) => setCount(Math.max(1, Math.min(20, Number(e.target.value) || 1)))} aria-label="Anzahl" className="h-12 w-16 rounded-2xl bg-paper px-2 text-center text-[16px] font-semibold outline-none" />
        </div>
        <button
          type="button"
          disabled={busy || !(site || newSite)}
          onClick={async () => {
            if (await post({ action: "add", siteName: site || newSite, label, count })) { setLabel(""); setCount(1); }
          }}
          className="mt-3 w-full rounded-full bg-ink py-3 text-[16px] font-semibold text-paper active:scale-[0.98] disabled:opacity-50"
        >
          Anlegen
        </button>
        {err && <p className="mt-2 text-[14px] text-danger">{err}</p>}
      </div>
    </div>
  );
}

/** Sheet für das Dashboard-Icon (öffnet per KEYS_EVENT). */
export function KeysSheetHost() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const on = () => setOpen(true);
    window.addEventListener(KEYS_EVENT, on);
    return () => window.removeEventListener(KEYS_EVENT, on);
  }, []);
  return (
    <Sheet open={open} onClose={() => setOpen(false)} label="Schlüssel">
      <h2 className="mb-3 pr-12 text-[24px] font-extrabold tracking-tight">Schlüssel</h2>
      {open && <KeysPanel />}
    </Sheet>
  );
}
