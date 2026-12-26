"use client";

/**
 * Aussehen eines Objekts, überall gleich wie in der App (Stefan, 15.12.2026):
 * Farbe und Foto kommen aus /api/sites (dort gewählt), sonst wird die Farbe
 * aus dem Namen erraten — dieselben Regeln wie SiteIcons.swift, damit ein
 * Objekt auf Handy, Desktop und im Web dieselbe Farbe trägt.
 */
import { useEffect, useState } from "react";

export type SiteLook = { color: string; imageUrl?: string; address?: string; icon?: string };
type Raw = { imageOff?: boolean; color?: string; icon?: string; imageUrl?: string; address?: string };

const KINDS: [string, string, string[]][] = [
  ["praxis", "#0A60E8", ["praxis", "arzt", "dr.", "zahn", "physio", "therap"]],
  ["klinik", "#16307A", ["klinik", "krankenhaus", "pflege", "senioren"]],
  ["fitness", "#3F6FB5", ["fitness", "gym", "injoy", "sport", "studio", "mcfit"]],
  ["schule", "#5B5BD6", ["schule", "uni", "akademie", "gymnasium"]],
  ["kita", "#E25C9B", ["kita", "kindergarten", "krippe", "hort"]],
  ["hotel", "#8E5CE6", ["hotel", "pension", "gästehaus", "hostel"]],
  ["gastro", "#D69A1E", ["restaurant", "café", "cafe", "gasthof", "bistro", "bar ", "bäckerei", "kantine"]],
  ["laden", "#805507", ["laden", "shop", "markt", "boutique", "store", "apotheke"]],
  ["lager", "#5f6f86", ["lager", "halle", "logistik", "cargo"]],
  ["treppenhaus", "#6B7280", ["treppenhaus", "stiege"]],
  ["wohnen", "#906008", ["wohnung", "haus", "villa", "wohnanlage", "whg"]],
  ["bank", "#6b685e", ["bank", "sparkasse", "versicherung"]],
  ["auto", "#3A4A5C", ["auto", "kfz"]],
  ["werkstatt", "#4a5568", ["werkstatt", "handwerk"]],
  ["kirche", "#8A7A64", ["kirche", "rathaus", "amt", "gemeinde"]],
  ["buero", "#0A60E8", ["büro", "buero", "office", "kanzlei", "agentur", "gmbh"]],
];
/** Zum Auswählen, gleiche Kennungen und Reihenfolge wie SiteIconKind.all (SiteIcons.swift). */
export const SITE_KINDS: { id: string; title: string }[] = [
  ["praxis", "Praxis"], ["klinik", "Klinik"], ["buero", "Büro"], ["fitness", "Fitness"], ["schule", "Schule"], ["kita", "Kita"], ["hotel", "Hotel"], ["gastro", "Gastro"], ["laden", "Laden"],
  ["lager", "Lager"], ["wohnen", "Wohnen"], ["treppenhaus", "Treppenhaus"], ["bank", "Bank"], ["auto", "Autohaus"], ["werkstatt", "Werkstatt"], ["kirche", "Öffentlich"], ["sonst", "Sonstiges"],
].map(([id, title]) => ({ id, title }));
/** Suchwort für /api/object-icon je Zeichen. */
export const KIND_WORD: Record<string, string> = { praxis: "praxis", klinik: "klinik", buero: "büro", fitness: "fitness", schule: "schule", kita: "kita", hotel: "hotel", gastro: "restaurant", laden: "laden", lager: "lager", wohnen: "wohnhaus", treppenhaus: "treppenhaus", bank: "bank", auto: "autohaus", werkstatt: "werkstatt", kirche: "rathaus", sonst: "gebäude" };
/** Farben zur Auswahl (SiteIconStore.palette). */
export const SITE_COLORS = ["#3A4A5C", "#2F7DE1", "#805507", "#906008", "#8E5CE6", "#E25C9B", "#D69A1E", "#E0483A", "#5B5BD6", "#7c8896"];
/** Zeichen aus dem Namen, leer wenn nichts passt. */
export function guessKind(name: string): string {
  const n = name.trim().toLowerCase();
  return (n && KINDS.find(([, , words]) => words.some((w) => n.includes(w)))?.[0]) || "";
}
/** Was für ein Objekt gespeichert ist (für das Bearbeiten). */
export const savedSiteLook = async (name: string) => { refreshSiteLooks(); return (await load()).get(key(name)); };
const REST = ["#2F7DE1", "#8E5CE6", "#805507", "#E25C9B", "#D69A1E", "#906008", "#5B5BD6"];
/** Ohne Objekt: Kupfer, wie die Schicht-Karte der App. */
export const NO_SITE_COLOR = "#2A2826";

