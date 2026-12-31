import { forgetApple } from "./apple-app";
import { listIosDevices } from "./push";
import { removeIosDevice } from "./apns";
import { dropArchiv } from "./archiv";
import type { AuditEntry } from "./audit";
import { appBaseUrl } from "./appurl";
import { companyById } from "./company";
import { revokeTokensOf } from "./connectors";
import { firmOf, homeInfo } from "./employers";
import { rememberFormer } from "./former";
import { KONTAKT_MAIL } from "./kontakt";
import { esc, sendMail } from "./mail";
import { passPaths } from "./market-pass";
import { dropAvatars } from "./photos";
import { notifyUser } from "./notify";
import { berlinDateStr } from "./planist";
import { deleteJson, getJson, listJson, listPaths, putJson } from "./store";
import type { Company, Invoice, ScheduleEntry, Shift, StoredUser } from "./types";

/**
 * Konto löschen (31.12.2026). Eine Regel: Was nur der Person gehört, verschwindet ganz, auch Bilder und Dateien. Was für eine Firma
 * entstanden ist, bleibt bei der Firma, egal ob die Person gerade noch dort arbeitet, ausgetreten ist oder entfernt wurde.
 *
 *  Bleibt:  Schichten mit ihren Fotos und Unterschriften, vergangene Einsätze, Rundgänge, Verträge und Rechnungen aus der Zeit bei einer Firma.
 *           Dazu alles, was ohnehin unter der Firma liegt (Aufgaben, Abwesenheiten, Lohnzettel, Protokoll).
 *  Bleibt auch ohne Firma: Rechnungen, die schon verschickt oder bezahlt sind (Aufbewahrung nach Steuerrecht).
 *  Im Zweifel bleibt es: Lässt sich nicht sagen, ob eine alte Zeit zu einer Firma gehört, gilt sie als Firmen-Unterlage.
 */
const enc = (email: string) => encodeURIComponent(email.toLowerCase());
const wipe = async (prefix: string) => { let n = 0; for (const p of await listPaths(prefix)) { await deleteJson(p); n += 1; } return n; };

/** War das Konto schon einmal bei einer Firma? Beantwortet auch alte Austritte, bei denen am Konto nichts mehr steht. */
async function everInFirm(me: StoredUser, items: { companyId?: string }[]): Promise<boolean> {
  if (me.companyId || me.homeCompanyId || me.memberships?.length || items.some((i) => i.companyId)) return true;
  const mail = me.email.toLowerCase();
  return (await listJson<AuditEntry>("tmax/audit/")).some((a) =>
    a.action === "company.member-remove" ? a.targetEmail?.toLowerCase() === mail : ["company.join", "company.join-link", "company.leave"].includes(a.action) && a.actorEmail?.toLowerCase() === mail,
  );
}

export type Deleted = { shiftsKept: number; shiftsGone: number; notifications: number; invoicesKept: number };

