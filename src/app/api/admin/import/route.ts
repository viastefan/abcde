/**
 * Daten-Übernahme (13.12.2026) — nur für Admins, nur in der eigenen Firma.
 *
 * GET                       → Chargen, Quellen, Presets, Felder
 * GET ?template=<art>&format=csv|xlsx → leere Vorlage mit Beispielzeile
 * GET ?log=<chargenId>      → Fehlerprotokoll als CSV
 * POST {action:"analyze", fileName, data(base64) | icsUrl}
 *        → Kopfzeile, Zeilen, erkannte Art + Quelle, Zuordnung
 * POST {action:"read", images:[{mediaType,data}] | text, source?}
 *        → Screenshots, Fotos, PDF oder Text als Tabellen (schreibt nichts)
 * POST {action:"check", kind, mapping, rows, offset}
 *        → zeilengenaue Fehler, Hinweise, Duplikate
 * POST {action:"run", kind, mapping, rows, offset, batchId?, fileName,
 *        source, decisions, defaultDecision, rowsTotal, final}
 *        → Abschnitt ausführen (Chargen von höchstens 250 Zeilen)
 * POST {action:"undo", batchId} → Charge rückgängig machen
 *
 * Der Server prüft JEDEN Abschnitt selbst neu (checkRows) — der Client
 * liefert nur Rohzeilen und Entscheidungen.
 */
import { readSpoken } from "@/lib/import/spoken";
import { randomUUID } from "crypto";
import { lookup } from "dns/promises";
import { isIP } from "net";
import { NextResponse } from "next/server";
import { recordAudit } from "@/lib/audit";
import { findUser } from "@/lib/auth";
import { adminCompanyOf, companyMembers } from "@/lib/company";
import { buildXlsx, decodeText, parseIcs, readTable } from "@/lib/import/files";
import {
  batchPath,
  CHUNK,
  checkRows,
  getBatch,
  listBatches,
  loadCtx,
  MAX_ROWS,
  runChunk,
  undoBatch,
  type Decision,
  type ImportBatch,
} from "@/lib/import/engine";
import {
  autoMap,
  detectKind,
  detectPreset,
  FIELDS,
  KIND_LABEL,
  KIND_ORDER,
  missingRequired,
  PRESETS,
  templateRows,
  type ImportKind,
  type Mapping,
} from "@/lib/import/schema";
import { IMPORT_SOURCES } from "@/lib/import/sources";
import { rateLimitOk } from "@/lib/ratelimit";
import { currentUser } from "@/lib/session";
import { putJson } from "@/lib/store";
import { aiPlanOf } from "@/lib/ai/plan";
import { takeAiCall, usedToday } from "@/lib/ai/usage";
import { noAiText, resolveAiKey } from "@/lib/connectors";
import { cleanParts, MAX_TEXT, readTables } from "@/lib/import/vision";

/** Ein volles Foto zu lesen dauert länger als eine normale Anfrage. */
export const maxDuration = 120;

const MAX_BYTES = 10 * 1024 * 1024;

async function gate() {
  const session = await currentUser();
  if (!session) return { error: NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 }) };
  if (session.role !== "lead") return { error: NextResponse.json({ error: "Das darf nur die Leitung." }, { status: 403 }) };
  const me = await findUser(session.email);
  const company = me ? await adminCompanyOf(me) : null;
  if (!me || !company) return { error: NextResponse.json({ error: "Lege zuerst deine Firma an." }, { status: 400 }) };
  return { session, me, company };
}

const isKind = (v: unknown): v is ImportKind => typeof v === "string" && (KIND_ORDER as string[]).includes(v);

function cleanMapping(kind: ImportKind, raw: unknown, width: number): Mapping {
  const out: Mapping = {};
  const src = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  for (const f of FIELDS[kind]) {
    const v = src[f.key];
    out[f.key] = typeof v === "number" && Number.isInteger(v) && v >= 0 && v < width ? v : null;
  }
  return out;
}

