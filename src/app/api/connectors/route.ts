/**
 * Konnektoren-Einstellungen (Bündel 13): Grundlage der Seite
 * „Verbinde deine KI" — Zugriffs-Tokens verwalten (Klartext nur einmal
 * bei der Erzeugung), eigenen Anthropic-Schlüssel hinterlegen
 * (verschlüsselt, nur maskiert sichtbar) und den Master-Prompt für die
 * fremde KI ausliefern. Jede Änderung steht im Audit-Log und in der
 * Protokoll-Kette — Schlüsselwerte selbst werden NIE protokolliert.
 */
import { appBaseUrl } from "@/lib/appurl";
import { NextResponse } from "next/server";
import { SCHIFTA_EXTERNAL_MASTER_PROMPT, EXTERNAL_MASTER_PROMPT_VERSION } from "@/lib/ai/external-master-prompt";
import { recordAudit } from "@/lib/audit";
import { findUser } from "@/lib/auth";
import { isClientOf } from "@/lib/client-gate";
import { companyOfUser, leadsCompany } from "@/lib/company";
import {
  byokStatus,
  createApiToken,
  deleteByokKey,
  listApiTokens,
  resolveAiKey,
  revokeApiToken,
  setByokKey,
} from "@/lib/connectors";
import { CLIENT_INSTRUCTIONS } from "@/lib/mcp/kunde";
import { recordProtocol } from "@/lib/protocol";
import { currentUser } from "@/lib/session";

async function context() {
  const session = await currentUser();
  if (!session) return { error: NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 }) };
  const me = await findUser(session.email);
  if (!me) return { error: NextResponse.json({ error: "Dein Konto wurde nicht gefunden. Bitte melde dich neu an." }, { status: 404 }) };
  const company = await companyOfUser(me);
  return { me, company };
}

export async function GET(req: Request) {
  const ctx = await context();
  if ("error" in ctx) return ctx.error;
  const { me, company } = ctx;
  // Mitarbeitende sehen und beenden nur ihre eigenen Zugänge, die Leitung alle der Firma (26.12.2026).
  const lead = Boolean(company && leadsCompany(me, company));
  const tokens = company ? (await listApiTokens(company.id)).filter((t) => lead || t.userEmail.toLowerCase() === me.email.toLowerCase()) : [];
  const byok = await byokStatus(me.email);
  const aiKey = await resolveAiKey(me.email);
  // Die Adresse, die gerade selbst geantwortet hat: eine Weiterleitung verliert unterwegs den Zugang, dann „geht der Konnektor nicht".
  const here = new URL(req.url).origin;
  const origin = /^https:\/\//.test(here) && !/\.vercel\.app$/i.test(here) && !/^https:\/\/(www\.|localhost)/i.test(here) ? here : appBaseUrl();
  return NextResponse.json({
    company: company ? { id: company.id, name: company.name } : null,
    mcpUrl: `${origin.replace(/\/$/, "")}/api/mcp`,
    tokens: tokens.map((t) => ({
      id: t.id,
      label: t.label,
      createdAt: t.createdAt,
      lastUsedAt: t.lastUsedAt,
      revokedAt: t.revokedAt,
      active: !t.revokedAt,
      client: t.client || null,
    })),
    byok,
    aiMode: aiKey ? (aiKey.source === "eigen" ? "eigener-schluessel" : "projekt-schluessel") : "regeln",
    masterPrompt: company && isClientOf(me, company) ? CLIENT_INSTRUCTIONS : SCHIFTA_EXTERNAL_MASTER_PROMPT,
    masterPromptVersion: EXTERNAL_MASTER_PROMPT_VERSION,
  });
}

export async function POST(req: Request) {
  const ctx = await context();
  if ("error" in ctx) return ctx.error;
  const { me, company } = ctx;
  const body = await req.json().catch(() => ({}));
  const action = String(body.action || "");

  if (action === "byok.set" || action === "byok.delete") {
    if (action === "byok.set") {
      const key = typeof body.key === "string" ? body.key.trim() : "";
      if (key.length < 20) {
        return NextResponse.json({ error: "Der Schlüssel ist zu kurz — bitte den vollständigen API-Schlüssel einfügen." }, { status: 400 });
      }
      const { hint } = await setByokKey(me.email, key);
      await recordAudit({
        actorEmail: me.email,
        actorName: me.name,
        targetEmail: me.email,
        action: "connector.byok.set",
        summary: "Eigener Anthropic-Schlüssel hinterlegt (verschlüsselt, nur maskiert sichtbar).",
      }).catch(() => undefined);
      if (company) {
        await recordProtocol(company.id, {
          kind: "connector.byok.set",
          actorEmail: me.email,
          actorName: me.name,
          summary: "Eigener Anthropic-Schlüssel hinterlegt (Wert nicht protokolliert).",
        }).catch(() => undefined);
      }
      return NextResponse.json({ ok: true, byok: { set: true, hint } });
    }
    await deleteByokKey(me.email);
    await recordAudit({
      actorEmail: me.email,
      actorName: me.name,
      targetEmail: me.email,
      action: "connector.byok.delete",
      summary: "Eigener Anthropic-Schlüssel gelöscht.",
    }).catch(() => undefined);
    if (company) {
      await recordProtocol(company.id, {
        kind: "connector.byok.delete",
        actorEmail: me.email,
        actorName: me.name,
        summary: "Eigener Anthropic-Schlüssel gelöscht.",
      }).catch(() => undefined);
    }
    return NextResponse.json({ ok: true, byok: { set: false } });
  }

  if (!company) {
    return NextResponse.json(
      { error: "Tokens brauchen eine Firma — lege zuerst deine Firma an oder tritt einer bei." },
      { status: 400 },
    );
  }

  if (action === "token.create") {
    const label = typeof body.label === "string" ? body.label : "KI-Verbindung";
    const { token, record } = await createApiToken(me, company.id, label);
    await recordAudit({
      actorEmail: me.email,
      actorName: me.name,
      targetEmail: me.email,
      action: "connector.token.create",
      summary: `Zugriffs-Token erzeugt: „${record.label}" (für Claude/ChatGPT/Muse).`,
    }).catch(() => undefined);
    await recordProtocol(company.id, {
      kind: "connector.token.create",
      actorEmail: me.email,
      actorName: me.name,
      summary: `Zugriffs-Token erzeugt: „${record.label}" (Geheimwert nicht protokolliert).`,
      refType: "token",
      refId: record.id,
    }).catch(() => undefined);
    // Der Klartext wird ausschließlich in dieser Antwort gezeigt.
    return NextResponse.json({ ok: true, token, id: record.id }, { status: 201 });
  }

  if (action === "token.revoke") {
    const id = String(body.id || "");
    const done = await revokeApiToken(company.id, id, leadsCompany(me, company) ? undefined : me.email);
    if (!done) return NextResponse.json({ error: "Token nicht gefunden." }, { status: 404 });
    await recordAudit({
      actorEmail: me.email,
      actorName: me.name,
      targetEmail: me.email,
      action: "connector.token.revoke",
      summary: "Zugriffs-Token widerrufen — die verbundene KI hat ab sofort keinen Zugriff mehr.",
    }).catch(() => undefined);
    await recordProtocol(company.id, {
      kind: "connector.token.revoke",
      actorEmail: me.email,
      actorName: me.name,
      summary: "Zugriffs-Token widerrufen.",
      refType: "token",
      refId: id,
    }).catch(() => undefined);
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Das hat nicht geklappt. Bitte aktualisiere die App und versuche es noch einmal." }, { status: 400 });
}
