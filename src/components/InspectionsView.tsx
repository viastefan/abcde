"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { CONDITION_LABELS, type ConditionLevel, type Inspection } from "@/lib/types";

/**
 * Kontrolle (Rundgang des Admins / Abnahme des Clients):
 * Oben die Objekte als ruhige Kacheln (letzte Kontrolle, offener Punkt,
 * wenn eine fällig ist), darunter das Eintragen einer Kontrolle mit
 * Bereichs-Checkliste + Zustands-Skala (Reinigung) und die Historie je
 * Objekt. Sichtbarkeit regelt die API strikt (Admin: alles, Client:
 * nur seine Objekte).
 */

const inputCls =
  "w-full rounded-2xl bg-white px-4 py-3 text-base outline-none ring-1 ring-line placeholder:text-faint focus:ring-2 focus:ring-ink/70";

/** Standard-Bereiche für die Reinigung — anpassbar je Kontrolle. */
const CLEANING_AREAS = ["Eingang & Flur", "Büros", "Küche", "Sanitärbereiche", "Müll & Außenbereich"];

const CONDITIONS: ConditionLevel[] = ["leicht", "normal", "stark"];

type SiteInfo = { id: string; name: string; clientEmail?: string };
type AreaDraft = { label: string; done: boolean; condition?: ConditionLevel };

/** Foto clientseitig verkleinern (max. 1280 px, JPEG) — wie bei den Rundgängen. */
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

function dateLabel(iso: string): string {
  return new Date(iso).toLocaleDateString("de-DE", { weekday: "short", day: "numeric", month: "short" });
}
function timeLabel(iso: string): string {
  return new Date(iso).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });
}

