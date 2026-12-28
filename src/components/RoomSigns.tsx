"use client";

/** Raum-Schilder für die Leitung (Stefan, 28.12.2026): anlegen, drucken, austauschen, abschalten. Regeln: lib/signs.ts. */
import { useCallback, useEffect, useState } from "react";
import { S_PATH } from "@/lib/brand-s";
import { useT } from "@/lib/i18n/client";
import { signQr } from "@/lib/signs-qr";
import NativeConfirm from "./NativeConfirm";
import Sheet from "./Sheet";

type Signs = { on: boolean; show: boolean; rooms: { id: string; name: string; code: string | null }[] };

const SMark = ({ className }: { className?: string }) => <svg className={className} viewBox="0 0 758 1000" aria-hidden><path d={S_PATH} /></svg>;

/** Die Bühne: das echte Schild (gleicher Aufbau wie signs-pdf.ts) und daneben das Handy, das es gerade gescannt hat. */
function Buehne({ room, site, code }: { room: string; site: string; code: string }) {
  const { t } = useT();
  const q = signQr(`https://www.stundello.de/r/${code}`), h = 5.4;
  return (
    <div className="rs-buehne" aria-hidden>
      <div className="rs-schild">
        <SMark className="rs-s" />
        <strong>Alles sauber?</strong>
        <p>Fehlt etwas oder passt etwas nicht?<br />Scann mich, dann kümmern wir uns.</p>
        <div className="rs-code"><svg viewBox={`0 0 ${q.n} ${q.n}`}><path d={q.d} fill="#141414" /><svg x={(q.n - h * .758) / 2} y={(q.n - h) / 2} width={h * .758} height={h} viewBox="0 0 758 1000"><path d={S_PATH} fill="#4b9bf0" /></svg></svg></div>
        <footer><span><b style={{ ["--n" as string]: Math.max(9, room.length) }}>{room}</b>{site}</span><i><SMark />stundello</i></footer>
      </div>
      <div className="rs-handy">
        <div className="rs-hk"><span>{site}</span><b style={{ ["--n" as string]: Math.max(6, room.length) }}>{room}</b></div>
        <div className="rs-hb"><b>{t("rs.ask")}</b><div>{(["sauber", "fehlt", "kaputt", "sonst"] as const).map((k, i) => <span key={k} data-an={i === 1}>{t(`rs.${k}`)}</span>)}</div><u>{t("rs.send")}</u></div>
      </div>
    </div>
  );
}

/** So liegt es auf dem Blatt: vier Schilder oder acht Aufkleber. */
const Bogen = ({ n }: { n: 4 | 8 }) => <i className="rs-bogen" data-n={n} aria-hidden>{Array.from({ length: n }, (_, i) => <u key={i} />)}</i>;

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
          <Buehne room={first?.name || d.rooms[0]?.name || ""} site={site} code={first?.code || "BEISPIEL22"} />
          <dl>
            {(["a", "b", "c"] as const).map((k) => <div key={k}><dt>{t(`rsl.${k}`)}</dt><dd>{t(`rsl.${k}Text`)}</dd></div>)}
          </dl>
          {!d.on ? (
            <button type="button" className="rs-go" disabled={busy !== ""} onClick={() => void act("on", { action: "on" })}>{t("rsl.make")}</button>
          ) : (
            <>
              <div className="rs-druck">
                <a className="ist-blau" href={pdf("schild")} download><Bogen n={4} /><span><b>{t("rsl.big")}</b>{t("rsl.bigSub")}</span></a>
                <a href={pdf("aufkleber")} download><Bogen n={8} /><span><b>{t("rsl.small")}</b>{t("rsl.smallSub")}</span></a>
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
