import { logged, von } from "@/lib/logged";
import { randomUUID } from "crypto";
import { NextResponse } from "next/server";
import { findUser } from "@/lib/auth";
import { companyMembers, companyOfUser } from "@/lib/company";
import { notifyUser } from "@/lib/notify";
import { companyTasks, listPlans } from "@/lib/plans";
import { currentUser } from "@/lib/session";
import { bookedAt, planCrew } from "@/lib/site-crew";
import { listJson, putJson } from "@/lib/store";
import type { Company, JobSite, StoredUser } from "@/lib/types";

/**
 * Übergabe-Notizen am Objekt (14.12.2026): der Austausch unter den
 * Kolleginnen und Kollegen, die am selben Objekt arbeiten — „Seife ist
 * alle", „Hinten ist noch nass", „Schlüssel liegt im Büro". Sehen und
 * schreiben dürfen nur die am Objekt Eingeteilten und die Leitung der
 * Firma. Keine Kommentare unter Kommentaren, kein Chat-Ersatz: kurze
 * Zettel, neueste oben.
 */
export type HandoverNote = {
  id: string;
  companyId: string;
  siteId: string;
  siteName: string;
  authorEmail: string;
  authorName: string;
  text: string;
  at: string;
};

const norm = (v: string | undefined) => (v || "").trim().toLowerCase();
const prefix = (companyId: string, siteId: string) => `tmax/handover/${companyId}/${siteId}/`;

async function context(siteName: string) {
  const session = await currentUser();
  if (!session) return { error: NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 }) } as const;
  const me = await findUser(session.email);
  if (!me) return { error: NextResponse.json({ error: "Dein Konto wurde nicht gefunden. Bitte melde dich neu an." }, { status: 404 }) } as const;
  if ((me.memberRole || "worker") === "client") return { error: NextResponse.json({ error: "Nicht erlaubt." }, { status: 403 }) } as const;
  const company = await companyOfUser(me);
  const site = company?.sites?.find((s) => norm(s.name) === norm(siteName));
  if (!company || !site) return { error: NextResponse.json({ error: "Objekt nicht gefunden." }, { status: 404 }) } as const;
  const [plans, tasks] = await Promise.all([listPlans(company.id), companyTasks(company.id)]);
  const crew = planCrew(site, plans, tasks);
  const isLead = me.role === "lead";
  // Auch mit einem einzelnen Einsatz gehört man dazu (31.12.2026).
  if (!isLead && !crew.has(norm(me.email)) && !(await bookedAt(company.id, me.email, site))) return { error: NextResponse.json({ error: "Du bist diesem Objekt nicht zugeordnet." }, { status: 403 }) } as const;
  return { me, company, site, crew, isLead } as { me: StoredUser; company: Company; site: JobSite; crew: Set<string>; isLead: boolean };
}

export async function GET(req: Request) {
  const siteName = new URL(req.url).searchParams.get("site") || "";
  const ctx = await context(siteName);
  if ("error" in ctx) return ctx.error;
  const all = await listJson<HandoverNote>(prefix(ctx.company.id, ctx.site.id));
  all.sort((a, b) => b.at.localeCompare(a.at));
  return NextResponse.json({ notes: all.slice(0, 30) });
}

async function runPost(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { site?: string; text?: string };
  const ctx = await context(String(body.site || ""));
  if ("error" in ctx) return ctx.error;
  const text = String(body.text || "").trim().slice(0, 500);
  if (text.length < 2) return NextResponse.json({ error: "Bitte kurz aufschreiben, was die anderen wissen sollen." }, { status: 400 });
  const note: HandoverNote = {
    id: randomUUID(),
    companyId: ctx.company.id,
    siteId: ctx.site.id,
    siteName: ctx.site.name,
    authorEmail: norm(ctx.me.email),
    authorName: ctx.me.name,
    text,
    at: new Date().toISOString(),
  };
  await putJson(`${prefix(ctx.company.id, ctx.site.id)}${note.id}.json`, note);
  // Bescheid bekommen auch die, die hier nur mit einem einzelnen Einsatz stehen.
  const rest = (await companyMembers(ctx.company.id)).filter((m) => (m.memberRole || "worker") !== "client" && !ctx.crew.has(norm(m.email)));
  const booked = await Promise.all(rest.map(async (m) => ((await bookedAt(ctx.company.id, m.email, ctx.site).catch(() => false)) ? norm(m.email) : "")));
  const recipients = new Set<string>([...ctx.crew, ...booked.filter(Boolean), norm(ctx.company.ownerEmail)]);
  recipients.delete(norm(ctx.me.email));
  await Promise.all(
    [...recipients].map((email) =>
      notifyUser({
        userEmail: email,
        companyId: ctx.company.id,
        kind: "handover.note",
        title: `${ctx.me.name.split(" ")[0]} an ${ctx.site.name}`,
        body: text.length > 120 ? `${text.slice(0, 117)}...` : text,
      }).catch(() => undefined),
    ),
  );
  return NextResponse.json({ note });
}

export const POST = logged("objekt", runPost, (b) => `Übergabe notiert${von(b.site)}`);
