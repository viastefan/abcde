"use client";

/** Raum-Schilder für die Leitung (Stefan, 28.12.2026): anlegen, drucken, austauschen, abschalten. Regeln: lib/signs.ts. */
import { useCallback, useEffect, useState } from "react";
import qrcode from "qrcode-generator";
import { useT } from "@/lib/i18n/client";
import NativeConfirm from "./NativeConfirm";
import Sheet from "./Sheet";

type Signs = { on: boolean; show: boolean; rooms: { id: string; name: string; code: string | null }[] };

/** Das Schild im Kleinen, mit echtem Code. */
function Vorschau({ room, site, code }: { room: string; site: string; code: string }) {
  const q = qrcode(0, "M"); q.addData(`https://www.stundello.de/r/${code}`); q.make();
  const n = q.getModuleCount(); let d = "";
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c} ${r}h1v1h-1z`;
  return (
    <div className="rs-schild" aria-hidden>
      <b style={{ ["--n" as string]: Math.max(12, room.length) }}>{room}</b><span>{site}</span>
      <svg viewBox={`0 0 ${n} ${n}`} shapeRendering="crispEdges"><path d={d} fill="#141414" /></svg>
      <b>Etwas nicht in Ordnung?</b><span>Scannen und melden.</span>
    </div>
  );
}

export default function RoomSigns({ site, count }: { site: string; count: number }) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const [d, setD] = useState<Signs | null>(null);
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const [ask, setAsk] = useState<{ id?: string; name?: string } | null>(null);

  const load = useCallback(async () => {
    const r = await fetch(`/api/signs?site=${encodeURIComponent(site)}`, { cache: "no-store" }).catch(() => null);
    if (r?.ok) setD(await r.json());
  }, [site]);
  useEffect(() => void load(), [load, count]);

  async function act(key: string, body: Record<string, unknown>) {
    if (busy) return;
    setBusy(key); setErr("");
    const r = await fetch("/api/signs", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ site, ...body }) }).catch(() => null);
    const j = await r?.json().catch(() => null);
    setBusy("");
    if (r?.ok) setD(j); else setErr(j?.error || t("rs.fail"));
  }
  const pdf = (size: string, room?: string) => `/api/signs?site=${encodeURIComponent(site)}&pdf=${size}${room ? `&room=${encodeURIComponent(room)}` : ""}`;
  const first = d?.rooms.find((r) => r.code), missing = d?.on ? d.rooms.filter((r) => !r.code).length : 0;
  if (!d || !count) return null;

  return (
    <>
      <button type="button" className="rs-start" onClick={() => setOpen(true)}>
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><rect x="4" y="4" width="6" height="6" rx="1.6" /><rect x="14" y="4" width="6" height="6" rx="1.6" /><rect x="4" y="14" width="6" height="6" rx="1.6" /><path d="M14 14h2v2M20 14v.01M14 20h.01M17.500 17.500H20V20" /></svg>
        <span><b>{t("rsl.open")}</b>{t("rsl.openSub")}</span>
      </button>

      <Sheet open={open} onClose={() => setOpen(false)} label={t("rsl.title")} size="lg">
        <div className="rs">
          <h2>{t("rsl.title")}</h2>
          <p>{t("rsl.text")}</p>
          <div className="rs-kopf">
            <Vorschau room={first?.name || d.rooms[0]?.name || ""} site={site} code={first?.code || "BEISPIEL22"} />
            <dl>
              {(["a", "b", "c"] as const).map((k) => <div key={k}><dt>{t(`rsl.${k}`)}</dt><dd>{t(`rsl.${k}Text`)}</dd></div>)}
            </dl>
          </div>
          {!d.on ? (
            <button type="button" className="rs-go" disabled={busy !== ""} onClick={() => void act("on", { action: "on" })}>{t("rsl.make")}</button>
          ) : (
            <>
              <div className="rs-druck">
                <a className="ist-blau" href={pdf("schild")} download><b>{t("rsl.big")}</b><span>{t("rsl.bigSub")}</span></a>
                <a href={pdf("aufkleber")} download><b>{t("rsl.small")}</b><span>{t("rsl.smallSub")}</span></a>
              </div>
              {missing > 0 && <div className="rs-zeile is-hint"><span><b>{missing === 1 ? t("rsl.missingOne") : t("rsl.missing", { n: missing })}</b></span><button type="button" disabled={busy !== ""} onClick={() => void act("on", { action: "on" })}>{t("rsl.add")}</button></div>}
              <button type="button" role="switch" aria-checked={d.show} className="rs-zeile" disabled={busy !== ""} onClick={() => void act("show", { action: "show", on: !d.show })}>
                <span><b>{t("rsl.show")}</b>{t("rsl.showSub")}</span><i className="rs-an" aria-hidden />
              </button>
              <ul>
                {d.rooms.filter((r) => r.code).map((r) => (
                  <li key={r.id} className="rs-zeile"><span><b>{r.name}</b></span>
                    <a href={`/r/${r.code}`} target="_blank" rel="noreferrer">{t("rsl.test")}</a>
                    <button type="button" disabled={busy !== ""} onClick={() => setAsk({ id: r.id, name: r.name })}>{t("rsl.new")}</button>
                  </li>
                ))}
              </ul>
              <button type="button" className="rs-aus" disabled={busy !== ""} onClick={() => setAsk({})}>{t("rsl.off")}</button>
            </>
          )}
          {err && <p className="sd-err" role="alert">{err}</p>}
        </div>
      </Sheet>
      <NativeConfirm open={Boolean(ask)} title={ask?.id ? t("rsl.newAsk", { room: ask.name || "" }) : t("rsl.off")} message={t(ask?.id ? "rsl.newText" : "rsl.offText")} confirmLabel={t(ask?.id ? "rsl.new" : "rsl.offGo")} cancelLabel={t("common.cancel")}
        onConfirm={() => { const a = ask; setAsk(null); void act("ask", a?.id ? { action: "new", room: a.id } : { action: "off" }); }} onCancel={() => setAsk(null)} />
    </>
  );
}
