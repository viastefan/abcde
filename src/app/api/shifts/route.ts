import { startSperre } from "@/lib/anstellung";
import { logShiftCheck } from "@/lib/protection";
import { tellLeadsShiftDone } from "@/lib/shift-check-notify";
import { plannedFor, REPORT_TOLERANCE_MIN } from "@/lib/shift-check-report";
import { clientStop } from "@/lib/client-gate";
import { healSites } from "@/lib/sitelink";
import { createHash, randomUUID } from "crypto";
import { NextResponse, after } from "next/server";
import { after as runAfter } from "next/server";
import { findUser } from "@/lib/auth";
import { companyMembers, companyOfUser } from "@/lib/company";
import { evaluateGeoFlag, matchSite } from "@/lib/geo";
import { checkStart, farReasonLabel, farText, freeRelease, isFarReason, useRelease } from "@/lib/startgate";
import { awardSafe, awardShiftDone, type AwardFeedback } from "@/lib/game";
import { berlinDateStr } from "@/lib/planist";
import { listEntries } from "@/lib/planning";
import { notifyUser } from "@/lib/notify";
import { logShiftEvent, sealOf } from "@/lib/protocol";
import { cleanStampId, freeEnd, freeStart, hasStamp, lateText, noteStamp, stampTime, TOO_OLD } from "@/lib/shift-offline";
import { currentUser } from "@/lib/session";
import { employerOf, leadsOf } from "@/lib/shift-request";
import { storePhoto } from "@/lib/photos";
import { deleteJson, getJson, listJson, putJson, updateJson } from "@/lib/store";
import { applyTimeFix, fixSpan, fixSummary, type TimeFixResult } from "@/lib/time-fix";
import { ownView } from "@/lib/employers";
import { isMonthLocked } from "@/lib/terms";
import { normalizeShift } from "@/lib/normalize";
import { formatDuration, netMs } from "@/lib/types";
import type {
  BreakPeriod,
  Company,
  ConditionLevel,
  DrivePeriod,
  GeoFlag,
  GeoPoint,
  SessionUser,
  Shift,
  ShiftCloseout,
  StoredUser,
  StoryMoment,
} from "@/lib/types";

const CONDITIONS: ConditionLevel[] = ["leicht", "normal", "stark"];

const EARLY_REASONS = [
  { id: "fertig", label: "Fertig" },
  { id: "abgebrochen", label: "Abgebrochen" },
  { id: "abgeloest", label: "Wurde abgelöst" },
  { id: "anderes", label: "Anderes" },
] as const;

/** Firma dieser Schicht (mehrere Arbeitgeber), sonst die gerade gewählte. */
async function companyOfShift(me: StoredUser | null, shift: Shift): Promise<Company | null> {
  if (!me) return null;
  return (shift.companyId ? await employerOf(me, shift) : null) || (await companyOfUser(me));
}

/** Schicht-Abschluss aus dem Body lesen (Zustand Pflicht, Kurztext optional). */
function cleanCloseout(
  body: Record<string, unknown>,
  user: { email: string; name: string },
): ShiftCloseout | undefined {
  const raw = (body.closeout || {}) as { condition?: unknown; note?: unknown };
  if (!CONDITIONS.includes(raw.condition as ConditionLevel)) return undefined;
  const note = cleanText(raw.note, 300);
  return {
    condition: raw.condition as ConditionLevel,
    ...(note ? { note } : {}),
    byEmail: user.email.toLowerCase(),
    byName: user.name,
    at: new Date().toISOString(),
  };
}

async function tellLeads(user: SessionUser, shift: Shift): Promise<void> {
  const me = await findUser(user.email).catch(() => null);
  const company = await companyOfShift(me, shift).catch(() => null);
  if (company) await tellLeadsShiftDone(company, user, shift).catch(() => undefined);
}

/** Hinweis an den Admin, wenn ein Start außerhalb des Orts-Radius lag. */
async function flagAdmin(opts: {
  me: { email: string; name: string };
  company: Company | null;
  flag: GeoFlag;
}) {
  if (!opts.company) return;
  const owner = opts.company.ownerEmail.toLowerCase();
  if (owner === opts.me.email.toLowerCase()) return; // Admin startet selbst — kein Selbst-Hinweis
  await notifyUser({
    userEmail: owner,
    companyId: opts.company.id,
    kind: "geo.flag",
    title: "Start außerhalb des Einsatzorts",
    body: `${opts.me.name} hat ${opts.flag.at === "start" ? "im Einsatz" : "beendet"}, ${opts.flag.distanceM} m von „${opts.flag.siteName}" entfernt (Radius ${opts.flag.radiusM} m). Die Schicht läuft normal weiter.`,
  });
}

const shiftPath = (email: string, id: string) =>
  `tmax/shifts/${encodeURIComponent(email.toLowerCase())}/${id}.json`;
const shiftPrefix = (email: string) => `tmax/shifts/${encodeURIComponent(email.toLowerCase())}/`;

function cleanGeo(input: unknown, at = new Date().toISOString()): GeoPoint | undefined {
  if (!input || typeof input !== "object") return undefined;
  const g = input as { lat?: unknown; lng?: unknown; accuracy?: unknown };
  if (typeof g.lat !== "number" || typeof g.lng !== "number") return undefined;
  // Nur physikalisch mögliche Werte übernehmen.
  if (!Number.isFinite(g.lat) || !Number.isFinite(g.lng)) return undefined;
  if (g.lat < -90 || g.lat > 90 || g.lng < -180 || g.lng > 180) return undefined;
  const accuracy =
    typeof g.accuracy === "number" && Number.isFinite(g.accuracy) && g.accuracy >= 0 && g.accuracy <= 100000
      ? g.accuracy
      : undefined;
  return { lat: g.lat, lng: g.lng, accuracy, ...((input as { simulated?: unknown }).simulated === true ? { simulated: true } : {}), at };
}

