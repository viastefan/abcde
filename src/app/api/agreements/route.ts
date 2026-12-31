import { createHash, randomUUID } from "crypto";
import { NextResponse } from "next/server";
import { addSign, blanksOf, digestOf, hasGaps, listAgreements, paperNote, readAgreement, saveAgreement, signsOf, withoutSignLines, type Agreement, type AgreementSide, type AgreementView } from "@/lib/agreements";
import { findUser } from "@/lib/auth";
import { fileData, fileMeta, isId } from "@/lib/chat-files";
import { companyMembers, companyOfUser } from "@/lib/company";
import { notifyUser } from "@/lib/notify";
import { recordProtocol, type ProtocolKind } from "@/lib/protocol";
import { currentUser } from "@/lib/session";
import { TEMPLATES, fillTemplate, prefillValues } from "@/lib/templates";
import type { Company, StoredUser } from "@/lib/types";

type Ctx = { me: StoredUser; company: Company; lead: boolean };
const no = (error: string, status = 400) => NextResponse.json({ error }, { status });
const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

async function context(): Promise<Ctx | Response> {
  const session = await currentUser();
  if (!session) return no("Bitte melde dich neu an.", 401);
  const me = await findUser(session.email);
  const company = me ? await companyOfUser(me) : null;
  if (!me || !company) return no("Verträge gibt es, sobald du zu einer Firma gehörst.");
  return { me, company, lead: company.ownerEmail === me.email.toLowerCase() || me.memberRole === "admin" };
}

/** Auf welcher Seite steht die Person bei diesem Vertrag? Die eigene geht vor. */
function sideOf(a: Agreement, c: Ctx): AgreementSide | null {
  if (a.person.email === c.me.email.toLowerCase()) return "person";
  return c.lead ? "company" : null;
}
const view = async (a: Agreement, mine: AgreementSide): Promise<AgreementView> => ({ ...a, mine, signs: await signsOf(a), gaps: hasGaps(a.text) || undefined, blanks: hasGaps(a.text) ? blanksOf(a.text) : undefined, paper: paperNote(a.title, a.text, a.limited) });

/** Alle meine Verträge (Leitung: alle der Firma) und wem ich schicken kann. */
export async function GET() {
  const c = await context();
  if (c instanceof Response) return c;
  const all = (await listAgreements(c.company.id)).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const out: AgreementView[] = [];
  for (const a of all) {
    const mine = sideOf(a, c);
    if (mine) out.push(await view(a, mine));
  }
  const people = c.lead
    ? (await companyMembers(c.company.id)).filter((m) => m.email.toLowerCase() !== c.me.email.toLowerCase()).map((m) => ({ email: m.email.toLowerCase(), name: m.name || m.email, role: m.memberRole === "client" ? "client" : "worker" }))
    : [];
  // Für die Apps: Vorlagen mit Firma, der Name kommt beim Wählen dazu ({{person}}).
  const templates = c.lead
    ? TEMPLATES.map((t) => {
        const text = withoutSignLines(fillTemplate(t.body, { ...prefillValues(t, { company: c.company.name }), mitarbeiter: "{{person}}", kunde: "{{person}}" }, t.fields));
        // `blanks` gilt für den Text, in dem {{person}} eine Lücke ist: die App füllt den Namen dort selbst ein.
        return { id: t.id, title: t.title, text, blanks: blanksOf(text.replaceAll("{{person}}", "________")) };
      })
    : [];
  return NextResponse.json({ templates, agreements: out, people, lead: c.lead, company: c.company.name });
}

async function tell(c: Ctx, a: Agreement, to: AgreementSide, title: string, body: string) {
  const targets = to === "person" ? [a.person.email] : [a.company.email];
  for (const userEmail of targets) {
    if (userEmail !== c.me.email.toLowerCase()) await notifyUser({ userEmail, companyId: a.companyId, kind: "agreement", title, body, mail: true, ref: { type: "agreement", id: a.id, email: userEmail } }).catch(() => undefined);
  }
}
async function log(c: Ctx, a: Agreement, kind: ProtocolKind, summary: string) {
  await recordProtocol(a.companyId, { kind, actorEmail: c.me.email, actorName: c.me.name, summary, refType: "agreement", refId: a.id, digest: digestOf(a) });
}

