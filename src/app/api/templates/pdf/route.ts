/**
 * Vorlagen-Text als PDF (13.12.2026): nimmt den bearbeiteten Text aus der
 * Oberfläche und setzt ihn sauber auf A4. Nur angemeldet; der Absender
 * oben ist die eigene Firma (serverseitig gelesen, nie aus dem Body).
 */
import { NextResponse } from "next/server";
import { findUser } from "@/lib/auth";
import { companyOfUser } from "@/lib/company";
import { currentUser } from "@/lib/session";
import { fileSlug } from "@/lib/templates";
import { pdfResponse, textDocPdf } from "../doc-pdf";

export async function POST(req: Request) {
  const session = await currentUser();
  if (!session) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const title = typeof body.title === "string" ? body.title.trim().slice(0, 140) : "";
  const text = typeof body.text === "string" ? body.text.slice(0, 40_000) : "";
  if (!text.trim()) return NextResponse.json({ error: "Der Text ist leer." }, { status: 400 });
  const me = await findUser(session.email);
  const company = me ? await companyOfUser(me).catch(() => null) : null;
  const pdf = await textDocPdf({ issuer: company?.name, title: title || "Dokument", text });
  return pdfResponse(pdf, `${fileSlug(title || "dokument")}.pdf`);
}
