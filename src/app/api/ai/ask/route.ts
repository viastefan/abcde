/**
 * App-KI mit echtem Modell (Bündel 13): Sobald ein Schlüssel gilt
 * (eigener BYOK-Schlüssel der Person, sonst Projekt-Schlüssel), läuft
 * die Anfrage über die Anthropic-API — mit dem internen Master-Prompt
 * und denselben Werkzeugen wie der MCP-Endpunkt. Ohne Schlüssel
 * antwortet die Route ehrlich mit Modus „regeln", und der Composer
 * fällt auf den regelbasierten Parser zurück (bisheriges Verhalten).
 * Der Schlüssel wird nie geloggt und nie an den Browser gegeben;
 * lehnt Anthropic ihn ab, steht das so in der Antwort.
 */
import { NextResponse } from "next/server";
import { SCHIFTA_MASTER_PROMPT } from "@/lib/ai/master-prompt";
import { recordAudit } from "@/lib/audit";
import { findUser } from "@/lib/auth";
import { companyOfUser } from "@/lib/company";
import { resolveAiKey } from "@/lib/connectors";
import { contextFromUser, MCP_TOOLS, runTool } from "@/lib/mcp/tools";
import { recordProtocol } from "@/lib/protocol";
import { currentUser } from "@/lib/session";

type AnthropicMessage = { role: "user" | "assistant"; content: unknown };

/** Nur-Lesen-Werkzeuge laufen sofort; alles Verändernde braucht die
 *  ausdrückliche Bestätigung des Nutzers (Festag-Muster, Feature-
 *  Paket Teil e): Die Route liefert solche Aufrufe als
 *  pendingActions zurück, statt sie auszuführen. Erst ein zweiter
 *  Aufruf mit confirm:true + denselben pendingActions führt aus. */
const READ_ONLY_TOOLS = new Set([
  "schifta_team_list",
  "schifta_schedule_list",
  "schifta_tasks_list",
  "schifta_times_list",
]);

type PendingAction = { tool: string; input: Record<string, unknown> };

