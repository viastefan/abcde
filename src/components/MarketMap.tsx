"use client";

/** Google-Karte mit Umkreis und Preisen. Gezeichnet wird in public/market-map.js, auch fürs iPhone. */
import { useEffect, useRef, useState } from "react";

export type MapPin = { id: string; lat: number; lng: number; label: string; title: string; color: string; top?: boolean; fresh?: boolean };
type Data = { lat: number; lng: number; km: number; dark: boolean; key: string; avatar?: string; initials: string; pins: MapPin[] };
type Handle = { update: (d: Data) => void; destroy: () => void };
declare global { interface Window { SchiftaMap?: (el: HTMLElement, onPick: (id: string) => void) => Handle } }

let script: Promise<void> | null = null;
const loadScript = () => (script ??= new Promise((ok) => {
  if (window.SchiftaMap) return ok();
  const s = document.createElement("script");
  s.src = "/market-map.js?v=2"; s.onload = () => ok(); s.onerror = () => { script = null; };
  document.head.appendChild(s);
}));

export default function MarketMap({ onPick, ...d }: Omit<Data, "dark" | "key"> & { onPick: (id: string) => void }) {
  const el = useRef<HTMLDivElement>(null), map = useRef<Handle | null>(null), pick = useRef(onPick);
  const [key, setKey] = useState<string | null>(null);
  const [dark, setDark] = useState(false);
  pick.current = onPick;
  useEffect(() => {
    let off = false;
    void Promise.all([loadScript(), fetch("/api/maps/config").then((r) => (r.ok ? r.json() : null)).catch(() => null)]).then(([, c]) => {
      if (off || !el.current || !window.SchiftaMap) return;
      map.current = window.SchiftaMap(el.current, (id) => pick.current(id));
      setKey(c?.available ? String(c.key) : "");
    });
    const look = () => setDark(document.documentElement.classList.contains("dark"));
    look();
    const mo = new MutationObserver(look);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => { off = true; mo.disconnect(); map.current?.destroy(); map.current = null; };
  }, []);
  const sig = JSON.stringify(d);
  useEffect(() => { if (key !== null) map.current?.update({ ...(JSON.parse(sig) as typeof d), dark, key }); }, [sig, dark, key]);
  return <div ref={el} className="mk-map" />;
}
