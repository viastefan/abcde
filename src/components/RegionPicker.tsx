"use client";

import { useState } from "react";
import { choicesOf, COUNTRIES, type Region } from "@/lib/region";

/** Fahne als Form, damit sie auf jedem Gerät gleich aussieht. */
export function Flag({ c }: { c: Region["country"] }) {
  return <span className={`rg-flag is-${c}`} aria-hidden />;
}

/**
 * Land und Bundesland oder Kanton wählen (Stefan, 15.12.2026): drei Fahnen,
 * darunter die Regionen zum Antippen. „Standort nutzen" fragt erst nach Tipp.
 */
export default function RegionPicker({ value, onChange }: { value: Region | null; onChange: (r: Region) => void }) {
  const [country, setCountry] = useState<Region["country"] | null>(value?.country || null);
  const [hint, setHint] = useState("");
  const [busy, setBusy] = useState(false);
  const c = value?.country || country;

  function locate() {
    if (!navigator.geolocation) return setHint("Dein Gerät gibt keinen Standort her. Wähle bitte selbst.");
    setBusy(true);
    setHint("");
    navigator.geolocation.getCurrentPosition(
      async (p) => {
        const d = await fetch(`/api/region?lat=${p.coords.latitude.toFixed(3)}&lng=${p.coords.longitude.toFixed(3)}`).then((r) => r.json()).catch(() => null);
        setBusy(false);
        if (d?.suggestion) {
          setCountry(d.suggestion.country);
          onChange(d.suggestion);
        } else setHint("Hier kenne ich keine Region. Wähle bitte selbst.");
      },
      () => { setBusy(false); setHint("Ohne Freigabe geht das nicht. Wähle bitte selbst."); },
      { maximumAge: 600_000, timeout: 9000 },
    );
  }

  return (
    <div className="rg">
      <div className="rg-lands" role="radiogroup" aria-label="Land">
        {COUNTRIES.map((x) => (
          <button key={x.id} type="button" role="radio" aria-checked={c === x.id} onClick={() => { setCountry(x.id); if (value?.country !== x.id) onChange({ country: x.id, state: "" }); }}>
            <Flag c={x.id} />
            <b>{x.name}</b>
          </button>
        ))}
      </div>
      {c && (
        <>
          <p className="rg-l">{COUNTRIES.find((x) => x.id === c)!.stateWord}</p>
          <div className="rg-states" role="radiogroup" aria-label={COUNTRIES.find((x) => x.id === c)!.stateWord}>
            {choicesOf(c).map(([id, name]) => (
              <button key={id} type="button" role="radio" aria-checked={value?.country === c && value.state === id} onClick={() => onChange({ country: c, state: id })}>{name}</button>
            ))}
          </div>
        </>
      )}
      <button type="button" className="rg-here" onClick={locate} disabled={busy}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden><path d="M20.5 3.5 3.8 10.6c-.9.4-.8 1.6.1 1.9l6.3 1.6 1.6 6.3c.3.9 1.5 1 1.9.1z" /></svg>
        {busy ? "Einen Moment …" : "Standort nutzen"}
      </button>
      {hint && <p className="rg-hint">{hint}</p>}
    </div>
  );
}