export default function InspectionsView() {
  const [inspections, setInspections] = useState<Inspection[]>([]);
  const [sites, setSites] = useState<SiteInfo[]>([]);
  const [isOwner, setIsOwner] = useState(false);
  const [isClient, setIsClient] = useState(false);
  const [noCompany, setNoCompany] = useState(false);
  const [denied, setDenied] = useState(false);
  const [loaded, setLoaded] = useState(false);

  const [site, setSite] = useState("");
  const [areas, setAreas] = useState<AreaDraft[]>(CLEANING_AREAS.map((label) => ({ label, done: false })));
  const [newArea, setNewArea] = useState("");
  const [note, setNote] = useState("");
  const [photo, setPhoto] = useState<string | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [hint, setHint] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    const res = await fetch("/api/inspections");
    if (res.status === 403) {
      setDenied(true);
      setLoaded(true);
      return;
    }
    const data = await res.json().catch(() => ({}));
    setInspections(data.inspections || []);
    setSites(data.sites || []);
    setIsOwner(Boolean(data.isOwner));
    setIsClient(Boolean(data.isClient));
    setNoCompany(Boolean(data.noCompany));
    setLoaded(true);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!site && sites.length > 0) setSite(sites[0].name);
  }, [sites, site]);

  const lastFor = (name: string) => inspections.find((i) => i.site === name);
  const dueFor = (name: string) => {
    const last = lastFor(name);
    if (!last) return true;
    return Date.now() - new Date(last.at).getTime() > 7 * 24 * 3600_000;
  };

  const onPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      setPhoto(await downscale(file));
    } catch {
      setHint("Das Foto konnte nicht gelesen werden.");
    }
  };

  const submit = async () => {
    const cleanAreas = areas.filter((a) => a.label.trim());
    if (!site) return setHint("Bitte ein Objekt wählen.");
    if (cleanAreas.length === 0) return setHint("Mindestens ein Bereich wird gebraucht.");
    setBusy(true);
    setHint(null);
    setOk(null);
    const res = await fetch("/api/inspections", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ site, areas: cleanAreas, note: note.trim() || undefined, photo }),
    });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) return setHint(data.error || "Speichern hat nicht geklappt.");
    setOk(isOwner ? "Rundgang gespeichert." : "Kontrolle gespeichert — der Betreiber sieht sie in der App.");
    setAreas(CLEANING_AREAS.map((label) => ({ label, done: false })));
    setNote("");
    setPhoto(undefined);
    void load();
  };

  if (!loaded) {
    return <p className="py-10 text-center text-[15px] text-faint">Lädt …</p>;
  }
  if (denied) {
    return (
      <div className="rounded-panel bg-white p-6 ring-1 ring-line">
        <h2 className="text-headline font-bold tracking-tight">Kontrolle</h2>
        <p className="mt-2 text-[15px] leading-[1.5] text-soft">
          Kontrollen tragen Admin und Auftraggeber ein. Deine eigene Bewertung am Schichtende findest du beim
          Ausstempeln und in deiner Woche.
        </p>
      </div>
    );
  }
  if (noCompany) {
    return (
      <div className="rounded-panel bg-white p-6 ring-1 ring-line">
        <h2 className="text-headline font-bold tracking-tight">Kontrolle</h2>
        <p className="mt-2 text-[15px] leading-[1.5] text-soft">
          Sobald du einer Firma angehörst, erscheinen hier deine Objekte und ihre Kontrollen.
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h2 className="text-headline font-bold tracking-tight">{isClient ? "Meine Objekte" : "Kontrolle"}</h2>
        <p className="mt-1 text-[15px] leading-[1.5] text-soft">
          {isClient
            ? "Deine Objekte und ihre Kontrollen — deine eigene Abnahme trägst du unten ein."
            : "Rundgänge und Abnahmen je Objekt — der Auftraggeber sieht die Historie seiner Objekte."}
        </p>
      </div>

      {/* Objekte als ruhige Kacheln (Heute-Dashboard-Prinzip: Stand auf einen Blick) */}
      {sites.length > 0 && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {sites.map((s, idx) => {
            const last = lastFor(s.name);
            const due = dueFor(s.name);
            return (
              <button
                key={s.id}
                onClick={() => setSite(s.name)}
                className={`animate-rise rounded-panel bg-white p-5 text-left ring-1 transition ${
                  site === s.name ? "ring-2 ring-ink" : "ring-line hover:ring-ink/40"
                }`}
                style={{ animationDelay: `${idx * 60}ms` }}
              >
                <p className="text-[17px] font-bold leading-[1.2] tracking-tight">{s.name}</p>
                {last ? (
                  <p className="mt-2 text-[13px] leading-[1.45] text-soft">
                    Letzte Kontrolle: {dateLabel(last.at)} · {last.byName}
                    {last.byRole === "client" ? " (Auftraggeber)" : " (Rundgang)"}
                  </p>
                ) : (
                  <p className="mt-2 text-[13px] leading-[1.45] text-soft">Noch keine Kontrolle eingetragen.</p>
                )}
                {due && <p className="mt-2 text-[13px] font-semibold text-warn">Kontrolle fällig</p>}
              </button>
            );
          })}
        </div>
      )}
      {sites.length === 0 && (
        <div className="rounded-panel bg-white p-5 ring-1 ring-line">
          <p className="text-[15px] leading-[1.5] text-soft">
            {isClient
              ? "Dir ist noch kein Objekt zugeordnet. Dein Betreiber ordnet dir deine Objekte im Team-Bereich zu."
              : "Noch keine Einsatzorte angelegt. Lege Objekte im Team-Bereich unter „Einsatzorte“ an und ordne sie bei Bedarf einem Client zu."}
          </p>
        </div>
      )}

      {/* Kontrolle eintragen */}
      <section className="rounded-panel bg-white p-5 ring-1 ring-line sm:p-6">
        <h3 className="text-section font-bold tracking-tight">{isOwner ? "Rundgang eintragen" : "Kontrolle eintragen"}</h3>
        <div className="mt-4 flex flex-col gap-4">
          <label className="flex flex-col gap-1.5">
            <span className="text-[13px] font-semibold text-soft">Objekt</span>
            {sites.length > 0 ? (
              <select className={inputCls} value={site} onChange={(e) => setSite(e.target.value)}>
                {sites.map((s) => (
                  <option key={s.id} value={s.name}>
                    {s.name}
                  </option>
                ))}
              </select>
            ) : (
              <input className={inputCls} value={site} onChange={(e) => setSite(e.target.value)} placeholder="Objektname" />
            )}
          </label>

          <div className="flex flex-col gap-2">
            <span className="text-[13px] font-semibold text-soft">Bereiche</span>
            {areas.map((a, i) => (
              <div key={i} className="rounded-2xl bg-paper p-3 ring-1 ring-line">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    aria-label={a.done ? "Erledigt rückgängig machen" : "Als erledigt markieren"}
                    onClick={() =>
                      setAreas((prev) => prev.map((x, xi) => (xi === i ? { ...x, done: !x.done } : x)))
                    }
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[15px] font-bold transition ${
                      a.done ? "bg-ink text-white" : "bg-white text-faint ring-1 ring-line"
                    }`}
                  >
                    {a.done ? "✓" : ""}
                  </button>
                  <input
                    className="min-w-0 flex-1 bg-transparent text-[15px] font-semibold outline-none placeholder:text-faint"
                    value={a.label}
                    onChange={(e) =>
                      setAreas((prev) => prev.map((x, xi) => (xi === i ? { ...x, label: e.target.value } : x)))
                    }
                    placeholder="Bereich"
                  />
                  <button
                    type="button"
                    aria-label="Bereich entfernen"
                    onClick={() => setAreas((prev) => prev.filter((_, xi) => xi !== i))}
                    className="shrink-0 px-1 text-[17px] text-faint hover:text-ink"
                  >
                    ×
                  </button>
                </div>
                <div className="mt-2.5 flex gap-1.5 pl-11">
                  {CONDITIONS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() =>
                        setAreas((prev) =>
                          prev.map((x, xi) => (xi === i ? { ...x, condition: x.condition === c ? undefined : c } : x)),
                        )
                      }
                      className={`rounded-full px-2.5 py-1 text-[12px] font-semibold transition ${
                        a.condition === c ? "bg-ink text-white" : "bg-white text-soft ring-1 ring-line"
                      }`}
                    >
                      {CONDITION_LABELS[c]}
                    </button>
                  ))}
                </div>
              </div>
            ))}
            <div className="flex gap-2">
              <input
                className={inputCls}
                value={newArea}
                onChange={(e) => setNewArea(e.target.value)}
                placeholder="Weiterer Bereich …"
                onKeyDown={(e) => {
                  if (e.key === "Enter" && newArea.trim()) {
                    setAreas((prev) => [...prev, { label: newArea.trim(), done: false }]);
                    setNewArea("");
                  }
                }}
              />
              <button
                type="button"
                onClick={() => {
                  if (!newArea.trim()) return;
                  setAreas((prev) => [...prev, { label: newArea.trim(), done: false }]);
                  setNewArea("");
                }}
                className="shrink-0 rounded-full bg-fill px-4 text-[14px] font-semibold"
              >
                Hinzufügen
              </button>
            </div>
          </div>

          <label className="flex flex-col gap-1.5">
            <span className="text-[13px] font-semibold text-soft">Kommentar (optional)</span>
            <textarea
              className={`${inputCls} min-h-20 resize-y`}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Wie war es? Was ist aufgefallen?"
              maxLength={500}
            />
          </label>

          <div className="flex items-center gap-3">
            <input ref={fileRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={onPhoto} />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="rounded-full bg-fill px-4 py-2.5 text-[14px] font-semibold"
            >
              {photo ? "Foto ersetzen" : "Foto hinzufügen"}
            </button>
            {photo && (
              <>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={photo} alt="Kontroll-Foto" className="h-12 w-12 rounded-xl object-cover ring-1 ring-line" />
                <button type="button" onClick={() => setPhoto(undefined)} className="text-[13px] font-semibold text-soft">
                  Entfernen
                </button>
              </>
            )}
          </div>

          {hint && <p className="text-[14px] font-medium text-danger">{hint}</p>}
          {ok && <p className="text-[14px] font-medium text-live">{ok}</p>}
          <button
            type="button"
            onClick={submit}
            disabled={busy}
            className="rounded-full bg-ink py-3.5 text-[15px] font-bold text-white transition disabled:opacity-50"
          >
            {busy ? "Speichert …" : isOwner ? "Rundgang speichern" : "Kontrolle speichern"}
          </button>
        </div>
      </section>

      {/* Historie */}
      <section className="flex flex-col gap-3">
        <h3 className="text-section font-bold tracking-tight">Historie</h3>
        {inspections.length === 0 && (
          <p className="rounded-panel bg-white p-5 text-[15px] leading-[1.5] text-soft ring-1 ring-line">
            Noch keine Kontrollen. Die erste trägst du oben ein.
          </p>
        )}
        {inspections.map((insp, idx) => {
          const doneCount = insp.areas.filter((a) => a.done).length;
          return (
            <article
              key={insp.id}
              className="animate-rise rounded-panel bg-white p-5 ring-1 ring-line"
              style={{ animationDelay: `${Math.min(idx, 6) * 50}ms` }}
            >
              <div className="flex items-baseline justify-between gap-3">
                <p className="text-[16px] font-bold leading-[1.25] tracking-tight">{insp.site}</p>
                <p className="shrink-0 text-[13px] text-faint">
                  {dateLabel(insp.at)} · {timeLabel(insp.at)} Uhr
                </p>
              </div>
              <p className="mt-1 text-[13px] text-soft">
                {insp.byName} · {insp.byRole === "client" ? "Auftraggeber" : "Betreiber"} · {doneCount}/{insp.areas.length}{" "}
                Bereiche erledigt
              </p>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {insp.areas.map((a, i) => (
                  <span
                    key={i}
                    className={`rounded-full px-2.5 py-1 text-[12px] font-semibold ${
                      a.done ? "bg-live/10 text-live" : "bg-fill text-soft"
                    }`}
                  >
                    {a.done ? "✓ " : ""}
                    {a.label}
                    {a.condition ? ` · ${CONDITION_LABELS[a.condition]}` : ""}
                  </span>
                ))}
              </div>
              {insp.note && <p className="mt-3 text-[14px] leading-[1.5] text-soft">„{insp.note}“</p>}
              {insp.photo && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={insp.photo} alt={`Foto zur Kontrolle ${insp.site}`} className="mt-3 max-h-56 w-full rounded-2xl object-cover ring-1 ring-line" />
              )}
            </article>
          );
        })}
      </section>
    </div>
  );
}