/**
 * Uhrzeit eines Tipps — SERVER-ZEIT IST DIE WAHRHEIT (Stefan, 12.12.2026, 19:26 Uhr): Mit Netz gilt ausnahmslos die
 * Server-Zeit, eine falsch gestellte Handy-Uhr ändert nichts. Nur was ausdrücklich ohne Netz erfasst wurde
 * (`offlineCapture: true`), bringt seine eigene Uhrzeit mit (`clientAt`); `sentAt` gleicht eine falsche Uhr aus.
 * Älter als sieben Tage oder aus der Zukunft: nie still übernehmen (lib/shift-offline).
 */
function clientTime(body: Record<string, unknown>): { at: string; offline: boolean; driftMin?: number; tooOld?: boolean } {
  const serverNow = new Date().toISOString();
  if (body.offlineCapture !== true) return { at: serverNow, offline: false };
  const t = stampTime(body.clientAt, body.sentAt);
  if (!t.ok) return { at: serverNow, offline: false, tooOld: t.reason === "too-old" };
  return { at: t.at, offline: t.late, driftMin: t.driftMin };
}

const tooOld = () => NextResponse.json({ error: TOO_OLD, reason: "too-old" }, { status: 409 });

function cleanText(value: unknown, max: number): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, max) : undefined;
}

/** Story-Foto entgegennehmen: zentrale Prüfung/Ablage über lib/photos (Bündel 7). */
async function storeStoryPhoto(email: string, shiftId: string, dataUrl: unknown): Promise<string | undefined> {
  return storePhoto(`tmax/shifts/${encodeURIComponent(email.toLowerCase())}/${shiftId}/story`, dataUrl);
}

export async function GET() {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const all = (await listJson<Shift>(shiftPrefix(user.email))).map(normalizeShift);
  // Mehrere Arbeitgeber: der Stundenzettel zeigt nur die Schichten des gewählten Betriebs (17.12.2026, vorher alle gemischt).
  // Eine noch laufende Schicht bleibt immer sichtbar, sonst ließe sie sich nach dem Wechsel nicht beenden.
  const me = await findUser(user.email);
  const company = me ? await companyOfUser(me) : null;
  const mine = me && company ? ownView(company.id, me, all) : all;
  const shifts = all.filter((s) => !s.endAt || mine.includes(s));
  shifts.sort((a, b) => b.startAt.localeCompare(a.startAt));
  return NextResponse.json({ shifts });
}

/** Schicht starten. */

/**
 * Gamification zum Schichtende: Coins für die abgeschlossene Schicht,
 * Pünktlichkeits-Bonus bei Plan-Start (≤ 5 Min. nach Plan, max. 45 Min.
 * vorher) und Wochen-Bonus — serverseitig geprüft + idempotent
 * (lib/game.ts). Fehler hier dürfen das Schichtende nie blockieren.
 */
