"use client";

/**
 * Niemand im Team frei? Hier steht gleich, wer im Marktplatz einspringen könnte
 * (Stefan, 16.12.2026). `auto`: sucht von selbst. Sonst erst auf Tipp.
 * Gefragt wird nur mit einem Tipp der Leitung, zusagen muss die Person selbst.
 */
import { useCallback, useEffect, useState } from "react";
import { useT } from "@/lib/i18n/client";
import type { MarketData, PersonPublic } from "@/lib/market-data";
import MarketPost, { type CoverNeed } from "./MarketPost";
import { PersonRow } from "./MarketView";
import Sheet from "./Sheet";

export default function MarketCover({ need, auto, onDone }: { need: CoverNeed; auto: boolean; onDone: () => void }) {
  const { t } = useT();
  const [people, setPeople] = useState<PersonPublic[] | null>(null);
  const [post, setPost] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const { site, date, start, end } = need;
  const find = useCallback(async () => {
    const r = await fetch(`/api/market?${new URLSearchParams({ cover: "1", site, date, start, end })}`, { cache: "no-store" }).catch(() => null);
    const list = r?.ok ? (((await r.json()).people || []) as PersonPublic[]).slice(0, 3) : [];
    setPeople(list);
  }, [site, date, start, end]);
  useEffect(() => { if (auto) void find(); }, [auto, find]);
  const call = async (body: Record<string, unknown>): Promise<MarketData | null> => {
    setBusy(true);
    setErr("");
    const r = await fetch("/api/market", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
    const d = r ? await r.json().catch(() => null) : null;
    setBusy(false);
    if (!r?.ok) { setErr(d?.error || t("sd.failed")); return null; }
    return d;
  };
  return (
    <div className="mk-cover">
      {people && (
        <>
          <p><b>{t("ap.market")}</b>{people.length ? t("ap.marketFound", { n: people.length }) : t("ap.marketNone")}</p>
          {people.length > 0 && <ul className="mk-people">{people.map((p) => <PersonRow key={p.key} p={p} small />)}</ul>}
        </>
      )}
      <button type="button" onClick={async () => { if (!people) await find(); setPost(true); }}>{people?.length ? t("mk.pp.ask") : t("ap.marketGo")}</button>
      <Sheet open={post} onClose={() => { setErr(""); setPost(false); }} label={t("mk.post")}>{post && <MarketPost call={call} busy={busy} err={err} ask={people || []} cover={need} onDone={() => { setPost(false); onDone(); }} />}</Sheet>
    </div>
  );
}
