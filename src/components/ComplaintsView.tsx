"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useT } from "@/lib/i18n/client";
import { COMPLAINT_STATUS, type Complaint, type ComplaintStatus } from "@/lib/types";
import PageHero from "./PageHero";
import { EmptyState } from "./UiStates";
import NelloFill, { str } from "./NelloFill";

/**
 * Beanstandungen (Stefan, 22.12.2026): Etwas ist an einem Objekt nicht in Ordnung.
 * Die Leitung meldet es und gibt es jemandem zum Nachbessern, oder das Team meldet es der Leitung.
 * Stand: offen → in Arbeit → erledigt, mit Rückmeldung. Regeln: app/api/complaints.
 */

type Row = Omit<Complaint, "photos"> & { photoCount?: number };
type Me = { email: string; name: string; lead: boolean };
type Person = { email: string; name: string };

/** Foto verkleinern, damit die Meldung schnell hochgeladen ist. */
async function shrink(file: File): Promise<string | null> {
  try {
    const url = URL.createObjectURL(file);
    const img = await new Promise<HTMLImageElement>((ok, no) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = no;
      i.src = url;
    });
    const k = Math.min(1, 1400 / Math.max(img.width, img.height));
    const c = document.createElement("canvas");
    c.width = Math.round(img.width * k);
    c.height = Math.round(img.height * k);
    c.getContext("2d")?.drawImage(img, 0, 0, c.width, c.height);
    URL.revokeObjectURL(url);
    return c.toDataURL("image/jpeg", 0.75);
  } catch {
    return null;
  }
}

