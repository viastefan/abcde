"use client";

/**
 * Plan verteilen — die Startseiten-Karte für beide Seiten
 * (Stefan, 13.12.2026; Logik in lib/plan-release.ts):
 *
 *  Admin:      Stand der letzten Verteilung (zugesagt, Wünsche, offen).
 *              Im Sheet: Wünsche übernehmen/ablehnen, offene Plätze
 *              besetzen; im Plus schlägt die Planung Ersatz und
 *              Besetzung vor — immer mit Bestätigung.
 *  Mitarbeitende: „Dein Plan" mit den eigenen Einsätzen — zusagen,
 *              Änderung vorschlagen, in offene Plätze eintragen.
 */
import { useCallback, useEffect, useState } from "react";
import Iris from "./Iris";
import Sheet from "./Sheet";
import { PLAN_CHANGED_EVENT } from "./PlanWithAi";
import { TimeInput } from "./TimeField";

type Entry = { id: string; date: string; startTime: string; endTime?: string; title: string; label?: string };
type Req = {
  id: string;
  email: string;
  name: string;
  entryId: string;
  kind: "kann-nicht" | "andere-zeit" | "sonstiges";
  note?: string;
  startTime?: string;
  endTime?: string;
  status: "offen" | "uebernommen" | "abgelehnt";
  proposal?: { email: string; name: string; why: string };
};
type OpenSlot = { id: string; siteName: string; date: string; startTime: string; endTime: string; takenBy?: string; takenName?: string; proposal?: { email: string; name: string; why: string } };
type AdminRelease = {
  id: string;
  from: string;
  to: string;
  sentAt: string;
  people: { email: string; name: string; entryIds: string[]; status: "offen" | "zugesagt" | "aenderung" }[];
  requests: Req[];
  openSlots: OpenSlot[];
};
type MyRelease = {
  id: string;
  from: string;
  to: string;
  message?: string;
  status: "offen" | "zugesagt" | "aenderung";
  entries: Entry[];
  requests: Req[];
  openSlots: OpenSlot[];
};

const WD = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];
const short = (d: string) => {
  const [, m, day] = d.split("-");
  return `${Number(day)}.${Number(m)}.`;
};
const day = (d: string) => `${WD[(new Date(`${d}T12:00:00`).getDay() + 6) % 7]} ${short(d)}`;

async function post(body: Record<string, unknown>) {
  const res = await fetch("/api/plan-release", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }).catch(() => null);
  const data = res ? await res.json().catch(() => null) : null;
  return { ok: Boolean(res?.ok), data };
}

