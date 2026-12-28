import { NextResponse } from "next/server";
import { recordAudit } from "@/lib/audit";
import { signSite } from "@/lib/signs-lead";
import { getRooms } from "@/lib/rooms";
import type { RoomSheet } from "@/lib/rooms-data";
import { signsOn, signsReset, signsShow } from "@/lib/signs";
import { signsPdf } from "@/lib/signs-pdf";

/**
 * Raum-Schilder eines Objekts, nur für die Leitung (Stefan, 28.12.2026). Regeln: lib/signs.ts.
 *  GET ?site=                 Stand; mit &pdf=schild|aufkleber die Druckdatei, mit &room= nur ein Raum
 *  POST {site, action: on}    Schilder anlegen (fehlende ergänzen)
 *  POST action new {room}     ein neues Schild, das alte gilt sofort nicht mehr
 *  POST action off            alle Schilder dieses Objekts ungültig machen
 *  POST action show {on}      Tag der letzten Reinigung zeigen oder nicht
 */
export const dynamic = "force-dynamic";
const bad = (error: string, status: number, extra = {}) => NextResponse.json({ error, ...extra }, { status });
const view = (s: RoomSheet) => ({ on: Boolean(s.signs), show: s.signs?.show ?? true, rooms: s.rooms.map((r) => ({ id: r.id, name: r.name, code: r.sign || null })) });

export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const hit = await signSite(q.get("site") || "");
  if ("error" in hit) return bad(hit.error, hit.status);
  const sheet = await getRooms(hit.company, hit.site);
  const size = q.get("pdf");
  if (!size) return NextResponse.json(view(sheet), { headers: { "Cache-Control": "no-store" } });
  const rooms = sheet.rooms.filter((r) => r.sign && (!q.get("room") || r.id === q.get("room"))).map((r) => ({ name: r.name, code: r.sign! }));
  if (!rooms.length) return bad("Es gibt noch keine Schilder für dieses Objekt.", 404);
  const pdf = await signsPdf({ company: hit.company.name, site: hit.site.name, rooms, size: size === "aufkleber" ? "aufkleber" : "schild" });
  const name = hit.site.name.normalize("NFD").replace(/[^\w ]/g, "").trim().replace(/\s+/g, "-").toLowerCase() || "objekt";
  return new NextResponse(Buffer.from(pdf), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="raum-schilder-${name}.pdf"`, "Cache-Control": "no-store" } });
}

export async function POST(req: Request) {
  const b = await req.json().catch(() => ({}));
  const hit = await signSite(String(b.site || ""));
  if ("error" in hit) return bad(hit.error, hit.status);
  if (hit.free) return bad("Raum-Schilder gibt es ab Plus.", 402, { upgrade: "team" });
  const { company, site, me } = hit;
  await getRooms(company, site);
  let sheet: RoomSheet | null = null, summary = "";
  if (b.action === "on") { sheet = await signsOn(company.id, site); summary = "Raum-Schilder angelegt"; if (!sheet) return bad("Leg zuerst Räume an. Jeder Raum bekommt dann sein Schild.", 400); }
  else if (b.action === "new" && b.room) { sheet = await signsReset(company.id, site.id, String(b.room)); summary = `Neues Raum-Schild: ${sheet?.rooms.find((r) => r.id === b.room)?.name || ""}`; }
  else if (b.action === "off") { sheet = await signsReset(company.id, site.id); summary = "Raum-Schilder ausgeschaltet"; }
  else if (b.action === "show") sheet = await signsShow(company.id, site.id, b.on === true);
  else return bad("Das hat nicht geklappt. Bitte aktualisiere die App und versuche es noch einmal.", 400);
  if (!sheet) return bad("Das hat nicht geklappt. Bitte lade die Seite neu.", 409);
  if (summary) await recordAudit({ actorEmail: me.email, actorName: me.name, targetEmail: me.email, action: "room.sign", summary: `${site.name}: ${summary}` }).catch(() => undefined);
  return NextResponse.json(view(sheet));
}
