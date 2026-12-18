import { logged, txt, von } from "@/lib/logged";
import { randomUUID } from "crypto";
import { NextResponse } from "next/server";
import { findUser } from "@/lib/auth";
import { adminCompanyOf, companyMembers, companyOfUser } from "@/lib/company";
import { keyPath, listKeys, type SiteKey } from "@/lib/keys";
import { currentUser } from "@/lib/session";
import { deleteJson, getJson, putJson } from "@/lib/store";

const clean = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

async function ctx() {
  const session = await currentUser();
  if (!session) return { err: NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 }) };
  const me = await findUser(session.email);
  if (!me) return { err: NextResponse.json({ error: "Dein Konto wurde nicht gefunden. Bitte melde dich neu an." }, { status: 404 }) };
  const company = await companyOfUser(me);
  if (!company) return { err: NextResponse.json({ error: "Du bist noch in keiner Firma." }, { status: 400 }) };
  const admin = await adminCompanyOf(me);
  return { me, company, admin };
}

/** Leitung: alle Schlüssel samt Personen-Auswahl. Sonst: nur die eigenen. */
export async function GET() {
  const c = await ctx();
  if ("err" in c) return c.err;
  const keys = await listKeys(c.company.id);
  if (c.admin) {
    const members = await companyMembers(c.company.id);
    const owner = await findUser(c.company.ownerEmail);
    const people = [owner, ...members]
      .filter((u): u is NonNullable<typeof u> => Boolean(u))
      .filter((u, i, a) => a.findIndex((x) => x.email.toLowerCase() === u.email.toLowerCase()) === i)
      .map((u) => ({ email: u.email, name: u.name }));
    return NextResponse.json({ role: "lead", keys, people, sites: (c.company.sites || []).map((s) => s.name) });
  }
  const mine = keys.filter((k) => k.holderEmail?.toLowerCase() === c.me.email.toLowerCase());
  return NextResponse.json({ role: "member", keys: mine, people: [], sites: [] });
}

/** Nur Leitung: anlegen, ausgeben, zurücknehmen, löschen. */
async function runPost(req: Request) {
  const c = await ctx();
  if ("err" in c) return c.err;
  if (!c.admin) return NextResponse.json({ error: "Nur die Leitung verwaltet Schlüssel." }, { status: 403 });
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const action = clean(body.action, 20);
  const now = new Date().toISOString();

  if (action === "add") {
    const siteName = clean(body.siteName, 120);
    const label = clean(body.label, 80) || "Schlüssel";
    const count = Math.min(20, Math.max(1, Number(body.count) || 1));
    if (!siteName) return NextResponse.json({ error: "Wähle ein Objekt." }, { status: 400 });
    const known = (c.company.sites || []).some((s) => s.name === siteName);
    if (!known) return NextResponse.json({ error: "Dieses Objekt gibt es nicht." }, { status: 400 });
    const created: SiteKey[] = [];
    for (let i = 0; i < count; i++) {
      const key: SiteKey = {
        id: randomUUID(),
        companyId: c.company.id,
        siteName,
        label: count > 1 ? `${label} ${i + 1}` : label,
        note: clean(body.note, 200) || undefined,
        createdAt: now,
        history: [{ at: now, action: "angelegt", byName: c.me.name }],
      };
      await putJson(keyPath(c.company.id, key.id), key);
      created.push(key);
    }
    return NextResponse.json({ ok: true, keys: created }, { status: 201 });
  }

  const id = clean(body.id, 80);
  const key = id ? await getJson<SiteKey>(keyPath(c.company.id, id)) : null;
  if (!key) return NextResponse.json({ error: "Schlüssel nicht gefunden." }, { status: 404 });

  if (action === "issue") {
    const email = clean(body.email, 200).toLowerCase();
    const members = await companyMembers(c.company.id);
    const person = [await findUser(c.company.ownerEmail), ...members].find((u) => u && u.email.toLowerCase() === email);
    if (!person) return NextResponse.json({ error: "Diese Person gehört nicht zur Firma." }, { status: 400 });
    key.holderEmail = person.email;
    key.holderName = person.name;
    key.issuedAt = now;
    key.history.push({ at: now, action: "ausgegeben", holderEmail: person.email, holderName: person.name, byName: c.me.name });
  } else if (action === "return") {
    key.history.push({ at: now, action: "zurück", holderEmail: key.holderEmail, holderName: key.holderName, byName: c.me.name });
    key.holderEmail = undefined;
    key.holderName = undefined;
    key.issuedAt = undefined;
  } else if (action === "remove") {
    await deleteJson(keyPath(c.company.id, key.id));
    return NextResponse.json({ ok: true });
  } else {
    return NextResponse.json({ error: "Das hat nicht geklappt. Bitte aktualisiere die App und versuche es noch einmal." }, { status: 400 });
  }
  key.history = key.history.slice(-40);
  await putJson(keyPath(c.company.id, key.id), key);
  return NextResponse.json({ ok: true, key });
}

export const POST = logged("schluessel", runPost, (b) => { const w = { add: "angelegt", issue: "ausgegeben", return: "zurückgenommen", remove: "gelöscht" }[txt(b.action)]; return w ? `Schlüssel ${w}${von(b.siteName, b.label)}` : null; });
