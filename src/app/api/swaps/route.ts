import { belongsTo } from "@/lib/workdata";
import { clientStop } from "@/lib/client-gate";
import { entriesAt } from "@/lib/workdata";
import { randomUUID } from "crypto";
import { NextResponse } from "next/server";
import { recordAudit } from "@/lib/audit";
import { findUser } from "@/lib/auth";
import { companyMembers, companyOfUser } from "@/lib/company";
import { notifyUser } from "@/lib/notify";
import {
  listEntries,
  listSwaps,
  moveEntry,
  schedulePath,
  swapPath,
} from "@/lib/planning";
import { currentUser } from "@/lib/session";
import { getJson, putJson } from "@/lib/store";
import type { ScheduleEntry, SwapRequest } from "@/lib/types";

async function context() {
  const session = await currentUser();
  if (!session) return { error: NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 }) };
  const me = await findUser(session.email);
  if (!me) return { error: NextResponse.json({ error: "Dein Konto wurde nicht gefunden. Bitte melde dich neu an." }, { status: 404 }) };
  const company = await companyOfUser(me);
  if (!company) return { error: NextResponse.json({ error: "Die Tausch-Börse läuft über deine Firma." }, { status: 400 }) };
  return { session, me, company };
}

/** Börse: angebotene Einsätze der Firma, eigene Anfragen, offene Entscheidungen (Admin). */
export async function GET() {
  const ctx = await context();
  if ("error" in ctx) return ctx.error;
  const { me, company } = ctx;
  const members = await companyMembers(company.id);
  const people = [me, ...members.filter((m) => m.email.toLowerCase() !== me.email.toLowerCase())];
  const offers: (ScheduleEntry & { ownerName: string })[] = [];
  for (const person of people) {
    const entries = await entriesAt(company.id, person.email);
    for (const e of entries) {
      if (e.swapOffer) offers.push({ ...e, ownerName: person.name });
    }
  }
  offers.sort((a, b) => `${a.date}T${a.startTime}`.localeCompare(`${b.date}T${b.startTime}`));
  const swaps = await listSwaps(company.id);
  const myEmail = me.email.toLowerCase();
  return NextResponse.json({
    me: { email: myEmail, name: me.name },
    offers,
    myRequests: swaps.filter((s) => s.fromEmail === myEmail || s.toEmail === myEmail),
    openRequests: me.role === "lead" ? swaps.filter((s) => s.status === "offen") : [],
    allRequests: me.role === "lead" ? swaps : [],
  });
}