export async function deleteAccount(me: StoredUser): Promise<Deleted> {
  const mail = me.email.toLowerCase(), at = enc(mail);
  const [shifts, plan, invoices] = await Promise.all([
    listJson<Shift>(`tmax/shifts/${at}/`), listJson<ScheduleEntry>(`tmax/schedule/${at}/`), listJson<Invoice>(`tmax/invoices/${at}/`),
  ]);
  const firm = await everInFirm(me, [...shifts, ...plan]);
  const home = { ...homeInfo(me), companyId: me.companyId };
  /** Firma eines Datensatzes. Ohne jede Spur am Konto, aber einmal in einer Firma gewesen: unbekannt, also behalten. */
  const owner = (i: { companyId?: string; createdAt?: string }) => firmOf(home, i) || (firm && !me.companyId && !me.homeCompanyId ? "unbekannt" : null);

  // Wer Unterlagen behält, muss sie auch lesen können: die Person steht danach als Ehemalige bei jeder Firma.
  const firms = new Set([me.companyId, ...(me.memberships || []).filter((m) => !m.own).map((m) => m.companyId), ...[...shifts, ...plan].map(owner)].filter((id): id is string => Boolean(id) && id !== "unbekannt"));
  const active = new Set([me.companyId, ...(me.memberships || []).filter((m) => !m.own).map((m) => m.companyId)]);
  const today = berlinDateStr(new Date());
  for (const id of firms) {
    await rememberFormer(id, me, "konto-geloescht");
    const company = active.has(id) ? await companyById(id) : null;
    if (company && company.ownerEmail !== mail) await tellCompany(company, me, plan.filter((e) => owner(e) === id && e.date >= today).length);
  }

  let shiftsGone = 0;
  for (const s of shifts) {
    if (owner(s)) continue;
    await deleteJson(`tmax/shifts/${at}/${s.id}.json`);
    await wipe(`tmax/shifts/${at}/${s.id}/`); // Fotos und Unterschriften
    shiftsGone += 1;
  }
  for (const s of await listJson<Shift>(`tmax/shifts-deleted/${at}/`)) if (!owner(s)) await deleteJson(`tmax/shifts-deleted/${at}/${s.id}.json`);
  // Der Plan: Gearbeitetes bleibt der Firma, was erst käme, tritt niemand mehr an.
  for (const e of plan) if (!owner(e) || e.date >= today) await deleteJson(`tmax/schedule/${at}/${e.id}.json`);

  if (!firm) {
    for (const prefix of ["walks", "contracts", "template-docs"]) await wipe(`tmax/${prefix}/${at}/`);
    for (const i of invoices) if (i.status === "draft" && !i.sentAt) await deleteJson(`tmax/invoices/${at}/${i.id}.json`);
  }
  const invoicesKept = firm ? invoices.length : invoices.filter((i) => i.status !== "draft" || i.sentAt).length;
  if (!invoicesKept) await wipe(`tmax/invoice-seq/${at}/`);
  if (!firm && !invoicesKept) await wipe(`tmax/protocol/${encodeURIComponent(`solo:${mail}`)}/`);

  // Alles, was nur an dieser Person hängt.
  const notifications = await wipe(`tmax/notifications/${at}/`);
  await dropArchiv(mail).catch(() => undefined);
  for (const d of await listIosDevices(mail)) await removeIosDevice(mail, d.token);
  for (const prefix of ["push", "notes", "chat-parts"]) await wipe(`tmax/${prefix}/${at}/`);
  for (const p of [`nello-memory/${at}`, `market/people/${at}`, `byok/${at}`, `availability/${at}`, `learn/${at}`, `livepos/${at}`, `otp/${at}`]) await deleteJson(`tmax/${p}.json`).catch(() => undefined);
  for (const p of passPaths(mail)) await deleteJson(p).catch(() => undefined);
  for (const id of firms) await deleteJson(`tmax/availability/${id}/${at}.json`).catch(() => undefined);
  await dropAvatars(mail);
  // Keine verwaisten Rechte: KI-Zugänge (MCP) enden mit dem Konto. Apple verlangt dasselbe für „Mit Apple anmelden".
  await revokeTokensOf(mail).catch(() => 0);
  await forgetApple(me);
  await wipe(`tmax/sessions/${at}/`);
  await deleteJson(`tmax/users/${at}.json`);
  return { shiftsKept: shifts.length - shiftsGone, shiftsGone, notifications, invoicesKept };
}

async function tellCompany(company: Company, me: StoredUser, open: number): Promise<void> {
  await notifyUser({
    userEmail: company.ownerEmail, companyId: company.id, kind: "invite", title: `${me.name} hat das Konto gelöscht`,
    body: `Alle Arbeitszeiten bleiben bei „${company.name}".${open ? ` ${open === 1 ? "Ein geplanter Einsatz ist" : `${open} geplante Einsätze sind`} jetzt unbesetzt.` : ""}`,
  }).catch(() => undefined);
}

/* ── Löschantrag einer Inhaberin (Konto UND Firma) ─────────────────────── */

export type DeletionRequest = { email: string; name: string; companyId: string; companyName: string; requestedAt: string; dueBy: string; remindedAt?: string };
export const DELETION_DAYS = 30;
export const deletionPath = (email: string) => `tmax/deletion-requests/${enc(email)}.json`;
export const listDeletions = async () => (await listJson<DeletionRequest>("tmax/deletion-requests/")).sort((a, b) => a.dueBy.localeCompare(b.dueBy));
export const daysLeft = (r: Pick<DeletionRequest, "dueBy">, now = Date.now()) => Math.ceil((Date.parse(r.dueBy) - now) / 86_400_000);
const day = (iso: string) => new Date(iso).toLocaleDateString("de-DE", { timeZone: "Europe/Berlin", day: "numeric", month: "long", year: "numeric" });

