/**
 * Downloads im Konto (Stefan, 13.12.2026: „Stundenzettel, Historie,
 * Protokolle, Sicherheit — alles als PDF oder teilbar, im jeweiligen
 * Account"). Jede Art ist strikt auf das eigene Konto begrenzt; nur das
 * Firmen-Protokoll sieht ein Admin vollständig.
 *
 *   ?kind=times&from=YYYY-MM-DD&to=YYYY-MM-DD  Stundenzettel (Zeitraum)
 *   ?kind=history                              alle eigenen Schichten, je Monat
 *   ?kind=protocol                             Prüfsummen-Protokoll
 *   ?kind=plan                                 eigene kommende Einsätze
 *   ?kind=object&name=…                        ein Objekt: Leitung die ganze Akte, sonst eigene Zeiten dort
 *   ?kind=all                                  alles von mir: Profil, Plan, Zeiten, Abwesenheiten, Löhne
 *   ?kind=security                             Konto, Geräte, Sicherheits-Vorgänge
 */
import { shiftsAt } from "@/lib/workdata";
import { NextResponse } from "next/server";
import { listAudit } from "@/lib/audit";
import { findUser } from "@/lib/auth";
import { adminCompanyOf, companyMembers, companyOfUser, employersOf } from "@/lib/company";
import { BILLING_LABELS, loadObjectFile } from "@/lib/objectfile";
import { listAbsences, listEntries } from "@/lib/planning";
import { companyTasks } from "@/lib/plans";
import { lastMonths, wageLines } from "@/lib/wages";
import { listPdf, shiftsPdf, type ListPdfGroup } from "@/lib/pdf";
import { GARANTIE_LINE, PRUEF_NOTICE, listProtocol, protocolScopeForUser, shortChecksum, verifyProtocol } from "@/lib/protocol";
import { currentUser } from "@/lib/session";
import { listDeviceSessions } from "@/lib/sessions";
import { withOriginals } from "@/lib/allpdf";
import { expenseCategoryLabel, listExpenses } from "@/lib/expenses";
import { listJson } from "@/lib/store";
import { ABSENCE_LABELS, formatDuration, formatEuro, netMs, taskProgress, type Contract, type Invoice, type Shift } from "@/lib/types";

