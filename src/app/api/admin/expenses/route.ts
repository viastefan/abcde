/**
 * Ausgaben (Bündel 13): Admin erfasst Firmen-Ausgaben manuell oder aus
 * einem Bon-Scan-Entwurf. Liste je Monat mit Kategorie-Summen; jede
 * Änderung steht im Audit-Log und in der Protokoll-Kette. Beleg-Fotos
 * kommen aus der Scan-Route (receiptUrl) und bleiben an der Ausgabe.
 */
import { randomUUID } from "crypto";
import { NextResponse } from "next/server";
import { recordAudit } from "@/lib/audit";
import { findUser } from "@/lib/auth";
import { companyOfUser } from "@/lib/company";
import {
  EXPENSE_CATEGORIES,
  expensePath,
  expenseTotals,
  listExpenses,
  type Expense,
  type ExpenseCategory,
} from "@/lib/expenses";
import { recordDigest, recordProtocol } from "@/lib/protocol";
import { currentUser } from "@/lib/session";
import { deleteJson, getJson, putJson } from "@/lib/store";
import { validMonth } from "@/lib/teamstats";

async function gate() {
  const session = await currentUser();
  if (!session) return { error: NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 }) };
  const me = await findUser(session.email);
  if (!me) return { error: NextResponse.json({ error: "Dein Konto wurde nicht gefunden. Bitte melde dich neu an." }, { status: 404 }) };
  if (me.role !== "lead") return { error: NextResponse.json({ error: "Das darf nur die Leitung." }, { status: 403 }) };
  const company = await companyOfUser(me);
  if (!company) return { error: NextResponse.json({ error: "Lege zuerst deine Firma an." }, { status: 400 }) };
  return { me, company };
}

function cleanText(value: unknown, max: number): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, max) : undefined;
}
function cleanAmount(value: unknown): number | null {
  const n = typeof value === "string" ? Number(value.replace(",", ".")) : value;
  if (typeof n !== "number" || !Number.isFinite(n) || n <= 0 || n > 1_000_000) return null;
  return Math.round(n * 100) / 100;
}
function cleanDate(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : undefined;
}
function cleanCategory(value: unknown): ExpenseCategory | null {
  return EXPENSE_CATEGORIES.some((c) => c.id === value) ? (value as ExpenseCategory) : null;
}

export async function GET(req: Request) {
  const ctx = await gate();
  if ("error" in ctx) return ctx.error;
  const month = validMonth(new URL(req.url).searchParams.get("month"));
  const expenses = await listExpenses(ctx.company.id, month || undefined);
  return NextResponse.json({ month: month || null, expenses, totals: expenseTotals(expenses) });
}

export async function POST(req: Request) {
  const ctx = await gate();
  if ("error" in ctx) return ctx.error;
  const { me, company } = ctx;
  const body = await req.json().catch(() => ({}));
  const amount = cleanAmount(body.amount);
  const category = cleanCategory(body.category);
  const date = cleanDate(body.date);
  if (amount === null || !category || !date) {
    return NextResponse.json(
      { error: "Betrag (größer 0), Kategorie und Datum werden gebraucht." },
      { status: 400 },
    );
  }
  const expense: Expense = {
    id: randomUUID(),
    companyId: company.id,
    amount,
    category,
    date,
    note: cleanText(body.note, 200),
    siteName: cleanText(body.siteName, 80),
    merchant: cleanText(body.merchant, 80),
    receiptUrl: typeof body.receiptUrl === "string" && body.receiptUrl ? body.receiptUrl.slice(0, 2000) : undefined,
    receiptName: cleanText(body.receiptName, 120),
    createdBy: me.email.toLowerCase(),
    createdByName: me.name,
    createdAt: new Date().toISOString(),
  };
  await putJson(expensePath(company.id, expense.id), expense);
  const summary = `Ausgabe erfasst: ${amount.toFixed(2).replace(".", ",")} € · ${category} · ${date}${expense.merchant ? ` · ${expense.merchant}` : ""}${expense.receiptUrl ? " · mit Beleg" : ""}`;
  await recordAudit({
    actorEmail: me.email,
    actorName: me.name,
    targetEmail: me.email,
    action: "expense.create",
    summary,
  }).catch(() => undefined);
  await recordProtocol(company.id, {
    kind: "expense.create",
    actorEmail: me.email,
    actorName: me.name,
    summary,
    refType: "expense",
    refId: expense.id,
    digest: recordDigest(expense),
  }).catch(() => undefined);
  return NextResponse.json({ expense }, { status: 201 });
}

export async function PATCH(req: Request) {
  const ctx = await gate();
  if ("error" in ctx) return ctx.error;
  const { me, company } = ctx;
  const body = await req.json().catch(() => ({}));
  const id = String(body.id || "");
  const existing = await getJson<Expense>(expensePath(company.id, id));
  if (!existing || existing.companyId !== company.id) {
    return NextResponse.json({ error: "Ausgabe nicht gefunden." }, { status: 404 });
  }
  if (String(body.action || "") === "delete") {
    await deleteJson(expensePath(company.id, id));
    const summary = `Ausgabe gelöscht: ${existing.amount.toFixed(2).replace(".", ",")} € · ${existing.category} · ${existing.date}`;
    await recordAudit({
      actorEmail: me.email,
      actorName: me.name,
      targetEmail: me.email,
      action: "expense.delete",
      summary,
    }).catch(() => undefined);
    await recordProtocol(company.id, {
      kind: "expense.delete",
      actorEmail: me.email,
      actorName: me.name,
      summary,
      refType: "expense",
      refId: id,
      digest: recordDigest(existing),
    }).catch(() => undefined);
    return NextResponse.json({ ok: true });
  }
  const amount = body.amount !== undefined ? cleanAmount(body.amount) : existing.amount;
  const category = body.category !== undefined ? cleanCategory(body.category) : existing.category;
  const date = body.date !== undefined ? cleanDate(body.date) : existing.date;
  if (amount === null || !category || !date) {
    return NextResponse.json({ error: "Betrag, Kategorie und Datum prüfen." }, { status: 400 });
  }
  const updated: Expense = {
    ...existing,
    amount,
    category,
    date,
    note: body.note !== undefined ? cleanText(body.note, 200) : existing.note,
    siteName: body.siteName !== undefined ? cleanText(body.siteName, 80) : existing.siteName,
    merchant: body.merchant !== undefined ? cleanText(body.merchant, 80) : existing.merchant,
    updatedAt: new Date().toISOString(),
  };
  await putJson(expensePath(company.id, updated.id), updated);
  const summary = `Ausgabe korrigiert: ${updated.amount.toFixed(2).replace(".", ",")} € · ${updated.category} · ${updated.date}`;
  await recordAudit({
    actorEmail: me.email,
    actorName: me.name,
    targetEmail: me.email,
    action: "expense.update",
    summary,
  }).catch(() => undefined);
  await recordProtocol(company.id, {
    kind: "expense.update",
    actorEmail: me.email,
    actorName: me.name,
    summary,
    refType: "expense",
    refId: updated.id,
    digest: recordDigest(updated),
  }).catch(() => undefined);
  return NextResponse.json({ expense: updated });
}
