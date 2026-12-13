"use client";

import { useEffect, useState, type InputHTMLAttributes } from "react";

/**
 * Uhrzeit- und Datumsfelder (13.12.2026): Angezeigt wird IMMER deutsch,
 * 24 Stunden („08:00“, „14.12.2026“), nie „08:00 AM“ und nie abgeschnitten,
 * egal welche Region das Gerät hat. Darüber liegt unsichtbar das native
 * Feld, ein Tipp öffnet also weiter den Picker des Geräts.
 */
type Props = Omit<InputHTMLAttributes<HTMLInputElement>, "type">;

function useMirror(value: Props["value"], defaultValue: Props["defaultValue"]) {
  const [v, setV] = useState(String(value ?? defaultValue ?? ""));
  useEffect(() => {
    if (value !== undefined) setV(String(value ?? ""));
  }, [value]);
  return [v, setV] as const;
}

function Field({ kind, className = "", style, value, defaultValue, onChange, placeholder, ...rest }: Props & { kind: "time" | "date" }) {
  const [v, setV] = useMirror(value, defaultValue);
  const shown =
    kind === "time"
      ? v.slice(0, 5)
      : v
        ? new Date(`${v}T12:00:00`).toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" })
        : "";
  return (
    <span className={`tf ${className}`} style={style}>
      <span className={`tf-v ${shown ? "" : "is-empty"}`}>{shown || placeholder || (kind === "time" ? "--:--" : "TT.MM.JJJJ")}</span>
      <input
        {...rest}
        type={kind}
        lang="de-DE"
        {...(value !== undefined ? { value } : { defaultValue })}
        onChange={(e) => {
          setV(e.target.value);
          onChange?.(e);
        }}
        className="tf-in"
      />
    </span>
  );
}

export function TimeInput(props: Props) {
  return <Field kind="time" {...props} />;
}

export function DateInput(props: Props) {
  return <Field kind="date" {...props} />;
}
