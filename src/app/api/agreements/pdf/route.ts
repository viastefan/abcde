/** Der Vertrag als PDF, mit beiden Unterschriften, Zeit und Prüfsumme. */
import { NextResponse } from "next/server";
import { digestOf, paperNote, readAgreement, signsOf } from "@/lib/agreements";
import { findUser } from "@/lib/auth";
import { fileData, fileMeta, fileResponse } from "@/lib/chat-files";
import { companyOfUser } from "@/lib/company";
import { currentUser } from "@/lib/session";
import { fileSlug } from "@/lib/templates";
import { mergePdfs, pdfResponse, textDocPdf } from "../../templates/doc-pdf";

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
  let scan: Buffer | null = null;
  if (a.file) {
    const meta = await fileMeta(company.id, a.file.id);
    scan = meta ? await fileData(meta) : null;
    if (!scan) return NextResponse.json({ error: "Vertrag nicht gefunden." }, { status: 404 });
    // Zum Lesen genau die Datei, die geschickt wurde.
    if (q.get("original") === "1") return fileResponse({ name: a.file.name, type: "application/pdf" }, scan, false);
  }
  const paper = paperNote(a.title, a.text, a.limited);
  const signs = await signsOf(a);
  const pdf = await textDocPdf({
    issuer: a.companyName,
    title: a.title,
    text: a.text,
    signatures: (["company", "person"] as const).map((side) => {
      const s = signs.find((x) => x.side === side);
      return { label: side === "company" ? a.companyName : a.person.name, name: s?.name, at: s?.at, image: s?.image };
    }),
    footnote: paper ? "Dieser Vertrag braucht die Unterschrift auf Papier." : a.status === "signed" ? `In Stundello unterschrieben. Fassung ${a.version}, Prüfsumme ${digestOf(a).slice(0, 24)}.` : `Fassung ${a.version}, noch nicht von beiden unterschrieben.`,
  });
  const name = `${fileSlug(a.title)}.pdf`;
  if (!scan) return pdfResponse(pdf, name);
  // Scan und Unterschriftenblatt in einem PDF. Lässt sich der Scan nicht öffnen (z. B. verschlüsselt), bleibt er, wie er ist.
  const both = await mergePdfs([scan, pdf]).catch(() => scan as Buffer);
  return fileResponse({ name, type: "application/pdf" }, both, false);
}
