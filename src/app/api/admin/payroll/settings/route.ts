import { logged } from "@/lib/logged";
import { NextResponse } from "next/server";
import { findUser, saveUser } from "@/lib/auth";
import { companyMembers, companyOfUser, saveCompanyPayroll } from "@/lib/company";
import { currentUser } from "@/lib/session";
import { companyPayroll, type PayrollSettings, type StoredUser } from "@/lib/types";

/**
 * Lohn-Einstellungen (Bündel 8): Zuschlags-Regeln der Firma lesen/setzen
 * + Lohn-Stammdaten und Qualifikationen je Mitarbeiter pflegen.
 * Alles reine Datenfelder — keine Steuer-/Rechtsaussage.
 */

async function adminContext() {
  const session = await currentUser();
  if (!session) return { error: NextResponse.json({ error: "Nicht eingeloggt." }, { status: 401 }) };
  const me = await findUser(session.email);
  if (!me) return { error: NextResponse.json({ error: "Nutzer nicht gefunden." }, { status: 404 }) };
  if (me.role !== "lead")
    return { error: NextResponse.json({ error: "Nur für Admins." }, { status: 403 }) };
  const company = await companyOfUser(me);
  if (!company)
    return { error: NextResponse.json({ error: "Lege zuerst deine Firma an." }, { status: 400 }) };
  return { me, company };
}

function profileOf(u: StoredUser) {
  return {
    email: u.email,
    name: u.name,
    payroll: u.payroll || {},
    qualifications: u.qualifications || [],
  };
}

export async function GET() {
  const ctx = await adminContext();
  if ("error" in ctx) return ctx.error;
  const members = await companyMembers(ctx.company.id);
  const people = [ctx.me, ...members.filter((m) => m.email.toLowerCase() !== ctx.me.email.toLowerCase())];
  return NextResponse.json({
    settings: companyPayroll(ctx.company),
    profiles: people.filter((p) => (p.memberRole || "worker") !== "client").map(profileOf),
  });
}

function cleanPct(v: unknown): number | null {
  const n = typeof v === "number" ? v : Number(v);
  if (!Number.isFinite(n) || n < 0 || n > 1000) return null;
  return Math.round(n * 100) / 100;
}
function cleanTime(v: unknown): string | null {
  return typeof v === "string" && /^\d{2}:\d{2}$/.test(v) ? v : null;
}

async function runPut(req: Request) {
  const ctx = await adminContext();
  if ("error" in ctx) return ctx.error;
  const body = await req.json().catch(() => ({}));

  if (body.settings && typeof body.settings === "object") {
    const cur = companyPayroll(ctx.company);
    const s = body.settings as Partial<PayrollSettings>;
    const next: PayrollSettings = {
      nightPct: s.nightPct === undefined ? cur.nightPct : (cleanPct(s.nightPct) ?? NaN),
      sundayPct: s.sundayPct === undefined ? cur.sundayPct : (cleanPct(s.sundayPct) ?? NaN),
      holidayPct: s.holidayPct === undefined ? cur.holidayPct : (cleanPct(s.holidayPct) ?? NaN),
      nightFrom: s.nightFrom === undefined ? cur.nightFrom : (cleanTime(s.nightFrom) ?? ""),
      nightTo: s.nightTo === undefined ? cur.nightTo : (cleanTime(s.nightTo) ?? ""),
    };
    if (
      !Number.isFinite(next.nightPct) ||
      !Number.isFinite(next.sundayPct) ||
      !Number.isFinite(next.holidayPct) ||
      !next.nightFrom ||
      !next.nightTo
    ) {
      return NextResponse.json(
        { error: "Zuschläge als Prozent (0–1000) und Nacht-Fenster als HH:MM angeben." },
        { status: 400 },
      );
    }
    await saveCompanyPayroll(ctx.company, next);
  }

  if (Array.isArray(body.profiles)) {
    const members = await companyMembers(ctx.company.id);
    const people = new Map(
      [ctx.me, ...members].map((p) => [p.email.toLowerCase(), p] as const),
    );
    for (const raw of body.profiles.slice(0, 200)) {
      const email = String(raw?.email || "").trim().toLowerCase();
      const person = people.get(email);
      if (!person) continue;
      const updated: StoredUser = { ...person };
      if (raw.payroll && typeof raw.payroll === "object") {
        const p = raw.payroll as { hourlyRate?: unknown; employmentKind?: unknown; note?: unknown };
        const rate =
          p.hourlyRate === null || p.hourlyRate === "" || p.hourlyRate === undefined
            ? undefined
            : Number(p.hourlyRate);
        if (rate !== undefined && (!Number.isFinite(rate) || rate < 0 || rate > 10000)) {
          return NextResponse.json({ error: "Stundenlohn ungültig." }, { status: 400 });
        }
        updated.payroll = {
          hourlyRate: rate,
          employmentKind:
            typeof p.employmentKind === "string" ? p.employmentKind.trim().slice(0, 60) || undefined : undefined,
          note: typeof p.note === "string" ? p.note.trim().slice(0, 200) || undefined : undefined,
        };
      }
      if (Array.isArray(raw.qualifications)) {
        updated.qualifications = raw.qualifications
          .filter((q: unknown) => typeof q === "string")
          .map((q: string) => q.trim().slice(0, 40))
          .filter(Boolean)
          .slice(0, 12);
      }
      await saveUser(updated);
    }
  }

  return GET();
}

export const PUT = logged("lohn", runPut, () => "Lohn-Einstellungen geändert");
