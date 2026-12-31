"use client";

import { useCallback, useEffect, useState } from "react";
import { useT } from "@/lib/i18n/client";
import { everyActive } from "@/lib/active";
import { farText } from "./FarStart";

/**
 * Leitung: Wer möchte starten, steht aber nicht am Objekt? (lib/startgate, Stefan 29.12.2026)
 * Eine Karte je Bitte, mit Grund und Entfernung. „Freigeben" gilt einmal, „Punkt übernehmen" stellt das Objekt richtig.
 */
type Row = { id: string; userName: string; site: string; whyText: string; note?: string; distanceM?: number; canPin?: boolean };

export default function StartReleases() {
  const { t } = useT();
  const [rows, setRows] = useState<Row[]>([]);
  const [busy, setBusy] = useState("");
  const [fail, setFail] = useState("");
  const load = useCallback(async () => {
    const r = await fetch("/api/shifts/release", { cache: "no-store" }).catch(() => null);
    if (r?.ok) setRows(((await r.json()).open || []) as Row[]);
  }, []);
  useEffect(() => {
    void load();
    const on = () => { if (document.visibilityState === "visible") void load(); };
    document.addEventListener("visibilitychange", on);
    window.addEventListener("schifta:notifications", on);
    const id = everyActive(() => void load(), 30_000);
    return () => { document.removeEventListener("visibilitychange", on); window.removeEventListener("schifta:notifications", on); window.clearInterval(id); };
  }, [load]);
  async function decide(id: string, ok: boolean, pin = false) {
    if (busy) return;
    setBusy(id); setFail("");
    const r = await fetch("/api/shifts/release", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, ok, pin }) }).catch(() => null);
    setBusy("");
    if (!r?.ok && r?.status !== 409) setFail(((r ? await r.json().catch(() => null) : null) as { error?: string } | null)?.error || t("weit.fail"));
    void load();
  }
  if (!rows.length) return null;
  return (
    <div className="kw">
      {rows.map((w) => (
        <section key={w.id} className="kw-card">
          <p>{[w.site, w.distanceM ? t("wo.away", { d: farText(w.distanceM) }) : ""].filter(Boolean).join(", ")}</p>
          <h3>{t("weit.l.title", { name: w.userName.split(" ")[0] })}</h3>
          <ul><li>{w.note ? `${w.whyText}: ${w.note}` : w.whyText}</li></ul>
          <div className="kw-keys kw-weit">
            <button type="button" disabled={!!busy} onClick={() => void decide(w.id, false)}>{t("weit.l.no")}</button>
            {w.canPin
              ? <button type="button" className="is-main" disabled={!!busy} onClick={() => void decide(w.id, true, true)}>{t("weit.l.pin")}</button>
              : <button type="button" className="is-main" disabled={!!busy} onClick={() => void decide(w.id, true)}>{t("weit.l.yes")}</button>}
          </div>
          {w.canPin && <button type="button" className="kw-mehr" disabled={!!busy} onClick={() => void decide(w.id, true)}>{t("weit.l.once")}</button>}
        </section>
      ))}
      {fail && <p className="nf-err" role="alert">{fail}</p>}
    </div>
  );
}
