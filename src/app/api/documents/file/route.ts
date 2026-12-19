import { NextResponse } from "next/server";
import { findUser } from "@/lib/auth";
import { fileData, fileMeta, fileResponse } from "@/lib/chat-files";
import { companyOfUser } from "@/lib/company";
import { documentPath, visibleDocuments } from "@/lib/documents";
import { currentUser } from "@/lib/session";
import { getJson } from "@/lib/store";
import type { CompanyDocument } from "@/lib/types";

export const maxDuration = 60;
const gone = () => NextResponse.json({ error: "Nicht gefunden." }, { status: 404 });

/** Dokument oder Anhang öffnen: nur wer es auch in der Liste sieht. */
export async function GET(req: Request) {
  const session = await currentUser();
  if (!session) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const me = await findUser(session.email);
  const company = me ? await companyOfUser(me) : null;
  const q = new URL(req.url).searchParams;
  const id = q.get("id") || "";
  if (!me || !company || !/^[0-9a-f-]{36}$/i.test(id)) return gone();
  const doc = await getJson<CompanyDocument>(documentPath(company.id, id));
  if (!doc || !visibleDocuments(me, company, [doc]).length) return gone();
  const save = q.get("save") === "1";
  if (doc.fileId) {
    const meta = await fileMeta(company.id, doc.fileId);
    const data = meta ? await fileData(meta) : null;
    return data ? fileResponse({ name: doc.fileName, type: doc.contentType }, data, save) : gone();
  }
  const inline = /^data:[^;]+;base64,(.+)$/.exec(doc.fileUrl);
  if (inline) return fileResponse({ name: doc.fileName, type: doc.contentType }, Buffer.from(inline[1], "base64"), save);
  return NextResponse.redirect(new URL(doc.fileUrl, req.url));
}
