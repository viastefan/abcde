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
import { aiPlanOf, type AiPlan } from "@/lib/ai/plan";
import { getJson, updateJson } from "@/lib/store";
import { TARIFE } from "@/lib/tarif";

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
    const failed: string[] = [];
    for (const pending of body.pendingActions.slice(0, 6) as PendingAction[]) {
      if (!pending?.tool || READ_ONLY_TOOLS.has(pending.tool)) continue;
      const result = await runTool(ctx, pending.tool, pending.input || {});
      (result.ok ? done : failed).push(result.summary);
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
      reply:
        [done.length ? `Erledigt: ${done.join(" · ")}` : "", failed.length ? `Nicht ausgeführt: ${failed.join(" · ")}` : ""]
          .filter(Boolean)
          .join("\n") || "Es gab nichts auszuführen.",
      actions: done,
      failed,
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
  const plan = aiPlanOf(company);
  // Tageskontingent je Firma (Kosten-Schutz, 13.12.2026): gezählt wird
  // jede Frage, die ans Modell geht — atomar, damit parallele Anfragen
  // das Limit nicht überholen.
  let counted = false;
  await updateJson<{ count: number }>(usagePath(company.id), (cur) => {
    counted = false;
    if ((cur?.count || 0) >= plan.dailyLimit) return undefined;
    counted = true;
    return { count: (cur?.count || 0) + 1 };
  });
  if (!counted) {
    return NextResponse.json(
      {
        error: plan.next
          ? `Das Tageskontingent der KI (${plan.dailyLimit} Fragen) ist aufgebraucht. Mit ${TARIFE[plan.next.tarif].name} gibt es mehr.`
          : `Das Tageskontingent der KI (${plan.dailyLimit} Fragen) ist für heute aufgebraucht.`,
        plan: planInfo(plan),
      },
      { status: 429 },
    );
  }
  const model = process.env.ANTHROPIC_MODEL || "claude-sonnet-4-5";
  const tools = MCP_TOOLS.filter((t) => plan.tools.includes(t.name)).map((t) => ({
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
          system: `${SCHIFTA_MASTER_PROMPT}\n\n${planPrompt(plan)}`,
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
          plan: planInfo(plan),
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
          plan: planInfo(plan),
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

/* ── Tarif-Steuerung der KI (13.12.2026) ─────────────────────────────── */

function berlinDay(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" }).format(new Date());
}
function usagePath(companyId: string): string {
  return `tmax/ai-usage/${companyId}/${berlinDay()}.json`;
}
function planInfo(plan: AiPlan) {
  return {
    tarif: plan.tarif,
    name: TARIFE[plan.tarif].name,
    abilities: plan.abilities,
    dailyLimit: plan.dailyLimit,
    next: plan.next ? { tarif: plan.next.tarif, name: TARIFE[plan.next.tarif].name, abilities: plan.next.abilities } : null,
  };
}

function planPrompt(plan: AiPlan): string {
  const lines = [
    `Tarif der Firma: ${TARIFE[plan.tarif].name}. Du kannst hier: ${plan.abilities.join("; ")}.`,
    "Nutze nur die Werkzeuge, die du bekommst. Verändernde Schritte werden der Person zur Bestätigung gezeigt — formuliere sie kurz und konkret (wer, was, wann).",
  ];
  if (plan.next) {
    lines.push(
      `Verlangt jemand etwas, das erst ab ${TARIFE[plan.next.tarif].name} geht (${plan.next.abilities.join("; ")}), sag das in einem freundlichen Satz, ohne zu drängen.`,
    );
  }
  return lines.join("\n");
}

/** Was die KI in diesem Tarif kann, plus heutiger Verbrauch — für die Oberfläche. */
export async function GET() {
  const session = await currentUser();
  if (!session) return NextResponse.json({ error: "Nicht eingeloggt." }, { status: 401 });
  const me = await findUser(session.email);
  if (!me) return NextResponse.json({ error: "Nutzer nicht gefunden." }, { status: 404 });
  const company = await companyOfUser(me);
  const plan = aiPlanOf(company);
  const used = company ? (await getJson<{ count: number }>(usagePath(company.id)))?.count || 0 : 0;
  const key = await resolveAiKey(me.email);
  return NextResponse.json({ plan: planInfo(plan), usedToday: used, model: Boolean(key) });
}
