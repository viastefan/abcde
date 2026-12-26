import { NextResponse } from "next/server";
import { findUser } from "@/lib/auth";
import { adminCompanyOf, companyMembers } from "@/lib/company";
import { currentUser } from "@/lib/session";
import { shiftsAt } from "@/lib/workdata";

/**
 * Wer arbeitet gerade (`?who=1`, nur für die Leitung).
 * Den Sekunden-Puls gibt es seit 27.12.2026 nicht mehr (Stefan: „stell das unbedingt aus“, Vercel-Kosten). Ältere
 * iPhone-Stände fragen ohne `who` noch alle 4 s: Sie bekommen sofort eine feste 0, ohne Konto- oder Speicherzugriff.
 */
export async function GET(req: Request) {
  if (new URL(req.url).searchParams.get("who") !== "1") return NextResponse.json({ v: 0 }, { headers: { "Cache-Control": "no-store" } });
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const key = user.email.toLowerCase();
  // Nur die Leitung der eigenen Firma, nur laufende Schichten, sonst nichts.
  const me = await findUser(key);
  const company = me && user.role === "lead" ? await adminCompanyOf(me) : null;
  if (!company) return NextResponse.json({ working: [] }, { headers: { "Cache-Control": "no-store" } });
  const mails = [...new Set([company.ownerEmail, ...(await companyMembers(company.id)).map((m) => m.email)].map((m) => m.toLowerCase()))];
  const now = await Promise.all(
    mails.map(async (email) => {
      const s = (await shiftsAt(company.id, email)).find((x) => x.status === "running" || x.status === "paused");
      return s ? { email, site: s.label || "", since: s.startAt, paused: s.status === "paused" } : null;
    }),
  );
  return NextResponse.json({ working: now.filter(Boolean) }, { headers: { "Cache-Control": "no-store" } });
}
