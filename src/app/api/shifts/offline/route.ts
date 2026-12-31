/**
 * Ohne Netz getippt, jetzt nachgereicht: Start, Pause, Weiter, Ende in einer Anfrage, der Reihe nach
 * (iPhone `Core/OfflineStamps.swift`, Android gleich). Jeder Tipp trägt eine eigene Kennung und zählt nur einmal.
 *
 * POST { sentAt?, stamps: [{ id, kind, at, label?, entryId?, geo?, shiftId? | startId?, earlyReason? }] }
 *  → { results: [{ id, status: "ok" | "already" | "refused", shiftId?, reason?, error? }], shifts }
 *
 * Was in `results` steht, ist erledigt. Was fehlt, behält das Gerät. Eingetragen wird über dieselben Wege wie
 * mit Netz (`api/shifts`), damit jede Regel nur einmal dasteht.
 */
import { NextResponse } from "next/server";
import { GET as list, PATCH as change, POST as start } from "../route";
import { currentUser } from "@/lib/session";
import { cleanStampId, hasStamp, STAMP_KINDS, stampTime, TOO_OLD, type StampKind } from "@/lib/shift-offline";
import type { Shift } from "@/lib/types";

const MOST = 50;
/** Zu weit weg, kein Standort: dieselben Angaben wie bei `api/shifts`, damit das Gerät sein Blatt zeigen kann. */
type Where = { site?: string; distanceM?: number; limitM?: number; lead?: boolean };
type Result = { id: string; status: "ok" | "already" | "refused"; shiftId?: string; reason?: string; error?: string } & Where;
type Reply = { shift?: Shift; already?: boolean; error?: string; reason?: string } & Where;

const same = (a?: string, b?: string) => !(a || "").trim() || !(b || "").trim() || a!.trim().toLowerCase() === b!.trim().toLowerCase();
const hm = (iso: string) => new Date(iso).toLocaleTimeString("de-DE", { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit" });

export async function POST(req: Request) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const body = (await req.json().catch(() => ({}))) as { sentAt?: unknown; stamps?: unknown };
  const stamps = (Array.isArray(body.stamps) ? body.stamps : []).slice(0, MOST) as Record<string, unknown>[];
  // Einmal gemessen gilt für alle: sonst verschöbe die Rechenzeit die späteren Tipps.
  const sent = typeof body.sentAt === "string" ? Date.parse(body.sentAt) : NaN;
  const drift = Number.isFinite(sent) ? Date.now() - sent : null;
  const sentAt = () => (drift === null ? undefined : new Date(Date.now() - drift).toISOString());

  const mine = async (): Promise<Shift[]> => ((await (await list()).json()) as { shifts?: Shift[] }).shifts || [];
  const send = async (go: (r: Request) => Promise<Response>, data: Record<string, unknown>) => {
    const res = await go(new Request(req.url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...data, offlineCapture: true, sentAt: sentAt() }) }));
    return { status: res.status, data: (await res.json().catch(() => ({}))) as Reply };
  };

  const results: Result[] = [];
  /** Kennung eines gemerkten Starts → Schicht auf dem Server; "" = gibt es nicht. */
  const born = new Map<string, string>();
  let shifts = await mine();

  for (const s of stamps) {
    const id = cleanStampId(s?.id);
    if (!id) continue;
    const kind = s.kind as StampKind;
    const done = (r: Omit<Result, "id">) => results.push({ id, ...r });
    if (!STAMP_KINDS.includes(kind)) { done({ status: "refused", reason: "bad-kind", error: "Das ließ sich nicht eintragen." }); continue; }
    const when = stampTime(s.at, sentAt());
    if (!when.ok && when.reason === "bad-time") { done({ status: "refused", reason: "bad-time", error: "Das ließ sich nicht eintragen." }); if (kind === "start") born.set(id, ""); continue; }
    // Ohne `sentAt` ist nicht zu sehen, wie falsch die Uhr geht: liegen lassen, bis das Gerät sie mitschickt.
    if (!when.ok && when.reason === "future" && drift === null) break;

    if (kind === "start") {
      const had = shifts.find((x) => hasStamp(x, id));
      if (had) { born.set(id, had.id); done({ status: "already", shiftId: had.id }); continue; }
      const label = typeof s.label === "string" ? s.label : undefined;
      // Läuft schon eine (anderes Gerät, Antwort verloren) und passt sie dazu, gehören Pause und Ende zu ihr.
      const running = shifts.find((x) => !x.endAt && x.status !== "done");
      if (running && when.ok) {
        if (same(running.label, label) && Date.parse(running.startAt) <= Date.parse(when.at) + 5 * 60_000) {
          born.set(id, running.id); done({ status: "already", shiftId: running.id }); continue;
        }
        born.set(id, "");
        done({ status: "refused", reason: "running", error: `Um ${hm(when.at)} Uhr lief schon eine andere Schicht${running.label ? ` (${running.label})` : ""}. Bitte trag die Zeit nach.` });
        continue;
      }
      const endFollows = stamps.some((x) => x?.kind === "stop" && x.startId === s.id);
      const r = await send(start, { stampId: id, clientAt: s.at, label, geo: s.geo, endFollows });
      if (r.status >= 500) break;
      if (r.data.shift && r.status < 300) {
        born.set(id, r.data.shift.id);
        shifts = [r.data.shift, ...shifts.filter((x) => x.id !== r.data.shift!.id)];
        done({ status: r.data.already ? "already" : "ok", shiftId: r.data.shift.id });
      } else {
        born.set(id, "");
        const { site, distanceM, limitM, lead } = r.data;
        done({ status: "refused", site, distanceM, limitM, lead, reason: r.data.reason || "refused", error: r.data.error || "Der Start ließ sich nicht eintragen. Bitte trag die Zeit nach." });
      }
      continue;
    }

    // Pause, Weiter, Ende: über die Schicht vom Server oder den gemerkten Start.
    const startId = cleanStampId(s.startId);
    const target = typeof s.shiftId === "string" && s.shiftId ? s.shiftId : startId ? born.get(startId) ?? shifts.find((x) => hasStamp(x, startId))?.id : undefined;
    if (target === undefined && startId && stamps.some((x) => x?.id === startId)) break; // Start steht dahinter: falsche Reihenfolge, nichts verwerfen.
    if (!target) { done({ status: "refused", reason: "no-shift", error: "Die Schicht dazu gibt es nicht. Bitte trag die Zeit nach." }); continue; }
    const r = await send(change, { id: target, action: kind, stampId: id, clientAt: s.at, geo: s.geo, ...(kind === "stop" ? { earlyReason: s.earlyReason } : {}) });
    if (r.status >= 500) break;
    if (r.data.shift && r.status < 300) {
      shifts = shifts.map((x) => (x.id === target ? r.data.shift! : x));
      done({ status: r.data.already ? "already" : "ok", shiftId: target });
      continue;
    }
    // Schon in diesem Zustand (auf einem anderen Gerät getippt): das Ziel ist erreicht.
    const now = shifts.find((x) => x.id === target)?.status;
    if ((kind === "pause" && now === "paused") || (kind === "resume" && now === "running")) { done({ status: "already", shiftId: target }); continue; }
    done({ status: "refused", shiftId: target, reason: r.data.reason || "refused", error: r.data.reason === "too-old" ? TOO_OLD : `${kind === "stop" ? "Das Ende" : kind === "pause" ? "Die Pause" : "Das Weiter"}${when.ok ? ` von ${hm(when.at)} Uhr` : ""} ließ sich nicht eintragen. Bitte trag die Zeit nach.` });
  }
  return NextResponse.json({ results, shifts: await mine() });
}