export default function PlanReleaseCard() {
  const [state, setState] = useState<{ isAdmin: boolean; plus?: boolean; releases: (AdminRelease | MyRelease)[] } | null>(null);
  const [open, setOpen] = useState(false);

  const load = useCallback(async () => {
    const res = await fetch("/api/plan-release", { cache: "no-store" }).catch(() => null);
    if (res?.ok) setState(await res.json());
  }, []);
  useEffect(() => {
    void load();
    const on = () => void load();
    window.addEventListener(PLAN_CHANGED_EVENT, on);
    window.addEventListener("schifta:live-tick", on);
    return () => {
      window.removeEventListener(PLAN_CHANGED_EVENT, on);
      window.removeEventListener("schifta:live-tick", on);
    };
  }, [load]);

  if (!state || !state.releases.length) return null;

  if (state.isAdmin) {
    const today = new Date().toISOString().slice(0, 10);
    const rel = (state.releases as AdminRelease[]).find((r) => r.to >= today);
    if (!rel) return null;
    const yes = rel.people.filter((p) => p.status === "zugesagt").length;
    const wishes = rel.requests.filter((q) => q.status === "offen").length;
    const free = rel.openSlots.filter((s) => !s.takenBy).length;
    const waiting = rel.people.filter((p) => p.status === "offen").length;
    return (
      <>
        <button type="button" onClick={() => setOpen(true)} className="mt-6 flex w-full items-center gap-3 rounded-card bg-white p-4 text-left card-soft transition active:scale-[.99]">
          <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-full ${wishes || free ? "bg-primary-faint" : "bg-fill"}`}>
            <img src="/icons3d/kalender.png" width={28} height={28} alt="" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[16px] font-bold">Plan {short(rel.from)}–{short(rel.to)}</span>
            <span className="mt-1 flex flex-wrap gap-1.5">
              {yes > 0 && <Pill tone="live">{yes} zugesagt</Pill>}
              {wishes > 0 && <Pill tone="primary">{wishes} {wishes === 1 ? "Wunsch" : "Wünsche"}</Pill>}
              {free > 0 && <Pill tone="primary">{free} offen</Pill>}
              {waiting > 0 && <Pill>{waiting} warten</Pill>}
            </span>
          </span>
        </button>
        <Sheet open={open} onClose={() => setOpen(false)} label="Plan" title={`Plan ${short(rel.from)}–${short(rel.to)}`} size="lg">
          <h2 className="mb-4 pr-12 text-[24px] font-extrabold leading-[1.08] tracking-tight text-ink">Plan {short(rel.from)}–{short(rel.to)}</h2>
          <AdminBoard rel={rel} plus={Boolean(state.plus)} onChanged={load} />
        </Sheet>
      </>
    );
  }

  const rel = (state.releases as MyRelease[])[0];
  const pending = rel.status === "offen" && rel.entries.length > 0;
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="mt-6 flex w-full items-center gap-3 rounded-card bg-white p-4 text-left card-soft transition active:scale-[.99]">
        <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-full ${pending ? "bg-primary-faint" : "bg-fill"}`}>
          <img src="/icons3d/kalender.png" width={28} height={28} alt="" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[16px] font-bold">Dein Plan {short(rel.from)}–{short(rel.to)}</span>
          <span className="mt-1 flex flex-wrap gap-1.5">
            {rel.entries.length > 0 && <Pill>{rel.entries.length} {rel.entries.length === 1 ? "Einsatz" : "Einsätze"}</Pill>}
            {rel.status === "zugesagt" && <Pill tone="live">Zugesagt</Pill>}
            {rel.status === "aenderung" && <Pill tone="primary">Wunsch gesendet</Pill>}
            {pending && <Pill tone="primary">Bitte zusagen</Pill>}
            {rel.openSlots.length > 0 && <Pill>{rel.openSlots.length} frei</Pill>}
          </span>
        </span>
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} label="Dein Plan" title={`Dein Plan ${short(rel.from)}–${short(rel.to)}`}>
        <h2 className="mb-4 pr-12 text-[24px] font-extrabold leading-[1.08] tracking-tight text-ink">Dein Plan {short(rel.from)}–{short(rel.to)}</h2>
        <WorkerBoard rel={rel} onChanged={load} />
      </Sheet>
    </>
  );
}

function Pill({ children, tone }: { children: React.ReactNode; tone?: "live" | "primary" }) {
  return (
    <span
      className={`rounded-full px-2.5 py-0.5 text-[14px] font-bold ${
        tone === "live" ? "bg-live/15 text-live" : tone === "primary" ? "bg-primary-faint text-ink" : "bg-fill text-soft"
      }`}
    >
      {children}
    </span>
  );
}

/* ── Admin ───────────────────────────────────────────────────────────── */

