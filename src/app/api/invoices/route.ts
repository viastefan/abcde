import { logged, txt, von } from "@/lib/logged";
import { randomUUID } from "crypto";
import { NextResponse } from "next/server";
import { findUser } from "@/lib/auth";
import { effectiveApproved } from "@/lib/approval";
import { adminCompanyOf, companyMembers } from "@/lib/company";
import { withFormer } from "@/lib/former";
import { berlinDateStr } from "@/lib/planist";
import { currentUser } from "@/lib/session";
import { shiftsAt } from "@/lib/workdata";
import { deleteJson, listJson, putJson, updateJson } from "@/lib/store";
import { netMs, type Contract, type Invoice, type InvoiceItem, type Shift } from "@/lib/types";

const invoicePath = (email: string, id: string) =>
  `tmax/invoices/${encodeURIComponent(email.toLowerCase())}/${id}.json`;
const invoicePrefix = (email: string) => `tmax/invoices/${encodeURIComponent(email.toLowerCase())}/`;
const contractPrefix = (email: string) => `tmax/contracts/${encodeURIComponent(email.toLowerCase())}/`;
const shiftPrefix = (email: string) => `tmax/shifts/${encodeURIComponent(email.toLowerCase())}/`;

function cleanDate(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : undefined;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

export async function GET() {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const invoices = await listJson<Invoice>(invoicePrefix(user.email));
  invoices.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return NextResponse.json({ invoices });
}

/** Rechnung aus den erfassten Zeiten eines Zeitraums + Vertrags erzeugen. */
async function runPost(req: Request) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const contractId = String(body.contractId || "");
  const from = cleanDate(body.from);
  const to = cleanDate(body.to);
  if (!contractId || !from || !to || from > to) {
    return NextResponse.json({ error: "Vertrag und gültiger Zeitraum werden gebraucht." }, { status: 400 });
  }
  const contracts = await listJson<Contract>(contractPrefix(user.email));
  const contract = contracts.find((c) => c.id === contractId);
  if (!contract) return NextResponse.json({ error: "Vertrag nicht gefunden." }, { status: 404 });

  // Monatspauschale (Verträge-Ausbau 13.12.2026): je angebrochenem Monat
  // im Zeitraum eine Zeile mit der Pauschale, unabhängig von Schichten.
  const pauschalItems: InvoiceItem[] | null =
    contract.billing === "pauschal" && contract.monthlyFee
      ? (() => {
          const out: InvoiceItem[] = [];
          const d = new Date(`${from}T12:00:00`);
          d.setDate(1);
          const end = new Date(`${to}T12:00:00`);
          while (d <= end && out.length < 24) {
            const label = d.toLocaleDateString("de-DE", { month: "long", year: "numeric" });
            out.push({
              description: `Monatspauschale ${label}${contract.site ? `, ${contract.site}` : ""}`,
              hours: 1,
              rate: contract.monthlyFee!,
              amount: contract.monthlyFee!,
            });
            d.setMonth(d.getMonth() + 1);
          }
          return out;
        })()
      : null;

  // Die Leitung rechnet ab, was das Team am Objekt des Vertrags gearbeitet hat,
  // nicht nur die eigenen Schichten (Fehler bis 15.12.2026).
  const me = await findUser(user.email);
  const company = me ? await adminCompanyOf(me) : null;
  const at = (contract.site || contract.client).trim().toLowerCase();
  // Zum Kunden kommen nur Stunden, die die Leitung freigegeben hat (31.12.2026), eine Korrektur ersetzt dabei ihr Original.
  // Wer die Firma führt, hat auch selbst gearbeitet; wer inzwischen gegangen ist, ebenso (lib/former).
  const owner = company ? await findUser(company.ownerEmail) : null;
  const people = company
    ? await withFormer(company.id, [...(owner ? [owner] : []), ...(await companyMembers(company.id)).filter((m) => m.memberRole !== "client" && m.email.toLowerCase() !== company.ownerEmail.toLowerCase())])
    : [];
  const perPerson = company ? await Promise.all(people.map((p) => shiftsAt(company.id, p.email))) : [await listJson<Shift>(shiftPrefix(user.email))];
  // Tage nach Berliner Zeit: der Server läuft in UTC, sonst rutscht eine Schicht nach Mitternacht in den falschen Monat.
  const inTime = (s: Shift) => netMs(s) >= 60_000 && berlinDateStr(s.startAt) >= from && berlinDateStr(s.startAt) <= to;
  const here = (s: Shift) => (!company || (s.label || "").trim().toLowerCase() === at) && inTime(s);
  // Ohne Firma gibt es niemanden, der freigibt: dort zählt jede beendete Schicht.
  const shifts = perPerson
    .flatMap((list) => (company ? effectiveApproved(list) : list.filter((s) => s.status === "done" && !s.correctsShiftId)))
    .filter(here)
    .sort((a, b) => a.startAt.localeCompare(b.startAt));
  const waiting = company && !pauschalItems ? perPerson.flat().filter((s) => s.status === "done" && s.approval?.status !== "freigegeben" && !s.importBatchId && here(s)).length : 0;
  if (!pauschalItems && !shifts.length) {
    if (waiting) {
      return NextResponse.json(
        { error: `${waiting === 1 ? "Eine Schicht ist" : `${waiting} Schichten sind`} noch nicht freigegeben. Gib die Zeiten zuerst frei, dann entsteht die Rechnung.`, reason: "not-approved", waiting },
        { status: 422 },
      );
    }
    return NextResponse.json(
      { error: company ? `Am Objekt „${contract.site || contract.client}" gibt es in diesem Zeitraum keine fertigen Schichten.` : "Keine abgeschlossenen Schichten in diesem Zeitraum." },
      { status: 422 },
    );
  }

  const items: InvoiceItem[] = pauschalItems ?? shifts.map((s) => {
    const hours = round2(netMs(s) / 3600000);
    const date = new Date(s.startAt).toLocaleDateString("de-DE", { timeZone: "Europe/Berlin",
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    });
    return {
      description: `Arbeitszeit ${date}${s.label ? `, ${s.label}` : ""}`,
      hours,
      rate: contract.hourlyRate,
      amount: round2(hours * contract.hourlyRate),
    };
  });
  const totalNet = round2(items.reduce((sum, i) => sum + i.amount, 0));
  const vatRate = 19;
  const totalVat = round2((totalNet * vatRate) / 100);

  const existing = await listJson<Invoice>(invoicePrefix(user.email));
  const year = new Date().getFullYear();
  // Nächste freie Nummer = höchste vergebene + 1 (NICHT Anzahl + 1 —
  // sonst entstünde nach dem Löschen einer Rechnung eine doppelte
  // Rechnungsnummer).
  const maxSeq = existing.reduce((max, inv) => {
    const m = new RegExp(`^RE-${year}-(\\d+)$`).exec(inv.number || "");
    return m ? Math.max(max, Number(m[1])) : max;
  }, 0);
  // Fortlaufend und lückenlos eindeutig (Sicherheits-Prüfung, 13.12.2026):
  // ein eigener Zähler je Jahr, atomar hochgezählt — so entsteht auch nach
  // einem Löschen oder bei zwei gleichzeitigen Anlagen nie eine Nummer doppelt.
  const seq = await updateJson<{ last: number }>(
    `tmax/invoice-seq/${encodeURIComponent(user.email.toLowerCase())}/${year}.json`,
    (cur) => ({ last: Math.max(cur?.last || 0, maxSeq) + 1 }),
  );
  const number = `RE-${year}-${String(seq?.last || maxSeq + 1).padStart(3, "0")}`;

  const invoice: Invoice = {
    id: randomUUID(),
    userEmail: user.email,
    number,
    client: contract.client,
    contractId: contract.id,
    periodFrom: from,
    periodTo: to,
    items,
    totalNet,
    vatRate,
    totalVat,
    totalGross: round2(totalNet + totalVat),
    status: "draft",
    createdAt: new Date().toISOString(),
  };
  await putJson(invoicePath(user.email, invoice.id), invoice);
  return NextResponse.json({ invoice, ...(waiting ? { waiting } : {}) }, { status: 201 });
}

