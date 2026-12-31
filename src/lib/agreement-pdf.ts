/** Der Vertrag als PDF mit beiden Unterschriften, Zeit und Prüfsumme: gleich in „Dokumente" und an der Karte der Person. */
import { mergePdfs, textDocPdf } from "@/app/api/templates/doc-pdf";
import { digestOf, paperNote, signsOf, type Agreement } from "./agreements";
import { fileData, fileMeta } from "./chat-files";

/** Eingescannter oder gewählter Vertrag, genau die Datei, die geschickt wurde. */
export async function agreementScan(a: Agreement): Promise<Buffer | null> {
  const meta = a.file ? await fileMeta(a.companyId, a.file.id) : null;
  return meta ? fileData(meta) : null;
}

export async function agreementPdf(a: Agreement, scan: Buffer | null): Promise<Buffer> {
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
  // Scan und Unterschriftenblatt in einem PDF. Lässt sich der Scan nicht öffnen (z. B. verschlüsselt), bleibt er, wie er ist.
  return scan ? mergePdfs([scan, pdf]).catch(() => scan) : pdf;
}
