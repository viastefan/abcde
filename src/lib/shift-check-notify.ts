/**
 * Die Leitung erfährt, dass ein Einsatz beendet wurde (L5): „{Name} hat {Objekt} beendet, {Dauer}" mit dem
 * Ergebnis der Schicht-Bestätigung in einem Satz. Geht an Inhaberin und alle Leitungen, nie an die Person selbst.
 */
import { notifyUser } from "./notify";
import { berlinDateStr } from "./planist";
import { leadsOf } from "./shift-request";
import { reportSource } from "./shift-check-load";
import { formatDuration, netMs, type Company, type Shift } from "./types";
import { entriesAt, shiftsAt } from "./workdata";

export async function tellLeadsShiftDone(company: Company, user: { email: string; name: string }, shift: Shift): Promise<void> {
  const mine = user.email.toLowerCase();
  const leads = (await leadsOf(company).catch(() => [company.ownerEmail.toLowerCase()])).filter((e) => e !== mine);
  if (!leads.length) return;
  const net = netMs(shift);
  const dur = net < 60_000 ? "unter 1 Minute" : formatDuration(net);
  let sentence = "";
  try {
    const [report, plan, others] = await Promise.all([reportSource(company), entriesAt(company.id, mine), shiftsAt(company.id, mine)]);
    sentence = report(shift, { plan, others }).texts.de.sentence;
  } catch {
    /* Die Nachricht geht auch ohne Prüfung raus. */
  }
  // Wie bisher: Lohn der Schicht dazu.
  const { dayRows } = await import("./timesheet");
  const wage = (await dayRows(company, berlinDateStr(shift.startAt), mine).catch(() => [])).find((r) => r.id === shift.id)?.wage;
  const pay = wage ? ` Lohn ${wage.toLocaleString("de-DE", { style: "currency", currency: "EUR" })}.` : "";
  const first = (user.name || user.email).split(" ")[0];
  for (const to of leads) {
    await notifyUser({
      userEmail: to,
      companyId: company.id,
      kind: "shift.done",
      title: `${first} hat ${shift.label || "die Schicht"} beendet, ${dur}`,
      body: `${sentence}${pay}`.trim() || "Die Zeit wartet auf deine Freigabe.",
      ref: { type: "time", id: shift.id, email: mine },
    }).catch(() => undefined);
  }
}
