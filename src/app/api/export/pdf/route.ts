/**
 * Downloads im Konto (Stefan, 13.12.2026: „Stundenzettel, Historie,
 * Protokolle, Sicherheit — alles als PDF oder teilbar, im jeweiligen
 * Account"). Jede Art ist strikt auf das eigene Konto begrenzt; nur das
 * Firmen-Protokoll sieht ein Admin vollständig.
 *
 *   ?kind=times&from=YYYY-MM-DD&to=YYYY-MM-DD  Stundenzettel (Zeitraum)
 *   ?kind=history                              alle eigenen Schichten, je Monat
 *   ?kind=protocol                             Prüfsummen-Protokoll
 *   ?kind=security                             Konto, Geräte, Sicherheits-Vorgänge
 */
import { shiftsAt } from "@/lib/workdata";
import { NextResponse } from "next/server";
import { listAudit } from "@/lib/audit";
import { findUser } from "@/lib/auth";
import { companyMembers, companyOfUser } from "@/lib/company";
import { listPdf, shiftsPdf, type ListPdfGroup } from "@/lib/pdf";
import { GARANTIE_LINE, PRUEF_NOTICE, listProtocol, protocolScopeForUser, shortChecksum, verifyProtocol } from "@/lib/protocol";
import { currentUser } from "@/lib/session";
import { listDeviceSessions } from "@/lib/sessions";
import { listJson } from "@/lib/store";
import { formatDuration, netMs, type Shift } from "@/lib/types";

const shiftPrefix = (email: string) => `tmax/shifts/${encodeURIComponent(email.toLowerCase())}/`;
const cleanDate = (v: string | null) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : undefined);
const de = (iso: string, opts: Intl.DateTimeFormatOptions) => new Date(iso).toLocaleString("de-DE", { timeZone: "Europe/Berlin", ...opts });
const dateDe = (iso: string) => de(iso, { day: "2-digit", month: "2-digit", year: "numeric" });
const timeDe = (iso: string) => de(iso, { hour: "2-digit", minute: "2-digit" });
const stamp = (iso: string) => `${dateDe(iso)}, ${timeDe(iso)} Uhr`;

function pdfResponse(bytes: Buffer, name: string) {
  return new NextResponse(new Uint8Array(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${name}"`,
      "Cache-Control": "no-store",
    },
  });
}

