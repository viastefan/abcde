/**
 * Anstellung beim Einladen (J1) und „Start erst nach Unterschrift" (J4), Stefan 30.12.2026.
 *
 * Die Angaben hängen an der Einladung (eigener Datensatz je Link, damit ein Beitritt sie nicht überschreibt) und nach dem
 * Annehmen an der Mitgliedschaft (je Firma und Person). Sie sind eine Ankündigung, kein Vertrag: Der Lohn rechnet weiter
 * nur mit einem unterschriebenen oder eingetragenen Vertrag (lib/wages). Nie an ein Sprachmodell.
 * Nach dem Annehmen wird aus den Angaben ein Angebot zum Unterschreiben, und ein mitgeschickter Vertrag geht an die Person
 * (J2, J3: `losschicken`). Befristetes bleibt Papier: dafür gibt es kein Angebot zum Tippen, nur den Vertrag zum Ausdrucken.
 *
 * `anstellungVon` übernimmt auch nachträglich: Egal auf welchem Weg die Einladung angenommen wurde (Link, Code, App,
 * Google, Apple), beim ersten Lesen wandert die Angabe an die Mitgliedschaft.
 */
import { createHash } from "crypto";
import { sendAgreement, type AgreementDraft } from "./agreement-send";
import { listAgreements, readAgreement, signsOf } from "./agreements";
import { findUser } from "./auth";
import { companyById } from "./company";
import { viewAs } from "./employers";
import { notifyUser } from "./notify";
import { hatPapierOderUnterschrift, nachweiseVon } from "./nachweise";
import { recordProtocol } from "./protocol";
import { getJson, listJson, putJson } from "./store";
import type { Anstellung, AnstellungArt, Company, CompanyInvite, StoredUser } from "./types";
import { employmentActive, getEmployment, saveEmployment, type Employment } from "./wages";

export const ANSTELLUNG_ARTEN: AnstellungArt[] = ["minijob", "teilzeit", "vollzeit", "werkstudent", "selbststaendig"];

const ART_NAME: Record<AnstellungArt, string> = { minijob: "Minijob", teilzeit: "Teilzeit", vollzeit: "Vollzeit", werkstudent: "Werkstudent", selbststaendig: "Selbstständig" };

const invitePath = (token: string) => `tmax/anstellung/einladung/${token}.json`;
const vertragPath = (token: string) => `tmax/anstellung/vertrag/${token}.json`;
const memberPath = (cid: string, email: string) => `tmax/anstellung/${cid}/${encodeURIComponent(email.toLowerCase())}.json`;

const zahl = (v: unknown) => (v === undefined || v === null || v === "" ? undefined : Number(String(v).replace(",", ".")));

export function cleanAnstellung(input: unknown, by: { email: string; name: string }): { ok: true; value: Anstellung } | { ok: false; error: string } {
  const b = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  const no = (error: string) => ({ ok: false as const, error });
  const art = ANSTELLUNG_ARTEN.find((a) => a === b.art);
  if (!art) return no("Wähle die Art der Anstellung.");
  const stunden = zahl(b.stundenJeWoche), lohn = zahl(b.stundenlohn);
  if (stunden !== undefined && !(stunden > 0 && stunden <= 60)) return no("Bitte zwischen 0 und 60 Stunden je Woche angeben.");
  if (lohn !== undefined && !(lohn > 0 && lohn <= 500)) return no("Bitte einen Stundenlohn zwischen 0 und 500 € angeben.");
  const tag = (v: unknown) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) ? v : undefined);
  const befristet = b.befristet === true;
  const unterlagen = [...new Set((Array.isArray(b.unterlagen) ? b.unterlagen : []).map((u) => String(u).trim().replace(/\s+/g, " ").slice(0, 80)).filter(Boolean))].slice(0, 12);
  return {
    ok: true,
    value: {
      art,
      ...(stunden !== undefined ? { stundenJeWoche: stunden } : {}),
      ...(lohn !== undefined ? { stundenlohn: Math.round(lohn * 100) / 100 } : {}),
      ...(tag(b.beginn) ? { beginn: tag(b.beginn) } : {}),
      befristet,
      ...(befristet && tag(b.befristetBis) ? { befristetBis: tag(b.befristetBis) } : {}),
      unterlagen,
      vonEmail: by.email.toLowerCase(),
      vonName: by.name,
      at: new Date().toISOString(),
    },
  };
}