/** status | delete | dueDate */
async function runPatch(req: Request) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const id = String(body.id || "");
  const action = String(body.action || "");
  const invoices = await listJson<Invoice>(invoicePrefix(user.email));
  const invoice = invoices.find((i) => i.id === id);
  if (!invoice) return NextResponse.json({ error: "Rechnung nicht gefunden." }, { status: 404 });

  if (action === "delete") {
    // Nur Entwürfe lassen sich löschen; verschickte oder bezahlte
    // Rechnungen bleiben (Aufbewahrungspflicht) — Storno statt Löschen.
    if (invoice.status !== "draft" || invoice.sentAt) {
      return NextResponse.json(
        { error: "Verschickte oder bezahlte Rechnungen bleiben gespeichert. Erstelle bei Bedarf eine Gutschrift." },
        { status: 409 },
      );
    }
    await deleteJson(invoicePath(user.email, id));
    return NextResponse.json({ ok: true });
  }
  if (action === "status") {
    const status = String(body.status || "");
    if (status !== "draft" && status !== "open" && status !== "paid") {
      return NextResponse.json({ error: "Unbekannter Status." }, { status: 400 });
    }
    if (status === "draft" && (invoice.status === "paid" || invoice.sentAt)) {
      return NextResponse.json({ error: "Eine verschickte Rechnung wird kein Entwurf mehr." }, { status: 409 });
    }
    invoice.status = status;
    await putJson(invoicePath(user.email, invoice.id), invoice);
    return NextResponse.json({ invoice });
  }
  if (action === "dueDate") {
    // Zahlungsziel (Bündel 8): Grundlage für „überfällig" in der
    // Geld-Übersicht. null/leer entfernt das Ziel wieder.
    const raw = body.dueDate;
    if (raw === null || raw === "") {
      delete invoice.dueDate;
    } else if (typeof raw === "string" && /^\d{4}-\d{2}-\d{2}$/.test(raw)) {
      invoice.dueDate = raw;
    } else {
      return NextResponse.json({ error: "Zahlungsziel als YYYY-MM-DD angeben." }, { status: 400 });
    }
    await putJson(invoicePath(user.email, invoice.id), invoice);
    return NextResponse.json({ invoice });
  }
  return NextResponse.json({ error: "Das hat nicht geklappt. Bitte aktualisiere die App und versuche es noch einmal." }, { status: 400 });
}

export const POST = logged("rechnung", runPost, (_b, d) => `Rechnung geschrieben${von((d.invoice as Record<string, unknown>)?.number)}`);

export const PATCH = logged("rechnung", runPatch, (b, d) => `Rechnung ${{ delete: "gelöscht", status: "Status geändert", dueDate: "Zahlungsziel geändert" }[txt(b.action)] || "geändert"}${von((d.invoice as Record<string, unknown>)?.number)}`);
