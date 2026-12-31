import { NextResponse } from "next/server";
import { readDraft, sendAgreement } from "@/lib/agreement-send";
import { addSign, blanksOf, digestOf, hasGaps, listAgreements, paperNote, readAgreement, saveAgreement, signsOf, withoutSignLines, type Agreement, type AgreementSide, type AgreementView } from "@/lib/agreements";
import { findUser } from "@/lib/auth";
import { companyMembers, companyOfUser } from "@/lib/company";
import { notifyUser } from "@/lib/notify";
import { recordProtocol, type ProtocolKind } from "@/lib/protocol";
import { currentUser } from "@/lib/session";
import { TEMPLATES, fillTemplate, prefillValues } from "@/lib/templates";
import type { Company, StoredUser } from "@/lib/types";
import { saveEmployment } from "@/lib/wages";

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
  const read = await readDraft(c.company, c.me.email, body);
  if (!read.ok) return no(read.error, read.status);
  const owner = await findUser(c.company.ownerEmail);
  const me = { email: c.me.email.toLowerCase(), name: c.me.name || c.me.email };
  let boss = { email: c.company.ownerEmail, name: owner?.name || c.company.name };
  let person: Agreement["person"];
  if (c.lead) {
    const to = str(body.to, 200).toLowerCase();
    const m = (await companyMembers(c.company.id)).find((x) => x.email.toLowerCase() === to);
    if (!m || to === me.email) return no("Wähle, wer den Vertrag bekommt.");
    person = { email: to, name: m.name || m.email, role: m.memberRole === "client" ? "client" : "worker" };
  } else {
    person = { ...me, role: c.me.memberRole === "client" ? "client" : "worker" };
    // Mehrere in der Leitung: die Person wählt, an wen es geht (E12, Stefan, 29.12.2026). Ohne Wahl an die Inhaberin.
    const to = str(body.to, 200).toLowerCase();
    if (to && to !== boss.email.toLowerCase()) {
      const lead = c.me.memberRole === "client" ? undefined : (await companyMembers(c.company.id)).find((x) => x.email.toLowerCase() === to && x.memberRole === "admin");
      if (!lead) return no("Diese Person gehört nicht zur Leitung.");
      boss = { email: to, name: lead.name || lead.email };
    }
  }
  const mine: AgreementSide = c.lead ? "company" : "person";
  const a = await sendAgreement({
    company: c.company, from: mine, sender: me, person, draft: read.draft, note: str(body.note, 500),
    boss: c.lead ? { email: me.email, name: c.me.name || c.company.name } : boss,
  });
  return NextResponse.json({ agreement: await view(a, mine) }, { status: 201 });
}

/** sign | paper | change | decline | withdraw. Immer mit der Fassung, die man gerade liest. */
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
  } else if (body.action === "paper") {
    // Von Hand unterschrieben: das vermerkt nur die Leitung, und nur bei Verträgen, die Papier brauchen (J2).
    if (mine !== "company") return no("Das vermerkt deine Leitung.", 403);
    if (!paperNote(a.title, a.text, a.limited)) return no("Dieser Vertrag wird in der App unterschrieben.");
    a.status = "signed";
    step("signed", "Auf Papier");
    await saveAgreement(a);
    await log(c, a, "agreement.sign", `Auf Papier unterschrieben: ${a.title}`);
    if (a.terms && a.person.role === "worker") {
      // Gilt schon ein Vertrag oder ein anderer Satz, bleibt alles, wie es ist: das ändert nur eine Vertragsänderung.
      const e = await saveEmployment(c.company, c.me, { email: a.person.email, ...a.terms, mode: "manuell" }).catch(() => null);
      if (e) await recordProtocol(a.companyId, { kind: "employment.manual", actorEmail: c.me.email, actorName: c.me.name, summary: `Arbeitsvertrag für ${e.email} vom Papier übernommen: ${e.hourlyRate.toLocaleString("de-DE", { style: "currency", currency: "EUR" })} je Stunde, ${e.kind}`, refType: "employment", refId: e.email, digest: e.termsDigest });
    }
    await tell(c, a, other, "Dein Vertrag ist unterschrieben", `${a.title}, auf Papier.`);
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