export function guessColor(name: string): string {
  const n = name.trim().toLowerCase();
  if (!n) return NO_SITE_COLOR;
  for (const [, color, words] of KINDS) if (words.some((w) => n.includes(w))) return color;
  let h = 0;
  for (const ch of n) h = (h * 31 + (ch.codePointAt(0) || 0)) & 0xffff;
  return REST[h % REST.length];
}

const key = (s: string) =>
  s
    .toLowerCase()
    .replace(/ä/g, "ae")
    .replace(/ö/g, "oe")
    .replace(/ü/g, "ue")
    .replace(/ß/g, "ss")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

let cache: Map<string, Raw> | null = null;
let inflight: Promise<Map<string, Raw>> | null = null;
const CHANGED = "schifta:site-look";
let wired = false;

function load(): Promise<Map<string, Raw>> {
  if (!wired) {
    wired = true;
    window.addEventListener("schifta:sites-changed", refreshSiteLooks);
    window.addEventListener("schifta:company-changed", refreshSiteLooks);
  }
  if (cache) return Promise.resolve(cache);
  if (!inflight)
    inflight = fetch("/api/sites", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { sites: [] }))
      .then((d: { sites?: (Raw & { name: string })[] }) => {
        cache = new Map((d.sites || []).map((s) => [key(s.name), s]));
        return cache;
      })
      .catch(() => new Map<string, Raw>())
      .finally(() => {
        inflight = null;
      });
  return inflight;
}

/** Nach dem Ändern eines Objekts: neu laden und alle Zeichen auffrischen. */
export function refreshSiteLooks() {
  cache = null;
  void load().then(() => window.dispatchEvent(new Event(CHANGED)));
}

function lookOf(name: string | undefined, m: Map<string, Raw> | null): SiteLook {
  const raw = name ? m?.get(key(name)) : undefined;
  const byIcon = raw?.icon ? KINDS.find(([id]) => id === raw.icon)?.[1] : undefined;
  return { color: raw?.color || byIcon || (name ? guessColor(name) : NO_SITE_COLOR), imageUrl: raw?.imageUrl, address: raw?.address, icon: raw?.icon };
}

export function useSiteLook(name?: string): SiteLook {
  const [look, setLook] = useState<SiteLook>(() => lookOf(name, cache));
  useEffect(() => {
    let live = true;
    const read = () => {
      setLook(lookOf(name, cache));
      void load().then((m) => {
        if (live) setLook(lookOf(name, m));
      });
    };
    read();
    window.addEventListener(CHANGED, read);
    return () => {
      live = false;
      window.removeEventListener(CHANGED, read);
    };
  }, [name]);
  return look;
}

/** Farben mehrerer Objekte auf einmal (Kalender, Tageslisten). */
export function useSiteColors(): (name?: string) => string {
  const [, bump] = useState(0);
  useEffect(() => {
    let live = true;
    void load().then(() => live && bump((n) => n + 1));
    const on = () => bump((n) => n + 1);
    window.addEventListener(CHANGED, on);
    return () => {
      live = false;
      window.removeEventListener(CHANGED, on);
    };
  }, []);
  return (name) => lookOf(name, cache).color;
}
