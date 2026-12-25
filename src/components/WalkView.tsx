"use client";

import { useEffect, useRef, useState } from "react";
import { CATEGORY_LABEL, suggestCategory } from "@/lib/summary";
import type { JobSite, WalkCategory, Walkthrough } from "@/lib/types";
import { nearestSite } from "@/lib/geo";
import { SignaturePad } from "./Clock";
import ObjectIcon from "./ObjectIcon";
import SiteModel3D from "./SiteModel3D";


type Geo = { lat: number; lng: number; accuracy?: number };

function getGeo(): Promise<Geo | undefined> {
  return new Promise((resolve) => {
    if (!("geolocation" in navigator)) return resolve(undefined);
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: Math.round(pos.coords.accuracy) }),
      () => resolve(undefined),
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 30000 },
    );
  });
}

/** Foto clientseitig verkleinern (max. 1280 px, JPEG) — spart Upload + Speicher. */
function downscale(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, 1280 / Math.max(img.width, img.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      const ctx = canvas.getContext("2d");
      if (!ctx) return reject(new Error("canvas"));
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL("image/jpeg", 0.82));
    };
    img.onerror = reject;
    img.src = url;
  });
}

function timeLabel(iso: string): string {
  return new Date(iso).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });
}
function dateLabel(iso: string): string {
  return new Date(iso).toLocaleDateString("de-DE", { weekday: "short", day: "numeric", month: "short" });
}


