"use client";

import { useState } from "react";
import { joinPhone, PHONE_CODES, splitPhone } from "@/lib/phone";
import { activeRegion, countryName, type Country } from "@/lib/region";

/** Nummer mit Vorwahl davor; nach außen geht immer die volle Nummer. */
export default function PhoneInput({ value, onChange, onDone, label, placeholder, disabled, autoComplete }: { value: string; onChange: (full: string) => void; /** Feld verlassen oder Land gewechselt. */ onDone?: (full: string) => void; label: string; placeholder?: string; disabled?: boolean; autoComplete?: string }) {
  const [picked, setPicked] = useState<Country | null>(null);
  const { country, rest } = splitPhone(value, picked || activeRegion().country);
  return (
    <span className="tel">
      <span className="tel-code">
        <b aria-hidden>{PHONE_CODES.find((c) => c.id === country)?.code || "+"}</b>
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m6 9 6 6 6-6" /></svg>
        <select
          aria-label="Vorwahl"
          value={country || ""}
          disabled={disabled}
          onChange={(e) => {
            const c = e.target.value as Country;
            setPicked(c);
            const full = joinPhone(c, country ? rest : "");
            onChange(full);
            if (rest) onDone?.(full);
          }}
        >
          {!country && <option value="">+</option>}
          {PHONE_CODES.map((c) => <option key={c.id} value={c.id}>{`${countryName(c.id)} ${c.code}`}</option>)}
        </select>
      </span>
      <input
        type="tel"
        inputMode="tel"
        aria-label={label}
        value={rest}
        placeholder={placeholder}
        disabled={disabled}
        autoComplete={autoComplete}
        onChange={(e) => {
          const now = splitPhone(e.target.value, country || picked || activeRegion().country);
          if (now.country) setPicked(now.country);
          onChange(now.country ? joinPhone(now.country, now.rest) : now.rest);
        }}
        onBlur={() => onDone?.(value)}
        onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
      />
    </span>
  );
}
