/**
 * MCP-Werkzeug „schifta_import" (Daten-Übernahme, 13.12.2026).
 * Eine verbundene KI spielt eine Liste ein — mit DERSELBEN Prüfung wie
 * der Assistent in der App (checkRows → runChunk), nur für Admins,
 * nur in die eigene Firma. Standard ist „pruefen": nichts wird
 * geschrieben, die KI bekommt Fehler und Duplikate zurück. Erst
 * mode „uebernehmen" mit consent:true schreibt — als Charge, die sich
 * in Einstellungen → Daten übernehmen rückgängig machen lässt.
 * Importierte Mitarbeiter werden NICHT eingeladen.
 */
import { randomUUID } from "crypto";
import { recordAudit } from "../audit";
import { putJson, updateJson } from "../store";
import type { McpContext, ToolDef, ToolResult } from "../mcp/tools";
import { batchPath, CHUNK, checkRows, loadCtx, runChunk, type Decision, type ImportBatch } from "./engine";
import { autoMap, detectPreset, KIND_LABEL, KIND_ORDER, missingRequired, type ImportKind } from "./schema";

const MCP_MAX_ROWS = 1000;

const fail = (error: string): ToolResult => ({ ok: false, data: { error }, summary: error });

export const IMPORT_TOOL: ToolDef = {
  name: "schifta_import",
  description:
    "Liste in Stundello übernehmen (nur Admin): Mitarbeiter, Kunden, Objekte, Einsätze, Aufgaben oder frühere Zeiten. " +
    "Zeilen als Objekte mit Spaltennamen wie in einer Tabelle (z. B. {\"Vorname\":\"Anna\",\"E-Mail\":\"…\"}). " +
    "Standard mode=pruefen schreibt nichts und meldet Fehler und Duplikate. mode=uebernehmen braucht consent=true " +
    "(der Nutzer bestätigt, dass er die Daten übertragen darf). Mitarbeiter werden nicht eingeladen.",
  inputSchema: {
    type: "object",
    required: ["kind", "rows"],
    properties: {
      kind: { type: "string", enum: KIND_ORDER, description: "Was übernommen wird." },
      rows: { type: "array", items: { type: "object" }, description: `Höchstens ${MCP_MAX_ROWS} Zeilen.` },
      mode: { type: "string", enum: ["pruefen", "uebernehmen"], description: "Standard: pruefen." },
      duplicates: { type: "string", enum: ["skip", "update"], description: "Was mit Duplikaten passiert (Standard skip)." },
      consent: { type: "boolean", description: "Pflicht für uebernehmen: Nutzer darf diese Daten übertragen." },
    },
  },
  async run(ctx: McpContext, args) {
    if (!ctx.isAdmin) return fail("Daten übernehmen darf nur ein Admin.");
    const kind = args.kind as ImportKind;
    if (!KIND_ORDER.includes(kind)) return fail("Bitte angeben, was übernommen wird (kind).");
    if (!Array.isArray(args.rows) || !args.rows.length) return fail("Keine Zeilen übergeben.");
    if (args.rows.length > MCP_MAX_ROWS) return fail(`Höchstens ${MCP_MAX_ROWS} Zeilen je Aufruf.`);
    const objects = args.rows.filter((r): r is Record<string, unknown> => Boolean(r) && typeof r === "object" && !Array.isArray(r));
    const headers: string[] = [];
    for (const o of objects) for (const k of Object.keys(o)) if (!headers.includes(k) && headers.length < 200) headers.push(k);
    const rows = objects.map((o) => headers.map((h) => String(o[h] ?? "").slice(0, 2000)));
    const preset = detectPreset(headers);
    const mapping = autoMap(kind, headers, preset);
    const missing = missingRequired(kind, mapping);
    if (missing.length) return fail(`Diese Spalten fehlen: ${missing.join(", ")}.`);

    const company = ctx.company;
    if ((args.mode || "pruefen") !== "uebernehmen") {
      const checks = checkRows(kind, mapping, rows, await loadCtx(company.id, kind), { offset: 0 });
      const data = {
        mode: "pruefen",
        ok: checks.filter((c) => !c.errors.length && !c.duplicate).length,
        errors: checks.filter((c) => c.errors.length).slice(0, 50).map((c) => ({ row: c.row, errors: c.errors })),
        duplicates: checks.filter((c) => !c.errors.length && c.duplicate).slice(0, 50).map((c) => ({ row: c.row, label: c.duplicate!.label })),
      };
      return { ok: true, data, summary: `Übernahme geprüft (${KIND_LABEL[kind]}, ${rows.length} Zeilen) — nichts geschrieben.` };
    }
    if (args.consent !== true) return fail("Bitte zuerst bestätigen lassen, dass diese Daten übertragen werden dürfen (consent).");
    const defaultDecision: Decision = args.duplicates === "update" ? "update" : "skip";
    const batch: ImportBatch = {
      id: randomUUID(),
      companyId: company.id,
      kind,
      source: "mcp",
      fileName: "KI-Verbindung",
      createdBy: ctx.user.email.toLowerCase(),
      createdByName: ctx.user.name,
      createdAt: new Date().toISOString(),
      rowsTotal: rows.length,
      counts: { created: 0, updated: 0, skipped: 0, failed: 0 },
      created: [],
      updatedLabels: [],
      errors: [],
      skippedRows: [],
    };
    await putJson(batchPath(company.id, batch.id), batch);
    const seen = new Set<string>();
    for (let i = 0; i < rows.length; i += CHUNK) {
      const ictx = await loadCtx(company.id, kind);
      const checks = checkRows(kind, mapping, rows.slice(i, i + CHUNK), ictx, { offset: i, seen });
      await runChunk({ kind, checks, decisions: {}, defaultDecision, ctx: ictx, batch, admin: { email: ctx.user.email, name: ctx.user.name } });
    }
    const done = await updateJson<ImportBatch>(batchPath(company.id, batch.id), (cur) => ({ ...(cur || batch), finishedAt: new Date().toISOString() }));
    const c = done?.counts || batch.counts;
    const summary = `Daten übernommen per KI (${KIND_LABEL[kind]}): ${c.created} neu, ${c.updated} aktualisiert, ${c.skipped} übersprungen, ${c.failed} nicht übernommen.`;
    await recordAudit({
      actorEmail: ctx.user.email,
      actorName: `${ctx.user.name}${ctx.viaLabel}`,
      targetEmail: ctx.user.email,
      companyId: company.id,
      action: "import.run",
      summary,
    }).catch(() => undefined);
    return { ok: true, data: { mode: "uebernehmen", batchId: batch.id, counts: c, errors: (done?.errors || []).slice(0, 50) }, summary };
  },
};