function cleanRows(raw: unknown): string[][] | null {
  if (!Array.isArray(raw) || raw.length > MAX_ROWS) return null;
  const rows: string[][] = [];
  for (const r of raw) {
    if (!Array.isArray(r) || r.length > 200) return null;
    rows.push(r.map((c) => String(c ?? "").slice(0, 2000)));
  }
  return rows;
}

const csvCell = (value: string) => {
  const safe = /^[=+\-@\t\r]/.test(value) && !/^-?\d/.test(value) ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
};

/** Öffentliche https-Adresse? (Schutz gegen Abrufe ins interne Netz) */
async function publicHttpsUrl(raw: string): Promise<URL | null> {
  let url: URL;
  try {
    url = new URL(raw.trim().replace(/^webcal:\/\//i, "https://"));
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || url.username || url.password) return null;
  const host = url.hostname;
  if (host === "localhost" || host.endsWith(".local") || host.endsWith(".internal")) return null;
  const addrs = isIP(host) ? [{ address: host }] : await lookup(host, { all: true }).catch(() => []);
  if (!addrs.length) return null;
  for (const { address } of addrs) {
    if (
      /^(10\.|127\.|0\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.)/.test(address) ||
      /^(::1|fc|fd|fe80|::ffff:(10|127|192\.168|169\.254)\.)/i.test(address)
    ) {
      return null;
    }
  }
  return url;
}

export async function GET(req: Request) {
  const g = await gate();
  if ("error" in g) return g.error;
  const params = new URL(req.url).searchParams;
  const template = params.get("template");
  if (template) {
    if (!isKind(template)) return NextResponse.json({ error: "Unbekannte Art." }, { status: 400 });
    const rows = templateRows(template);
    const name = `stundello-vorlage-${KIND_LABEL[template].toLowerCase().replace(/[^a-z]+/g, "-")}`;
    if (params.get("format") === "xlsx") {
      return new NextResponse(new Uint8Array(buildXlsx(rows, KIND_LABEL[template])), {
        headers: {
          "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          "Content-Disposition": `attachment; filename="${name}.xlsx"`,
        },
      });
    }
    const csv = "﻿" + rows.map((r) => r.map(csvCell).join(";")).join("\r\n");
    return new NextResponse(csv, {
      headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${name}.csv"` },
    });
  }
  const logId = params.get("log");
  if (logId) {
    const batch = await getBatch(g.company.id, logId);
    if (!batch) return NextResponse.json({ error: "Charge nicht gefunden." }, { status: 404 });
    const lines = [["Zeile", "Ergebnis", "Hinweis"].map(csvCell).join(";")];
    for (const e of batch.errors) lines.push([String(e.row), "nicht übernommen", e.message].map(csvCell).join(";"));
    for (const e of batch.skippedRows) lines.push([String(e.row), "übersprungen", e.message].map(csvCell).join(";"));
    return new NextResponse("﻿" + lines.join("\r\n"), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="uebernahme-protokoll-${batch.createdAt.slice(0, 10)}.csv"`,
      },
    });
  }
  const batches = (await listBatches(g.company.id)).slice(0, 30);
  // „Importiert, noch nicht eingeladen": Personen aus noch gültigen Chargen,
  // die weder eingeladen wurden noch sich angemeldet haben.
  const pending: { email: string; name: string; batchId: string }[] = [];
  for (const b of batches) {
    if (b.undoneAt || b.kind !== "employees") continue;
    for (const r of b.created) {
      if (r.t !== "user" || pending.length >= 500) continue;
      const u = await findUser(r.email);
      if (u && u.companyId === g.company.id && !u.invitedAt && !u.lastLoginAt) {
        pending.push({ email: u.email.toLowerCase(), name: u.name, batchId: b.id });
      }
    }
  }
  const members = await companyMembers(g.company.id);
  const team = [
    { email: g.me.email.toLowerCase(), name: g.me.name },
    ...members
      .filter((m) => (m.memberRole || "worker") !== "client" && m.email.toLowerCase() !== g.me.email.toLowerCase())
      .map((m) => ({ email: m.email.toLowerCase(), name: m.name })),
  ].slice(0, 2000);
  const plan = aiPlanOf(g.company);
  return NextResponse.json({
    /** Bilder, PDF und Text lesen: geht nur mit Schlüssel und im Tageskontingent. */
    read: { available: Boolean(await resolveAiKey(g.me.email)), left: Math.max(0, plan.dailyLimit - (await usedToday(g.company.id))) },
    team,
    pendingInvites: pending,
    batches: batches.map((b) => ({
      id: b.id,
      kind: b.kind,
      source: b.source,
      fileName: b.fileName,
      createdAt: b.createdAt,
      createdByName: b.createdByName,
      finishedAt: b.finishedAt,
      rowsTotal: b.rowsTotal,
      counts: b.counts,
      undoneAt: b.undoneAt,
      undoNote: b.undoNote,
      importedUsers: b.created.filter((r) => r.t === "user").map((r) => (r as { email: string }).email),
    })),
    sources: IMPORT_SOURCES,
    presets: PRESETS.map((p) => ({ id: p.id, label: p.label, note: p.note })),
    kinds: KIND_ORDER.map((k) => ({ kind: k, label: KIND_LABEL[k], fields: FIELDS[k].map((f) => ({ key: f.key, label: f.label, required: Boolean(f.required) })) })),
  });
}

export async function POST(req: Request) {
  const g = await gate();
  if ("error" in g) return g.error;
  const { me, company } = g;
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const action = String(body.action || "");

  if (action === "analyze") {
    if (!(await rateLimitOk(`import:${company.id}`, 60, 60_000))) {
      return NextResponse.json({ error: "Kurz durchatmen — bitte gleich noch einmal." }, { status: 429 });
    }
    const fileName = String(body.fileName || "datei").slice(0, 160);
    let table;
    try {
      if (typeof body.icsUrl === "string" && body.icsUrl.trim()) {
        const url = await publicHttpsUrl(body.icsUrl);
        if (!url) return NextResponse.json({ error: "Bitte eine öffentliche https- oder webcal-Adresse angeben." }, { status: 400 });
        const res = await fetch(url, { redirect: "error", signal: AbortSignal.timeout(10_000) }).catch(() => null);
        if (!res || !res.ok) return NextResponse.json({ error: "Der Kalender war nicht erreichbar." }, { status: 400 });
        const buf = Buffer.from(await res.arrayBuffer());
        if (buf.length > MAX_BYTES) return NextResponse.json({ error: "Der Kalender ist zu groß." }, { status: 400 });
        const text = decodeText(buf);
        if (!text.includes("BEGIN:VCALENDAR")) return NextResponse.json({ error: "Unter der Adresse liegt kein Kalender." }, { status: 400 });
        table = parseIcs(text);
      } else {
        const data = typeof body.data === "string" ? body.data.replace(/^data:[^,]*,/, "") : "";
        const buf = Buffer.from(data, "base64");
        if (!buf.length) return NextResponse.json({ error: "Die Datei ist leer." }, { status: 400 });
        if (buf.length > MAX_BYTES) return NextResponse.json({ error: "Die Datei ist größer als 10 MB." }, { status: 400 });
        table = readTable(fileName, buf);
      }
    } catch (e) {
      return NextResponse.json({ error: e instanceof Error ? e.message : "Die Datei ließ sich nicht lesen." }, { status: 400 });
    }
    if (!table.rows.length) return NextResponse.json({ error: "In der Datei stehen keine Datenzeilen." }, { status: 400 });
    if (table.rows.length > MAX_ROWS) {
      return NextResponse.json({ error: `Höchstens ${MAX_ROWS} Zeilen je Datei — bitte aufteilen.` }, { status: 400 });
    }
    const wanted = isKind(body.kind) ? body.kind : null;
    const kind = wanted || detectKind(table.headers);
    const preset = typeof body.preset === "string" && PRESETS.some((p) => p.id === body.preset) ? body.preset : detectPreset(table.headers);
    const mapping = autoMap(kind, table.headers, preset);
    return NextResponse.json({
      fileName,
      headers: table.headers,
      rows: table.rows,
      kind,
      preset,
      mapping,
      missing: missingRequired(kind, mapping),
    });
  }

  if (action === "read") {
    if (!(await rateLimitOk(`import-read:${company.id}`, 30, 60_000))) {
      return NextResponse.json({ error: "Kurz durchatmen — bitte gleich noch einmal." }, { status: 429 });
    }
    const parts = cleanParts(body.images);
    if (typeof parts === "string") return NextResponse.json({ error: parts }, { status: 400 });
    const text = typeof body.text === "string" ? body.text.trim() : "";
    if (!parts.length && !text) return NextResponse.json({ error: "Schick mir ein Bild, ein PDF oder Text." }, { status: 400 });
    if (text.length > MAX_TEXT) return NextResponse.json({ error: "Der Text ist sehr lang — bitte in zwei Teilen einfügen." }, { status: 400 });
    const resolved = await resolveAiKey(me.email);
    // Erzähltes lesen für Team und Objekte auch feste Regeln, wenn es kein Sprachmodell gibt.
    const spoken = text && !parts.length ? readSpoken(text) : [];
    if (!resolved) {
      if (spoken.length) return NextResponse.json({ tables: spoken, complete: true });
      if (text && !parts.length) return NextResponse.json({ error: await noAiText(me.email, "Daraus werde ich noch nicht schlau. Sag zum Beispiel: Im Team sind Anna und Ben. Wir putzen die Praxis Sommer in der Hauptstraße 5 in Landshut."), reason: "no-key" }, { status: 409 });
      return NextResponse.json(
        { error: await noAiText(me.email, "Bilder lesen geht erst mit einem KI-Schlüssel. Excel, CSV und Kalender gehen sofort."), reason: "no-key" },
        { status: 409 },
      );
    }
    const plan = aiPlanOf(company);
    if (!(await takeAiCall(company.id, plan.dailyLimit))) {
      return NextResponse.json({ error: `Das Tageskontingent der KI (${plan.dailyLimit}) ist aufgebraucht. Eine Datei geht trotzdem.`, reason: "limit" }, { status: 429 });
    }
    const today = new Intl.DateTimeFormat("de-DE", { timeZone: "Europe/Berlin", weekday: "long", day: "2-digit", month: "2-digit", year: "numeric" }).format(new Date());
    const read = await readTables({
      key: resolved.key,
      companyId: company.id,
      parts,
      text,
      source: typeof body.source === "string" ? body.source.slice(0, 40) : undefined,
      today,
    });
    if (!read.ok && spoken.length) return NextResponse.json({ tables: spoken, complete: true });
    if (!read.ok) return NextResponse.json({ error: read.error }, { status: read.status });
    return NextResponse.json({ tables: read.tables, complete: read.complete });
  }

  if (action === "check" || action === "run") {
    if (!isKind(body.kind)) return NextResponse.json({ error: "Bitte wähle, was übernommen wird." }, { status: 400 });
    const kind = body.kind;
    const rows = cleanRows(body.rows);
    if (!rows) return NextResponse.json({ error: "Zeilen fehlen oder sind zu viele." }, { status: 400 });
    if (action === "run" && rows.length > CHUNK) {
      return NextResponse.json({ error: `Höchstens ${CHUNK} Zeilen je Abschnitt.` }, { status: 400 });
    }
    const width = Math.max(0, ...rows.map((r) => r.length));
    const mapping = cleanMapping(kind, body.mapping, Math.max(width, 200));
    const missing = missingRequired(kind, mapping);
    if (missing.length) {
      return NextResponse.json({ error: `Bitte zuordnen: ${missing.join(", ")}.`, missing }, { status: 400 });
    }
    const offset = typeof body.offset === "number" && body.offset >= 0 ? Math.floor(body.offset) : 0;
    const ctx = await loadCtx(company.id, kind);
    const checks = checkRows(kind, mapping, rows, ctx, { offset });
    if (action === "check") {
      return NextResponse.json({
        checks: checks.map((c) => ({ row: c.row, values: c.values, errors: c.errors, warnings: c.warnings, duplicate: c.duplicate })),
        summary: {
          ok: checks.filter((c) => !c.errors.length && !c.duplicate).length,
          errors: checks.filter((c) => c.errors.length).length,
          duplicates: checks.filter((c) => !c.errors.length && c.duplicate).length,
        },
      });
    }
    // run
    if (body.consent !== true) {
      return NextResponse.json({ error: "Bitte bestätige, dass du diese Daten übertragen darfst." }, { status: 400 });
    }
    const decisions: Record<number, Decision> = {};
    if (body.decisions && typeof body.decisions === "object") {
      for (const [k, v] of Object.entries(body.decisions as Record<string, unknown>)) {
        if (v === "skip" || v === "update" || v === "new") decisions[Number(k)] = v;
      }
    }
    const defaultDecision: Decision =
      body.defaultDecision === "update" || body.defaultDecision === "new" ? body.defaultDecision : "skip";
    let batch: ImportBatch | null = typeof body.batchId === "string" ? await getBatch(company.id, body.batchId) : null;
    if (typeof body.batchId === "string" && !batch) {
      return NextResponse.json({ error: "Charge nicht gefunden." }, { status: 404 });
    }
    if (batch && (batch.finishedAt || batch.undoneAt)) {
      return NextResponse.json({ error: "Diese Charge ist schon abgeschlossen." }, { status: 409 });
    }
    if (!batch) {
      batch = {
        id: randomUUID(),
        companyId: company.id,
        kind,
        source: typeof body.source === "string" ? body.source.slice(0, 40) : "excel",
        fileName: String(body.fileName || "datei").slice(0, 160),
        createdBy: me.email.toLowerCase(),
        createdByName: me.name,
        createdAt: new Date().toISOString(),
        rowsTotal: typeof body.rowsTotal === "number" ? Math.min(MAX_ROWS, Math.max(0, Math.floor(body.rowsTotal))) : rows.length,
        counts: { created: 0, updated: 0, skipped: 0, failed: 0 },
        created: [],
        updatedLabels: [],
        errors: [],
        skippedRows: [],
      };
      await putJson(batchPath(company.id, batch.id), batch);
    }
    const result = await runChunk({ kind, checks, decisions, defaultDecision, ctx, batch, admin: { email: me.email, name: me.name } });
    let finished: ImportBatch | null = null;
    if (body.final === true) {
      const { updateJson } = await import("@/lib/store");
      finished = await updateJson<ImportBatch>(batchPath(company.id, batch.id), (cur) => ({
        ...(cur || batch!),
        finishedAt: new Date().toISOString(),
      }));
      const c = finished?.counts || result;
      await recordAudit({
        actorEmail: me.email,
        actorName: me.name,
        targetEmail: me.email,
        companyId: company.id,
        action: "import.run",
        summary: `Daten übernommen (${KIND_LABEL[kind]}, „${batch.fileName}"): ${c.created} neu, ${c.updated} aktualisiert, ${c.skipped} übersprungen, ${c.failed} nicht übernommen.`,
      });
    }
    return NextResponse.json({ batchId: batch.id, result, batch: finished ? { counts: finished.counts } : undefined });
  }

  if (action === "undo") {
    const batch = typeof body.batchId === "string" ? await getBatch(company.id, body.batchId) : null;
    if (!batch) return NextResponse.json({ error: "Charge nicht gefunden." }, { status: 404 });
    if (batch.undoneAt) return NextResponse.json({ error: "Diese Charge ist schon rückgängig gemacht." }, { status: 409 });
    const { removed, kept } = await undoBatch(batch);
    await recordAudit({
      actorEmail: me.email,
      actorName: me.name,
      targetEmail: me.email,
      companyId: company.id,
      action: "import.undo",
      summary: `Übernahme rückgängig („${batch.fileName}"): ${removed} Datensätze entfernt${kept.length ? `, ${kept.length} geblieben` : ""}.`,
    });
    return NextResponse.json({ ok: true, removed, kept });
  }

  return NextResponse.json({ error: "Das hat nicht geklappt. Bitte aktualisiere die App und versuche es noch einmal." }, { status: 400 });
}
