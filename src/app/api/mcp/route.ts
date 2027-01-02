/**
 * MCP-Endpunkt (Bündel 13): Eine fremde KI (Claude, ChatGPT, Muse
 * u. a.) steuert Stundello über das Model Context Protocol — JSON-RPC 2.0
 * über HTTP-POST, zustandslos. Authentifizierung: persönliches
 * Zugriffs-Token als Bearer (Einstellungen → „Verbinde deine KI").
 * Es gelten die Rollen-Rechte der Token-Person; JEDE Werkzeug-Aktion
 * wird im Audit-Log (action „mcp.call") und in der Protokoll-Kette
 * festgehalten.
 */
import { pinAction } from "@/lib/mcp/mehr";
import { NextResponse } from "next/server";
import { recordAudit } from "@/lib/audit";
import { clientOf, READ_ONLY_TOOLS, recordActivity, refOf } from "@/lib/ai-activity";
import { findUser } from "@/lib/auth";
import { noteTokenClient, resolveApiToken } from "@/lib/connectors";
import { contextFromToken, MCP_TOOLS, runTool } from "@/lib/mcp/tools";
import { MCP_INSTRUCTIONS, MCP_PROMPTS, mcpPrompt } from "@/lib/mcp/anleitung";
import { clientFromToken, clientRpc } from "@/lib/mcp/kunde";
import { addWish, kiModes } from "@/lib/ki-freigabe";
import { KI_GROUP_TITLES } from "@/lib/ki-rechte";
import { kiStop } from "@/lib/ki-rechte-store";
import { recordProtocol, shortChecksum } from "@/lib/protocol";

type RpcRequest = {
  jsonrpc?: string;
  id?: string | number | null;
  method?: string;
  params?: Record<string, unknown>;
};

/** Nach außen heißen die Werkzeuge „stundello_…" (D9: „nirgends schifta zeigen"). Innen bleibt der alte Name, und wer ihn noch kennt, darf ihn weiter benutzen. */
const outward = (text: string) => text.replace(/schifta_/g, "stundello_");
const inward = (name: string) => name.replace(/^stundello_/, "schifta_");

const rpcError = (id: RpcRequest["id"], code: number, message: string) =>
  NextResponse.json({ jsonrpc: "2.0", id: id ?? null, error: { code, message } });

const rpcResult = (id: RpcRequest["id"], result: unknown) =>
  NextResponse.json({ jsonrpc: "2.0", id: id ?? null, result });

/** 401 mit Wegweiser: daran erkennt die KI, wo sie die Person anmelden kann (RFC 9728). */
const signIn = (req: Request) => ({ "WWW-Authenticate": `Bearer resource_metadata="${new URL(req.url).origin}/.well-known/oauth-protected-resource/api/mcp"` });

export async function GET(req: Request) {
  // Manche KIs fragen zuerst nach einem Ereignis-Strom: den gibt es nicht, aber den Weg zur Anmeldung.
  if ((req.headers.get("accept") || "").includes("text/event-stream")) {
    const known = await resolveApiToken((req.headers.get("authorization") || "").replace(/^Bearer\s+/i, ""));
    return known ? new NextResponse(null, { status: 405, headers: { Allow: "POST" } }) : new NextResponse(null, { status: 401, headers: signIn(req) });
  }
  const origin = new URL(req.url).origin;
  // Jemand öffnet die Adresse wie eine Webseite (Mensch im Browser oder ein KI-Chat, in den die Adresse nur
  // eingefügt wurde, Stefan 26.12.2026: Gemini meldete „Zugriff blockiert“): weiter zur Anleitung, statt
  // dort mit rohen Daten oder gar nichts zu stehen. Verbundene KIs schicken POST und kommen hier nie vorbei.
  if ((req.headers.get("accept") || "").includes("text/html")) {
    return NextResponse.redirect(`${origin}/konnektoren`, 302);
  }
  return NextResponse.json({
    name: "stundello-mcp",
    title: "Stundello",
    status: "bereit",
    about:
      "Das ist die Konnektor-Adresse von Stundello (Model Context Protocol). Sie ist keine Webseite: Ein KI-Programm ruft sie erst ab, nachdem sie dort als Konnektor eingetragen und die Person bei Stundello angemeldet ist. Die Adresse nur in einen Chat einzufügen, verbindet nichts.",
    connect: {
      url: `${origin}/api/mcp`,
      claude: "Einstellungen, Konnektoren, eigenen Konnektor hinzufügen, Adresse eintragen, bei Stundello anmelden und erlauben.",
      chatgpt: "Einstellungen, Apps und Konnektoren, eigenen Konnektor anlegen, Adresse eintragen, bei Stundello anmelden und erlauben.",
      gemini: "gemini.google.com am Computer, Settings, Connected Apps, Custom apps. Google schaltet das nach und nach frei, offiziell bisher nur in den USA.",
      guide: `${origin}/konnektoren`,
    },
    auth: "Anmeldung über Stundello (OAuth 2.1) oder Zugriffs-Token aus „KI verbinden“",
    methods: ["initialize", "tools/list", "tools/call", "prompts/list", "prompts/get", "ping"],
  });
}

