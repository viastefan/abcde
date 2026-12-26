"use client";

/**
 * Räume nach Priorität A bis F (Stefan, 15.12.2026). Lange drücken und schieben
 * ändert die Reihenfolge, die Buchstaben ziehen mit. Die Leitung legt Fotos und
 * einen Satz dazu, das Team hakt ab, gern mit Foto. Nello liest einen Rundgang aus
 * Fotos und schlägt die Reihenfolge für morgen vor, übernehmen tut die Leitung.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { useT } from "@/lib/i18n/client";
import { downscale } from "@/lib/photo";
import { colorOf, glyphOf, letterOf, type Room, type RoomSheet } from "@/lib/rooms-data";
import RoomsModel3D from "./RoomsModel3D";
import Iris from "./Iris";
import RoomsNello from "./RoomsNello";
import Sheet from "./Sheet";

type Data = RoomSheet & { today: string; canEdit: boolean; tarif: string; starter: string[] };
type Idea = { id?: string; name: string; focus: string; photo: number };

export function Prio({ i, size = 34 }: { i: number; size?: number }) {
  return <span className="rm-p" style={{ ["--p" as string]: colorOf(i), color: glyphOf(i), width: size, height: size, fontSize: size * 0.5 }} aria-hidden>{letterOf(i)}</span>;
}

export default function RoomsPanel({ site }: { site: string }) {
  const { t } = useT();
  const [d, setD] = useState<Data | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [drag, setDrag] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [shots, setShots] = useState<string[]>([]);
  const [scan, setScan] = useState(false);
  const [tell, setTell] = useState(false);
  const [idea, setIdea] = useState<Idea[] | null>(null);
  const hold = useRef<{ timer: number; id: string; x: number; y: number; on: boolean; just: boolean }>({ timer: 0, id: "", x: 0, y: 0, on: false, just: false });
  const rooms = useRef<Room[]>([]);
  rooms.current = d?.rooms || [];

  const load = useCallback(async () => {
    const r = await fetch(`/api/rooms?site=${encodeURIComponent(site)}`, { cache: "no-store" }).catch(() => null);
    if (r?.ok) setD(await r.json());
  }, [site]);
  useEffect(() => void load(), [load]);

  const take = (j: RoomSheet) => {
    setD((c) => c && { ...c, rooms: j.rooms });
    window.dispatchEvent(new Event("schifta:rooms"));
  };
  const save = useCallback(async (list: { id?: string; name: string; focus?: string }[]) => {
    setErr("");
    setBusy(true);
    const r = await fetch("/api/rooms", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ site, rooms: list.map(({ id, name, focus }) => ({ id, name, focus: focus || "" })) }) }).catch(() => null);
    const j = await r?.json().catch(() => null);
    setBusy(false);
    if (!r?.ok) return setErr(j?.error || "Das hat nicht geklappt."), false;
    take(j);
    return true;
  }, [site]);
  async function act(body: Record<string, unknown>) {
    setErr("");
    setBusy(true);
    const r = await fetch("/api/rooms", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ site, ...body }) }).catch(() => null);
    const j = await r?.json().catch(() => null);
    setBusy(false);
    if (!r?.ok) return setErr(j?.error || "Das hat nicht geklappt."), null;
    if (j.rooms) take(j);
    return j;
  }

  // Lange drücken, dann schieben. Beim Loslassen wird gespeichert.
  const edit = Boolean(d?.canEdit && d.tarif !== "free");
  useEffect(() => {
    const move = (e: PointerEvent) => {
      const h = hold.current;
      if (!h.on) {
        if (h.timer && Math.hypot(e.clientX - h.x, e.clientY - h.y) > 8) { window.clearTimeout(h.timer); h.timer = 0; }
        return;
      }
      const over = (document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null)?.closest<HTMLElement>("[data-room]")?.dataset.room;
      if (!over || over === h.id) return;
      setD((c) => {
        if (!c) return c;
        const list = [...c.rooms];
        const a = list.findIndex((r) => r.id === h.id);
        const b = list.findIndex((r) => r.id === over);
        if (a < 0 || b < 0) return c;
        list.splice(b, 0, ...list.splice(a, 1));
        navigator.vibrate?.(6);
        return { ...c, rooms: list };
      });
    };
    const up = () => {
      const h = hold.current;
      window.clearTimeout(h.timer);
      h.timer = 0;
      if (h.on) {
        h.on = false;
        h.just = true;
        window.setTimeout(() => (h.just = false), 250);
        setDrag(null);
        void save(rooms.current);
      }
    };
    const stop = (e: TouchEvent) => hold.current.on && e.preventDefault();
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    document.addEventListener("touchmove", stop, { passive: false });
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      document.removeEventListener("touchmove", stop);
    };
  }, [save]);

  if (!d || (!d.canEdit && !d.rooms.length)) return null;
  if (d.tarif === "free")
    return d.canEdit ? (
      <div className="rm"><div className="rm-empty"><h3>Welcher Raum ist heute am wichtigsten?</h3><p>Teile das Objekt in Räume, ordne sie von A bis F, und dein Team weiß, wo es anfangen soll.</p><button type="button" className="wk-go" onClick={() => window.dispatchEvent(new Event("schifta:plans"))}>Ab Plus dabei</button></div></div>
    ) : null;

  const room = d.rooms.find((r) => r.id === openId) || null;
  const at = room ? d.rooms.indexOf(room) : 0;
  const finished = d.rooms.filter((r) => r.done[d.today]).length;
  async function files(list: FileList | null) {
    const out: string[] = [];
    for (const f of Array.from(list || []).slice(0, 10)) { const x = await downscale(f).catch(() => ""); if (x) out.push(x); }
    return out;
  }

  return (
    <div className="rm">
      {d.rooms.length === 0 ? (
        <div className="rm-empty">
          <h3>Welcher Raum ist am wichtigsten?</h3>
          <p>Oben steht, womit dein Team anfängt. Du kannst das jeden Abend ändern.</p>
          <div className="phero-do">
            <button type="button" onClick={() => setTell(true)}>{t("rn.tell")}</button>
            <button type="button" className="is-quiet" disabled={busy} onClick={() => void save(d.starter.map((n) => ({ name: n })))}>Vorschlag nehmen</button>
            <button type="button" className="is-quiet" onClick={() => setScan(true)}>Mit Fotos anlegen</button>
          </div>
        </div>
      ) : (
        <div className="rm-grid">
          <RoomsModel3D rooms={d.rooms} today={d.today} onRoom={setOpenId} />
          <div className="min-w-0">
            {edit && (
              <button type="button" className="nf-start" onClick={() => setTell(true)}>
                <span className="nf-mark" aria-hidden><Iris size={34} tone="farben" /></span>
                <span className="nf-txt"><b>{t("rn.open")}</b><span>{t("rn.openSub")}</span></span>
                <span className="nf-mic is-on"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></svg></span>
              </button>
            )}
            <ul className="rm-list" style={{ touchAction: drag ? "none" : undefined }}>
              {d.rooms.map((r, i) => {
                const done = r.done[d.today];
                return (
                  <li key={r.id} data-room={r.id} className={`${drag === r.id ? "is-drag" : ""} ${done ? "is-done" : ""}`}>
                    <button
                      type="button"
                      onPointerDown={(e) => {
                        if (!edit || e.button !== 0) return;
                        const h = hold.current;
                        window.clearTimeout(h.timer);
                        Object.assign(h, { id: r.id, x: e.clientX, y: e.clientY, on: false });
                        h.timer = window.setTimeout(() => { h.on = true; h.timer = 0; setDrag(r.id); navigator.vibrate?.(10); }, 380);
                      }}
                      onKeyDown={(e) => {
                        if (!edit || !e.altKey || (e.key !== "ArrowUp" && e.key !== "ArrowDown")) return;
                        e.preventDefault();
                        const list = [...d.rooms];
                        const to = i + (e.key === "ArrowUp" ? -1 : 1);
                        if (to < 0 || to >= list.length) return;
                        list.splice(to, 0, ...list.splice(i, 1));
                        setD({ ...d, rooms: list });
                        void save(list);
                      }}
                      onContextMenu={(e) => edit && e.preventDefault()}
                      onClick={() => !hold.current.just && setOpenId(r.id)}
                    >
                      <Prio i={i} size={40} />
                      <span className="min-w-0 flex-1"><b>{r.name}</b>{done ? t("rm.by", { name: done.name.split(" ")[0], time: new Date(done.at).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" }) }) : r.focus}</span>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {(done?.photo || r.photos.at(-1)) && <img src={done?.photo || r.photos.at(-1)!.url} alt="" draggable={false} />}
                      {done && <svg className="rm-ok" width="26" height="26" viewBox="0 0 24 24" aria-hidden><circle cx="12" cy="12" r="11" fill="currentColor" /><path d="m7.4 12.4 3.1 3.1 6.1-6.6" fill="none" stroke="#fff" strokeWidth="2.7" strokeLinecap="round" strokeLinejoin="round" /></svg>}
                    </button>
                  </li>
                );
              })}
            </ul>
            <p className="rm-note">{finished ? `${finished} von ${d.rooms.length} heute erledigt. ` : ""}{edit ? "Lange drücken und schieben ändert die Reihenfolge." : ""}</p>
            {edit && (
              <form className="rm-add" onSubmit={(e) => { e.preventDefault(); if (name.trim()) void save([...d.rooms, { name: name.trim() }]).then((ok) => ok && setName("")); }}>
                <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Raum hinzufügen" aria-label="Raum hinzufügen" />
                {name.trim() ? <button type="submit" disabled={busy}>Hinzufügen</button> : <button type="button" className="is-quiet" onClick={() => setScan(true)}>Abend-Rundgang</button>}
              </form>
            )}
          </div>
        </div>
      )}
      {err && !room && !scan && <p className="sd-err" role="alert">{err}</p>}

      <Sheet open={Boolean(room)} onClose={() => setOpenId(null)} label={room?.name || ""}>
        {room && (
          <div className="rm-one" style={{ ["--p" as string]: colorOf(at) }}>
            <div className="rm-head"><Prio i={at} size={62} /><h2>{room.name}<span>{t("rm.prio", { l: letterOf(at) })}</span></h2></div>
            {edit ? (
              <textarea key={room.id} defaultValue={room.focus || ""} rows={2} maxLength={200} placeholder="Worauf kommt es hier an?" aria-label="Worauf kommt es hier an?" onBlur={(e) => e.target.value.trim() !== (room.focus || "") && void save(d.rooms.map((r) => (r.id === room.id ? { ...r, focus: e.target.value } : r)))} />
            ) : room.focus ? <p className="rm-focus">{room.focus}</p> : null}
            {(room.photos.length > 0 || edit) && (
              <div className="rm-photos">
                {room.photos.map((p) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <span key={p.id}><img src={p.url} alt="" />{edit && <button type="button" aria-label="Foto entfernen" onClick={() => void act({ action: "unphoto", room: room.id, photo: p.id })}><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" aria-hidden><path d="M6 6l12 12M18 6 6 18" /></svg></button>}</span>
                ))}
                {edit && <label className="rm-cam">Foto dazu<input type="file" accept="image/*" capture="environment" className="sr-only" onChange={async (e) => { const el = e.target; const [p] = await files(el.files); el.value = ""; if (p) void act({ action: "photo", room: room.id, photo: p }); }} /></label>}
              </div>
            )}
            {room.done[d.today] ? (
              <div className="rm-did">
                <p><b>{t("rm.done")}</b>{t("rm.by", { name: room.done[d.today].name, time: new Date(room.done[d.today].at).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" }) })}</p>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {room.done[d.today].photo && <img src={room.done[d.today].photo} alt="" />}
                <button type="button" className="sd-sec" disabled={busy} onClick={() => void act({ action: "undone", room: room.id })}>{t("rm.undo")}</button>
              </div>
            ) : (
              <div className="rm-do">
                <label className="sd-main">{t("rm.donePhoto")}<input type="file" accept="image/*" capture="environment" className="sr-only" disabled={busy} onChange={async (e) => { const el = e.target; const [p] = await files(el.files); el.value = ""; if (p) void act({ action: "done", room: room.id, photo: p }); }} /></label>
                <button type="button" className="sd-sec" disabled={busy} onClick={() => void act({ action: "done", room: room.id })}>{t("rm.done")}</button>
              </div>
            )}
            {edit && <button type="button" className="rm-del" disabled={busy} onClick={async () => { if (await save(d.rooms.filter((r) => r.id !== room.id))) setOpenId(null); }}>Raum entfernen</button>}
            {err && <p className="sd-err" role="alert">{err}</p>}
          </div>
        )}
      </Sheet>

      <Sheet open={tell} onClose={() => setTell(false)} label={t("rn.title")} size="lg">
        {tell && <RoomsNello site={site} rooms={d.rooms} busy={busy} onSave={save} onClose={() => setTell(false)} />}
      </Sheet>

      <Sheet open={scan} onClose={() => { setScan(false); setIdea(null); setShots([]); setErr(""); }} label="Rundgang mit Fotos" size="lg">
        <div className="rm-scan">
          <h2>{idea ? "Das schlägt Nello vor" : "Ein Foto pro Raum"}</h2>
          {!idea && <p>Geh einmal durch. Nello erkennt die Räume und sagt, was morgen zuerst dran ist.</p>}
          {idea ? (
            <ul className="rm-list">
              {idea.map((x, i) => <li key={i}><div><Prio i={i} size={40} /><span className="min-w-0 flex-1"><b>{x.name}</b>{x.focus}</span>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {shots[x.photo] && <img src={shots[x.photo]} alt="" />}</div></li>)}
            </ul>
          ) : (
            <div className="rm-photos">
              {shots.map((s, i) => (
                // eslint-disable-next-line @next/next/no-img-element
                <span key={i}><img src={s} alt="" /><button type="button" aria-label="Foto entfernen" onClick={() => setShots(shots.filter((_, k) => k !== i))}><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" aria-hidden><path d="M6 6l12 12M18 6 6 18" /></svg></button></span>
              ))}
              {shots.length < 10 && <label className="rm-cam">Foto<input type="file" accept="image/*" multiple className="sr-only" onChange={async (e) => { const el = e.target; const p = await files(el.files); el.value = ""; setShots((c) => [...c, ...p].slice(0, 10)); }} /></label>}
            </div>
          )}
          {err && <p className="sd-err" role="alert">{err}</p>}
          {idea ? (
            <button type="button" className="wk-go" disabled={busy} onClick={async () => {
              if (!(await save(idea))) return;
              // Die Fotos vom Rundgang gehören zum Raum, damit das Team sieht, was gemeint ist.
              const now = rooms.current;
              for (const x of idea) { const r = now.find((y) => y.name === x.name); if (r && shots[x.photo]) await act({ action: "photo", room: r.id, photo: shots[x.photo] }); }
              setScan(false); setIdea(null); setShots([]);
            }}>Für morgen übernehmen</button>
          ) : (
            <button type="button" className="wk-go" disabled={busy || !shots.length} onClick={async () => { const j = await act({ action: "scan", photos: shots }); if (j?.proposal) setIdea(j.proposal); }}>{busy ? "Nello schaut sich um …" : "Auswerten"}</button>
          )}
        </div>
      </Sheet>
    </div>
  );
}

/** Klein auf „Heute": die wichtigsten Räume der eigenen Objekte, bis alles fertig ist. */
export function RoomsToday() {
  const { t } = useT();
  const [sites, setSites] = useState<{ site: string; rooms: { id: string; name: string; focus?: string; index: number; photo?: string; done: boolean }[] }[]>([]);
  const [open, setOpen] = useState<string | null>(null);
  useEffect(() => {
    const load = () => void fetch("/api/rooms?today=1", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((j) => setSites(j?.sites || [])).catch(() => undefined);
    load();
    window.addEventListener("schifta:rooms", load);
    window.addEventListener("schifta:live-tick", load);
    return () => { window.removeEventListener("schifta:rooms", load); window.removeEventListener("schifta:live-tick", load); };
  }, []);
  // Ein Objekt: seine ganze Reihe. Mehrere: von jedem die ersten zwei.
  const list = sites.flatMap((s) => s.rooms.filter((r) => !r.done).slice(0, sites.length > 1 ? 2 : 6).map((r) => ({ ...r, site: s.site }))).slice(0, 8);
  if (!list.length) return null;
  return (
    <div className="rm-today" role="group" aria-label={t("rm.today")}>
      {/* Vorschau zum Wischen (Stefan, 26.12.2026, 20:08): je Raum eine kleine Karte in der Farbe seiner Priorität, mit Hinweis und Foto. */}
      <ul>
        {list.map((r) => (
          <li key={r.id}>
            <button type="button" className="rm-card" style={{ ["--c" as string]: colorOf(r.index) }} onClick={() => setOpen(r.site)}>
              <span className="rm-card-top">
                <Prio i={r.index} size={34} />
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {r.photo && <img src={r.photo} alt="" loading="lazy" />}
              </span>
              <b>{r.name}</b>
              <small>{r.focus || r.site}</small>
            </button>
          </li>
        ))}
      </ul>
      <Sheet open={Boolean(open)} onClose={() => setOpen(null)} label={t("rm.title")} size="lg">{open && <><h2 className="os-t">{open}</h2><RoomsPanel site={open} /></>}</Sheet>
    </div>
  );
}