export async function GET(req: Request) {
  const session = await currentUser();
  if (!session) return NextResponse.json({ error: "Nicht eingeloggt." }, { status: 401 });
  const me = await findUser(session.email);
  if (!me) return NextResponse.json({ error: "Nutzer nicht gefunden." }, { status: 404 });
  const params = new URL(req.url).searchParams;
  const kind = params.get("kind") || "times";
  const email = me.email.toLowerCase();
  const company = await companyOfUser(me);
  const account = `${me.name || email}${company ? `, ${company.name}` : ""}`;
  const today = new Date().toISOString().slice(0, 10);

  if (kind === "times" || kind === "history") {
    const done = (company ? await shiftsAt(company.id, email) : await listJson<Shift>(shiftPrefix(email)))
      .filter((s) => s.status === "done")
      .sort((a, b) => a.startAt.localeCompare(b.startAt));
    if (kind === "times") {
      const now = new Date();
      const from = cleanDate(params.get("from")) || `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-01`;
      const to = cleanDate(params.get("to")) || today;
      const fromMs = new Date(`${from}T00:00:00`).getTime();
      const toMs = new Date(`${to}T23:59:59`).getTime();
      const inRange = done.filter((s) => {
        const t = new Date(s.startAt).getTime();
        return t >= fromMs && t <= toMs;
      });
      return pdfResponse(await shiftsPdf(inRange, from, to, { title: "Stundenzettel", account }), `stundenzettel-${from}-bis-${to}.pdf`);
    }
    const months = new Map<string, Shift[]>();
    for (const s of done) {
      const key = de(s.startAt, { year: "numeric", month: "long" });
      months.set(key, [...(months.get(key) || []), s]);
    }
    const groups: ListPdfGroup[] = [...months.entries()].reverse().map(([month, list]) => ({
      heading: `${month}: ${formatDuration(list.reduce((a, s) => a + netMs(s), 0))} in ${list.length} ${list.length === 1 ? "Schicht" : "Schichten"}`,
      rows: [...list].reverse().map((s) => ({
        left: `${dateDe(s.startAt)}  ${timeDe(s.startAt)} bis ${s.endAt ? timeDe(s.endAt) : "offen"}`,
        right: formatDuration(netMs(s)),
        sub: [s.label, s.lateEntry ? "Nachtrag" : "", s.note].filter(Boolean).join(", ") || undefined,
      })),
    }));
    const total = done.reduce((a, s) => a + netMs(s), 0);
    return pdfResponse(
      await listPdf({
        title: "Verlauf aller Schichten",
        account,
        period: done.length ? `${dateDe(done[0].startAt)} bis ${dateDe(done[done.length - 1].startAt)}, gesamt ${formatDuration(total)}` : undefined,
        groups: groups.length ? groups : [{ rows: [] }],
        notice: PRUEF_NOTICE,
      }),
      `verlauf-${today}.pdf`,
    );
  }

  if (kind === "protocol") {
    const scope = await protocolScopeForUser(me);
    const isLead = me.role === "lead";
    const [entries, chain] = await Promise.all([listProtocol(scope, 2000), verifyProtocol(scope)]);
    const mine = isLead ? entries : entries.filter((e) => e.actorEmail.toLowerCase() === email);
    return pdfResponse(
      await listPdf({
        title: isLead ? "Protokoll der Firma" : "Mein Protokoll",
        account,
        period: chain.since ? `Lückenlos seit ${dateDe(chain.since)}, ${chain.count} Einträge in der Kette` : undefined,
        intro: chain.valid
          ? "Prüfung bestanden: Die Prüfsummen-Kette wurde beim Erstellen dieses Berichts vollständig nachgerechnet und ist unverändert."
          : `Achtung: Die Kette ist an Eintrag ${chain.brokenSeq} unterbrochen. ${chain.reason || ""}`,
        groups: [
          {
            rows: mine.map((e) => ({
              left: readableSummary(e.summary),
              right: stamp(e.at),
              sub: `Nr. ${e.seq}${e.actorName ? `, ${e.actorName}` : ""}, Prüfsumme ${shortChecksum(e.checksum)}`,
            })),
          },
        ],
        notice: `${GARANTIE_LINE} ${PRUEF_NOTICE}`,
      }),
      `protokoll-${today}.pdf`,
    );
  }

  if (kind === "security") {
    const sessions = await listDeviceSessions(email);
    let events: { at: string; summary: string; actorName: string }[] = [];
    if (company) {
      const members = await companyMembers(company.id).catch(() => []);
      const emails = [company.ownerEmail, ...members.map((m) => m.email)];
      events = (await listAudit({ companyId: company.id, emails }, 5000))
        .filter((e) => e.actorEmail.toLowerCase() === email || (e.targetEmail || "").toLowerCase() === email)
        .slice(0, 300);
    }
    const role = me.role === "lead" ? "Inhaber oder Admin" : me.memberRole === "client" ? "Auftraggeber" : company ? "Mitarbeiter" : "Ohne Firma";
    return pdfResponse(
      await listPdf({
        title: "Sicherheitsbericht",
        account,
        groups: [
          {
            heading: "Konto",
            rows: [
              { left: "E-Mail", right: email },
              { left: "Rolle", right: role },
              ...(company ? [{ left: "Firma", right: company.name }] : []),
            ],
          },
          {
            heading: `Angemeldete Geräte (${sessions.length})`,
            rows: sessions
              .sort((a, b) => b.lastSeenAt.localeCompare(a.lastSeenAt))
              .map((s) => ({ left: s.device, right: `zuletzt ${stamp(s.lastSeenAt)}`, sub: `Angemeldet seit ${stamp(s.createdAt)}` })),
          },
          {
            heading: "Vorgänge zu deinem Konto",
            rows: events.map((e) => ({ left: e.summary, right: stamp(e.at), sub: e.actorName ? `durch ${e.actorName}` : undefined })),
          },
        ],
        notice: "Anmeldung nur per Einmal-Code an deine E-Mail-Adresse, kein Passwort. Geräte lassen sich in Einstellungen, Geräte und Sitzungen einzeln abmelden.",
      }),
      `sicherheit-${today}.pdf`,
    );
  }

  return NextResponse.json({ error: "Unbekannte Art." }, { status: 400 });
}

/** Rohe ISO-Zeitstempel im Protokolltext als deutsche Uhrzeit lesbar machen. */
function readableSummary(text: string): string {
  return text.replace(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z/g, (iso) =>
    new Date(iso).toLocaleString("de-DE", { timeZone: "Europe/Berlin", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) + " Uhr",
  );
}