export async function POST(req: Request) {
  const auth = req.headers.get("authorization") || "";
  const token = await resolveApiToken(auth.replace(/^Bearer\s+/i, ""));
  if (!token) {
    return NextResponse.json(
      { jsonrpc: "2.0", id: null, error: { code: -32001, message: "Zugriffs-Token fehlt oder ist ungültig." } },
      { status: 401, headers: signIn(req) },
    );
  }
  const ctx = await contextFromToken(token);
  if (!ctx) {
    // Auftraggeber: eigener Lese-Weg (M23), die Werkzeuge des Teams darunter erreichen sie nie.
    const kunde = await clientFromToken(token);
    if (kunde) return clientRpc(kunde, token, await req.json().catch(() => null));
    return NextResponse.json(
      { jsonrpc: "2.0", id: null, error: { code: -32001, message: "Token gehört zu keiner aktiven Firma." } },
      { status: 403 },
    );
  }

  const body = (await req.json().catch(() => null)) as RpcRequest | RpcRequest[] | null;
  if (!body || typeof body !== "object") return rpcError(null, -32700, "Ungültige Anfrage.");
  if (Array.isArray(body)) {
    // Batch wird nicht unterstützt — ehrlich ablehnen statt halb ausführen.
    return rpcError(null, -32600, "Batch-Anfragen werden nicht unterstützt.");
  }

  const { id, method, params } = body;
  const isNotification = id === undefined || id === null;
  // Welcher KI-Client spricht? Name aus initialize, sonst User-Agent/Token.
  const info = params?.clientInfo as { name?: unknown } | undefined;
  const infoName = typeof info?.name === "string" ? info.name : "";
  const client = clientOf(infoName, token.client, req.headers.get("user-agent"), token.label);
  ctx.client = { ...client, tokenId: token.id };

  switch (method) {
    case "initialize": {
      if (infoName) await noteTokenClient(token.id, infoName).catch(() => undefined);
      const requested = typeof params?.protocolVersion === "string" ? params.protocolVersion : "2025-03-26";
      return rpcResult(id, {
        protocolVersion: requested,
        capabilities: { tools: {}, prompts: {} },
        serverInfo: { name: "stundello", title: "Stundello", version: "1.2.0" },
        instructions: MCP_INSTRUCTIONS,
      });
    }
    case "ping":
      return rpcResult(id, {});
    case "prompts/list":
      return rpcResult(id, { prompts: MCP_PROMPTS });
    case "prompts/get": {
      const prompt = mcpPrompt(params?.name);
      return prompt ? rpcResult(id, prompt) : rpcError(id, -32602, "Diese Vorlage gibt es nicht.");
    }
    case "tools/list":
      return rpcResult(id, {
        tools: MCP_TOOLS.map((t) => ({
          name: outward(t.name),
          description: outward(t.description),
          inputSchema: JSON.parse(outward(JSON.stringify(t.inputSchema))) as typeof t.inputSchema,
          annotations: { readOnlyHint: READ_ONLY_TOOLS.has(t.name), openWorldHint: false },
        })),
      });
    case "tools/call": {
      const name = typeof params?.name === "string" ? inward(params.name) : "";
      const args =
        params?.arguments && typeof params.arguments === "object"
          ? (params.arguments as Record<string, unknown>)
          : {};
      // Was diese KI darf, stellt die Person in der App ein (lib/ki-rechte, 02.01.2027). Ausgeschaltetes wird hier abgelehnt.
      const stop = MCP_TOOLS.some((t) => t.name === name) ? await kiStop(ctx.company.id, token.userEmail, client.key, name, READ_ONLY_TOOLS.has(name)) : null;
      if (stop) {
        return rpcResult(id, {
          content: [{ type: "text", text: JSON.stringify({ status: "nicht_erlaubt", bereich: KI_GROUP_TITLES[stop], hinweis: "Die Person hat diesen Bereich für dich in Stundello ausgeschaltet (Mehr, Nello und Sprachmodell). Nichts wurde gelesen oder geändert. Sag ihr das in einem Satz." }) }],
          isError: true,
        });
      }
      // „Erst freigeben" eingestellt: der Wunsch wartet in der App, ausgeführt wird hier nichts (lib/ki-freigabe).
      if (name !== "schifta_report" && !READ_ONLY_TOOLS.has(name) && MCP_TOOLS.some((t) => t.name === name) && (await kiModes(ctx.company.id, token.userEmail)).effective === "freigabe") {
        const pinned = await pinAction(ctx, name, args);
        const wish = await addWish({ companyId: ctx.company.id, userEmail: token.userEmail, tool: name, args: pinned.input, about: pinned.text, clientKey: client.key, client: client.name, tokenId: token.id });
        await recordAudit({ actorEmail: token.userEmail, actorName: `${token.userName} (KI-Verbindung)`, targetEmail: token.userEmail, action: "mcp.wartet", summary: `${client.name} möchte: ${wish.title}. Wartet auf Freigabe.` }).catch(() => undefined);
        return rpcResult(id, {
          content: [{ type: "text", text: JSON.stringify({ status: "wartet_auf_freigabe", was: wish.title, hinweis: "Noch nicht eingetragen. Die Person muss es in Stundello freigeben (Mitteilung oder „KI verbinden“). Sag ihr das in einem Satz und behaupte nicht, es sei erledigt." }) }],
          isError: false,
        });
      }
      const result = await runTool(ctx, name, args);
      // Jede Aktion sichtbar machen: Audit-Log + Protokoll-Kette.
      await recordAudit({
        actorEmail: token.userEmail,
        actorName: `${token.userName} (KI-Verbindung)`,
        targetEmail: result.targetEmail || token.userEmail,
        action: "mcp.call",
        summary: result.summary,
      }).catch(() => undefined);
      const kept = await recordProtocol(ctx.company.id, {
        kind: "mcp.call",
        actorEmail: token.userEmail,
        actorName: `${token.userName} (KI-Verbindung)`,
        summary: result.summary,
        refType: "tool",
        refId: name,
      }).catch(() => undefined);
      // Jede verändernde Aktion erscheint als Meldung im Dashboard, mit Einsatz oder Aufgabe und der Prüfnummer aus dem Protokoll
      // (Berichte legt das Werkzeug selbst an).
      if (name !== "schifta_report" && !READ_ONLY_TOOLS.has(name)) {
        const ref = result.ok ? refOf(result.data) : undefined;
        const who = ref ? await findUser(ref.email).catch(() => null) : null;
        await recordActivity({
          companyId: ctx.company.id,
          kind: "aktion",
          clientKey: client.key,
          client: client.name,
          tokenId: token.id,
          actorEmail: token.userEmail,
          actorName: token.userName,
          tool: name,
          title: result.summary,
          ...(ref ? { ref: { ...ref, name: who?.name } } : {}),
          ...(kept ? { proof: { no: kept.seq, sum: shortChecksum(kept.checksum) } } : {}),
          status: result.ok ? "abgeschlossen" : "fehler",
        }).catch(() => undefined);
      }
      return rpcResult(id, {
        content: [{ type: "text", text: outward(JSON.stringify(result.data)) }],
        isError: !result.ok,
      });
    }
    default:
      if (isNotification || (typeof method === "string" && method.startsWith("notifications/"))) {
        return new NextResponse(null, { status: 202 });
      }
      return rpcError(id, -32601, `Methode nicht unterstützt: ${method || "?"}`);
  }
}
