import { NextResponse } from "next/server";
import { findUser } from "@/lib/auth";
import { clientStop } from "@/lib/client-gate";
import { companyMembers, companyOfUser, leadsCompany } from "@/lib/company";
import { complaintPath, listComplaints } from "@/lib/complaints";
import { notifyUser } from "@/lib/notify";
import { currentUser } from "@/lib/session";
import { leadMails, submitComplaint } from "@/lib/submit/complaint";
import { getJson, putJson } from "@/lib/store";
import { COMPLAINT_STATUS, type Complaint, type ComplaintStatus } from "@/lib/types";

/**
 * Beanstandungen (Stefan, 22.12.2026).
 * - Melden darf jedes Teammitglied (keine Auftraggeber). Die Leitung kann sie gleich jemandem zum Nachbessern geben.
 * - Sehen: die Leitung alle der Firma, sonst die selbst gemeldeten und die, die einem zugeteilt sind.
 * - Stand setzen: die Leitung immer; wer zuständig ist, auf „In Arbeit" oder „Erledigt" (mit Rückmeldung).
 * - Hinweise: neue Beanstandung an die zuständige Person bzw. an die Leitung; jeder Wechsel des Stands an die
 *   meldende Person und, wenn nicht die Leitung selbst gehandelt hat, an die Leitung.
 */

const same = (a?: string, b?: string) => Boolean(a && b && a.toLowerCase() === b.toLowerCase());

async function context() {
  const session = await currentUser();
  if (!session) return { error: NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 }) };
  const me = await findUser(session.email);
  if (!me) return { error: NextResponse.json({ error: "Dein Konto wurde nicht gefunden. Bitte melde dich neu an." }, { status: 404 }) };
  const company = await companyOfUser(me);
  return { me, company };
}

const lean = ({ photos, ...rest }: Complaint) => ({ ...rest, photoCount: photos?.length || 0 });

export async function GET(req: Request) {
  const ctx = await context();
  if ("error" in ctx) return ctx.error;
  const { me, company } = ctx;
  if (!company) return NextResponse.json({ company: null, complaints: [], people: [], sites: [] });
  const stop = clientStop(me, company);
  if (stop) return stop;
  const lead = leadsCompany(me, company);
  const sees = (c: Complaint) => lead || same(c.fromEmail, me.email) || same(c.assigneeEmail, me.email);
  const id = new URL(req.url).searchParams.get("id");
  if (id) {
    const one = /^[\w-]{1,64}$/.test(id) ? await getJson<Complaint>(complaintPath(company.id, id)) : null;
    if (!one || !sees(one)) return NextResponse.json({ error: "Beanstandung nicht gefunden." }, { status: 404 });
    return NextResponse.json({ complaint: one });
  }
  const all = await listComplaints(company.id);
  const people = lead
    ? (await companyMembers(company.id)).filter((m) => m.memberRole !== "client" && !same(m.email, me.email)).map((m) => ({ email: m.email, name: m.name }))
    : [];
  return NextResponse.json({
    company: { id: company.id, name: company.name },
    me: { email: me.email, name: me.name, lead },
    complaints: all.filter(sees).map(lean),
    people,
    sites: (company.sites || []).map((s) => s.name).filter(Boolean),
  });
}

export async function POST(req: Request) {
  const ctx = await context();
  if ("error" in ctx) return ctx.error;
  const { me, company } = ctx;
  if (!company) return NextResponse.json({ error: "Beanstandungen laufen über deine Firma." }, { status: 400 });
  const stop = clientStop(me, company);
  if (stop) return stop;
  const body = await req.json().catch(() => ({}));
  const out = await submitComplaint(me, company, body);
  return NextResponse.json(out.data, { status: out.status });
}

export async function PATCH(req: Request) {
  const ctx = await context();
  if ("error" in ctx) return ctx.error;
  const { me, company } = ctx;
  if (!company) return NextResponse.json({ error: "Du bist noch in keiner Firma." }, { status: 400 });
  const stop = clientStop(me, company);
  if (stop) return stop;
  const body = await req.json().catch(() => ({}));
  const id = String(body.id || "");
  const found = /^[\w-]{1,64}$/.test(id) ? await getJson<Complaint>(complaintPath(company.id, id)) : null;
  const lead = leadsCompany(me, company);
  const mine = found ? same(found.assigneeEmail, me.email) : false;
  if (!found || !(lead || mine || same(found.fromEmail, me.email))) return NextResponse.json({ error: "Beanstandung nicht gefunden." }, { status: 404 });
  if (!lead && !mine) return NextResponse.json({ error: "Den Stand setzt die Leitung oder wer zuständig ist." }, { status: 403 });
  const status: ComplaintStatus = (COMPLAINT_STATUS as readonly string[]).includes(body.status) ? body.status : found.status;
  if (!lead && status === "offen" && found.status !== "offen") return NextResponse.json({ error: "Wieder öffnen kann nur die Leitung." }, { status: 403 });
  const note = typeof body.note === "string" ? body.note.trim().slice(0, 600) : found.note;
  // Neu zuteilen: nur die Leitung.
  let assignee: { email: string; name: string } | null | undefined;
  if (lead && typeof body.assigneeEmail === "string") {
    const wanted = body.assigneeEmail.trim().toLowerCase();
    if (!wanted) assignee = null;
    else {
      const hit = (await companyMembers(company.id)).find((m) => same(m.email, wanted) && m.memberRole !== "client");
      if (!hit) return NextResponse.json({ error: "Diese Person gehört nicht zu deinem Team." }, { status: 400 });
      assignee = { email: hit.email.toLowerCase(), name: hit.name };
    }
  }
  const changed = status !== found.status;
  const moved = assignee !== undefined && !same(assignee?.email, found.assigneeEmail);
  const updated: Complaint = {
    ...found,
    status,
    note: note || undefined,
    ...(assignee === null ? { assigneeEmail: undefined, assigneeName: undefined } : assignee ? { assigneeEmail: assignee.email, assigneeName: assignee.name } : {}),
    ...(changed ? { statusBy: me.email.toLowerCase(), statusByName: me.name, statusAt: new Date().toISOString() } : {}),
  };
  await putJson(complaintPath(company.id, id), updated);
  const where = [found.siteName, found.room].filter(Boolean).join(", ");
  const tell = new Set<string>();
  if (changed) {
    if (found.fromEmail) tell.add(found.fromEmail.toLowerCase());
    if (!lead) for (const e of await leadMails(company)) tell.add(e);
    else if (updated.assigneeEmail) tell.add(updated.assigneeEmail);
  }
  tell.delete(me.email.toLowerCase());
  for (const email of tell) {
    await notifyUser({
      userEmail: email,
      companyId: company.id,
      kind: "report",
      title: `Beanstandung ${status === "offen" ? "wieder offen" : status === "in_arbeit" ? "in Arbeit" : "erledigt"}${where ? `: ${where}` : ""}`,
      body: `${me.name}: ${note || found.text.slice(0, 160)}`,
      ref: { type: "complaint", id: found.id, email: me.email.toLowerCase() },
    }).catch(() => undefined);
  }
  if (moved && assignee && !same(assignee.email, me.email)) {
    await notifyUser({ userEmail: assignee.email, companyId: company.id, kind: "report", title: `Beanstandung für dich${where ? `: ${where}` : ""}`, body: found.text.slice(0, 200), ref: { type: "complaint", id: found.id, email: me.email.toLowerCase() } }).catch(() => undefined);
  }
  return NextResponse.json({ complaint: lean(updated) });
}