function AdminBoard({ rel, plus, onChanged }: { rel: AdminRelease; plus: boolean; onChanged: () => void }) {
  const [data, setData] = useState(rel);
  const [busy, setBusy] = useState("");
  const [note, setNote] = useState("");
  useEffect(() => setData(rel), [rel]);

  async function run(key: string, body: Record<string, unknown>) {
    setBusy(key);
    setNote("");
    const r = await post({ id: data.id, ...body });
    setBusy("");
    if (!r.ok) {
      setNote(r.data?.error || "Das hat nicht geklappt.");
      return;
    }
    if (r.data?.release) setData(r.data.release);
    if (r.data?.message) setNote(r.data.message);
    onChanged();
    window.dispatchEvent(new Event("schifta:shifts-changed"));
  }

  const wishes = data.requests.filter((q) => q.status === "offen");
  const free = data.openSlots.filter((s) => !s.takenBy);
  const canSuggest = plus && (wishes.some((q) => q.kind === "kann-nicht" && !q.proposal) || free.some((s) => !s.proposal));

  return (
    <div className="flex flex-col gap-5 pb-2">
      <ul className="flex flex-col gap-1.5">
        {data.people.map((p) => (
          <li key={p.email} className="flex items-center justify-between gap-3 rounded-2xl bg-fill px-4 py-2.5">
            <span className="truncate text-[15px] font-bold">{p.name}</span>
            <Pill tone={p.status === "zugesagt" ? "live" : p.status === "aenderung" ? "primary" : undefined}>
              {p.status === "zugesagt" ? "Zugesagt" : p.status === "aenderung" ? "Wunsch" : "Wartet"}
            </Pill>
          </li>
        ))}
      </ul>

      {canSuggest && (
        <button
          type="button"
          disabled={Boolean(busy)}
          onClick={() => void run("suggest", { action: "suggest" })}
          className="inline-flex h-10 items-center gap-2 self-start rounded-full bg-fill pl-2 pr-4 text-[14.5px] font-bold transition hover:bg-line/70 disabled:opacity-50"
        >
          <Iris size={24} tone={busy === "suggest" ? "farben" : "grau"} state={busy === "suggest" ? "thinking" : "idle"} />
          Lücken und Wünsche mit KI lösen
        </button>
      )}

      {wishes.length > 0 && (
        <div className="flex flex-col gap-2">
          {wishes.map((q, n) => (
            <div key={q.id} className="rounded-2xl bg-primary-faint px-4 py-3">
              <p className="text-[15px] font-bold leading-snug">
                {q.name}: {q.kind === "kann-nicht" ? "kann nicht" : q.kind === "andere-zeit" ? `lieber ${q.startTime}–${q.endTime} Uhr` : "Hinweis"}
              </p>
              {q.note && <p className="mt-0.5 text-[15px] font-medium leading-snug">„{q.note}"</p>}
              {q.proposal && <p className="mt-1 text-[14.5px] font-semibold leading-snug">Vorschlag: {q.proposal.name} · {q.proposal.why}</p>}
              <div className="mt-2.5 flex flex-wrap gap-2">
                <button type="button" disabled={Boolean(busy)} onClick={() => void run(q.id, { action: "decide", requestId: q.id, accept: true })} className={`h-10 rounded-full px-4 text-[14.5px] font-bold disabled:opacity-50 ${n === 0 ? "bg-ink text-paper" : "bg-white/70 dark:bg-paper/40"}`}>
                  {q.kind === "kann-nicht" ? (q.proposal ? `An ${q.proposal.name.split(" ")[0]} geben` : "Freigeben") : "Übernehmen"}
                </button>
                <button type="button" disabled={Boolean(busy)} onClick={() => void run(q.id, { action: "decide", requestId: q.id, accept: false })} className="h-10 rounded-full bg-white/70 px-4 text-[14.5px] font-bold disabled:opacity-50 dark:bg-paper/40">
                  Ablehnen
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {free.length > 0 && (
        <div className="flex flex-col gap-1.5">
          {free.map((s) => (
            <div key={s.id} className="flex items-center gap-3 rounded-2xl bg-fill px-4 py-2.5">
              <div className="min-w-0 flex-1">
                <p className="truncate text-[15px] font-bold">{s.siteName}</p>
                <p className="truncate text-[14px] font-semibold text-soft">
                  {day(s.date)} · {s.startTime}–{s.endTime}
                  {s.proposal ? ` · ${s.proposal.name.split(" ")[0]}` : ""}
                </p>
              </div>
              {s.proposal && (
                <button type="button" disabled={Boolean(busy)} onClick={() => void run(s.id, { action: "decide", slotId: s.id })} className="h-10 shrink-0 rounded-full bg-white/70 px-4 text-[14.5px] font-bold disabled:opacity-50 dark:bg-paper/40">
                  Besetzen
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {note && <p className="text-[14.5px] font-semibold">{note}</p>}
    </div>
  );
}

/* ── Mitarbeitende ──────────────────────────────────────────────────── */

function WorkerBoard({ rel, onChanged }: { rel: MyRelease; onChanged: () => void }) {
  const [busy, setBusy] = useState("");
  const [note, setNote] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [kind, setKind] = useState<"kann-nicht" | "andere-zeit">("kann-nicht");
  const [text, setText] = useState("");
  const [start, setStart] = useState("08:00");
  const [end, setEnd] = useState("11:00");

  async function run(key: string, body: Record<string, unknown>) {
    setBusy(key);
    setNote("");
    const r = await post({ action: "respond", id: rel.id, ...body });
    setBusy("");
    setNote(r.ok ? r.data?.message || "Erledigt." : r.data?.error || "Das hat nicht geklappt.");
    if (r.ok) {
      setEditing(null);
      onChanged();
      window.dispatchEvent(new Event("schifta:shifts-changed"));
    }
  }

  const wishFor = (id: string) => rel.requests.find((q) => q.entryId === id && q.status === "offen");

  return (
    <div className="flex flex-col gap-5 pb-2">
      {rel.message && <p className="rounded-2xl bg-fill px-4 py-3 text-[15px] font-semibold leading-snug">„{rel.message}"</p>}

      {rel.entries.length > 0 && (
        <ul className="flex flex-col gap-1.5">
          {rel.entries.map((e) => {
            const wish = wishFor(e.id);
            return (
              <li key={e.id} className={`rounded-2xl px-4 py-2.5 ${wish ? "bg-primary-faint" : "bg-fill"}`}>
                <div className="flex items-center gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[15px] font-bold">{e.label || e.title}</p>
                    <p className="truncate text-[14px] font-semibold text-soft">
                      {day(e.date)} · {e.startTime}{e.endTime ? `–${e.endTime}` : ""}
                    </p>
                  </div>
                  {!wish && editing !== e.id && (
                    <button type="button" onClick={() => { setEditing(e.id); setStart(e.startTime); setEnd(e.endTime || e.startTime); setText(""); }} className="h-10 shrink-0 rounded-full bg-white/70 px-3.5 text-[14px] font-bold dark:bg-paper/40">
                      Ändern
                    </button>
                  )}
                  {wish && <Pill tone="primary">Wunsch</Pill>}
                </div>
                {editing === e.id && (
                  <div className="mt-3 flex flex-col gap-2.5">
                    <div className="flex gap-2">
                      <button type="button" onClick={() => setKind("kann-nicht")} className={`h-10 rounded-full px-4 text-[14.5px] font-bold ${kind === "kann-nicht" ? "bg-ink text-paper" : "bg-white/70 dark:bg-paper/40"}`}>Kann nicht</button>
                      <button type="button" onClick={() => setKind("andere-zeit")} className={`h-10 rounded-full px-4 text-[14.5px] font-bold ${kind === "andere-zeit" ? "bg-ink text-paper" : "bg-white/70 dark:bg-paper/40"}`}>Andere Zeit</button>
                    </div>
                    {kind === "andere-zeit" && (
                      <div className="flex items-center gap-2 text-[15px] font-bold">
                        <TimeInput value={start} onChange={(x) => setStart(x.target.value)} aria-label="Beginn" className="h-10 rounded-xl bg-white px-3 outline-none dark:bg-paper" />
                        <span>bis</span>
                        <TimeInput value={end} onChange={(x) => setEnd(x.target.value)} aria-label="Ende" className="h-10 rounded-xl bg-white px-3 outline-none dark:bg-paper" />
                      </div>
                    )}
                    <input value={text} onChange={(x) => setText(x.target.value)} maxLength={300} placeholder="Kurz dazu (optional)" className="h-11 rounded-xl bg-white px-3 text-[15px] font-medium outline-none placeholder:text-faint dark:bg-paper" />
                    <button type="button" disabled={Boolean(busy)} onClick={() => void run(e.id, { do: "aenderung", entryId: e.id, kind, note: text, startTime: start, endTime: end })} className="h-10 self-start rounded-full bg-ink px-5 text-[14.5px] font-bold text-paper disabled:opacity-50">
                      Wunsch senden
                    </button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {rel.entries.length > 0 && rel.status !== "zugesagt" && (
        <button type="button" disabled={Boolean(busy)} onClick={() => void run("yes", { do: "zusagen" })} className="h-11 self-start rounded-full bg-ink px-6 text-[15px] font-bold text-paper transition hover:opacity-90 active:scale-[.97] disabled:opacity-50">
          {rel.requests.some((q) => q.status === "offen") ? "Den Rest zusagen" : "Alles zusagen"}
        </button>
      )}

      {rel.openSlots.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <p className="text-[16px] font-bold">Noch frei</p>
          {rel.openSlots.map((s) => (
            <div key={s.id} className="flex items-center gap-3 rounded-2xl bg-fill px-4 py-2.5">
              <div className="min-w-0 flex-1">
                <p className="truncate text-[15px] font-bold">{s.siteName}</p>
                <p className="truncate text-[14px] font-semibold text-soft">{day(s.date)} · {s.startTime}–{s.endTime}</p>
              </div>
              <button type="button" disabled={Boolean(busy)} onClick={() => void run(s.id, { do: "eintragen", slotId: s.id })} className="h-10 shrink-0 rounded-full bg-white/70 px-4 text-[14.5px] font-bold disabled:opacity-50 dark:bg-paper/40">
                Eintragen
              </button>
            </div>
          ))}
        </div>
      )}

      {note && <p className="text-[14.5px] font-semibold">{note}</p>}
    </div>
  );
}
