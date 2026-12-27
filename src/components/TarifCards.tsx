"use client";

/**
 * Tarife (Stefan, 13.12.2026: „Tarife statt Preise, viel moderner, viel
 * weniger Text, in verschiedene Container"). Drei Karten mit eigenem
 * Charakter: Free als ruhige Fläche, Plus leicht blau, Ultra als tiefe
 * Farbfläche. Je Karte nur Name, Preis, ein Satz und drei kurze Stichworte.
 * Preise kommen aus lib/tarif.ts (eine Stelle). Gemeinsam genutzt vom
 * Tarif-Pop-up (Sidebar) und von Einstellungen › Tarife.
 */
import { useCallback, useEffect, useState } from "react";
import ChurnAsk, { type ChurnValue } from "./ChurnAsk";
import { useT } from "@/lib/i18n/client";
import { GARANTIE_EUR, NEUSTART, TARIFE, euro, jahresProMonat, neustartFuer, proKopf, tarifIdOf, ultraRabattFuer, type TarifId } from "@/lib/tarif";

type Stand = { tarif: TarifId; isOwner: boolean; ultraJemals?: boolean; ultraRabattProzent?: number };

const STUFE: Record<TarifId, number> = { free: 0, team: 1, ultra: 2 };

export default function TarifCards({ active = true }: { active?: boolean }) {
  const { t, locale } = useT();
  const [stand, setStand] = useState<Stand | null>(null);
  const [busy, setBusy] = useState<TarifId | null>(null);
  const [note, setNote] = useState("");
  const [bill, setBill] = useState<{ on: boolean; abo: { endsAt?: string; interval?: string } | null }>({ on: false, abo: null });
  const [year, setYear] = useState(false);
  // Wunsch-Garantie: freiwillig, deshalb nie vorausgewählt.
  const [garantie, setGarantie] = useState(false);
  const [garBis, setGarBis] = useState<string | null | undefined>(undefined);
  const [asking, setAsking] = useState(false);
  const [churn, setChurn] = useState<ChurnValue>({ reason: "", note: "" });

  const load = useCallback(async () => {
    const res = await fetch("/api/company", { cache: "no-store" }).catch(() => null);
    if (!res?.ok) return;
    const d = await res.json().catch(() => null);
    if (d?.company) {
      setStand({
        tarif: tarifIdOf(d.company),
        isOwner: Boolean(d.isOwner),
        ultraJemals: d.company.ultraJemals,
        ultraRabattProzent: d.company.ultraRabattProzent,
      });
    }
    const a = await fetch("/api/company/tarif", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    if (a) { setBill({ on: Boolean(a.abrechnung), abo: a.abo }); setGarBis(a.garantie?.aktiv ? a.garantie.bis : null); }
  }, []);

  useEffect(() => {
    if (active) {
      setNote("");
      void load();
    }
  }, [active, load]);

  async function wechseln(ziel: TarifId) {
    setBusy(ziel);
    setNote("");
    const res = await fetch("/api/company/tarif", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(ziel === "free" ? { tarif: ziel, reason: churn.reason, reasonNote: churn.note } : { tarif: ziel, interval: year ? "year" : "month", garantie }),
    }).catch(() => null);
    const d = res ? await res.json().catch(() => null) : null;
    if (res?.ok && typeof d?.url === "string") {
      window.location.assign(d.url);
      return;
    }
    setBusy(null);
    if (res?.ok && d?.endet) {
      setAsking(false);
      setNote(t("tarif.endsLater"));
      void load();
      return;
    }
    if (res?.ok) {
      setAsking(false);
      setChurn({ reason: "", note: "" });
      setNote(ziel === "free" ? t("tarif.backFree") : t("tarif.nowActive", { name: TARIFE[ziel].name }));
      void load();
    } else {
      setNote(d?.error || t("tarif.failed"));
    }
  }

  async function garantieDazu() {
    setBusy("team");
    setNote("");
    const d = await fetch("/api/billing/garantie", { method: "POST" }).then((r) => r.json()).catch(() => null);
    if (d?.url) return window.location.assign(d.url);
    setBusy(null);
    setNote(d?.ok ? t("gar.neu") : d?.error || t("tarif.failed"));
    void load();
  }

  // Eingeladene: Tarif kommt von der Firma, eigenes Plus gilt nur für sie.
  const [own, setOwn] = useState<{ firma: TarifId; gilt: TarifId; eigen: string | null; endet: string | null; preis: number; buchbar: boolean } | null>(null);
  const loadOwn = useCallback(() => {
    void fetch("/api/me/plan", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((d) => d && setOwn(d)).catch(() => undefined);
  }, []);
  useEffect(() => {
    if (active && stand && !stand.isOwner) loadOwn();
  }, [active, stand, loadOwn]);
  async function eigenes(on: boolean) {
    setBusy("team");
    setNote("");
    const d = await fetch("/api/me/plan", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ on }) }).then((r) => r.json()).catch(() => null);
    if (d?.url) return window.location.assign(d.url);
    setBusy(null);
    if (d?.error || !d) setNote(d?.error || t("tarif.failed"));
    loadOwn();
  }

  const [asked, setAsked] = useState(false);
  async function bitten() {
    setBusy("team");
    setNote("");
    const r = await fetch("/api/me/plan", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ask: true }) }).catch(() => null);
    setBusy(null);
    if (r?.ok) setAsked(true);
    else setNote(((await r?.json().catch(() => null)) as { error?: string } | null)?.error || t("tarif.failed"));
  }

  const aktuell: TarifId = stand?.tarif ?? "free";
  const darfWechseln = stand === null || stand.isOwner;

  return (
    <div>
      {own && (
        <section className="tc-mine">
          <b>{own.firma !== "free" ? t("mine.title", { name: TARIFE[own.firma].name }) : own.eigen ? t("mine.ownTitle") : t("mine.freeTitle")}</b>
          <p>{own.firma !== "free" ? t("mine.sub") : own.eigen ? (own.endet ? t("mine.ends", { d: new Date(own.endet).toLocaleDateString("de-DE") }) : t("mine.ownSub")) : t("mine.freeSub")}</p>
          {own.buchbar && !own.eigen && (
            <button type="button" disabled={busy !== null} onClick={() => void eigenes(true)}>{t("mine.book", { p: euro(own.preis) })}</button>
          )}
          {own.firma === "free" && <button type="button" className="is-quiet" disabled={busy !== null || asked} onClick={() => void bitten()}>{t(asked ? "mine.asked" : "mine.ask")}</button>}
          {own.eigen && !own.endet && <button type="button" className="is-quiet" disabled={busy !== null} onClick={() => void eigenes(false)}>{t("mine.cancel")}</button>}
        </section>
      )}
      {bill.on && aktuell === "free" && (
        <div className="tm-seg" role="group">
          <button type="button" aria-pressed={!year} onClick={() => setYear(false)} className={`tm-seg-b ${year ? "" : "is-on"}`}>{t("tarif.monthly")}</button>
          <button type="button" aria-pressed={year} onClick={() => setYear(true)} className={`tm-seg-b ${year ? "is-on" : ""}`}>{t("tarif.yearly")}</button>
        </div>
      )}
      {/* Steht vor den Tarifen, damit man sie vor dem Wechseln sieht. */}
      {stand?.isOwner && garBis === null && aktuell === "free" && (
        <label className="gar-wahl">
          <input type="checkbox" checked={garantie} onChange={(e) => setGarantie(e.target.checked)} />
          <span><b>{t("gar.mit", { p: euro(GARANTIE_EUR) })}</b>{t("gar.mitSub")} <a href="/garantie" target="_blank" rel="noopener">{t("gar.rahmen")}</a></span>
        </label>
      )}
      {/* Über die Firma schon dabei: keine Preise zum Vergleichen, es gibt nichts zu kaufen. */}
      <div className="tc2-grid" hidden={Boolean(own && own.firma !== "free")}>
        {(Object.keys(TARIFE) as TarifId[]).map((id) => {
          const aktiv = aktuell === id;
          const upgrade = STUFE[id] > STUFE[aktuell];
          const voll = id === "free" ? null : year && bill.on && aktuell === "free" ? jahresProMonat(proKopf(id) ?? 0) : proKopf(id);
          const fest = id === "ultra" && aktuell !== "ultra" ? ultraRabattFuer(stand) : 0;
          // Neustarter: wird an der Kasse mit dem Code eingelöst, hier schon eingerechnet gezeigt.
          const neustart = id === "ultra" && aktuell !== "ultra" && !fest ? neustartFuer(stand) : 0;
          const rabatt = id === "ultra" && aktuell !== "ultra" ? fest || neustart : id === "ultra" ? stand?.ultraRabattProzent || 0 : 0;
          const preis = voll === null ? 0 : rabatt ? Math.round(voll * (100 - rabatt)) / 100 : voll;
          return (
            <section key={id} className={`tc2 tc-${id} ${aktiv ? "is-active" : ""}`} style={{ ["--i" as string]: STUFE[id] }}>
              {id === "ultra" && <span aria-hidden className="tc-glow" />}
              <div className="relative flex items-center justify-between gap-3">
                <h3 className="tc2-name">{TARIFE[id].name}</h3>
                {aktiv ? (
                  <span className="tc-badge">
                    <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden>
                      <path d="M2.5 6.2 5 8.6 9.6 3.6" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                    {t("tarif.active")}
                  </span>
                ) : id === "team" ? (
                  <span className="tc-badge">{t("tarif.popular")}</span>
                ) : null}
              </div>
              <p className="tc2-satz relative">{t(`tarif.${id}.satz`)}</p>
              <div className="tc2-pricebox relative">
                <span className="tc2-price">{euro(preis).replace(/\s?€$/, "")}</span>
                <span className="tc2-cur">
                  <b>€</b>
                  {voll !== null ? <span>{t("tarif.perMonth")}</span> : <span>{t("tarif.forever")}</span>}
                </span>
              </div>
              {rabatt > 0 && voll !== null && aktuell !== "ultra" && (
                <p className="tc-was relative">
                  {t("tarif.insteadOf")} <s>{euro(voll)}</s>, {t("tarif.youSave", { n: rabatt })}
                </p>
              )}
              {neustart > 0 && (
                <p className="tc-neu relative">
                  <b>{NEUSTART.code}</b>
                  <span>{t("tarif.neustart", { date: new Date(`${NEUSTART.bis}T12:00:00`).toLocaleDateString(locale, { day: "numeric", month: "long" }) })}</span>
                </p>
              )}
              {id !== "free" && aktuell === "free" && <p className="tc2-satz relative">{t("tarif.setup")}</p>}
              <ul className="tc2-list relative">
                {TARIFE[id].features.slice(0, 4).map((p, fi) => (
                  <li key={p}>
                    <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden>
                      <path d="M4 9.4 7.4 12.6 14 5.6" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                    <span>{t(`tarif.${id}.f${fi}`)}</span>
                  </li>
                ))}
              </ul>
              {upgrade && darfWechseln && (
                <button
                  type="button"
                  onClick={() => void wechseln(id)}
                  disabled={busy !== null}
                  className="tc-btn tc2-btn relative w-full rounded-full font-bold transition active:scale-[0.98] disabled:opacity-50"
                >
                  {busy === id ? t("tarif.wait") : t("tarif.switchTo", { name: TARIFE[id].name })}
                </button>
              )}
              {upgrade && !darfWechseln && <p className="tc2-satz relative mt-5">{t("tarif.adminSwitches")}</p>}
            </section>
          );
        })}
      </div>
      {stand?.isOwner && garBis !== undefined && (aktuell !== "free" || garBis) && (
        <section className="gar-karte">
          <span><b>{t("gar.titel")}</b>{garBis ? t("gar.aktiv", { d: new Date(garBis).toLocaleDateString(locale, { day: "numeric", month: "long", year: "numeric" }) }) : t("gar.werb", { p: euro(GARANTIE_EUR) })} <a href="/garantie" target="_blank" rel="noopener">{t("gar.rahmen")}</a></span>
          {!garBis && <button type="button" disabled={busy !== null} onClick={() => void garantieDazu()}>{t("gar.dazu")}</button>}
        </section>
      )}
      {stand?.isOwner && stand.tarif !== "free" && !asking && (
        <button
          type="button"
          onClick={() => setAsking(true)}
          disabled={busy !== null}
          className="mx-auto mt-4 block py-2 text-[14px] font-semibold text-soft transition hover:text-ink disabled:opacity-50"
        >
          {t("tarif.switchTo", { name: "Free" })}
        </button>
      )}
      {stand?.isOwner && stand.tarif !== "free" && asking && (
        <div className="mt-6 px-1 animate-rise">
          <ChurnAsk value={churn} onChange={setChurn} />
          <button
            type="button"
            onClick={() => void wechseln("free")}
            disabled={busy !== null}
            className="mt-5 w-full rounded-full bg-ink py-3 text-[15px] font-bold text-paper transition active:scale-[0.99] disabled:opacity-50"
          >
            {busy === "free" ? t("tarif.wait") : t("tarif.switchTo", { name: "Free" })}
          </button>
          <button
            type="button"
            onClick={() => {
              setAsking(false);
              setChurn({ reason: "", note: "" });
            }}
            className="mt-1 block w-full py-2.5 text-[14.5px] font-semibold text-soft transition hover:text-ink"
          >
            {t("tarif.keep", { name: TARIFE[aktuell].name })}
          </button>
        </div>
      )}
      {bill.abo && (
        <button
          type="button"
          className="mx-auto mt-5 block rounded-full bg-fill px-6 py-3 text-[16px] font-bold transition active:scale-95"
          onClick={async () => {
            const d = await fetch("/api/billing/portal", { method: "POST" }).then((r) => r.json()).catch(() => null);
            if (d?.url) window.location.assign(d.url);
            else setNote(d?.error || t("tarif.failed"));
          }}
        >
          {t("tarif.bills")}
        </button>
      )}
      {note && <p className="mt-3 text-center text-[15px] font-semibold text-ink">{note}</p>}
    </div>
  );
}