export const inviteAnstellung = (token: string) => getJson<Anstellung>(invitePath(token));
export const saveInviteAnstellung = (token: string, a: Anstellung) => putJson(invitePath(token), a);

/** Der Vertrag, der mit der Einladung mitgeht (J2). Er geht erst raus, wenn die Person angenommen hat; null nimmt ihn wieder heraus. */
export const inviteVertrag = async (token: string) => (await getJson<{ draft: AgreementDraft | null }>(vertragPath(token)))?.draft || null;
export const saveInviteVertrag = (token: string, draft: AgreementDraft | null) => putJson(vertragPath(token), { draft });

const euro = (v: number) => v.toLocaleString("de-DE", { style: "currency", currency: "EUR" });

/** Bescheid an die Person, dass ein Angebot wartet; der Tipp öffnet „Bevor es losgeht". */
export async function meldeAngebot(e: Employment, mail: boolean) {
  await recordProtocol(e.companyId, { kind: "employment.offer", actorEmail: e.byEmail, actorName: e.byName, summary: `Arbeitsvertrag an ${e.email} zum Unterschreiben gesendet: ${euro(e.hourlyRate)} je Stunde, ${e.kind}`, refType: "employment", refId: e.email, digest: e.termsDigest });
  await notifyUser({ userEmail: e.email, companyId: e.companyId, kind: "invite", title: "Dein Arbeitsvertrag wartet", body: `${euro(e.hourlyRate)} je Stunde, ${e.kind}. Lesen und unterschreiben unter Einstellungen, Einkünfte.`, mail, from: e.byEmail, ref: { type: "employment", id: e.email, email: e.email } }).catch(() => undefined);
}

/** Gleiche Einladung, gleiche Kennung: zwei gleichzeitige Aufrufe legen den Vertrag nie doppelt an. */
const vertragId = (token: string) => {
  const h = createHash("sha256").update(`vertrag:${token}`).digest("hex");
  return [h.slice(0, 8), h.slice(8, 12), h.slice(12, 16), h.slice(16, 20), h.slice(20, 32)].join("-");
};

async function losschicken(companyId: string, mail: string, token: string, a: Anstellung) {
  const [company, account, boss] = await Promise.all([companyById(companyId), findUser(mail), findUser(a.vonEmail)]);
  const person = account && viewAs(account, companyId);
  if (!company || !person || (person.memberRole || "worker") !== "worker") return;
  const von = { email: a.vonEmail, name: a.vonName || company.name };
  const draft = await inviteVertrag(token);
  if (a.stundenlohn && !a.befristet && a.art !== "selbststaendig" && boss && !employmentActive(await getEmployment(companyId, mail))) {
    const e = await saveEmployment(company, boss, { email: mail, hourlyRate: a.stundenlohn, kind: ART_NAME[a.art], hoursPerWeek: a.stundenJeWoche, startDate: a.beginn, mode: "angebot" });
    // Kommt der Vertrag gleich hinterher, reicht dessen Mail.
    await meldeAngebot(e, !draft);
  }
  const id = vertragId(token);
  if (draft && a.befristet && a.stundenlohn) draft.terms = { hourlyRate: a.stundenlohn, kind: ART_NAME[a.art], ...(a.stundenJeWoche ? { hoursPerWeek: a.stundenJeWoche } : {}), ...(a.beginn ? { startDate: a.beginn } : {}) };
  if (draft && !(await readAgreement(companyId, id))) await sendAgreement({ id, company, from: "company", sender: von, boss: von, person: { email: mail, name: account.name || mail, role: "worker" }, draft });
}