/** Neu schicken: die Leitung an jede Person, alle anderen an die Leitung (`to`: an wen dort, sonst die Inhaberin). */
export async function POST(req: Request) {
  const c = await context();
  if (c instanceof Response) return c;
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const title = str(body.title, 140);
  if (!title) return no("Gib dem Vertrag einen Namen.");
  let file: Agreement["file"];
  if (body.fileId !== undefined) {
    const meta = isId(body.fileId) ? await fileMeta(c.company.id, body.fileId) : null;
    const data = meta && meta.owner === c.me.email.toLowerCase() && meta.toEmail === "agreement" && meta.type === "application/pdf" ? await fileData(meta) : null;
    if (!meta || !data) return no("Die Datei kam nicht richtig an.");
    // Ohne Antwort auf „befristet?" wird nichts zum Unterschreiben verschickt.
    if (typeof body.limited !== "boolean") return no("Sag erst, ob der Vertrag befristet ist.");
    file = { id: meta.id, name: meta.name, sha: createHash("sha256").update(data).digest("hex") };
  }
  const text = file ? "Der Vertrag liegt als PDF bei." : withoutSignLines(typeof body.text === "string" ? body.text.slice(0, 40_000) : "");
  if (text.length < 20) return no("Der Text ist noch leer.");
  const siteName = str(body.siteName, 80).toLowerCase();
  const site = siteName ? (c.company.sites || []).find((s) => s.name.trim().toLowerCase() === siteName) : undefined;
  if (siteName && !site) return no("Dieses Objekt gibt es nicht.", 404);
  const owner = await findUser(c.company.ownerEmail);
  let boss = { email: c.company.ownerEmail, name: owner?.name || c.company.name };
  let person: Agreement["person"];
  if (c.lead) {
    const to = str(body.to, 200).toLowerCase();
    const m = (await companyMembers(c.company.id)).find((x) => x.email.toLowerCase() === to);
    if (!m || to === c.me.email.toLowerCase()) return no("Wähle, wer den Vertrag bekommt.");
    person = { email: to, name: m.name || m.email, role: m.memberRole === "client" ? "client" : "worker" };
  } else {
    person = { email: c.me.email.toLowerCase(), name: c.me.name || c.me.email, role: c.me.memberRole === "client" ? "client" : "worker" };
    // Mehrere in der Leitung: die Person wählt, an wen es geht (E12, Stefan, 29.12.2026). Ohne Wahl an die Inhaberin.
    const to = str(body.to, 200).toLowerCase();
    if (to && to !== boss.email.toLowerCase()) {
      const lead = c.me.memberRole === "client" ? undefined : (await companyMembers(c.company.id)).find((x) => x.email.toLowerCase() === to && x.memberRole === "admin");
      if (!lead) return no("Diese Person gehört nicht zur Leitung.");
      boss = { email: to, name: lead.name || lead.email };
    }
  }
  const now = new Date().toISOString();
  const mine: AgreementSide = c.lead ? "company" : "person";
  const a: Agreement = {
    id: randomUUID(), companyId: c.company.id, companyName: c.company.name, title, text,
    templateId: str(body.templateId, 40) || undefined,
    siteName: site?.name, file, limited: file && body.limited === true ? true : undefined,
    company: c.lead ? { email: c.me.email.toLowerCase(), name: c.me.name || c.company.name } : boss,
    person, version: 1, from: mine, status: "open",
    steps: [{ at: now, email: c.me.email, name: c.me.name || c.me.email, what: "sent", version: 1, note: str(body.note, 500) || undefined }],
    createdAt: now, updatedAt: now,
  };
  await saveAgreement(a);
  await log(c, a, "agreement.send", `Vertrag geschickt: ${a.title} an ${c.lead ? person.name : a.company.name}`);
  await tell(c, a, c.lead ? "person" : "company", `${c.me.name || a.companyName} schickt dir einen Vertrag`, paperNote(a.title, a.text, a.limited) ? `${a.title}. Er braucht die Unterschrift auf Papier.` : `${a.title}. Lies ihn durch und unterschreibe direkt in der App.`);
  return NextResponse.json({ agreement: await view(a, mine) }, { status: 201 });
}

