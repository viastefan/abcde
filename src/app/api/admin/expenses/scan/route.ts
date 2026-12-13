/**
 * Kassenbon-Scan (Bündel 13): Der Admin fotografiert einen Bon; das
 * Foto wird über die vorhandene Dokumenten-Pipeline abgelegt (Beleg
 * an der Ausgabe) und — wenn ein KI-Schlüssel gilt (eigener oder
 * Projekt-Schlüssel) — per Bild-Auswertung der Anthropic-API auf
 * Betrag, Datum und Händler gelesen. Ehrliche Grenze: Ohne Schlüssel
 * gibt es KEINE Erkennung (kein verstecktes OCR-Versprechen), und was
 * das Modell nicht sicher lesen kann, bleibt null — der Admin prüft
 * und korrigiert jeden Wert in der Maske, bevor gespeichert wird.
 * Die Kategorie wird regelbasiert aus dem Händler vorgeschlagen.
 */
import { NextResponse } from "next/server";
import { modelFor, TASK_TIER } from "@/lib/ai/config";
import { findUser } from "@/lib/auth";
import { companyOfUser } from "@/lib/company";
import { resolveAiKey } from "@/lib/connectors";
import { storeDocument } from "@/lib/documents";
import { suggestExpenseCategory } from "@/lib/expenses";
import { recordProtocol } from "@/lib/protocol";
import { currentUser } from "@/lib/session";

export async function POST(req: Request) {
  const session = await currentUser();
  if (!session) return NextResponse.json({ error: "Nicht eingeloggt." }, { status: 401 });
  const me = await findUser(session.email);
  if (!me) return NextResponse.json({ error: "Nutzer nicht gefunden." }, { status: 404 });
  if (me.role !== "lead") return NextResponse.json({ error: "Nur für Admins." }, { status: 403 });
  const company = await companyOfUser(me);
  if (!company) return NextResponse.json({ error: "Lege zuerst deine Firma an." }, { status: 400 });

  const body = await req.json().catch(() => ({}));
  const image = typeof body.image === "string" ? body.image : "";
  const match = /^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/.exec(image);
  if (!match) {
    return NextResponse.json({ error: "Bitte ein Foto des Bons übergeben (JPEG, PNG oder WebP)." }, { status: 400 });
  }
  const stored = await storeDocument(company.id, image);
  if (!stored) {
    return NextResponse.json({ error: "Das Foto konnte nicht abgelegt werden (Typ oder Größe prüfen)." }, { status: 400 });
  }
  const receiptUrl = stored.fileUrl;

  const empty = { amount: null as number | null, date: null as string | null, merchant: null as string | null };
  const resolved = await resolveAiKey(me.email);
  if (!resolved) {
    return NextResponse.json({
      available: false,
      receiptUrl,
      draft: empty,
      categorySuggestion: null,
      note: "Ohne KI-Schlüssel keine automatische Erkennung — Bon ist als Beleg gespeichert, Werte bitte von Hand eintragen.",
    });
  }

  try {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": resolved.key,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: modelFor(TASK_TIER.receipt),
        max_tokens: 300,
        messages: [
          {
            role: "user",
            content: [
              { type: "image", source: { type: "base64", media_type: match[1], data: match[2] } },
              {
                type: "text",
                text: 'Lies diesen Kassenbon. Antworte AUSSCHLIESSLICH mit einem JSON-Objekt: {"amount": <Gesamtbetrag in Euro als Zahl oder null>, "date": <Datum als YYYY-MM-DD oder null>, "merchant": <Händlername oder null>}. Nur Werte eintragen, die du sicher lesen kannst — sonst null. Nichts erfinden, keine weiteren Worte.',
              },
            ],
          },
        ],
      }),
    });
    if (!res.ok) {
      return NextResponse.json({
        available: true,
        receiptUrl,
        draft: empty,
        categorySuggestion: null,
        note: "Das Auslesen ging gerade nicht — Bon ist als Beleg gespeichert, Werte bitte von Hand eintragen.",
      });
    }
    const data = (await res.json()) as { content: { type: string; text?: string }[] };
    const text = data.content
      .filter((c) => c.type === "text")
      .map((c) => c.text || "")
      .join("");
    const jsonMatch = /\{[\s\S]*\}/.exec(text);
    let draft = empty;
    if (jsonMatch) {
      try {
        const parsed = JSON.parse(jsonMatch[0]) as {
          amount?: unknown;
          date?: unknown;
          merchant?: unknown;
        };
        draft = {
          amount:
            typeof parsed.amount === "number" && Number.isFinite(parsed.amount) && parsed.amount > 0
              ? Math.round(parsed.amount * 100) / 100
              : null,
          date:
            typeof parsed.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(parsed.date)
              ? parsed.date
              : null,
          merchant:
            typeof parsed.merchant === "string" && parsed.merchant.trim()
              ? parsed.merchant.trim().slice(0, 80)
              : null,
        };
      } catch {
        /* Unleserliche Antwort = leerer Entwurf, nichts erfunden. */
      }
    }
    await recordProtocol(company.id, {
      kind: "expense.scan",
      actorEmail: me.email,
      actorName: me.name,
      summary: `Bon gescannt: ${draft.amount ? `${draft.amount.toFixed(2).replace(".", ",")} €` : "Betrag offen"}${draft.merchant ? ` · ${draft.merchant}` : ""} · Beleg gespeichert`,
      refType: "expense",
    }).catch(() => undefined);
    return NextResponse.json({
      available: true,
      receiptUrl,
      draft,
      categorySuggestion: suggestExpenseCategory(draft.merchant || ""),
      note: "Vorschlag aus dem Bon — bitte jeden Wert prüfen und bei Bedarf korrigieren.",
    });
  } catch {
    return NextResponse.json({
      available: true,
      receiptUrl,
      draft: empty,
      categorySuggestion: null,
      note: "Das Auslesen ging gerade nicht — Bon ist als Beleg gespeichert, Werte bitte von Hand eintragen.",
    });
  }
}