export const companyInvitesAll = () => listJson<CompanyInvite>("tmax/invites/");

/** Die Angaben der Mitgliedschaft. `invites` mitgeben, wenn mehrere Personen am Stück gelesen werden. */
export async function anstellungVon(companyId: string, email: string, invites?: CompanyInvite[]): Promise<Anstellung | null> {
  const mail = email.toLowerCase();
  const stored = await getJson<Anstellung & { angenommenAt: string }>(memberPath(companyId, mail));
  const used = (invites || (await companyInvitesAll()))
    .filter((i) => i.companyId === companyId)
    .flatMap((i) => i.usedBy.filter((u) => u.email === mail).map((u) => ({ token: i.token, at: u.at })))
    .filter((x) => !stored || x.at > stored.angenommenAt)
    .sort((a, b) => b.at.localeCompare(a.at));
  // Eine neuere Einladung ersetzt die Angaben nur, solange noch kein gültiger Vertrag besteht.
  if (used.length && !(stored && employmentActive(await getEmployment(companyId, mail)))) {
    for (const x of used) {
      const a = await inviteAnstellung(x.token);
      if (!a) continue;
      await putJson(memberPath(companyId, mail), { ...a, angenommenAt: x.at });
      await losschicken(companyId, mail, x.token, a).catch((e) => console.error("[anstellung] Vertrag nach dem Annehmen nicht verschickt", e));
      return a;
    }
  }
  if (!stored) return null;
  const { angenommenAt: _at, ...a } = stored;
  return a;
}

/** Verlangte Unterlagen und ob sie schon an der Karte liegen. */
export async function verlangteUnterlagen(person: StoredUser, companyId: string): Promise<{ name: string; da: boolean }[]> {
  const a = await anstellungVon(companyId, person.email);
  if (!a?.unterlagen.length) return [];
  const have = await nachweiseVon(person, companyId);
  const low = (s: string) => s.trim().toLowerCase();
  return a.unterlagen.map((name) => ({ name, da: have.some((n) => low(n.fuer || "") === low(name)) }));
}

/* ── J4 ───────────────────────────────────────────────────────────────── */

export async function hatUnterschrieben(companyId: string, email: string): Promise<boolean> {
  return employmentActive(await getEmployment(companyId, email)) || hatPapierOderUnterschrift(companyId, email);
}

/**
 * Darf diese Person eine Schicht starten? null = ja. Gilt nur für Arbeitskräfte: nie für Inhaber, Leitung oder
 * Auftraggeber und nicht in Beispiel-Firmen. Offline Erfasstes prüft die Route nicht (es geht nie verloren).
 */
export async function startSperre(company: Company | null, me: StoredUser | null): Promise<{ error: string; reason: "unterschrift" } | null> {
  if (!company?.startNachUnterschrift || company.demo || !me) return null;
  const mail = me.email.toLowerCase();
  const role = (viewAs(me, company.id) || me).memberRole;
  if (company.ownerEmail === mail || role === "admin" || role === "client") return null;
  if (await hatUnterschrieben(company.id, mail)) return null;
  // Hat die Person schon unterschrieben, liegt es an der Leitung: dann nicht noch einmal nach ihrer Unterschrift fragen.
  for (const a of await listAgreements(company.id)) {
    if (a.status === "open" && a.person.email === mail && (await signsOf(a)).some((s) => s.side === "person")) return { error: "Du hast unterschrieben. Es fehlt noch die Unterschrift deiner Leitung.", reason: "unterschrift" };
  }
  return { error: "Vor der ersten Schicht fehlt noch deine Unterschrift unter dem Arbeitsvertrag.", reason: "unterschrift" };
}
