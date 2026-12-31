import { NextResponse } from "next/server";
import { findUser } from "@/lib/auth";
import { adminCompanyOf, companyMembers } from "@/lib/company";
import { listCompanyInvites } from "@/lib/invites";
import { currentUser } from "@/lib/session";
import { inviteStatus, warDa } from "@/lib/types";
import { entriesAt, shiftsAt } from "@/lib/workdata";

/**
 * Frisch angelegte Objekte für „Heute" der Leitung: höchstens 14 Tage alt, für niemanden
 * in der Firma geplant und von niemandem bearbeitet. Dazu, was noch fehlt. Das weiß nur der
 * Server, denn der eigene Plan der Leitung kennt die Einsätze der anderen nicht.
 */
export async function GET() {
  const user = await currentUser();
  const me = user ? await findUser(user.email) : null;
  const company = me ? await adminCompanyOf(me) : null;
  if (!company) return NextResponse.json({ error: "Nur für die Leitung." }, { status: 403 });
  const low = (s?: string) => (s || "").trim().toLowerCase();
  const since = Date.now() - 14 * 86_400_000;
  const young = (company.sites || []).filter((s) => s.addedAt && Date.parse(s.addedAt) > since);
  if (!young.length) return NextResponse.json({ sites: [], invites: [], team: 0 });

  const members = await companyMembers(company.id);
  const mails = [...new Set([company.ownerEmail, ...members.map((m) => m.email)].map(low))];
  const used = new Set<string>();
  await Promise.all(
    mails.map(async (m) => {
      const [plan, shifts] = await Promise.all([entriesAt(company.id, m), shiftsAt(company.id, m)]);
      for (const e of plan) used.add(low(e.label || e.title));
      for (const s of shifts) used.add(low(s.label));
    }),
  );
  const sites = young
    .filter((s) => !used.has(low(s.name)))
    .sort((a, b) => (b.addedAt || "").localeCompare(a.addedAt || ""))
    .map((s) => ({ name: s.name, address: s.address, lat: s.lat, lng: s.lng, addedAt: s.addedAt }));

  const known = new Set(mails);
  const seen = new Set<string>();
  const invites = sites.length
    ? (await listCompanyInvites(company.id)).flatMap((i) => {
        const mail = low(i.invitedEmail);
        if (!mail || seen.has(mail)) return [];
        seen.add(mail);
        return known.has(mail) || i.role === "client" || inviteStatus(i) !== "ok" || i.usedBy.length ? [] : [{ email: mail, site: i.site }];
      })
    : [];
  // Angelegt, aber noch nie angemeldet: auch das ist eine offene Einladung.
  for (const m of members) if (!warDa(m) && m.memberRole !== "client") invites.push({ email: m.name || m.email, site: m.invitedSite });
  return NextResponse.json({ sites, invites, team: members.filter((m) => m.memberRole !== "client" && warDa(m) && low(m.email) !== low(me!.email)).length });
}
