"use client";

import { useCallback, useEffect, useState } from "react";
import { useT } from "@/lib/i18n/client";

/**
 * Einträge der eigenen KI: sofort oder erst nach Freigabe (Stefan, 26.12.2026, 10:13), wie auf dem iPhone (KiWishes in
 * ConnectorsNativeView.swift). Wartet etwas, steht es hier zum Ansehen, Eintragen oder Verwerfen.
 */
type Wish = { id: string; title: string; lines: string[]; client: string };
type State = { own: "sofort" | "freigabe"; company: "sofort" | "freigabe"; lead: boolean; wishes: Wish[] };

export default function KiWishes({ onlyWaiting = false }: { onlyWaiting?: boolean }) {
  const { t } = useT();
  const [data, setData] = useState<State | null>(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    const r = await fetch("/api/connectors/wishes", { cache: "no-store" }).catch(() => null);
    if (r?.ok) setData(await r.json());
  }, []);
  useEffect(() => {
    void load();
    const on = () => { if (document.visibilityState === "visible") void load(); };
    document.addEventListener("visibilitychange", on);
    window.addEventListener("schifta:notifications", on);
    return () => { document.removeEventListener("visibilitychange", on); window.removeEventListener("schifta:notifications", on); };
  }, [load]);
  async function post(body: Record<string, unknown>, key: string) {
    if (busy) return;
    setBusy(key); setError("");
    const r = await fetch("/api/connectors/wishes", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
    const j = r ? await r.json().catch(() => null) : null;
    setBusy("");
    if (j?.wishes) setData(j);
    if (!r?.ok) { setError(j?.error || t("nf.failed")); if (!j?.wishes) void load(); } else if (body.action === "ja") window.dispatchEvent(new CustomEvent("schifta:shifts-changed"));
  }
  if (!data || (onlyWaiting && !data.wishes.length)) return null;
  const locked = data.company === "freigabe" && !data.lead;
  return (
    <div className="kw">
      {data.wishes.map((w) => (
        <section key={w.id} className="kw-card">
          <p>{t("kw.wants", { who: w.client })}</p>
          <h3>{w.title}</h3>
          {w.lines.length > 0 && <ul>{w.lines.map((l) => <li key={l}>{l}</li>)}</ul>}
          <div className="kw-keys">
            <button type="button" disabled={!!busy} onClick={() => void post({ action: "nein", id: w.id }, w.id)}>{t("kw.no")}</button>
            <button type="button" className="is-main" disabled={!!busy} onClick={() => void post({ action: "ja", id: w.id }, w.id)}>{t("kw.yes")}</button>
          </div>
        </section>
      ))}
      {error && <p className="nf-err" role="alert">{error}</p>}
      {!onlyWaiting && (
        <section className="kw-card">
          <h3>{t("kw.title")}</h3>
          <div className="nb-chips" role="radiogroup" aria-label={t("kw.title")}>
            {(["sofort", "freigabe"] as const).map((m) => <button key={m} type="button" role="radio" aria-checked={data.own === m} aria-pressed={data.own === m} disabled={!!busy || locked} onClick={() => void post({ action: "mode", mode: m }, "mode")}>{t(`kw.${m}`)}</button>)}
          </div>
          <p>{t(data.company === "freigabe" ? "kw.all" : data.own === "freigabe" ? "kw.waits" : "kw.now")}</p>
          {data.lead && (
            <label className="kw-all"><input type="checkbox" checked={data.company === "freigabe"} disabled={!!busy} onChange={(e) => void post({ action: "mode", mode: e.target.checked ? "freigabe" : "sofort", scope: "company" }, "mode")} /><span>{t("kw.forAll")}</span></label>
          )}
        </section>
      )}
    </div>
  );
}
