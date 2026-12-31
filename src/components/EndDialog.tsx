"use client";

/**
 * Wenn etwas endet (Stefan, 30.12.2026, 05:17; am iPhone `Views/EndSheet.swift`): ein Objekt wird beendet oder der Zugang
 * einer Person. Erst die Vorschau (`site.impact` / `member.impact`): was hängt daran? Dann die Wahl, was mit den geplanten
 * Einsätzen geschieht: absagen oder verlegen. Gearbeitete Zeiten und Protokolle bleiben bei der Firma.
 * Das Fenster beendet keinen Arbeitsvertrag; das steht dabei.
 */
import { useEffect, useState } from "react";
import Sheet from "./Sheet";
import { useT } from "@/lib/i18n/client";

export type EndWhat = { kind: "site"; id: string; name: string } | { kind: "member"; email: string; name: string };
type Person = { email: string; name: string; entries?: number };
type Impact = { entries: number; people?: Person[]; running?: Person[] };

export default function EndDialog({
  what,
  heirs = [],
  onClose,
  onDone,
}: {
  what: EndWhat | null;
  /** Kolleginnen und Kollegen, die Einsätze übernehmen können (nur bei einer Person). */
  heirs?: { email: string; name: string }[];
  onClose: () => void;
  onDone: (data: Record<string, unknown>) => void;
}) {
  const { t } = useT();
  const [impact, setImpact] = useState<Impact | null>(null);
  const [others, setOthers] = useState<string[]>([]);
  const [move, setMove] = useState(false);
  const [target, setTarget] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const key = what ? (what.kind === "site" ? `s:${what.id}` : `m:${what.email}`) : "";

  useEffect(() => {
    if (!what) return;
    let off = false;
    setImpact(null);
    setOthers([]);
    setMove(false);
    setTarget("");
    setError("");
    const body = what.kind === "site" ? { action: "site.impact", siteId: what.id } : { action: "member.impact", email: what.email };
    fetch("/api/company", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
      .then(async (res) => ({ ok: res.ok, data: await res.json().catch(() => ({})) }))
      .then(({ ok, data }) => {
        if (off) return;
        if (!ok) return setError(data.error || t("end.fail"));
        setImpact(data.impact);
        setOthers(data.others || []);
      })
      .catch(() => !off && setError(t("end.fail")));
    return () => {
      off = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const site = what?.kind === "site";
  const running = impact?.running || [];
  const count = impact?.entries || 0;
  const targets = site ? others.map((o) => ({ id: o, title: o })) : heirs.map((h) => ({ id: h.email, title: h.name }));
  const ready = Boolean(impact) && running.length === 0 && (!move || Boolean(target)) && !busy;

  async function send() {
    if (!what || !ready) return;
    setBusy(true);
    setError("");
    const plan = move ? { mode: "move", to: target } : { mode: "cancel" };
    const body = what.kind === "site" ? { action: "site.remove", siteId: what.id, plan } : { action: "member.remove", email: what.email, plan };
    const res = await fetch("/api/company", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
    const data = res ? await res.json().catch(() => ({})) : {};
    setBusy(false);
    if (!res?.ok) return setError(data.error || t("end.fail"));
    onDone(data);
    onClose();
  }

  const chip = (on: boolean) => `rounded-full px-4 py-2 text-[15px] font-semibold transition ${on ? "bg-[#4b9bf0]/15 text-[var(--color-link)]" : "bg-fill text-ink"}`;
  const title = site ? t("end.site") : t("end.member");

  return (
    <Sheet open={Boolean(what)} onClose={onClose} label={title}>
      {what && (
        <div className="flex flex-col gap-4 pb-4 pt-1">
          <h3 className="pr-12 text-[24px] font-extrabold leading-tight tracking-tight">{title}</h3>
          <p className="truncate text-[18px] font-bold">{what.name}</p>

          {!impact && !error ? (
            <p className="text-[15px] font-medium text-soft">{t("end.wait")}</p>
          ) : running.length > 0 ? (
            <p className="rounded-2xl bg-danger/10 px-4 py-3 text-[15px] font-semibold text-danger">{t("end.running", { names: running.map((r) => r.name).join(", ") })}</p>
          ) : impact && count === 0 ? (
            <p className="rounded-2xl bg-fill px-4 py-3 text-[15px] font-medium text-soft">{t("end.none")}</p>
          ) : impact ? (
            <div className="flex flex-col gap-3">
              <p className="text-[16px] font-semibold">{count === 1 ? t("end.one") : t("end.many", { n: count })}</p>
              {site && (impact.people || []).length > 0 && <p className="text-[15px] font-medium text-soft">{(impact.people || []).map((p) => p.name).join(", ")}</p>}
              <div className="flex flex-wrap gap-2">
                <button type="button" className={chip(!move)} onClick={() => setMove(false)}>{t("end.cancel")}</button>
                {targets.length > 0 && <button type="button" className={chip(move)} onClick={() => setMove(true)}>{t("end.move")}</button>}
              </div>
              {move && (
                <>
                  <p className="text-[14px] font-medium text-soft">{site ? t("end.toSite") : t("end.toPerson")}</p>
                  <div className="flex flex-wrap gap-2">
                    {targets.map((x) => (
                      <button key={x.id} type="button" className={chip(target === x.id)} onClick={() => setTarget(x.id)}>{x.title}</button>
                    ))}
                  </div>
                </>
              )}
            </div>
          ) : null}

          <p className="rounded-2xl bg-fill px-4 py-3 text-[15px] font-medium text-soft">{t("end.keeps")}</p>
          {!site && <p className="rounded-2xl bg-fill px-4 py-3 text-[15px] font-medium text-soft">{t("end.notice")}</p>}
          {error && <p className="rounded-2xl bg-danger/10 px-4 py-3 text-[15px] font-semibold text-danger">{error}</p>}

          <div className="flex gap-2.5">
            <button type="button" onClick={onClose} className="h-12 flex-1 rounded-full bg-fill text-[16px] font-semibold">{t("common.cancel")}</button>
            <button type="button" disabled={!ready} onClick={() => void send()} className="h-12 flex-1 rounded-full bg-primary px-5 text-[16px] font-bold text-white transition active:scale-[0.98] disabled:opacity-50">{title}</button>
          </div>
        </div>
      )}
    </Sheet>
  );
}