export default function WalkView() {
  const [walks, setWalks] = useState<Walkthrough[]>([]);
  const [title, setTitle] = useState("");
  const [note, setNote] = useState("");
  const [category, setCategory] = useState<WalkCategory>("ok");
  const [photo, setPhoto] = useState<string | undefined>(undefined);
  const [sendTo, setSendTo] = useState<Record<string, string>>({});
  const [signOpen, setSignOpen] = useState(false);
  const [signName, setSignName] = useState("");
  const [signImage, setSignImage] = useState<string | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [hint, setHint] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const [sites, setSites] = useState<JobSite[]>([]);
  const [people, setPeople] = useState<{ name: string; email: string }[]>([]);
  const [found, setFound] = useState<string | null>(null);
  const [reading, setReading] = useState(false);
  const touched = useRef(false);
  const [now, setNow] = useState(() => Date.now());
  const [openReport, setOpenReport] = useState<string | null>(null);

  async function load() {
    const res = await fetch("/api/walkthroughs", { cache: "no-store" }).catch(() => null);
    if (res?.ok) setWalks((await res.json()).walks || []);
  }
  useEffect(() => {
    void load();
    // Objekt-Namen aus der Firma (für alle Mitglieder lesbar;
    // /api/objects ist Admins vorbehalten und lieferte Mitarbeitern 403).
    fetch("/api/company", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        const list = ((d?.company?.sites || []) as JobSite[]).filter((o) => o.name);
        setSites(list);
        setPeople(((d?.members || []) as { name: string; email: string }[]).map(({ name, email }) => ({ name, email })));
        // Wo stehst du gerade? Das nächste Objekt ist schon gewählt.
        void getGeo().then((g) => {
          const near = g ? nearestSite(list, g) : null;
          if (!near || touched.current) return;
          setFound(near.name);
          setTitle(near.name);
        });
      })
      .catch(() => undefined);
  }, []);

  const active = walks.find((w) => w.status === "running");
  const finished = walks.filter((w) => w.status === "done");

  useEffect(() => {
    if (!active) return;
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, [active]);

  const counts = { ok: 0, mangel: 0, dringend: 0 } as Record<WalkCategory, number>;
  for (const e of active?.entries || []) counts[e.category] += 1;

  async function start() {
    if (!title.trim()) return;
    setBusy(true);
    const res = await fetch("/api/walkthroughs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title, siteId: sites.find((s) => s.name === title)?.id }),
    }).catch(() => null);
    if (res?.ok) {
      setTitle("");
      await load();
    }
    setBusy(false);
  }

  async function addEntry() {
    if (!active || !note.trim()) return;
    setBusy(true);
    setHint("");
    const geo = await getGeo();
    const res = await fetch("/api/walkthroughs", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: active.id, action: "addEntry", note, category, photo, geo }),
    }).catch(() => null);
    if (res?.ok) {
      setNote("");
      setCategory("ok");
      setPhoto(undefined);
      if (fileRef.current) fileRef.current.value = "";
      await load();
    } else {
      setHint("Speichern fehlgeschlagen.");
    }
    setBusy(false);
  }

  /** Abschluss — optional mit eigener Unterschrift (Arbeitsschein, Bündel 8). */
  async function finishWalk() {
    if (!active) return;
    if (signImage && !signName.trim()) {
      setHint("Bitte Namen eintragen.");
      return;
    }
    setBusy(true);
    await fetch("/api/walkthroughs", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: active.id,
        action: "finish",
        ...(signImage ? { signature: { name: signName.trim(), image: signImage } } : {}),
      }),
    }).catch(() => undefined);
    setSignOpen(false);
    setSignImage(undefined);
    setSignName("");
    await load();
    setBusy(false);
  }

  /** Nello schaut sich das Foto an und schreibt den Satz vor; geändert wird er von Hand. */
  async function readPhoto() {
    if (!photo || reading) return;
    setReading(true);
    setHint("");
    const res = await fetch("/api/ai/ask", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        text: `Rundgang im Objekt ${active?.title || title}: Was fällt auf dem Foto auf? Antworte nur mit einem kurzen deutschen Satz für den Bericht (höchstens 15 Wörter), ohne Einleitung. Wenn alles in Ordnung ist, sag das.`,
        images: [{ mediaType: "image/jpeg", data: photo.split(",")[1] || "" }],
      }),
    }).catch(() => null);
    const d = res ? await res.json().catch(() => null) : null;
    setReading(false);
    if (res?.ok && d?.mode === "ki" && d.reply) {
      const s = String(d.reply).split("\n")[0].trim();
      setNote(s);
      setCategory(suggestCategory(s));
    } else setHint(d?.mode === "regeln" ? "Dafür braucht Nello das Sprachmodell. Schreib den Punkt bitte selbst." : d?.error || "Das Foto ließ sich nicht lesen.");
  }

  async function patch(id: string, action: string) {
    setBusy(true);
    await fetch("/api/walkthroughs", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, action }),
    }).catch(() => undefined);
    await load();
    setBusy(false);
  }

  async function send(id: string) {
    const to = (sendTo[id] || "").trim();
    if (!to) return;
    setBusy(true);
    setHint("");
    const res = await fetch("/api/walkthroughs/send", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, to }),
    }).catch(() => null);
    if (res?.ok) {
      await load();
    } else {
      const data = res ? await res.json().catch(() => ({})) : {};
      setHint(data.error || "Versand fehlgeschlagen.");
    }
    setBusy(false);
  }

  async function onPhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setPhoto(await downscale(file));
    } catch {
      setHint("Foto nicht lesbar.");
    }
  }

  return (
    <section className="walk">
      {!active && (
        <div className="wk">
          <div className="wk-stage">
            <SiteModel3D name={title || sites[0]?.name || ""} size={230} />
            <p className="wk-name">{title || "Objekt wählen"}</p>
            <p className="wk-sub">{found && found === title ? "Erkannt, du bist gerade dort." : sites.find((s) => s.name === title)?.address || "Dreh das Haus mit dem Finger."}</p>
          </div>
          <div className="wk-side">
            <h3>Wo geht es durch?</h3>
            <ul className="wk-sites">
              {sites.map((s) => (
                <li key={s.id}>
                  <button type="button" aria-pressed={title === s.name} onClick={() => { touched.current = true; setTitle(s.name); }}>
                    <ObjectIcon name={s.name} size={46} mark />
                    <span className="min-w-0 flex-1"><b>{s.name}</b><span>{s.city || s.address || ""}</span></span>
                  </button>
                </li>
              ))}
            </ul>
            {sites.length === 0 && <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Name des Objekts" className="walk-in" />}
            <button type="button" onClick={start} disabled={busy || !title.trim()} className="wk-go">Rundgang starten</button>
          </div>
        </div>
      )}

      {active && (
        <div className="wk">
          <div className="wk-stage is-live">
            <p className="wk-live"><i aria-hidden />Läuft<b>{elapsed(active.startedAt, now)}</b></p>
            <SiteModel3D name={active.title} size={230} pins={active.entries.map((e) => ({ id: e.id, category: e.category }))} onPin={(id) => document.getElementById(`punkt-${id}`)?.scrollIntoView({ behavior: "smooth", block: "center" })} />
            <p className="wk-name">{active.title}</p>
            <p className="wk-sub">{active.entries.length === 0 ? "Jeder Punkt erscheint am Haus." : `${active.entries.length} ${active.entries.length === 1 ? "Punkt" : "Punkte"} festgehalten`}</p>
            <div className="wk-counts">
              {(Object.keys(CATEGORY_LABEL) as WalkCategory[]).map((cat) => <span key={cat} className={`is-${cat}`}><b>{counts[cat]}</b>{CATEGORY_LABEL[cat]}</span>)}
            </div>
          </div>
          <div className="wk-side">
          <h3>Was siehst du?</h3>
          <div className="walk-cap">
            <label className={`walk-cam ${photo ? "has-photo" : ""}`}>
              {photo ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={photo} alt="Rundgang-Foto" />
              ) : (
                <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d="M4 8h3l2-2.5h6L17 8h3v11H4z" />
                  <circle cx="12" cy="13" r="3.6" />
                </svg>
              )}
              <span>{photo ? "Neu" : "Foto"}</span>
              <input ref={fileRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={onPhoto} />
            </label>
            <textarea
              value={note}
              onChange={(e) => {
                setNote(e.target.value);
                setCategory(suggestCategory(e.target.value));
              }}
              placeholder="Was fällt auf?"
              rows={3}
              className="walk-note"
            />
          </div>
          {photo && (
            <button type="button" className="wk-read" onClick={() => void readPhoto()} disabled={reading}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/icons/logo-mark.svg" alt="" aria-hidden />{reading ? "Nello schaut hin …" : "Nello beschreibt das Foto"}
            </button>
          )}
          <div className="walk-seg">
            {(Object.keys(CATEGORY_LABEL) as WalkCategory[]).map((cat) => (
              <button key={cat} onClick={() => setCategory(cat)} className={`walk-seg-b is-${cat} ${category === cat ? "is-on" : ""}`}>
                {CATEGORY_LABEL[cat]}
              </button>
            ))}
          </div>
          <button onClick={addEntry} disabled={busy || !note.trim()} className="walk-go">
            Punkt festhalten
          </button>
          {hint && <p className="walk-hint">{hint}</p>}

          {active.entries.length > 0 && (
            <ol className="walk-line">
              {[...active.entries].reverse().map((e) => (
                <li key={e.id} id={`punkt-${e.id}`} className={`walk-li is-${e.category}`}>
                  <span className="walk-li-t">{timeLabel(e.at)}</span>
                  <span className="walk-li-dot" aria-hidden />
                  <div className="walk-li-c">
                    <p className="walk-li-n">{e.note}</p>
                    <p className="walk-li-m">
                      {CATEGORY_LABEL[e.category]}
                      {e.geo ? ", Standort erfasst" : ""}
                    </p>
                  </div>
                  {e.photoUrl && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={e.photoUrl} alt="" className="walk-li-img" />
                  )}
                </li>
              ))}
            </ol>
          )}

          <div className="walk-sign">
            {signImage ? (
              <p className="flex items-center gap-3 text-[14px] text-soft">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={signImage} alt="Eigene Unterschrift" className="h-10 rounded-lg bg-white px-2 py-1" />
                Unterschrift übernommen
                <button onClick={() => setSignImage(undefined)} className="font-medium text-faint transition hover:text-ink">
                  Entfernen
                </button>
              </p>
            ) : (
              <button onClick={() => setSignOpen((v) => !v)} className="text-[14px] font-semibold text-soft transition hover:text-ink">
                Selbst unterschreiben
              </button>
            )}
            {signOpen && !signImage && (
              <div className="mt-3">
                <input value={signName} onChange={(e) => setSignName(e.target.value)} placeholder="Dein Name" className="walk-in mb-2.5" aria-label="Dein Name" />
                <SignaturePad onSave={(dataUrl) => setSignImage(dataUrl)} busy={busy} />
              </div>
            )}
          </div>

          <button onClick={() => void finishWalk()} disabled={busy || active.entries.length === 0} className="walk-end">
            Rundgang abschließen
          </button>
          </div>
        </div>
      )}

      {finished.length > 0 && (
        <>
          <h3 className="walk-fh">Abgeschlossen</h3>
          <ul className="walk-done">
            {finished.map((w) => (
              <li key={w.id} className="walk-dc">
                <div className="flex items-center gap-3">
                  <ObjectIcon name={w.title} size={48} mark />
                  <span className="walk-dc-t min-w-0 flex-1">{w.title}</span>
                  <span className="text-[14px] text-faint">{dateLabel(w.startedAt)}</span>
                </div>
                {w.report && (
                  <>
                    <div className="walk-tiles is-sm">
                      {(["dringend", "mangel", "ok"] as WalkCategory[]).map((cat) => (
                        <div key={cat} className={`walk-tile is-${cat}`}>
                          <span className="walk-tile-n">{w.report!.counts[cat]}</span>
                          <span className="walk-tile-l">{CATEGORY_LABEL[cat]}</span>
                        </div>
                      ))}
                    </div>
                    {(w.report.sentTo || w.signature) && (
                      <p className="mt-2 text-[14px] text-soft">
                        {w.report.sentTo ? `An ${w.report.sentTo} gesendet` : ""}
                        {w.report.sentTo && w.signature ? ", " : ""}
                        {w.signature ? `unterschrieben von ${w.signature.name}` : ""}
                      </p>
                    )}
                    <button onClick={() => setOpenReport(openReport === w.id ? null : w.id)} className="walk-more">
                      {openReport === w.id ? "Bericht ausblenden" : "Bericht zeigen"}
                    </button>
                    {openReport === w.id && <pre className="walk-rep">{w.report.summary}</pre>}
                    <p className="wk-to">An wen?</p>
                    <div className="wk-who">
                      {[
                        ...(sites.find((s) => s.name === w.title)?.clientEmail ? [{ name: "Auftraggeber", email: sites.find((s) => s.name === w.title)!.clientEmail! }] : []),
                        ...people.slice(0, 5),
                      ].map((p) => (
                        <button key={p.email} type="button" aria-pressed={sendTo[w.id] === p.email} onClick={() => setSendTo((prev) => ({ ...prev, [w.id]: p.email }))}>{p.name.split(" ")[0]}</button>
                      ))}
                    </div>
                    <div className="mt-2.5 flex gap-2">
                      <input
                        value={sendTo[w.id] || ""}
                        onChange={(e) => setSendTo((prev) => ({ ...prev, [w.id]: e.target.value }))}
                        placeholder="oder E-Mail eintippen"
                        inputMode="email"
                        className="walk-in min-w-0 flex-1"
                      />
                      <button onClick={() => send(w.id)} disabled={busy || !(sendTo[w.id] || "").trim()} className="walk-send">
                        Senden
                      </button>
                    </div>
                  </>
                )}
                <button onClick={() => patch(w.id, "delete")} disabled={busy} className="mt-3 text-[14px] font-medium text-faint transition hover:text-danger">
                  Löschen
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      {hint && finished.length > 0 && <p className="walk-hint">{hint}</p>}
    </section>
  );
}

function elapsed(startIso: string, now: number): string {
  const s = Math.max(0, Math.floor((now - new Date(startIso).getTime()) / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const two = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${two(m)}:${two(sec)}` : `${two(m)}:${two(sec)}`;
}