export default function ComplaintsView() {
  const { t, locale } = useT();
  const [me, setMe] = useState<Me | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [people, setPeople] = useState<Person[]>([]);
  const [sites, setSites] = useState<string[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [hint, setHint] = useState("");
  const [failed, setFailed] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [detail, setDetail] = useState<Complaint | null>(null);
  const [note, setNote] = useState("");

  const [site, setSite] = useState("");
  const [room, setRoom] = useState("");
  const [text, setText] = useState("");
  const [who, setWho] = useState("");
  const [photos, setPhotos] = useState<string[]>([]);
  const file = useRef<HTMLInputElement>(null);

  const lead = Boolean(me?.lead);
  const stamp = (iso: string) => new Date(iso).toLocaleString(locale, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

  const load = useCallback(async () => {
    const res = await fetch("/api/complaints", { cache: "no-store" }).catch(() => null);
    const data = res?.ok ? await res.json().catch(() => null) : null;
    if (data) {
      setMe(data.me || null);
      setRows(data.complaints || []);
      setPeople(data.people || []);
      setSites(data.sites || []);
    }
    setLoaded(true);
  }, []);
  useEffect(() => { void load(); }, [load]);

  async function addPhotos(list: FileList | null) {
    if (!list) return;
    const next: string[] = [];
    for (const f of Array.from(list).slice(0, 3 - photos.length)) {
      const d = await shrink(f);
      if (d) next.push(d);
    }
    setPhotos((p) => [...p, ...next].slice(0, 3));
    if (file.current) file.current.value = "";
  }

  async function send() {
    if (!text.trim() || busy) return;
    setBusy(true);
    setHint("");
    setFailed("");
    const res = await fetch("/api/complaints", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, siteName: site, room, photos, ...(lead && who ? { assigneeEmail: who } : {}) }),
    }).catch(() => null);
    const data = res ? await res.json().catch(() => null) : null;
    setBusy(false);
    if (!res?.ok) { setFailed(data?.error || t("bst.failed")); return; }
    setText(""); setRoom(""); setPhotos([]); setWho("");
    setHint(lead ? (who ? t("bst.sentTo", { name: people.find((p) => p.email === who)?.name || "" }) : t("bst.saved")) : t("bst.sentLead"));
    void load();
  }

  async function toggle(id: string) {
    if (open === id) { setOpen(null); setDetail(null); return; }
    setOpen(id);
    setDetail(null);
    const res = await fetch(`/api/complaints?id=${encodeURIComponent(id)}`, { cache: "no-store" }).catch(() => null);
    const data = res?.ok ? await res.json().catch(() => null) : null;
    if (data?.complaint) { setDetail(data.complaint); setNote(data.complaint.note || ""); }
  }

  async function update(id: string, patch: { status?: ComplaintStatus; assigneeEmail?: string }) {
    setBusy(true);
    setFailed("");
    const res = await fetch("/api/complaints", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, note, ...patch }) }).catch(() => null);
    const data = res ? await res.json().catch(() => null) : null;
    setBusy(false);
    if (!res?.ok) { setFailed(data?.error || t("bst.failed")); return; }
    setDetail((d) => (d && data?.complaint ? { ...d, ...data.complaint } : d));
    void load();
  }

  const openCount = rows.filter((r) => r.status !== "erledigt").length;
  const label = (s: ComplaintStatus) => t(`bst.status.${s}`);
  const field = "mat-row mt-3 w-full rounded-2xl px-4 py-3.5 text-[17px] font-semibold outline-none placeholder:font-medium placeholder:text-faint";

  return (
    <section>
      <PageHero icon="beanstandung" tone="#4b9bf0" title={t("bst.introTitle")} text={openCount > 0 ? t(openCount === 1 ? "bst.openOne" : "bst.openMany", { n: openCount }) : t(lead ? "bst.introLead" : "bst.intro")} />
      <div className="mt2">
        <div className="mt2-cart">
          <NelloFill topic="beanstandung" example={t("nf.exComplaint")} known={site ? { siteName: site } : undefined}
            onFields={(f) => { if (str(f, "text")) setText(str(f, "text")); if (sites.includes(str(f, "siteName"))) setSite(str(f, "siteName")); if (str(f, "room")) setRoom(str(f, "room")); }} />
          <h3>{t("bst.what")}</h3>
          {sites.length > 0 && (
            <div className="nb-chips mt2-sites" role="group" aria-label={t("bst.site")}>
              {sites.map((s) => <button key={s} type="button" aria-pressed={site === s} onClick={() => setSite(site === s ? "" : s)}>{s}</button>)}
            </div>
          )}
          <input value={room} onChange={(e) => setRoom(e.target.value)} placeholder={t("bst.room")} className={field} />
          <textarea value={text} onChange={(e) => setText(e.target.value)} rows={3} placeholder={t("bst.text")} className={field} />
          {lead && people.length > 0 && (
            <>
              <h3 className="mt-4">{t("bst.who")}</h3>
              <div className="nb-chips mt2-sites" role="radiogroup" aria-label={t("bst.who")}>
                <button type="button" role="radio" aria-checked={!who} aria-pressed={!who} onClick={() => setWho("")}>{t("bst.nobody")}</button>
                {people.map((p) => <button key={p.email} type="button" role="radio" aria-checked={who === p.email} aria-pressed={who === p.email} onClick={() => setWho(p.email)}>{p.name}</button>)}
              </div>
            </>
          )}
          <h3 className="mt-4">{t("bst.photos")}</h3>
          <div className="flex flex-wrap gap-2">
            {photos.map((p, i) => (
              <div key={i} className="relative">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p} alt="" className="h-20 w-20 rounded-xl object-cover" />
                <button type="button" onClick={() => setPhotos((x) => x.filter((_, n) => n !== i))} aria-label={t("bst.photoRemove")} className="absolute -right-1.5 -top-1.5 grid h-6 w-6 place-items-center rounded-full bg-ink text-[13px] font-bold text-paper outline-none">×</button>
              </div>
            ))}
            {photos.length < 3 && (
              <button type="button" onClick={() => file.current?.click()} className="mat-row grid h-20 w-20 place-items-center rounded-xl text-[26px] font-bold text-soft outline-none" aria-label={t("bst.photoAdd")}>+</button>
            )}
            <input ref={file} type="file" accept="image/*" multiple hidden onChange={(e) => void addPhotos(e.target.files)} />
          </div>
          <button onClick={() => void send()} disabled={busy || !text.trim()} className="mt-4 w-full rounded-full bg-ink px-5 py-3.5 text-[17px] font-extrabold text-paper outline-none transition active:scale-[0.99] disabled:opacity-40">
            {t(lead ? "bst.sendLead" : "bst.send")}
          </button>
          {hint && <p role="status" className="mt-3 text-[16px] font-bold text-ink">{hint}</p>}
          {failed && <p role="alert" className="bst-fail">{failed}</p>}
        </div>

        <h3 className="mt-6 px-1 text-[17px] font-extrabold">{t(lead ? "bst.listLead" : "bst.list")}</h3>
        {loaded && rows.length === 0 ? (
          <EmptyState title={t("bst.emptyTitle")} sub={t("bst.emptySub")} icon="beanstandung" />
        ) : (
          <ul className="mt-2 flex flex-col gap-2">
            {rows.map((r) => {
              const mine = r.assigneeEmail?.toLowerCase() === me?.email.toLowerCase();
              return (
                <li key={r.id} className="mat-row rounded-2xl p-3.5">
                  <button type="button" onClick={() => void toggle(r.id)} className="flex w-full items-start justify-between gap-3 text-left outline-none" aria-expanded={open === r.id}>
                    <span className="min-w-0">
                      <b className="block text-[17px]">{[r.siteName, r.room].filter(Boolean).join(" · ") || t("bst.noSite")}</b>
                      {open !== r.id && <span className="bst-line block text-[15px] font-semibold">{r.text}</span>}
                      <span className="mt-0.5 block text-[14px] font-semibold text-soft">
                        {[stamp(r.createdAt), r.source === "schild" ? t("bst.sign") : t("bst.from", { name: r.fromName }), r.again ? t("bst.again", { n: r.again + 1 }) : "", r.assigneeName ? t("bst.for", { name: r.assigneeName }) : "", r.photoCount ? t(r.photoCount === 1 ? "bst.photoOne" : "bst.photoMany", { n: r.photoCount }) : ""].filter(Boolean).join(" · ")}
                      </span>
                    </span>
                    <span className={`bst-tag is-${r.status}`}>{label(r.status)}</span>
                  </button>
                  {open === r.id && (
                    <div className="mt-3 text-[16px]">
                      {!detail ? null : (
                        <>
                          <p className="whitespace-pre-line font-semibold">{detail.text}</p>
                          {detail.photos?.length ? (
                            <div className="mt-3 flex flex-wrap gap-2">
                              {detail.photos.map((p, i) => (
                                <a key={i} href={p} target="_blank" rel="noreferrer" className="outline-none">
                                  {/* eslint-disable-next-line @next/next/no-img-element */}
                                  <img src={p} alt={t("bst.photoAlt", { n: i + 1 })} className="h-24 w-24 rounded-xl object-cover" />
                                </a>
                              ))}
                            </div>
                          ) : null}
                          {detail.note && !(lead || mine) && <p className="mt-3 text-[15px] font-semibold text-soft">{t("bst.answer")}: {detail.note}</p>}
                          {detail.statusAt && <p className="mt-2 text-[14px] font-semibold text-soft">{t("bst.statusBy", { status: label(detail.status), name: detail.statusByName || "", time: stamp(detail.statusAt) })}</p>}
                          {(lead || mine) && (
                            <div className="mt-3">
                              <input value={note} onChange={(e) => setNote(e.target.value)} placeholder={t("bst.note")} className="mat-row w-full rounded-2xl px-4 py-3 text-[16px] font-semibold outline-none placeholder:font-medium placeholder:text-faint" />
                              <div className="nb-chips mt-2" role="group" aria-label={t("bst.statusLabel")}>
                                {COMPLAINT_STATUS.filter((s) => lead || s !== "offen").map((s) => (
                                  <button key={s} type="button" aria-pressed={detail.status === s} disabled={busy} onClick={() => void update(detail.id, { status: s })}>{label(s)}</button>
                                ))}
                              </div>
                              {lead && people.length > 0 && (
                                <>
                                  <p className="mt-3 text-[14px] font-bold text-soft">{t("bst.who")}</p>
                                  <div className="nb-chips mt-1" role="radiogroup" aria-label={t("bst.who")}>
                                    <button type="button" role="radio" aria-checked={!detail.assigneeEmail} aria-pressed={!detail.assigneeEmail} disabled={busy} onClick={() => void update(detail.id, { assigneeEmail: "" })}>{t("bst.nobody")}</button>
                                    {people.map((p) => (
                                      <button key={p.email} type="button" role="radio" aria-checked={detail.assigneeEmail === p.email.toLowerCase()} aria-pressed={detail.assigneeEmail === p.email.toLowerCase()} disabled={busy} onClick={() => void update(detail.id, { assigneeEmail: p.email })}>{p.name}</button>
                                    ))}
                                  </div>
                                </>
                              )}
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}
