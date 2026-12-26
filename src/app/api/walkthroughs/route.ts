import { logged, von } from "@/lib/logged";
import { randomUUID } from "crypto";
import { NextResponse } from "next/server";
import { findUser } from "@/lib/auth";
import { awardCoins, COIN_RULES } from "@/lib/game";
import { companyOfUser } from "@/lib/company";
import { notifyUser } from "@/lib/notify";
import { currentUser } from "@/lib/session";
import { storePhoto } from "@/lib/photos";
import { deleteJson, listJson, putJson } from "@/lib/store";
import { buildWalkSummary, suggestCategory } from "@/lib/summary";
import type { GeoPoint, WalkCategory, WalkEntry, Walkthrough } from "@/lib/types";

const walkPath = (email: string, id: string) =>
  `tmax/walks/${encodeURIComponent(email.toLowerCase())}/${id}.json`;
const walkPrefix = (email: string) => `tmax/walks/${encodeURIComponent(email.toLowerCase())}/`;

function cleanText(value: unknown, max: number): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, max) : undefined;
}

function cleanGeo(input: unknown): GeoPoint | undefined {
  if (!input || typeof input !== "object") return undefined;
  const g = input as { lat?: unknown; lng?: unknown; accuracy?: unknown };
  if (typeof g.lat !== "number" || typeof g.lng !== "number") return undefined;
  if (!Number.isFinite(g.lat) || !Number.isFinite(g.lng)) return undefined;
  if (g.lat < -90 || g.lat > 90 || g.lng < -180 || g.lng > 180) return undefined;
  const accuracy =
    typeof g.accuracy === "number" && Number.isFinite(g.accuracy) && g.accuracy >= 0 && g.accuracy <= 100000
      ? g.accuracy
      : undefined;
  return { lat: g.lat, lng: g.lng, accuracy, at: new Date().toISOString() };
}

function cleanCategory(value: unknown, note: string): WalkCategory {
  if (value === "ok" || value === "mangel" || value === "dringend") return value;
  return suggestCategory(note);
}

/** Foto entgegennehmen: zentrale Prüfung/Ablage über lib/photos (Bündel 7). */
async function storeWalkPhoto(email: string, walkId: string, dataUrl: unknown): Promise<string | undefined> {
  return storePhoto(`tmax/walks/${encodeURIComponent(email.toLowerCase())}/${walkId}`, dataUrl);
}

export async function GET() {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const walks = await listJson<Walkthrough>(walkPrefix(user.email));
  walks.sort((a, b) => b.startedAt.localeCompare(a.startedAt));
  return NextResponse.json({ walks });
}

/** Rundgang starten. */
async function runPost(req: Request) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const title = cleanText(body.title, 120);
  if (!title) return NextResponse.json({ error: "Objektname wird gebraucht." }, { status: 400 });
  const now = new Date().toISOString();
  const walk: Walkthrough = {
    id: randomUUID(),
    userEmail: user.email,
    title,
    ...(cleanText(body.siteId, 80) ? { siteId: cleanText(body.siteId, 80) } : {}),
    status: "running",
    startedAt: now,
    entries: [],
    createdAt: now,
  };
  await putJson(walkPath(user.email, walk.id), walk);
  return NextResponse.json({ walk }, { status: 201 });
}

/** addEntry | finish | delete */
async function runPatch(req: Request) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const id = String(body.id || "");
  const action = String(body.action || "");
  const walks = await listJson<Walkthrough>(walkPrefix(user.email));
  const walk = walks.find((w) => w.id === id);
  if (!walk) return NextResponse.json({ error: "Rundgang nicht gefunden." }, { status: 404 });

  if (action === "delete") {
    await deleteJson(walkPath(user.email, id));
    return NextResponse.json({ ok: true });
  }
  if (action === "addEntry") {
    if (walk.status !== "running") {
      return NextResponse.json({ error: "Rundgang ist schon abgeschlossen." }, { status: 400 });
    }
    const note = cleanText(body.note, 500);
    if (!note) return NextResponse.json({ error: "Notiz wird gebraucht." }, { status: 400 });
    const entry: WalkEntry = {
      id: randomUUID(),
      note,
      category: cleanCategory(body.category, note),
      photoUrl: await storeWalkPhoto(user.email, walk.id, body.photo),
      geo: cleanGeo(body.geo),
      at: new Date().toISOString(),
      ...(cleanText(body.room, 80) ? { room: cleanText(body.room, 80) } : {}),
      ...(Number.isInteger(body.prio) && body.prio >= 0 && body.prio <= 5 ? { prio: body.prio as number } : {}),
    };
    walk.entries.push(entry);
    await putJson(walkPath(user.email, walk.id), walk);
    return NextResponse.json({ walk });
  }
  if (action === "finish") {
    // Arbeitsschein (Bündel 8): Die Arbeitskraft kann den Rundgang am
    // Ende selbst unterschreiben (Name + Unterschrifts-Bild vom Gerät).
    if (body.signature && typeof body.signature === "object") {
      const sig = body.signature as { name?: unknown; image?: unknown };
      const name = cleanText(sig.name, 80);
      if (!name) return NextResponse.json({ error: "Bitte den Namen des Unterzeichners angeben." }, { status: 400 });
      const imageUrl = await storeWalkPhoto(user.email, walk.id, sig.image);
      if (!imageUrl) return NextResponse.json({ error: "Bitte zuerst auf dem Feld unterschreiben." }, { status: 400 });
      walk.signature = { name, imageUrl, signedAt: new Date().toISOString() };
    }
    const wasDone = walk.status === "done";
    walk.status = "done";
    walk.endedAt = new Date().toISOString();
    const { summary, counts } = buildWalkSummary(walk);
    walk.report = { summary, counts, createdAt: new Date().toISOString() };
    await putJson(walkPath(user.email, walk.id), walk);
    // Gamification: abgeschlossener (dokumentierter) Rundgang → Coins
    // an die ausführende Person (serverseitig, idempotent — lib/game.ts).
    if (!wasDone) {
      try {
        const me = await findUser(user.email);
        const company = me ? await companyOfUser(me) : null;
        if (company) {
          await awardCoins({
            companyId: company.id,
            userEmail: user.email,
            kind: "rundgang",
            coins: COIN_RULES.rundgang,
            reason: "Rundgang dokumentiert — danke fürs genaue Hinsehen!",
            refId: walk.id,
          });
        }
      } catch {
        /* Spiel-Feedback darf den Rundgang nie blockieren. */
      }
    }
    // Neuer Bericht → der Admin erfährt es im Benachrichtigungs-Center.
    const me = await findUser(user.email);
    const company = me ? await companyOfUser(me) : null;
    if (company && company.ownerEmail.toLowerCase() !== user.email.toLowerCase()) {
      await notifyUser({
        userEmail: company.ownerEmail,
        companyId: company.id,
        kind: "report",
        title: "Neuer Rundgang-Bericht",
        body: `${user.name} hat den Rundgang „${walk.title}" abgeschlossen: ${walk.entries.length} Punkte, ${counts.dringend} dringend.`,
      });
    }
    return NextResponse.json({ walk });
  }
  return NextResponse.json({ error: "Das hat nicht geklappt. Bitte aktualisiere die App und versuche es noch einmal." }, { status: 400 });
}

export const POST = logged("objekt", runPost, (b) => `Rundgang begonnen${von(b.title)}`);

export const PATCH = logged("objekt", runPatch, (b) => (b.action === "finish" ? "Rundgang abgeschlossen" : b.action === "delete" ? "Rundgang gelöscht" : null));