export async function POST(req: Request) {
  const session = await currentUser();
  if (!session) return NextResponse.json({ error: "Nicht eingeloggt." }, { status: 401 });
  const me = await findUser(session.email);
  if (!me) return NextResponse.json({ error: "Nutzer nicht gefunden." }, { status: 404 });
  const body = await req.json().catch(() => ({}));
  const text = typeof body.text === "string" ? body.text.trim().slice(0, 2000) : "";

  // Bestätigungs-Runde: Der Nutzer hat die vorgeschlagenen Aktionen
  // geprüft und freigegeben — jetzt (und nur jetzt) werden sie
  // ausgeführt, mit Audit + Protokoll wie bei jedem Werkzeug-Lauf.
  if (body.confirm === true && Array.isArray(body.pendingActions) && body.pendingActions.length) {
    const company = await companyOfUser(me);
    if (!company) {
      return NextResponse.json({ error: "Keine Firma gefunden." }, { status: 400 });
    }
    const ctx = await contextFromUser(me, company);
    const done: string[] = [];
    for (const pending of body.pendingActions.slice(0, 6) as PendingAction[]) {
      if (!pending?.tool || READ_ONLY_TOOLS.has(pending.tool)) continue;
      const result = await runTool(ctx, pending.tool, pending.input || {});
      done.push(result.summary);
    }
    if (done.length) {
      await recordAudit({
        actorEmail: me.email,
        actorName: `${me.name} (App-KI, bestätigt)`,
        targetEmail: me.email,
        action: "mcp.call",
        summary: done.join(" · "),
      }).catch(() => undefined);
      await recordProtocol(company.id, {
        kind: "mcp.call",
        actorEmail: me.email,
        actorName: `${me.name} (App-KI, bestätigt)`,
        summary: done.join(" · "),
        refType: "tool",
      }).catch(() => undefined);
    }
    return NextResponse.json({
      mode: "ki",
      reply: done.length ? `Ausgeführt: ${done.join(" · ")}` : "Es gab nichts auszuführen.",
      actions: done,
    });
  }

  if (!text) return NextResponse.json({ error: "Bitte etwas eingeben." }, { status: 400 });

  const resolved = await resolveAiKey(me.email);
  if (!resolved) {
    // Ehrlicher Fallback: Der Composer nutzt weiter den Regel-Parser.
    return NextResponse.json({ mode: "regeln", reply: null, actions: [] });
  }
  const company = await companyOfUser(me);
  if (!company) {
    return NextResponse.json(
      { error: "Die KI steuert deine Firma — lege zuerst eine an oder tritt einer bei." },
      { status: 400 },
    );
  }
  const ctx = await contextFromUser(me, company);
  const model = process.env.ANTHROPIC_MODEL || "claude-sonnet-4-5";
  const tools = MCP_TOOLS.map((t) => ({
    name: t.name,
    description: t.description,
    input_schema: t.inputSchema,
  }));

  const messages: AnthropicMessage[] = [{ role: "user", content: text }];
  const actions: string[] = [];
  try {
    for (let round = 0; round < 6; round += 1) {
      const res = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": resolved.key,
          "anthropic-version": "2023-06-01",
        },
        body: JSON.stringify({
          model,
          max_tokens: 1024,
          system: SCHIFTA_MASTER_PROMPT,
          tools,
          messages,
        }),
      });
      if (!res.ok) {
        // Keine Schlüssel-Details in die Antwort — nur der ehrliche Zustand.
        return NextResponse.json(
          {
            error:
              res.status === 401
                ? "Der hinterlegte Anthropic-Schlüssel wurde abgelehnt — bitte in den Einstellungen prüfen."
                : "Die KI ist gerade nicht erreichbar — die Regeln-Auswertung bleibt verfügbar.",
          },
          { status: 502 },
        );
      }
      const data = (await res.json()) as {
        content: { type: string; text?: string; id?: string; name?: string; input?: Record<string, unknown> }[];
        stop_reason?: string;
      };
      messages.push({ role: "assistant", content: data.content });
      const toolUses = data.content.filter((c) => c.type === "tool_use");
      if (!toolUses.length) {
        const reply = data.content
          .filter((c) => c.type === "text")
          .map((c) => c.text || "")
          .join("\n")
          .trim();
        if (actions.length) {
          await recordAudit({
            actorEmail: me.email,
            actorName: `${me.name} (App-KI)`,
            targetEmail: me.email,
            action: "mcp.call",
            summary: actions.join(" · "),
          }).catch(() => undefined);
          await recordProtocol(company.id, {
            kind: "mcp.call",
            actorEmail: me.email,
            actorName: `${me.name} (App-KI)`,
            summary: actions.join(" · "),
            refType: "tool",
          }).catch(() => undefined);
        }
        return NextResponse.json({
          mode: "ki",
          source: resolved.source,
          reply: reply || "Erledigt.",
          actions,
        });
      }
      // Bestätigungs-Gate: Verändernde Werkzeuge werden NICHT
      // ausgeführt, sondern als Vorschlag zurückgegeben. Nur-Lesen-
      // Werkzeuge laufen weiter direkt.
      const mutating = toolUses.filter((u) => !READ_ONLY_TOOLS.has(u.name || ""));
      if (mutating.length) {
        const reply = data.content
          .filter((c) => c.type === "text")
          .map((c) => c.text || "")
          .join("\n")
          .trim();
        return NextResponse.json({
          mode: "ki",
          source: resolved.source,
          reply: reply || "Das würde ich für dich tun — bitte kurz bestätigen:",
          actions,
          pendingActions: mutating.map((u) => ({ tool: u.name || "", input: u.input || {} })),
        });
      }
      const results: unknown[] = [];
      for (const use of toolUses) {
        const result = await runTool(ctx, use.name || "", use.input || {});
        actions.push(result.summary);
        results.push({
          type: "tool_result",
          tool_use_id: use.id,
          content: JSON.stringify(result.data),
          is_error: !result.ok,
        });
      }
      messages.push({ role: "user", content: results });
    }
    return NextResponse.json(
      { error: "Die KI hat zu viele Schritte gebraucht — bitte einfacher formulieren." },
      { status: 502 },
    );
  } catch {
    return NextResponse.json(
      { error: "Die KI ist gerade nicht erreichbar — die Regeln-Auswertung bleibt verfügbar." },
      { status: 502 },
    );
  }
}