export const maxDuration = 60;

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

  // Plan: eigene Einsätze, bei mehreren Arbeitgebern steht die Firma dabei.
  const berlinToday = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" }).format(new Date());
  const planGroups = async (only?: string): Promise<ListPdfGroup[]> => {
    const all = (await listEntries(email)).filter((e) => e.date >= berlinToday && (!only || same(e.label || e.title, only)));
    const names = me.memberships?.length ? new Map((await employersOf(me)).map((c) => [c.id, c.name])) : null;
    const byMonth = new Map<string, ListPdfGroup>();
    for (const e of all.sort((a, b) => `${a.date}${a.startTime}`.localeCompare(`${b.date}${b.startTime}`))) {
      const month = de(`${e.date}T12:00:00Z`, { month: "long", year: "numeric" });
      const g = byMonth.get(month) || { heading: month, rows: [] };
      g.rows.push({
        left: `${de(`${e.date}T12:00:00Z`, { weekday: "long", day: "2-digit", month: "2-digit" })}, ${e.label || e.title}`,
        right: `${e.startTime}${e.endTime ? ` bis ${e.endTime}` : ""} Uhr`,
        sub: [e.title !== e.label ? e.title : "", names?.get(e.companyId || me.homeCompanyId || ""), e.note].filter(Boolean).join(", ") || undefined,
      });
      byMonth.set(month, g);
    }
    return [...byMonth.values()];
  };

  if (kind === "plan") {
    const groups = await planGroups();
    return pdfResponse(await listPdf({ title: "Dienstplan", account, period: `Ab ${dateDe(`${berlinToday}T12:00:00Z`)}`, groups: groups.length ? groups : [{ rows: [] }] }), `dienstplan-${berlinToday}.pdf`);
  }

  if (kind === "object") {
    const site = company?.sites?.find((s) => same(s.name, params.get("name") || ""));
    if (!company || !site) return NextResponse.json({ error: "Objekt nicht gefunden." }, { status: 404 });
    const lead = (await adminCompanyOf(me))?.id === company.id;
    const address = site.address || [site.street, [site.zip, site.city].filter(Boolean).join(" ")].filter(Boolean).join(", ");
    const fileName = `objekt-${site.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "bericht"}-${berlinToday}.pdf`;
    const mineHere = async (mail: string) => (await shiftsAt(company.id, mail)).filter((s) => s.status === "done" && same(s.label, site.name)).sort((a, b) => b.startAt.localeCompare(a.startAt));
    const rowsOf = (list: Shift[]) =>
      list.slice(0, 200).map((s) => ({ left: `${dateDe(s.startAt)}  ${timeDe(s.startAt)} bis ${s.endAt ? timeDe(s.endAt) : "offen"}`, right: formatDuration(netMs(s)), sub: s.note || undefined }));
    if (!lead) {
      const list = await mineHere(email);
      return pdfResponse(
        await listPdf({
          title: site.name,
          account,
          period: address || undefined,
          groups: [
            ...(await planGroups(site.name)).map((g) => ({ ...g, heading: `Geplant, ${g.heading}` })),
            { heading: `Deine Zeiten hier: ${formatDuration(list.reduce((a, s) => a + netMs(s), 0))}`, rows: rowsOf(list) },
          ],
          notice: PRUEF_NOTICE,
        }),
        fileName,
      );
    }
    const [file, tasks, members] = await Promise.all([loadObjectFile(company, site), companyTasks(company.id), companyMembers(company.id)]);
    const people = [{ name: me.email.toLowerCase() === company.ownerEmail ? me.name : "Leitung", email: company.ownerEmail }, ...members.filter((m) => m.memberRole !== "client" && m.email.toLowerCase() !== company.ownerEmail)];
    const hours = (await Promise.all(people.map(async (p) => ({ p, list: await mineHere(p.email) })))).filter((x) => x.list.length);
    const k = file?.customer;
    const c = file?.contract;
    const h = file?.hints;
    const rows = (pairs: [string, string | undefined | null][]) => pairs.filter(([, v]) => v).map(([left, v]) => ({ left, right: String(v).length <= 44 ? String(v) : undefined, sub: String(v).length > 44 ? String(v) : undefined }));
    const here = tasks.filter((x) => same(x.siteName, site.name)).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 80);
    return pdfResponse(
      await listPdf({
        title: site.name,
        account,
        period: address || undefined,
        groups: [
          { heading: "Kunde", rows: rows([["Firma", k?.company], ["Ansprechperson", k?.contactName], ["Telefon", k?.phone], ["E-Mail", k?.email], ["Rechnungsadresse", k?.billingAddress]]) },
          {
            heading: "Vertrag",
            rows: [
              ...rows([["Abrechnung", c?.billing ? BILLING_LABELS[c.billing] : undefined], ["Betrag", c?.amount ? formatEuro(c.amount) : undefined], ["Besonderes", c?.special]]),
              ...(c?.scope || []).map((s) => ({ left: s.area, right: s.interval })),
            ],
          },
          // Alarm-Hinweis und WLAN-Passwort bleiben in der App: ein PDF geht schnell weiter.
          { heading: "Vor Ort", rows: rows([["Zugang", h?.access], ["Material", h?.materials], ["Zu tun", h?.todo], ["Parken", h?.parking], ["Ansprechperson", h?.onSite]]) },
          { heading: "Stunden je Person", rows: hours.map(({ p, list }) => ({ left: p.name, right: formatDuration(list.reduce((a, s) => a + netMs(s), 0)), sub: `${list.length} ${list.length === 1 ? "Schicht" : "Schichten"}, zuletzt ${dateDe(list[0].startAt)}` })) },
          { heading: "Aufgaben", rows: here.map((x) => ({ left: x.title, right: dateDe(`${x.date}T12:00:00Z`), sub: `${taskProgress(x).done} von ${taskProgress(x).total} Bereichen erledigt` })) },
        ].filter((g) => g.rows.length),
        notice: "Alarm-Hinweise und Passwörter stehen aus Sicherheitsgründen nicht in diesem Bericht.",
      }),
      fileName,
    );
  }

  if (kind === "all") {
    const done = (await listJson<Shift>(shiftPrefix(email))).filter((s) => s.status === "done").sort((a, b) => b.startAt.localeCompare(a.startAt));
    const months = new Map<string, Shift[]>();
    for (const s of done) {
      const key = de(s.startAt, { year: "numeric", month: "long" });
      months.set(key, [...(months.get(key) || []), s]);
    }
    const absences = company ? (await listAbsences(company.id)).filter((a) => a.userEmail.toLowerCase() === email) : [];
    const pay: ListPdfGroup["rows"] = [];
    if (company)
      for (const m of lastMonths(12)) {
        const [l] = await wageLines(company, me, m, me.email);
        if (l?.record) pay.push({ left: de(`${m}-15T12:00:00Z`, { month: "long", year: "numeric" }), right: `${formatEuro(l.record.amount)} brutto`, sub: l.record.paidAt ? `Ausgezahlt am ${dateDe(l.record.paidAt)}` : "Freigegeben" });
      }
    const address = [me.street, [me.zip, me.city].filter(Boolean).join(" ")].filter(Boolean).join(", ");
    // Belege: als Leitung alle der Firma, sonst nur die selbst erfassten.
    const lead = Boolean(company) && (await adminCompanyOf(me))?.id === company?.id;
    const invoices = (await listJson<Invoice>(`tmax/invoices/${encodeURIComponent(email)}/`)).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const expenses = company ? (await listExpenses(company.id)).filter((x) => lead || x.createdBy.toLowerCase() === email) : [];
    const contracts = (await listJson<Contract>(`tmax/contracts/${encodeURIComponent(email)}/`)).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return pdfResponse(
      await withOriginals(await listPdf({
        title: "Alles von mir",
        account,
        intro: "Deine Daten in Schifta auf einen Blick: Profil, kommende Einsätze, alle Zeiten, Abwesenheiten, Löhne, Verträge, Rechnungen und Belege. Originale stehen am Ende.",
        groups: [
          { heading: "Profil", rows: [["Name", me.name], ["E-Mail", me.email], ["Telefon", me.phone], ["Anschrift", address], ["Dabei seit", me.startDate ? dateDe(`${me.startDate}T12:00:00Z`) : ""]].filter(([, v]) => v).map(([left, right]) => ({ left: String(left), right: String(right) })) },
          ...(await planGroups()).map((g) => ({ ...g, heading: `Geplant, ${g.heading}` })),
          ...[...months.entries()].map(([month, list]) => ({
            heading: `${month}: ${formatDuration(list.reduce((a, s) => a + netMs(s), 0))}`,
            rows: list.map((s) => ({ left: `${dateDe(s.startAt)}  ${timeDe(s.startAt)} bis ${s.endAt ? timeDe(s.endAt) : "offen"}`, right: formatDuration(netMs(s)), sub: s.label || undefined })),
          })),
          { heading: "Abwesenheiten", rows: absences.map((a) => ({ left: ABSENCE_LABELS[a.kind] || a.kind, right: a.from === a.to ? dateDe(`${a.from}T12:00:00Z`) : `${dateDe(`${a.from}T12:00:00Z`)} bis ${dateDe(`${a.to}T12:00:00Z`)}`, sub: a.status })) },
          { heading: "Löhne", rows: pay },
          { heading: "Verträge", rows: contracts.map((c) => ({ left: c.client, right: c.hourlyRate ? `${formatEuro(c.hourlyRate)} pro Stunde` : undefined, sub: [c.site, c.startDate ? `ab ${dateDe(`${c.startDate}T12:00:00Z`)}` : "", c.note].filter(Boolean).join(", ") || undefined })) },
          { heading: "Rechnungen", rows: invoices.map((i) => ({ left: `${i.number}, ${i.client}`, right: formatEuro(i.totalGross), sub: `${dateDe(`${i.periodFrom}T12:00:00Z`)} bis ${dateDe(`${i.periodTo}T12:00:00Z`)}, Original weiter hinten` })) },
          { heading: "Ausgaben und Belege", rows: expenses.map((x) => ({ left: `${dateDe(`${x.date}T12:00:00Z`)}  ${x.merchant || expenseCategoryLabel(x.category)}`, right: formatEuro(x.amount), sub: [x.siteName, x.note, x.receiptUrl ? "Beleg weiter hinten" : "ohne Beleg"].filter(Boolean).join(", ") })) },
        ].filter((g) => g.rows.length),
        notice: PRUEF_NOTICE,
      }), me.name, invoices, expenses),
      `alles-von-mir-${berlinToday}.pdf`,
    );
  }

  return NextResponse.json({ error: "Unbekannte Art." }, { status: 400 });
}

const same = (a?: string, b?: string) => (a || "").trim().toLowerCase() === (b || "").trim().toLowerCase();

/** Rohe ISO-Zeitstempel im Protokolltext als deutsche Uhrzeit lesbar machen. */
function readableSummary(text: string): string {
  return text.replace(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z/g, (iso) =>
    new Date(iso).toLocaleString("de-DE", { timeZone: "Europe/Berlin", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) + " Uhr",
  );
}