async function gameFeedbackForStop(user: SessionUser, shift: Shift): Promise<AwardFeedback | null> {
  try {
    const me = await findUser(user.email);
    const company = await companyOfShift(me, shift);
    if (!company) return null;
    let onTime = false;
    const entries = await listEntries(user.email).catch(() => []);
    const date = berlinDateStr(new Date(shift.startAt));
    const planned = entries.find((e) => e.date === date);
    if (planned) {
      const fmt = new Intl.DateTimeFormat("de-DE", { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit", hour12: false });
      const [h, m] = fmt.format(new Date(shift.startAt)).split(":").map(Number);
      const [ph, pm] = planned.startTime.split(":").map(Number);
      const actual = h * 60 + m;
      const plan = ph * 60 + pm;
      onTime = actual <= plan + 5 && actual >= plan - 45;
    }
    // Punkte nur für echte Arbeit: an einem Objekt und mindestens 15 Minuten (Stefan, 16.12.2026).
    const ms = new Date(shift.endAt || Date.now()).getTime() - new Date(shift.startAt).getTime();
    if (!shift.label?.trim() || ms < 15 * 60_000) return null;
    const done = await awardShiftDone({
      companyId: company.id,
      userEmail: user.email,
      shiftId: shift.id,
      onTime,
      at: shift.endAt || new Date().toISOString(),
    });
    // Eingesprungen: der heutige Einsatz war eine Vertretung/Übernahme.
    if (planned?.coverFrom) {
      await awardSafe({
        companyId: company.id,
        userEmail: user.email,
        kind: "eingesprungen",
        coins: 0,
        reason: `Eingesprungen für ${planned.coverFrom}`,
        refId: `cover:${planned.id}`,
      });
    }
    // Hilfe fürs Team: eine echte Übergabe-Notiz (mind. 20 Zeichen) beim Abschluss.
    if ((shift.closeout?.note || "").trim().length >= 20) {
      const extra = await awardSafe({
        companyId: company.id,
        userEmail: user.email,
        kind: "uebergabe",
        coins: 0,
        reason: "Übergabe-Notiz geschrieben",
        refId: shift.id,
      });
      if (extra) return { ...extra, coinsAwarded: done.coinsAwarded + extra.coinsAwarded, newTrophies: done.newTrophies, levelUp: done.levelUp || extra.levelUp };
    }
    return done;
  } catch {
    return null;
  }
}

export async function POST(req: Request) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const existing = await listJson<Shift>(shiftPrefix(user.email));
  // Derselbe Tipp noch einmal, weil die Antwort verloren ging: die Schicht gibt es schon.
  const stampId = cleanStampId(body.stampId);
  const again = stampId ? existing.find((s) => hasStamp(s, stampId)) : undefined;
  if (again) return NextResponse.json({ shift: normalizeShift(again), already: true });
  if (existing.some((s) => s.status === "running" || s.status === "paused")) {
    return NextResponse.json({ error: "Es läuft schon eine Schicht." }, { status: 409 });
  }
  const now = new Date().toISOString();
  // Offline erfasster Start (Phase H): Geräte-Zeit zählt, ehrlich markiert.
  const start = clientTime(body);
  if (start.tooOld) return tooOld();
  // Keine Überschneidung (Sicherheits-Runde, 13.12.2026): Ein spät
  // nachgereichter Offline-Start darf nie in eine schon beendete Schicht
  // derselben Person fallen, sonst zählte dieselbe Zeit doppelt.
  start.at = freeStart(start.at, existing);
  const shift: Shift = {
    id: randomUUID(),
    userEmail: user.email,
    status: "running",
    startAt: start.at,
    startGeo: cleanGeo(body.geo, start.at),
    breaks: [],
    drives: [],
    label: typeof body.label === "string" && body.label.trim() ? body.label.trim().slice(0, 80) : undefined,
    offline: start.offline || undefined,
    createdAt: now,
  };
  if (stampId) noteStamp(shift, { id: stampId, kind: "start", at: start.at, ...(start.offline ? { late: now } : {}) });
  // Standort-Radius: passt ein Einsatzort zum Label, wird der Start-Start
  // geprüft — außerhalb gibt es nur eine Markierung, kein Blocken.
  const me = await findUser(user.email);
  // Mehrere Arbeitgeber (15.12.2026): Passt ein heutiger Einsatz zum Objekt,
  // zählt die Zeit zu dessen Firma, sonst zur gerade gewählten.
  const place = (shift.label || "").toLowerCase();
  const plan = place
    ? (await listEntries(user.email).catch(() => [])).find((e) => e.date === berlinDateStr(new Date(shift.startAt)) && (e.label || e.title || "").trim().toLowerCase() === place)
    : undefined;
  const company = me ? (plan?.companyId ? await employerOf(me, plan) : null) || (await companyOfUser(me)) : null;
  // Auftraggeber starten keine Schichten: sie arbeiten nicht für die Firma (lib/client-gate).
  const stop = clientStop(me, me ? await companyOfUser(me) : null);
  if (stop) return stop;
  // „Start erst nach Unterschrift" (Schalter der Firma, lib/anstellung): ohne unterschriebenen Vertrag startet nichts.
  const sperre = shift.offline ? null : await startSperre(company, me);
  if (sperre) return NextResponse.json(sperre, { status: 409 });
  // Erst das Objekt, dann die Schicht (Stefan, 16.12.2026). Offline Erfasstes
  // geht nie verloren: das wird trotzdem angenommen.
  if (company && !shift.offline && !(company.sites || []).length && !(await healSites(company)).sites?.length) {
    const lead = company.ownerEmail === user.email.toLowerCase() || me?.memberRole === "admin";
    return NextResponse.json({ error: lead ? "Leg zuerst ein Objekt an, dann kannst du die Schicht starten." : "Es gibt noch kein Objekt. Deine Leitung legt zuerst eins an.", reason: "no-site" }, { status: 409 });
  }
  // Gibt es Objekte, gehört jede Schicht zu einem (Stefan, 16.12.2026). Eins allein nimmt der Server von selbst.
  if (company && !shift.label) {
    const names = (company.sites || []).map((s) => s.name).filter(Boolean);
    if (names.length === 1) shift.label = names[0];
    else if (names.length && !shift.offline) return NextResponse.json({ error: "Wähle zuerst das Objekt, an dem du arbeitest.", reason: "pick-site" }, { status: 409 });
  }
  if (company) shift.companyId = company.id;
  // Ein geplanter Einsatz startet an seinem Tag (Stefan, 29.12.2026: der Einsatz vom 31. ließ sich am 29. starten).
  if (typeof body.entryId === "string" && body.entryId && !shift.offline) {
    const entry = (await listEntries(user.email).catch(() => [])).find((e) => e.id === body.entryId);
    if (entry && entry.date !== berlinDateStr(new Date(shift.startAt))) {
      const day = new Date(`${entry.date}T12:00:00Z`).toLocaleDateString("de-DE", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
      return NextResponse.json({ error: `Dieser Einsatz ist für ${day} geplant. Er startet an seinem Tag.`, reason: "not-today", date: entry.date }, { status: 409 });
    }
  }
  // Angestellte starten nur, was für sie geplant ist (Stefan, 02.01.2027: „Wieso kann ich als Putzkraft einfach bei einem Objekt
  // starten, das ich wähle? Das gehört alles dem Admin."). Ohne Einsatz heute an diesem Objekt braucht es die einmalige Freigabe
  // der Leitung, außer die Firma erlaubt freies Starten (START_OHNE_PLAN=frei stellt nur für lokale Prüfläufe die Vorgabe um). Wer die Firma führt, plant selbst. Beispiel-Firmen und offline Erfasstes bleiben frei.
  let planFree: Awaited<ReturnType<typeof freeRelease>> = null;
  if (company && !company.demo && !shift.offline && shift.label && (company.startFree ?? process.env.START_OHNE_PLAN === "frei") !== true && !(company.ownerEmail === user.email.toLowerCase() || me?.memberRole === "admin")) {
    const today = berlinDateStr(new Date(shift.startAt)), here = shift.label.trim().toLowerCase();
    const mine = (await listEntries(user.email).catch(() => [])).some((e) => e.date === today && (!(e.label || "").trim() || (e.label || "").trim().toLowerCase() === here));
    if (!mine) {
      planFree = await freeRelease(company.id, user.email, shift.label).catch(() => null);
      if (!planFree) return NextResponse.json({ error: `Für heute ist bei „${shift.label}" kein Einsatz für dich geplant. Frag deine Leitung.`, reason: "not-planned", site: shift.label }, { status: 409 });
    }
  }
  // Start nur am Objekt (lib/startgate): zu weit weg startet nichts. Die App fragt nach dem Grund.
  const site = matchSite(company?.sites, shift.label);
  const gate = checkStart({ company, site, geo: shift.startGeo, offline: shift.offline });
  if (!gate.ok && company && site) {
    const leads = company.ownerEmail === user.email.toLowerCase() || me?.memberRole === "admin";
    const base = { site: site.name, distanceM: gate.distanceM, limitM: gate.limitM, lead: leads };
    if (gate.reason === "need-location") {
      return NextResponse.json({ error: "Schalte den Standort ein. Die Schicht startet nur am Objekt.", reason: "need-location", ...base }, { status: 409 });
    }
    // Wer die Firma führt, gibt sich mit einem Grund selbst frei. Alle anderen brauchen die Freigabe der Leitung.
    const own = leads && isFarReason(body.far?.why) && body.far.why !== "unterwegs" && body.far.why !== "objekt" ? { why: body.far.why as string, note: typeof body.far.note === "string" ? body.far.note.trim().slice(0, 200) || undefined : undefined } : null;
    const free = own ? null : await freeRelease(company.id, user.email, site.name);
    if (own) shift.farStart = { distanceM: gate.distanceM, limitM: gate.limitM, why: own.why, note: own.note, by: user.email.toLowerCase(), byName: user.name, self: true };
    else if (free && (await useRelease(free))) shift.farStart = { distanceM: gate.distanceM, limitM: gate.limitM, why: free.why, note: free.note, by: free.by || "", byName: free.byName };
    else {
      return NextResponse.json({ error: `Du bist ${farText(gate.distanceM || 0)} von „${site.name}" entfernt. Die Schicht startet nur am Objekt.`, reason: "too-far", ...base }, { status: 409 });
    }
  }
  // Die Freigabe ohne Plan gilt einmal.
  if (planFree) await useRelease(planFree).catch(() => false);
  // Hat die Leitung einen früheren Start freigegeben, ist die Bitte damit eingelöst (api/shifts/release).
  if (company && shift.label) { const soon = await freeRelease(company.id, user.email, shift.label, true).catch(() => null); if (soon) await useRelease(soon).catch(() => false); }
  const flag = evaluateGeoFlag({ sites: company?.sites, label: shift.label, geo: shift.startGeo, at: "start" });
  if (flag) shift.geoFlag = flag;
  await putJson(shiftPath(user.email, shift.id), shift);
  // Doppel-Start (Doppeltipp, Offline-Wiederholung, zwei Geräte): Nach dem
  // Schreiben noch einmal prüfen. Laufen zwei, gewinnt die zuerst
  // angelegte — die eigene wird zurückgenommen (Sicherheits-Prüfung, 13.12.2026).
  const after = await listJson<Shift>(shiftPrefix(user.email));
  const running = after
    .filter((s) => s.status === "running" || s.status === "paused")
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
  if (running.length > 1 && running[0].id !== shift.id) {
    await deleteJson(shiftPath(user.email, shift.id));
    return NextResponse.json({ error: "Es läuft schon eine Schicht.", shift: running[0] }, { status: 409 });
  }
  await logShiftEvent(
    user,
    shift,
    "shift.start",
    `Schicht gestartet · ${shift.label || "Ohne Objekt"} · Start ${shift.startAt}${shift.startGeo ? " · Start-Ort erfasst" : ""}${shift.offline ? ` · ${lateText(now, start.driftMin)}` : ""}${shift.farStart ? ` · ${farText(shift.farStart.distanceM || 0)} entfernt, Grund: ${farReasonLabel(shift.farStart.why)}${shift.farStart.self ? " (selbst freigegeben)" : ` (freigegeben von ${shift.farStart.byName || shift.farStart.by})`}` : ""}`,
  );
  if (flag) await flagAdmin({ me: user, company, flag });
  // Start-Meldung an den Admin (Stefan, 14.12.2026): Wer startet, erscheint
  // live bei der Leitung — als Eintrag in den Hinweisen und als Push.
  // Alle mit Leitung bekommen genau eine; wer sie nicht will, schaltet die Art aus.
  // Kommt das Ende in derselben Nachreichung gleich mit, reicht der Leitung die eine Nachricht vom Ende.
  if (company && !(shift.offline && body.endFollows === true)) {
    const mine = user.email.toLowerCase();
    runAfter(async () => {
      const admins = (await companyMembers(company.id).catch(() => [])).filter((m) => m.memberRole === "admin").map((m) => m.email.toLowerCase());
      const at = new Date(shift.startAt).toLocaleTimeString("de-DE", { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit" });
      const planned = plannedFor(shift, await listEntries(user.email).catch(() => []));
      const early = planned ? Math.round((planned.from - Date.parse(shift.startAt)) / 60_000) : 0;
      const hint = early > REPORT_TOLERANCE_MIN ? `. ${early} min früher als geplant, bitte bei der Freigabe bestätigen` : "";
      for (const to of new Set([company.ownerEmail.toLowerCase(), ...admins])) {
        if (to === mine) continue;
        await notifyUser({
          userEmail: to,
          companyId: company.id,
          kind: "shift.start",
          title: `${(user.name || user.email).split(" ")[0]} hat den Dienst begonnen`,
          body: `${shift.label || "Ohne Objekt"}, seit ${at} Uhr${shift.offline ? ", ohne Netz erfasst" : ""}${hint}`,
        }).catch(() => undefined);
      }
    });
  }
  return NextResponse.json({ shift }, { status: 201 });
}

/** pause | resume | stop | edit | fixTime | delete | addStory | driveStart | driveStop | addDrive | sign */
export async function PATCH(req: Request) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const id = String(body.id || "");
  const action = String(body.action || "");
  const shifts = await listJson<Shift>(shiftPrefix(user.email));
  // Gerade erst angelegt und in der Liste der Ablage noch nicht zu sehen: dann direkt lesen.
  const shift = shifts.find((s) => s.id === id) || (/^[\w-]{8,64}$/.test(id) ? await getJson<Shift>(shiftPath(user.email, id)) : null);
  if (!shift) return NextResponse.json({ error: "Schicht nicht gefunden." }, { status: 404 });
  const now = new Date().toISOString();

  // Abgeschlossene Zeiten schützen (Sicherheits-Prüfung, 13.12.2026):
  // freigegebene Schichten und Schichten in einem gesperrten Abrechnungs-
  // monat lassen sich nicht mehr löschen oder nachträglich ändern.
  if (["delete", "edit", "addDrive"].includes(action)) {
    if (shift.approval?.status === "freigegeben") {
      return NextResponse.json(
        { error: "Diese Schicht ist freigegeben. Änderungen bitte als Korrektur beantragen." },
        { status: 409 },
      );
    }
    const meUser = await findUser(user.email);
    const comp = meUser ? await companyOfUser(meUser) : null;
    // Mehrere Arbeitgeber: gesperrt ist der Monat der Firma, zu der die Schicht gehört.
    const lockAt = shift.companyId || comp?.id;
    if (lockAt && (await isMonthLocked(lockAt, berlinDateStr(shift.startAt).slice(0, 7)))) {
      return NextResponse.json(
        { error: "Der Monat ist abgerechnet und gesperrt. Änderungen bitte als Korrektur beantragen." },
        { status: 409 },
      );
    }
  }

  if (action === "delete") {
    // Die Löschung selbst bleibt in der Kette sichtbar — der Eintrag
    // (mit Prüfsumme des letzten Stands) überlebt den Datensatz.
    // Zusätzlich bleibt eine Kopie im Ablage-Ordner (Aufbewahrung).
    await putJson(`tmax/shifts-deleted/${encodeURIComponent(user.email.toLowerCase())}/${shift.id}.json`, {
      ...shift,
      deletedAt: now,
    });
    await logShiftEvent(
      user,
      shift,
      "shift.delete",
      `Schicht gelöscht · ${shift.label || "Ohne Objekt"} · Start ${shift.startAt}`,
    );
    await deleteJson(shiftPath(user.email, shift.id));
    return NextResponse.json({ ok: true });
  }
  if (action === "addStory") {
    // Moment zur Session-Story: nur während der laufenden/pausierten Session.
    if (shift.status === "done") {
      return NextResponse.json({ error: "Die Session ist schon beendet." }, { status: 400 });
    }
    const note = cleanText(body.note, 500);
    const photoUrl = await storeStoryPhoto(user.email, shift.id, body.photo);
    if (!note && !photoUrl) {
      return NextResponse.json({ error: "Bitte ein Foto oder eine Notiz festhalten." }, { status: 400 });
    }
    const moment: StoryMoment = {
      id: randomUUID(),
      note,
      photoUrl,
      geo: cleanGeo(body.geo),
      at: now,
      ...(photoUrl && typeof body.photo === "string" ? { photoSha: createHash("sha256").update(Buffer.from(body.photo.split(",")[1] || "", "base64")).digest("hex") } : {}),
    };
    shift.story = [...(shift.story || []), moment];
    await putJson(shiftPath(user.email, shift.id), shift);
    // In der Kette steht, DASS etwas festgehalten wurde (und der Abdruck), nie der Wortlaut: die Kette lässt sich nicht löschen.
    await logShiftEvent(user, shift, "shift.note", `${photoUrl && note ? "Foto mit Notiz" : photoUrl ? "Foto" : "Notiz"} festgehalten · ${shift.label || "Ohne Objekt"} · ${now}${moment.photoSha ? ` · Prüfsumme ${moment.photoSha.slice(0, 12)}` : ""}`);
    return NextResponse.json({ shift });
  }
  if (action === "removeStory") {
    // Moment wieder entfernen — nur solange die Session läuft (danach
    // ist die Story Teil des Berichts und bleibt unverändert).
    if (shift.status === "done") {
      return NextResponse.json({ error: "Die Session ist schon beendet." }, { status: 400 });
    }
    const momentId = typeof body.momentId === "string" ? body.momentId : "";
    const gone = (shift.story || []).find((m) => m.id === momentId);
    if (!gone) return NextResponse.json({ error: "Moment nicht gefunden." }, { status: 404 });
    shift.story = (shift.story || []).filter((m) => m.id !== momentId);
    await putJson(shiftPath(user.email, shift.id), shift);
    await logShiftEvent(user, shift, "shift.note", `${gone.photoUrl ? "Foto" : "Notiz"} von ${gone.at} wieder entfernt · ${shift.label || "Ohne Objekt"}`);
    return NextResponse.json({ shift });
  }
  if (action === "edit") {
    // Ort/Kunde und Notiz korrigieren (z. B. Tippfehler, vergessene Notiz).
    const label = cleanText(body.label, 80);
    const note = cleanText(body.note, 500);
    const was = { label: shift.label, note: shift.note };
    if (label !== undefined) shift.label = label;
    if (typeof body.label === "string" && !body.label.trim()) shift.label = undefined;
    if (note !== undefined) shift.note = note;
    if (typeof body.note === "string" && !body.note.trim()) shift.note = undefined;
    // Änderung an einer entschiedenen Schicht (9.4): Die Freigabe gilt
    // nicht mehr — der Admin muss erneut entscheiden.
    const hadApproval = Boolean(shift.approval);
    if (shift.approval) delete shift.approval;
    // Der alte Stand bleibt lesbar (31.12.2026): er steht an der Schicht, der Ort zusätzlich in der Kette.
    const edits = (["label", "note"] as const).filter((k) => (was[k] || "") !== (shift[k] || "")).map((k) => ({ at: now, by: user.email.toLowerCase(), field: k, from: was[k] || "", to: shift[k] || "" }));
    if (edits.length) shift.edits = [...(shift.edits || []), ...edits].slice(-40);
    const said = edits.map((e) => (e.field === "label" ? `Ort: „${e.from || "Ohne Objekt"}“ → „${e.to || "Ohne Objekt"}“` : e.from ? "Notiz geändert, der alte Text steht an der Schicht" : "Notiz ergänzt"));
    await putJson(shiftPath(user.email, shift.id), shift);
    await logShiftEvent(
      user,
      shift,
      "shift.edit",
      `Schichtdaten geändert (Ort/Notiz)${said.length ? ` · ${said.join(" · ")}` : ""}${hadApproval ? " · Freigabe zurückgesetzt" : ""}`,
    );
    return NextResponse.json({ shift });
  }
  if (action === "fixTime") {
    // Zurückgeschickte Zeit korrigieren (15.6): neue Zeiten mit Grund, danach liegt sie wieder bei der Leitung.
    const first = applyTimeFix(shift, body);
    if (!first.ok) return NextResponse.json({ error: first.error }, { status: first.status });
    const meUser = await findUser(user.email);
    const comp = await companyOfShift(meUser, shift);
    if (comp) {
      for (const m of new Set(first.months.map((d) => berlinDateStr(d).slice(0, 7)))) {
        if (await isMonthLocked(comp.id, m)) return NextResponse.json({ error: "Der Monat ist abgerechnet und gesperrt. Sprich deine Leitung an." }, { status: 409 });
      }
    }
    // Am gespeicherten Stand rechnen: hat die Leitung inzwischen entschieden, gewinnt ihre Entscheidung.
    const out: { r: TimeFixResult } = { r: first };
    const saved = await updateJson<Shift>(shiftPath(user.email, shift.id), (cur) => {
      if (!cur) return undefined;
      out.r = applyTimeFix(cur, body);
      return out.r.ok ? out.r.shift : undefined;
    });
    const done = out.r;
    if (!done.ok) return NextResponse.json({ error: done.error }, { status: done.status });
    if (!saved) return NextResponse.json({ error: "Schicht nicht gefunden." }, { status: 404 });
    const { fix, shift: next } = done;
    const entry = await logShiftEvent(user, next, "shift.edit", fixSummary(fix, next));
    if (comp) {
      const mine = user.email.toLowerCase();
      const name = (user.name || user.email).split(" ")[0];
      const jetzt = fixSpan({ startAt: next.startAt, endAt: next.endAt });
      for (const to of (await leadsOf(comp).catch(() => [comp.ownerEmail.toLowerCase()])).filter((e) => e !== mine)) {
        await notifyUser({
          userEmail: to,
          companyId: comp.id,
          kind: "correction.request",
          title: fix.changed ? `${name} hat die Zeit korrigiert` : `${name} hat die Zeit bestätigt`,
          body: `${next.label || "Ohne Objekt"}, ${berlinDateStr(next.startAt).split("-").reverse().join(".")}: ${jetzt}${fix.changed ? `, vorher ${fixSpan({ startAt: fix.startAt, endAt: fix.endAt })}` : ""}. Wartet auf deine Freigabe.`,
          ref: { type: "time", id: next.id, email: mine },
        }).catch(() => undefined);
      }
    }
    return NextResponse.json({ shift: next, ...sealOf(entry) });
  }
  if (action === "driveStart") {
    // Fahrzeit starten: nur in der laufenden Schicht, nicht parallel zu Pause/Fahrt.
    if (shift.status !== "running") {
      return NextResponse.json({ error: "Fahrzeit geht nur in der laufenden Schicht." }, { status: 400 });
    }
    const drives = shift.drives || [];
    if (drives.some((d) => !d.endAt)) {
      return NextResponse.json({ error: "Die Fahrzeit läuft schon." }, { status: 400 });
    }
    drives.push({ id: randomUUID(), startAt: now });
    shift.drives = drives;
    await putJson(shiftPath(user.email, shift.id), shift);
    await logShiftEvent(user, shift, "shift.drive", `Fahrzeit begonnen · ${now}`);
    return NextResponse.json({ shift });
  }
  if (action === "driveStop") {
    const open = (shift.drives || []).find((d) => !d.endAt);
    if (!open) return NextResponse.json({ error: "Keine laufende Fahrzeit." }, { status: 400 });
    open.endAt = now;
    await putJson(shiftPath(user.email, shift.id), shift);
    await logShiftEvent(user, shift, "shift.drive", `Fahrzeit beendet · ${now}`);
    return NextResponse.json({ shift });
  }
  if (action === "addDrive") {
    // Fahrzeit nachträglich eintragen: klare Von/Bis-Zeiten innerhalb der Schicht.
    const start = typeof body.startAt === "string" ? new Date(body.startAt) : null;
    const end = typeof body.endAt === "string" ? new Date(body.endAt) : null;
    if (!start || !end || Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start) {
      return NextResponse.json({ error: "Bitte eine gültige Von- und Bis-Zeit angeben (Bis nach Von)." }, { status: 400 });
    }
    const shiftStart = new Date(shift.startAt).getTime();
    const shiftEnd = shift.endAt ? new Date(shift.endAt).getTime() : Date.now();
    if (start.getTime() < shiftStart || end.getTime() > shiftEnd) {
      return NextResponse.json({ error: "Die Fahrzeit muss innerhalb der Schicht liegen." }, { status: 400 });
    }
    if (end.getTime() - start.getTime() > 12 * 3600_000) {
      return NextResponse.json({ error: "Fahrzeit ist zu lang (max. 12 Stunden)." }, { status: 400 });
    }
    // Dieselbe Zeit nie zweimal abziehen: weder doppelt getippt noch über einer Pause.
    const covers = (p: { startAt: string; endAt?: string }) => new Date(p.startAt).getTime() < end.getTime() && (p.endAt ? new Date(p.endAt).getTime() : Date.now()) > start.getTime();
    if ((shift.drives || []).some(covers)) return NextResponse.json({ error: "In dieser Zeit steht schon eine Fahrzeit." }, { status: 409 });
    if ((shift.breaks || []).some(covers)) return NextResponse.json({ error: "In dieser Zeit steht schon eine Pause." }, { status: 409 });
    const period: DrivePeriod = { id: randomUUID(), startAt: start.toISOString(), endAt: end.toISOString() };
    shift.drives = [...(shift.drives || []), period];
    // Wie beim Bearbeiten: eine zurückgeschickte Zeit liegt danach wieder zur Entscheidung bereit.
    if (shift.approval) delete shift.approval;
    await putJson(shiftPath(user.email, shift.id), shift);
    await logShiftEvent(user, shift, "shift.drive", `Fahrzeit nachgetragen · ${period.startAt} bis ${period.endAt} · Schicht ${shift.startAt}`);
    return NextResponse.json({ shift });
  }
  if (action === "closeout") {
    // Schicht-Abschluss: Zustand + optionaler Kurztext, nur an beendeten
    // Schichten und nur durch die Arbeitskraft selbst (eigene Schicht).
    if (shift.status !== "done") {
      return NextResponse.json({ error: "Der Abschluss geht erst nach dem Schichtende." }, { status: 400 });
    }
    const closeout = cleanCloseout(body, user);
    if (!closeout) {
      return NextResponse.json({ error: "Bitte einen Zustand wählen (leicht / normal / stark)." }, { status: 400 });
    }
    const earlier = shift.closeout?.condition;
    shift.closeout = closeout;
    await putJson(shiftPath(user.email, shift.id), shift);
    await logShiftEvent(user, shift, "shift.closeout", `Abschluss: Zustand ${closeout.condition}${earlier && earlier !== closeout.condition ? ` (vorher ${earlier})` : ""}${closeout.note ? " · mit Notiz" : ""}`);
    return NextResponse.json({ shift });
  }
  if (action === "sign") {
    // Kundenunterschrift auf dem Session-Bericht: nur für beendete Schichten.
    if (shift.status !== "done") {
      return NextResponse.json({ error: "Unterschreiben geht erst nach dem Schichtende." }, { status: 400 });
    }
    const name = cleanText(body.name, 80);
    if (!name) return NextResponse.json({ error: "Bitte den Namen des Unterzeichners angeben." }, { status: 400 });
    const imageUrl = await storeStoryPhoto(user.email, shift.id, body.image);
    if (!imageUrl) return NextResponse.json({ error: "Bitte zuerst auf dem Feld unterschreiben." }, { status: 400 });
    shift.signature = { name, imageUrl, signedAt: now };
    await putJson(shiftPath(user.email, shift.id), shift);
    await logShiftEvent(user, shift, "shift.sign", `Session-Bericht vom Kunden unterschrieben · ${name} · ${now}`);
    return NextResponse.json({ shift });
  }
  if (action === "signEmployee") {
    // Arbeitsschein (Bündel 8): Die Arbeitskraft unterschreibt ihre
    // eigene beendete Schicht auf dem Gerät — steht mit Zeitstempel
    // im PDF-Bericht, der Admin sieht den Status „unterschrieben".
    if (shift.status !== "done") {
      return NextResponse.json({ error: "Unterschreiben geht erst nach dem Schichtende." }, { status: 400 });
    }
    const name = cleanText(body.name, 80);
    if (!name) return NextResponse.json({ error: "Bitte den Namen des Unterzeichners angeben." }, { status: 400 });
    const imageUrl = await storeStoryPhoto(user.email, shift.id, body.image);
    if (!imageUrl) return NextResponse.json({ error: "Bitte zuerst auf dem Feld unterschreiben." }, { status: 400 });
    shift.employeeSignature = { name, imageUrl, signedAt: now };
    await putJson(shiftPath(user.email, shift.id), shift);
    await logShiftEvent(user, shift, "shift.signEmployee", `Arbeitsschein unterschrieben · ${name} · ${now}`);
    return NextResponse.json({ shift });
  }

  // Zeitstempel des Stempels: Server-Zeit — oder bei ausdrücklich
  // offline erfassten Stempeln (Phase H) deren Geräte-Zeit. clientTime
  // liefert in beiden Fällen den fertigen Wert in `at`.
  const stamp = clientTime(body);
  const stampId = cleanStampId(body.stampId);
  // Derselbe Tipp noch einmal, weil die Antwort verloren ging: schon eingetragen.
  if (hasStamp(shift, stampId)) return NextResponse.json({ shift, already: true });
  if (stamp.tooOld) return tooOld();
  // Reihenfolge erzwingen (Sicherheits-Prüfung, 13.12.2026): Ein spät
  // nachgereichter Offline-Stempel darf nie vor dem Schichtstart oder dem
  // letzten Ereignis liegen — sonst entstünden negative Pausen oder
  // „Ende vor Start".
  const lastEvent = [
    shift.startAt,
    ...(shift.breaks || []).flatMap((b) => [b.startAt, b.endAt || ""]),
    ...(shift.drives || []).flatMap((d) => [d.startAt, d.endAt || ""]),
  ]
    .filter(Boolean)
    .sort()
    .pop() as string;
  const inOrder = stamp.at < lastEvent ? lastEvent : stamp.at;
  // Ein nachgereichtes Ende reicht nie in die nächste Schicht hinein.
  const stampAt = stamp.offline && action === "stop" ? freeEnd(inOrder, shift, shifts) : inOrder;
  if (stamp.offline) shift.offline = true;
  const late = stamp.offline ? ` · ${lateText(now, stamp.driftMin)}` : "";
  if (stampId && (action === "pause" || action === "resume" || action === "stop")) {
    noteStamp(shift, { id: stampId, kind: action, at: stampAt, ...(stamp.offline ? { late: now } : {}) });
  }

  if (action === "pause" && shift.status === "running") {
    shift.status = "paused";
    // Eine laufende Fahrt endet mit der Pause — sonst zögen Pause und
    // Fahrt dieselbe Zeit doppelt von der Arbeitszeit ab.
    const openDriveP = (shift.drives || []).find((d) => !d.endAt);
    if (openDriveP) openDriveP.endAt = stampAt;
    // Auch der Pausen-Start hält seinen Standort fest (Bündel 11) —
    // Standort gibt es nur an Starten, nie als Verlauf.
    shift.breaks.push({ id: randomUUID(), startAt: stampAt, startGeo: cleanGeo(body.geo, stampAt) });
  } else if (action === "resume" && shift.status === "paused") {
    shift.status = "running";
    const open = (shift.breaks || []).find((b) => !b.endAt);
    if (open) {
      open.endAt = stampAt;
      open.endGeo = cleanGeo(body.geo, stampAt);
    }
  } else if (action === "stop" && (shift.status === "running" || shift.status === "paused")) {
    const open = (shift.breaks || []).find((b) => !b.endAt);
    if (open) {
      open.endAt = stampAt;
      open.endGeo = cleanGeo(body.geo, stampAt);
    }
    const openDrive = (shift.drives || []).find((d) => !d.endAt);
    if (openDrive) openDrive.endAt = stampAt;
    shift.status = "done";
    shift.endAt = stampAt;
    shift.endGeo = cleanGeo(body.geo, stampAt);
    // Live-Standort endet automatisch mit dem Schichtende.
    await deleteJson(`tmax/livepos/${encodeURIComponent(user.email.toLowerCase())}.json`).catch(() => undefined);
    if (typeof body.note === "string" && body.note.trim()) shift.note = body.note.trim().slice(0, 500);
    // Abschluss direkt beim Schicht beenden mitgeben (Zustand + Kurztext).
    const closeout = cleanCloseout(body, user);
    if (closeout) shift.closeout = closeout;
    // Weniger als die Hälfte der geplanten Zeit: die App fragt nach dem Grund (Stefan, 30.12.2026, 03:22).
    const early = EARLY_REASONS.find((r) => r.id === body.earlyReason);
    if (early) shift.earlyReason = early.id;
    const why = early ? ` · früher beendet: ${early.label}` : "";
    // Auch der Stopp-Start wird gegen den Orts-Radius geprüft.
    const me = await findUser(user.email);
    const company = await companyOfShift(me, shift);
    const flag = evaluateGeoFlag({ sites: company?.sites, label: shift.label, geo: shift.endGeo, at: "stop" });
    if (flag && !shift.geoFlag) {
      shift.geoFlag = flag;
      await putJson(shiftPath(user.email, shift.id), shift);
      const entry = await logShiftEvent(
        user,
        shift,
        "shift.stop",
        `Schicht beendet · Ende ${stampAt}${shift.endGeo ? " · Start-Ort erfasst" : ""} · Orts-Hinweis: ${flag.distanceM} m von ${flag.siteName} entfernt (Radius ${flag.radiusM} m)${why}${late}`,
      );
      await flagAdmin({ me: user, company, flag });
      after(() => logShiftCheck(user, shift));
      after(() => tellLeads(user, shift));
      const game = await gameFeedbackForStop(user, shift);
      return NextResponse.json({ shift, ...sealOf(entry), ...(game ? { game } : {}) });
    }
  } else if (action === "stop" && shift.status === "done") {
    // Schon beendet (z. B. doppelt gesendet oder später aus der Offline-
    // Schlange nachgespielt): Das Ziel ist erreicht — Erfolg melden,
    // nichts überschreiben (BUG-FIX 13.12.2026).
    return NextResponse.json({ shift, already: true });
  } else {
    return NextResponse.json({ error: "Aktion passt nicht zum Schicht-Status." }, { status: 400 });
  }
  await putJson(shiftPath(user.email, shift.id), shift);
  if (action === "stop") {
    const why = EARLY_REASONS.find((r) => r.id === shift.earlyReason);
    // Audit-Log und Spiel-Rückmeldung parallel — der Stopp soll schnell
    // antworten (vorher seriell, spürbar langsam auf dem Gerät).
    const [entry, game] = await Promise.all([
      logShiftEvent(
        user,
        shift,
        "shift.stop",
        `Schicht beendet · Ende ${stampAt}${shift.endGeo ? " · Start-Ort erfasst" : ""}${why ? ` · früher beendet: ${why.label}` : ""}${late}`,
      ),
      gameFeedbackForStop(user, shift),
    ]);
    // Abschluss-Meldung (Stefan, 13.12.2026, 19:30 Uhr): Push ans
    // eigene Handy und an den Admin — je nach Push-Einstellungen. Die
    // Person selbst bekommt nur den Push, der Admin zusätzlich den
    // Eintrag in seinen Hinweisen. Fehler blockieren den Stopp nie.
    after(() => logShiftCheck(user, shift));
    after(async () => {
      // „0 min · Büro am Stadtpark" liest sich wie ein Fehler: Komma statt Punkt, und angebrochene Minuten in Worten (26.12.2026).
      const net = netMs(shift);
      const dur = net < 60_000 ? "Unter 1 Minute" : formatDuration(net);
      const where = shift.label ? `, ${shift.label}` : "";
      const { pushToUser } = await import("@/lib/push");
      await pushToUser({ userEmail: user.email, kind: "shift.done", title: "Schicht beendet", body: `${dur} gearbeitet${where}` }).catch(() => 0);
      await tellLeads(user, shift);
    });
    return NextResponse.json({ shift, ...sealOf(entry), ...(game ? { game } : {}) });
  }
  const entry = await logShiftEvent(user, shift, action === "pause" ? "shift.pause" : "shift.resume", `Pause ${action === "pause" ? "begonnen" : "beendet"} · ${shift.label || "Ohne Objekt"} · ${stampAt}${late}`);
  return NextResponse.json({ shift, ...sealOf(entry) });
}
