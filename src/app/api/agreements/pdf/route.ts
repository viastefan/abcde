/** Der Vertrag als PDF, mit beiden Unterschriften, Zeit und Prüfsumme. */
import { NextResponse } from "next/server";
import { agreementPdf, agreementScan } from "@/lib/agreement-pdf";
import { readAgreement } from "@/lib/agreements";
import { findUser } from "@/lib/auth";
import { fileResponse } from "@/lib/chat-files";
import { companyOfUser } from "@/lib/company";
import { currentUser } from "@/lib/session";
import { fileSlug } from "@/lib/templates";
import { pdfResponse } from "../../templates/doc-pdf";

export const maxDuration = 60;

export async function GET(req: Request) {
  const session = await currentUser();
  if (!session) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const me = await findUser(session.email);
  const company = me ? await companyOfUser(me) : null;
  const q = new URL(req.url).searchParams;
  const a = company ? await readAgreement(company.id, q.get("id") || "") : null;
  const mail = me?.email.toLowerCase();
  if (!a || !me || !company || !(a.person.email === mail || company.ownerEmail === mail || me.memberRole === "admin")) return NextResponse.json({ error: "Vertrag nicht gefunden." }, { status: 404 });
  const scan = await agreementScan(a);
  if (a.file && !scan) return NextResponse.json({ error: "Vertrag nicht gefunden." }, { status: 404 });
  // Zum Lesen genau die Datei, die geschickt wurde.
  if (a.file && scan && q.get("original") === "1") return fileResponse({ name: a.file.name, type: "application/pdf" }, scan, false);
  const pdf = await agreementPdf(a, scan), name = `${fileSlug(a.title)}.pdf`;
  return scan ? fileResponse({ name, type: "application/pdf" }, pdf, false) : pdfResponse(pdf, name);
}