/** Beantragen: speichern, der Person bestätigen und dem Betreiber Bescheid geben. Vorher erfuhr niemand davon. */
export async function requestDeletion(me: StoredUser, company: Company): Promise<DeletionRequest> {
  const open = await getJson<DeletionRequest>(deletionPath(me.email));
  // Noch einmal getippt: die Frist läuft weiter und fängt nicht von vorn an.
  if (open?.companyId === company.id) return open;
  const now = new Date();
  const r: DeletionRequest = { email: me.email, name: me.name, companyId: company.id, companyName: company.name, requestedAt: now.toISOString(), dueBy: new Date(now.getTime() + DELETION_DAYS * 86_400_000).toISOString() };
  await putJson(deletionPath(me.email), r);
  await sendMail({
    to: me.email, subject: "Deine Löschung ist beantragt",
    html: `<p>Hallo ${esc(me.name || "")},</p><p>du hast die Löschung deines Kontos und deiner Firma „${esc(company.name)}" beantragt. Wir erledigen das innerhalb von ${DELETION_DAYS} Tagen. Bis dahin kannst du den Antrag in den Einstellungen unter Datenschutz zurücknehmen.</p>`,
  }).catch(() => false);
  await tellOperator(`Löschantrag: ${company.name}`, r, company);
  return r;
}

export async function cancelDeletion(me: StoredUser): Promise<void> {
  const r = await getJson<DeletionRequest>(deletionPath(me.email));
  if (!r) return;
  await deleteJson(deletionPath(me.email));
  await sendMail({ to: KONTAKT_MAIL, subject: `Löschantrag zurückgenommen: ${r.companyName}`, html: `<p>${esc(r.name)} (${esc(r.email)}) hat den Antrag vom ${day(r.requestedAt)} zurückgenommen. Es ist nichts mehr zu tun.</p>` }).catch(() => false);
}

async function tellOperator(subject: string, r: DeletionRequest, company: Company | null): Promise<void> {
  const left = daysLeft(r);
  const plan = company?.billing?.subscriptionId || (company?.appstore && !company.appstore.ended);
  await sendMail({
    to: KONTAKT_MAIL, subject,
    html: `<p>${esc(r.name)} (${esc(r.email)}) hat am ${day(r.requestedAt)} beantragt, das Konto und die Firma „${esc(r.companyName)}" zu löschen.</p><p><b>Frist: ${day(r.dueBy)}</b>, ${left < 0 ? `seit ${-left} ${left === -1 ? "Tag" : "Tagen"} überschritten` : `noch ${left} ${left === 1 ? "Tag" : "Tage"}`}.</p>${plan ? "<p>Es läuft noch ein bezahlter Tarif. Er muss mit beendet werden.</p>" : ""}<p>Arbeitszeiten der Mitarbeiter bleiben, solange das Gesetz es verlangt. Alle offenen Anträge stehen unter ${appBaseUrl()}/betreiber.</p>`,
  }).catch(() => false);
}

/** Aus dem Hintergrund-Lauf: ab zwei Wochen vor der Frist alle vier Tage, in den letzten drei Tagen und danach täglich erinnern. */
export async function remindDeletions(now = Date.now()): Promise<number> {
  let sent = 0;
  for (const r of await listDeletions()) {
    const left = daysLeft(r, now);
    if (left > 14) continue;
    const pause = (left > 3 ? 4 : 1) * 86_400_000 - 3_600_000;
    if (now - Date.parse(r.remindedAt || r.requestedAt) < pause) continue;
    await tellOperator(`${left < 0 ? "Überfällig" : `Noch ${left} ${left === 1 ? "Tag" : "Tage"}`}: Löschantrag ${r.companyName}`, r, await companyById(r.companyId));
    await putJson(deletionPath(r.email), { ...r, remindedAt: new Date(now).toISOString() });
    sent += 1;
  }
  return sent;
}
