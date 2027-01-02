/**
 * Leitung am Objekt über eine Einladung (src/lib/invites.ts): Nimmt eine eingeladene Leitung an und kam die Einladung aus einem
 * Objekt, steht sie danach dort als Leitung. Ein offener Team-Link oder eine Einladung als Mitarbeit trägt nie eine Leitung ein.
 * Läuft ohne Server gegen einen leeren Dateispeicher. Aufruf: npx tsx scripts/objekt-leitung-einladung-check.ts
 */
import { mkdtempSync, rmSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";

const dir = mkdtempSync(join(tmpdir(), "objekt-leitung-"));
Object.assign(process.env, { SCHIFTA_DATA_BACKEND: "file", SCHIFTA_DATA_DIR: dir, AUTH_SECRET: "testtesttesttesttesttesttesttest" });

let bad = 0;
const check = (ok: boolean, what: string, extra = "") => { console.log((ok ? "ok    " : "FEHLT ") + what + (!ok && extra ? ` (${extra})` : "")); if (!ok) bad++; };

async function main() {
  const { saveUser, findUser } = await import("../src/lib/auth");
  const { createCompany, companyById, mergeCompany, adminCompanyOf, findMember } = await import("../src/lib/company");
  const { createInvite, acceptInvite } = await import("../src/lib/invites");
  const { setSiteLead } = await import("../src/lib/site-leads");
  const user = (name: string, email: string, role: "lead" | "solo") => ({ id: email, name, email, role, createdAt: new Date().toISOString() });

  const chef = user("Clara Chefin", "chef@test.local", "lead");
  const anna = user("Anna Admin", "anna@test.local", "solo");
  const lena = user("Lena Kraft", "lena@test.local", "solo");
  for (const u of [chef, anna, lena]) await saveUser(u as never);

  let firma = await createCompany(chef as never, "Glanz und Gloria");
  firma = await mergeCompany(firma, { ...firma, sites: [
    { id: "a", name: "Praxis Sommer", lat: 48.5, lng: 12.1, radiusM: 200 },
    { id: "b", name: "Büro am Park", lat: 48.6, lng: 12.2, radiusM: 200 },
  ] });
  const von = { email: chef.email, name: chef.name };

  // Mitarbeit aus einem Objekt heraus: keine Leitung.
  const teamInvite = await createInvite(firma, "worker", von, lena.email, "Praxis Sommer");
  const joined = await acceptInvite((await findUser(lena.email))!, teamInvite.token);
  let now = (await companyById(firma.id))!;
  check(joined.ok === true, "Kraft nimmt die Einladung an");
  check(!(now.sites || []).some((s) => (s.leads || []).length), "Einladung als Mitarbeit trägt keine Leitung ein", JSON.stringify(now.sites));

  // Leitung aus einem Objekt heraus: steht danach genau dort.
  const adminInvite = await createInvite(firma, "admin", von, anna.email, "Praxis Sommer");
  const taken = await acceptInvite((await findUser(anna.email))!, adminInvite.token);
  now = (await companyById(firma.id))!;
  check(taken.ok === true && taken.memberRole === "admin", "Eingeladene Leitung nimmt an", JSON.stringify(taken));
  check((now.sites || []).find((s) => s.id === "a")?.leads?.join() === "anna@test.local", "Sie steht am Objekt der Einladung als Leitung", JSON.stringify(now.sites));
  check(!(now.sites || []).find((s) => s.id === "b")?.leads, "Das andere Objekt bleibt ohne Leitung");
  const annaNow = (await findUser(anna.email))!;
  check((await adminCompanyOf(annaNow))?.id === firma.id, "Ihr Recht kommt aus der Rolle: sie führt die Firma mit");

  // Fremde Adresse: die Admin-Einladung gilt nur der eingeladenen Person.
  const fremd = user("Fritz Fremd", "fritz@test.local", "solo");
  await saveUser(fremd as never);
  const zweite = await createInvite(firma, "admin", von, "wer-anders@test.local", "Büro am Park");
  const falsch = await acceptInvite((await findUser(fremd.email))!, zweite.token);
  now = (await companyById(firma.id))!;
  check(falsch.ok === false, "Fremdes Konto kann eine Admin-Einladung nicht annehmen");
  check(!(now.sites || []).find((s) => s.id === "b")?.leads, "Und steht auch an keinem Objekt");

  // Die Regel mit echten Mitgliedern aus dem Speicher: Kraft nein, Leitung ja.
  const alsKraft = await findMember(lena.email, firma.id);
  const alsAdmin = await findMember(anna.email, firma.id);
  const nein = setSiteLead(now, { siteId: "b" }, lena.email, true, alsKraft ? { email: alsKraft.email, memberRole: alsKraft.memberRole } : null);
  check(!nein.ok && nein.status === 400, "Eine Kraft lässt sich nicht als Leitung eintragen");
  const ja = setSiteLead(now, { siteId: "b" }, anna.email, true, alsAdmin ? { email: alsAdmin.email, memberRole: alsAdmin.memberRole } : null);
  check(ja.ok && ja.leads.join() === "anna@test.local", "Die Leitung lässt sich an einem zweiten Objekt eintragen");
}

main().then(() => { rmSync(dir, { recursive: true, force: true }); console.log(bad ? `${bad} Fehler` : "Alles richtig"); process.exit(bad ? 1 : 0); })
  .catch((e) => { rmSync(dir, { recursive: true, force: true }); console.error(e); process.exit(1); });