/** sign | change | decline | withdraw. Immer mit der Fassung, die man gerade liest. */
export async function PATCH(req: Request) {
  const c = await context();
  if (c instanceof Response) return c;
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const a = await readAgreement(c.company.id, str(body.id, 40));
  const mine = a ? sideOf(a, c) : null;
  if (!a || !mine) return no("Vertrag nicht gefunden.", 404);
  // Abgelehnt ist nicht Schluss: die Leitung (oder wer geschickt hat) ändert und schickt neu.
  const again = a.status === "declined" && body.action === "change" && (mine === "company" || a.from === mine);
  if (a.status !== "open" && !again) return no("Dieser Vertrag ist schon abgeschlossen.", 409);
  if (Number(body.version) !== a.version) return NextResponse.json({ error: "Der Vertrag wurde gerade geändert. Lies die neue Fassung.", agreement: await view(a, mine) }, { status: 409 });
  const other: AgreementSide = mine === "company" ? "person" : "company";
  const name = c.me.name || c.me.email;
  const now = new Date().toISOString();
  const step = (what: Agreement["steps"][number]["what"], note?: string) => a.steps.push({ at: now, email: c.me.email, name, what, version: a.version, note: note || undefined });
  a.updatedAt = now;

  if (body.action === "sign") {
    const image = typeof body.image === "string" ? body.image : "";
    if (!/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(image) || image.length < 400 || image.length > 400_000) return no("Unterschreibe bitte im Feld.");
    if (hasGaps(a.text)) return no("Im Text sind noch Lücken. Füllt sie erst aus.", 409);
    const paper = paperNote(a.title, a.text, a.limited);
    if (paper) return no(paper, 409);
    if ((await signsOf(a)).some((s) => s.side === mine)) return no("Hier ist schon unterschrieben.", 409);
    const digest = digestOf(a);
    // Erst die Unterschrift ablegen, dann beide neu lesen: so schließt auch
    // der zweite von zwei gleichzeitigen Tipps den Vertrag ab.
    await addSign(a, { side: mine, email: c.me.email.toLowerCase(), name, at: now, version: a.version, digest, image });
    const fresh = await readAgreement(a.companyId, a.id);
    if (!fresh || fresh.version !== a.version || fresh.status === "declined" || fresh.status === "withdrawn") return no("Der Vertrag wurde gerade geändert. Lies die neue Fassung.", 409);
    a.steps = [...fresh.steps];
    step("signed");
    const signs = await signsOf(a);
    const done = new Set([...signs.map((s) => s.side), mine]).size === 2;
    if (done) a.status = "signed";
    await saveAgreement(a);
    await log(c, a, "agreement.sign", `Unterschrieben: ${a.title}, Fassung ${a.version}, ${name}`);
    await tell(c, a, other, done ? "Vertrag ist fertig unterschrieben" : `${name} hat unterschrieben`, done ? `${a.title}. Das PDF mit beiden Unterschriften liegt in deinen Dokumenten.` : `${a.title}. Jetzt fehlt noch deine Unterschrift.`);
  } else if (body.action === "change") {
    const text = withoutSignLines(typeof body.text === "string" ? body.text.slice(0, 40_000) : "");
    const note = str(body.note, 500);
    if (a.file) return no("Scanne den geänderten Vertrag bitte neu.");
    if (text.length < 20) return no("Der Text ist noch leer.");
    if (text === a.text && !again) return no("Es hat sich noch nichts geändert.");
    a.before = a.text;
    a.text = text;
    a.version += 1;
    a.from = mine;
    a.status = "open";
    step("changed", note);
    await saveAgreement(a);
    await log(c, a, "agreement.change", `Änderung vorgeschlagen: ${a.title}, Fassung ${a.version}`);
    await tell(c, a, other, `${name} schlägt eine Änderung vor`, `${a.title}${note ? `: ${note}` : ""}`);
  } else if (body.action === "decline" || body.action === "withdraw") {
    const back = body.action === "withdraw";
    if (back && a.from !== mine && mine !== "company") return no("Zurückziehen kann, wer den Vertrag geschickt hat.", 403);
    a.status = back ? "withdrawn" : "declined";
    step(a.status, str(body.note, 500));
    await saveAgreement(a);
    await log(c, a, "agreement.close", `${back ? "Zurückgezogen" : "Abgelehnt"}: ${a.title}`);
    await tell(c, a, other, back ? "Vertrag zurückgezogen" : `${name} lehnt den Vertrag ab`, a.title);
  } else return no("Das hat nicht geklappt. Bitte aktualisiere die App und versuche es noch einmal.");
  return NextResponse.json({ agreement: await view(a, mine) });
}
