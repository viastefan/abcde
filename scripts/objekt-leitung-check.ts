/**
 * Prüft die Regeln für „Leitung am Objekt" (src/lib/site-leads.ts) und dass die Route sie benutzt.
 * Aufruf: npx tsx scripts/objekt-leitung-check.ts
 */
import { readFileSync } from "node:fs";
import { dropLeadEverywhere, findSite, mayLeadSite, MAX_SITE_LEADS, setSiteLead, withoutLeads } from "../src/lib/site-leads";
import type { JobSite } from "../src/lib/types";

let bad = 0;
function step(name: string, ok: boolean, extra = "") {
  if (!ok) bad += 1;
  console.log(`${ok ? "ok  " : "NEIN"} ${name}${extra ? ` (${extra})` : ""}`);
}

const site = (id: string, name: string, leads?: string[]): JobSite => ({ id, name, lat: 48.1, lng: 11.5, radiusM: 200, ...(leads ? { leads } : {}) });
const firma = { ownerEmail: "chef@firma.de", sites: [site("a", "Praxis Dr. Sommer"), site("b", "Büro am Stadtpark", ["chef@firma.de"])] };
const admin = { email: "Anna@Firma.de", memberRole: "admin" };
const kraft = { email: "lena@firma.de", memberRole: "worker" };
const kunde = { email: "kunde@firma.de", memberRole: "client" };

// Wer darf
step("Inhaberin darf leiten", mayLeadSite(firma, { email: "CHEF@firma.de" }));
step("Admin darf leiten", mayLeadSite(firma, admin));
step("Kraft darf nicht leiten", !mayLeadSite(firma, kraft));
step("Auftraggeber darf nicht leiten", !mayLeadSite(firma, kunde));
step("Niemand ist niemand", !mayLeadSite(firma, null));

// Finden
step("Objekt über Kennung", findSite(firma.sites, { siteId: "b" })?.name === "Büro am Stadtpark");
step("Objekt über Namen, Groß und Klein egal", findSite(firma.sites, { site: " praxis dr. sommer " })?.id === "a");
step("Ohne Angabe nichts", findSite(firma.sites, {}) === undefined);

// Eintragen
let r = setSiteLead(firma, { siteId: "a" }, admin.email, true, admin);
step("Admin wird Leitung am Objekt", r.ok && r.changed && r.leads.join() === "anna@firma.de" && r.sites[0].leads?.join() === "anna@firma.de");
step("Das andere Objekt bleibt unberührt", r.ok && r.sites[1] === firma.sites[1]);
step("Die Vorlage wird nicht verändert", firma.sites[0].leads === undefined);
const mitAnna = r.ok ? { ...firma, sites: r.sites } : firma;
r = setSiteLead(mitAnna, { site: "Praxis Dr. Sommer" }, "anna@firma.de", true, admin);
step("Zweimal eintragen ändert nichts", r.ok && !r.changed && r.leads.length === 1);
r = setSiteLead(mitAnna, { siteId: "a" }, "chef@firma.de", true, { email: "chef@firma.de", memberRole: "admin" });
step("Zwei Leitungen an einem Objekt", r.ok && r.leads.join() === "anna@firma.de,chef@firma.de");

// Ablehnen
r = setSiteLead(firma, { siteId: "a" }, kraft.email, true, kraft);
step("Kraft wird abgelehnt (400)", !r.ok && r.status === 400);
r = setSiteLead(firma, { siteId: "a" }, kunde.email, true, kunde);
step("Auftraggeber wird abgelehnt (400)", !r.ok && r.status === 400);
r = setSiteLead(firma, { siteId: "a" }, "fremd@anders.de", true, null);
step("Fremde Person: 404", !r.ok && r.status === 404);
r = setSiteLead(firma, { siteId: "gibtsnicht" }, admin.email, true, admin);
step("Unbekanntes Objekt: 404", !r.ok && r.status === 404);
r = setSiteLead(firma, { siteId: "a" }, "  ", true, admin);
step("Ohne Adresse: 400", !r.ok && r.status === 400);
const voll = { ownerEmail: "chef@firma.de", sites: [site("a", "Voll", Array.from({ length: MAX_SITE_LEADS }, (_, i) => `a${i}@firma.de`))] };
r = setSiteLead(voll, { siteId: "a" }, admin.email, true, admin);
step(`Mehr als ${MAX_SITE_LEADS} Leitungen: 400`, !r.ok && r.status === 400);

// Austragen
r = setSiteLead(mitAnna, { siteId: "a" }, "ANNA@firma.de", false, null);
step("Austragen geht auch ohne Mitgliedschaft, das Feld verschwindet", r.ok && r.changed && r.leads.length === 0 && !("leads" in r.sites[0]));
r = setSiteLead(firma, { siteId: "a" }, admin.email, false, admin);
step("Austragen, wer nie drin stand, ändert nichts", r.ok && !r.changed);

// Zugang beendet
const beide = { ownerEmail: "chef@firma.de", sites: [site("a", "A", ["anna@firma.de", "chef@firma.de"]), site("b", "B", ["anna@firma.de"]), site("c", "C")] };
const ohne = dropLeadEverywhere(beide.sites, "Anna@firma.de");
step("Wer geht, steht nirgends mehr", Boolean(ohne) && ohne![0].leads?.join() === "chef@firma.de" && !("leads" in ohne![1]) && ohne![2] === beide.sites[2]);
step("Nichts zu ändern: null", dropLeadEverywhere(beide.sites, "niemand@firma.de") === null);

// Auftraggeber
const blank = withoutLeads(site("a", "A", ["anna@firma.de"]));
step("Auftraggeber sehen die Adressen der Leitungen nicht", !("leads" in blank) && blank.name === "A");

// Die Route prüft Rechte, bevor sie die Regel anwendet, und die Einladung trägt die Leitung ein.
const route = readFileSync(new URL("../src/app/api/company/route.ts", import.meta.url), "utf8");
const block = route.slice(route.indexOf('if (action === "site.leads")'), route.indexOf('if (action === "site.update")'));
step("Route: nur wer die Firma führt", block.includes('user.role !== "lead"') && block.includes("adminCompanyOf(me)"));
step("Route: Mitglied wird aus Sicht der Firma gelesen", block.includes("findMember(email, company.id)") && block.includes("setSiteLead("));
step("Route: Auftraggeber bekommen keine Leitungen", route.includes("ownSites(me, company.sites).map(withoutLeads)"));
step("Route: Entfernen räumt die Leitungen auf", route.includes("dropLeadEverywhere(company.sites, email)"));
const invites = readFileSync(new URL("../src/lib/invites.ts", import.meta.url), "utf8");
step("Einladung: nur die persönliche Admin-Einladung trägt am Objekt ein", invites.includes('memberRole === "admin" && personal && invite.site'));

console.log(bad ? `${bad} falsch` : "alles richtig");
process.exit(bad ? 1 : 0);