/** Aktionen: offer / withdraw / accept / decide. */
export async function POST(req: Request) {
  const ctx = await context();
  if ("error" in ctx) return ctx.error;
  const { me, company } = ctx;
  // Auftraggeber gehören nicht zum Team (lib/client-gate).
  const stop = clientStop(me, company);
  if (stop) return stop;
  const body = await req.json().catch(() => ({}));
  const action = String(body.action || "");
  const myEmail = me.email.toLowerCase();

  if (action === "offer" || action === "withdraw") {
    const entryId = String(body.entryId || "");
    const entry = await getJson<ScheduleEntry>(schedulePath(me.email, entryId));
    if (!entry) return NextResponse.json({ error: "Einsatz nicht gefunden." }, { status: 404 });
    if (action === "offer") {
      const note = typeof body.note === "string" ? body.note.trim().slice(0, 200) : undefined;
      const updated: ScheduleEntry = { ...entry, swapOffer: { offeredAt: new Date().toISOString(), note } };
      await putJson(schedulePath(me.email, entryId), updated);
      return NextResponse.json({ entry: updated });
    }
    const updated: ScheduleEntry = { ...entry, swapOffer: undefined };
    await putJson(schedulePath(me.email, entryId), updated);
    // Offene Anfragen zu diesem Einsatz verfallen mit dem Angebot.
    const swaps = await listSwaps(company.id);
    for (const s of swaps.filter((x) => x.entryId === entryId && x.status === "offen")) {
      await putJson(swapPath(company.id, s.id), { ...s, status: "abgelehnt" as const });
    }
    return NextResponse.json({ entry: updated });
  }

  if (action === "accept") {
    const entryId = String(body.entryId || "");
    const ownerEmail = String(body.ownerEmail || "").trim().toLowerCase();
    if (!entryId || !ownerEmail || ownerEmail === myEmail) {
      return NextResponse.json({ error: "Angebot fehlt oder ist dein eigenes." }, { status: 400 });
    }
    const members = await companyMembers(company.id);
    const owner = [me, ...members].find((p) => p.email.toLowerCase() === ownerEmail);
    if (!owner) return NextResponse.json({ error: "Die Person gehört nicht zu deiner Firma." }, { status: 403 });
    const entry = await getJson<ScheduleEntry>(schedulePath(ownerEmail, entryId));
    if (!entry?.swapOffer) return NextResponse.json({ error: "Dieses Angebot gibt es nicht mehr." }, { status: 404 });
    if (!(await belongsTo(company.id, ownerEmail, entry))) return NextResponse.json({ error: "Einsatz nicht gefunden." }, { status: 404 });
    entry.companyId = company.id;
    const swaps = await listSwaps(company.id);
    if (swaps.some((s) => s.entryId === entryId && s.toEmail === myEmail && s.status === "offen")) {
      return NextResponse.json({ error: "Du hast diesen Einsatz schon angefragt." }, { status: 400 });
    }
    const swap: SwapRequest = {
      id: randomUUID(),
      companyId: company.id,
      entryId,
      fromEmail: ownerEmail,
      fromName: owner.name,
      toEmail: myEmail,
      toName: me.name,
      entryTitle: entry.title,
      entryDate: entry.date,
      entryStartTime: entry.startTime,
      entryEndTime: entry.endTime,
      status: "offen",
      createdAt: new Date().toISOString(),
    };
    await putJson(swapPath(company.id, swap.id), swap);
    await recordAudit({
      actorEmail: me.email,
      actorName: me.name,
      targetEmail: ownerEmail,
      action: "swap.request",
      summary: `Tausch-Anfrage: ${me.name} will „${entry.title}" am ${entry.date} von ${owner.name} übernehmen`,
    });
    // Der Admin gibt Tausche frei — er und der Einsatz-Besitzer erfahren von der Anfrage.
    if (company.ownerEmail !== myEmail) {
      await notifyUser({
        userEmail: company.ownerEmail,
        companyId: company.id,
        kind: "swap.request",
        title: "Tausch-Anfrage wartet auf Freigabe",
        body: `${me.name} will „${entry.title}" am ${entry.date} von ${owner.name} übernehmen.`,
        ref: { type: "swap", id: swap.id, email: myEmail },
      });
    }
    if (ownerEmail !== myEmail && ownerEmail !== company.ownerEmail) {
      await notifyUser({
        userEmail: ownerEmail,
        companyId: company.id,
        kind: "swap.request",
        title: "Jemand will deinen Einsatz übernehmen",
        body: `${me.name} fragt an, „${entry.title}" am ${entry.date} von dir zu übernehmen — die Freigabe macht der Admin.`,
      });
    }
    return NextResponse.json({ swap }, { status: 201 });
  }

  if (action === "decide") {
    if (me.role !== "lead") return NextResponse.json({ error: "Das darf nur die Leitung." }, { status: 403 });
    const requestId = String(body.requestId || "");
    const decision = body.decision === "genehmigt" || body.decision === "abgelehnt" ? body.decision : undefined;
    if (!requestId || !decision) return NextResponse.json({ error: "Anfrage und Entscheidung werden gebraucht." }, { status: 400 });
    const swap = await getJson<SwapRequest>(swapPath(company.id, requestId));
    if (!swap) return NextResponse.json({ error: "Anfrage nicht gefunden." }, { status: 404 });
    if (swap.status !== "offen") return NextResponse.json({ error: "Diese Anfrage ist bereits entschieden." }, { status: 400 });
    if (decision === "genehmigt") {
      const entry = await getJson<ScheduleEntry>(schedulePath(swap.fromEmail, swap.entryId));
      if (!entry) return NextResponse.json({ error: "Der Einsatz existiert nicht mehr." }, { status: 404 });
      await moveEntry({ ...entry, companyId: company.id }, swap.toEmail, swap.fromName);
      // Weitere offene Anfragen zu diesem Einsatz sind damit erledigt.
      const swaps = await listSwaps(company.id);
      for (const s of swaps.filter((x) => x.entryId === swap.entryId && x.status === "offen" && x.id !== swap.id)) {
        await putJson(swapPath(company.id, s.id), { ...s, status: "abgelehnt" as const });
      }
    }
    const updated: SwapRequest = { ...swap, status: decision, decidedBy: me.email, decidedAt: new Date().toISOString() };
    await putJson(swapPath(company.id, requestId), updated);
    await recordAudit({
      actorEmail: me.email,
      actorName: me.name,
      targetEmail: swap.toEmail,
      action: "swap.decide",
      summary: `Tausch ${decision}: „${swap.entryTitle}" am ${swap.entryDate} von ${swap.fromName} an ${swap.toName}`,
    });
    // Beide Seiten erfahren das Ergebnis.
    for (const target of [swap.fromEmail, swap.toEmail]) {
      if (target !== me.email.toLowerCase()) {
        await notifyUser({
          userEmail: target,
          companyId: company.id,
          kind: "swap.decision",
          title: decision === "genehmigt" ? "Tausch freigegeben" : "Tausch abgelehnt",
          body: `„${swap.entryTitle}" am ${swap.entryDate} von ${swap.fromName} an ${swap.toName} wurde von ${me.name} ${decision}.`,
        });
      }
    }
    return NextResponse.json({ swap: updated });
  }

  return NextResponse.json({ error: "Das hat nicht geklappt. Bitte aktualisiere die App und versuche es noch einmal." }, { status: 400 });
}
