/** Der Vertrag als PDF, mit beiden Unterschriften, Zeit und Prüfsumme. */
import { NextResponse } from "next/server";
import { digestOf, readAgreement, signsOf } from "@/lib/agreements";
import { findUser } from "@/lib/auth";
import { companyOfUser } from "@/lib/company";
import { currentUser } from "@/lib/session";
import { fileSlug } from "@/lib/templates";
import { pdfResponse, textDocPdf } from "../../templates/doc-pdf";

export async function GET(req: Request) {
  const session = await currentUser();
  if (!session) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const me = await findUser(session.email);
  const company = me ? await companyOfUser(me) : null;
  const a = company ? await readAgreement(company.id, new URL(req.url).searchParams.get("id") || "") : null;
  const mail = me?.email.toLowerCase();
  if (!a || !me || !company || !(a.person.email === mail || company.ownerEmail === mail || me.memberRole === "admin")) return NextResponse.json({ error: "Vertrag nicht gefunden." }, { status: 404 });
  const signs = await signsOf(a);
  const pdf = await textDocPdf({
    issuer: a.companyName,
    title: a.title,
    text: a.text,
    signatures: (["company", "person"] as const).map((side) => {
      const s = signs.find((x) => x.side === side);
      return { label: side === "company" ? a.companyName : a.person.name, name: s?.name, at: s?.at, image: s?.image };
    }),
    footnote: a.status === "signed" ? `In Stundello unterschrieben. Fassung ${a.version}, Prüfsumme ${digestOf(a).slice(0, 24)}.` : `Fassung ${a.version}, noch nicht von beiden unterschrieben.`,
  });
  return pdfResponse(pdf, `${fileSlug(a.title)}.pdf`);
}
