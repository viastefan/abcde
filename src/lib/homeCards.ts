"use client";

import { useEffect, useState } from "react";

/**
 * Ausblendbare Dashboard-Karten (Stefan, 13.12.2026, 19:30 Uhr):
 * „Deine KIs" und „Erste Schritte" lassen sich wegklicken und in den
 * Einstellungen wieder einschalten. Gemerkt je Gerät.
 */
export type HomeCard = "kis" | "firstSteps";
const KEY = "schifta:home-hidden";
const EVT = "schifta:home-cards";

function read(): HomeCard[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) || "[]");
  } catch {
    return [];
  }
}

export function setHomeCard(id: HomeCard, visible: boolean) {
  const cur = new Set(read());
  if (visible) cur.delete(id);
  else cur.add(id);
  try {
    localStorage.setItem(KEY, JSON.stringify([...cur]));
  } catch {}
  window.dispatchEvent(new Event(EVT));
}

export function useHomeCard(id: HomeCard): [boolean, (v: boolean) => void] {
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    const on = () => setVisible(!read().includes(id));
    on();
    window.addEventListener(EVT, on);
    window.addEventListener("storage", on);
    return () => {
      window.removeEventListener(EVT, on);
      window.removeEventListener("storage", on);
    };
  }, [id]);
  return [visible, (v) => setHomeCard(id, v)];
}
