import { findUser } from "@/lib/auth";
import { companyOfUser } from "@/lib/company";
import { incidentPath } from "@/lib/incidents";
import { currentUser } from "@/lib/session";
import { getJson } from "@/lib/store";
import { INCIDENT_KIND_LABELS, INCIDENT_STATUS_LABELS, type Incident } from "@/lib/types";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const CARE: Record<string, string> = { keine: "keine", erstehilfe: "Erste Hilfe vor Ort", arzt: "Arzt", krankenhaus: "Krankenhaus" };
const SEV: Record<string, string> = { leicht: "leicht", mittel: "mittel", schwer: "schwer" };
const when = (iso: string) => new Date(iso).toLocaleString("de-DE", { timeZone: "Europe/Berlin", dateStyle: "full", timeStyle: "short" });

/**
 * Druckbarer Bericht zu einer Meldung (Leitung, und die meldende Person selbst) — zum Weitergeben an die Versicherung
 * oder als PDF speichern (Drucken → „Als PDF sichern"). Die App dokumentiert nur und gibt keine Rechtsauskunft.
 */
export async function GET(req: Request) {
  const session = await currentUser();
  const me = session ? await findUser(session.email) : null;
  const company = me ? await companyOfUser(me) : null;
  const id = new URL(req.url).searchParams.get("id") || "";
  const i = me && company && id ? await getJson<Incident>(incidentPath(company.id, id)) : null;
  if (!me || !company || !i || (me.role !== "lead" && i.userEmail.toLowerCase() !== me.email.toLowerCase())) {
    return new Response("Meldung nicht gefunden.", { status: 404 });
  }
  const row = (k: string, v?: string) => (v ? `<tr><th>${esc(k)}</th><td>${esc(v).replace(/\n/g, "<br>")}</td></tr>` : "");
  const html = `<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(INCIDENT_KIND_LABELS[i.kind])} – ${esc(i.userName)}</title>
<style>body{font:15px/1.5 -apple-system,Segoe UI,Roboto,sans-serif;color:#091a15;max-width:760px;margin:32px auto;padding:0 20px}h1{font-size:24px;margin:0 0 4px}p.s{color:#586f69;margin:0 0 22px}table{border-collapse:collapse;width:100%}th,td{text-align:left;vertical-align:top;padding:9px 10px;border-bottom:1px solid #e3ebeb}th{width:210px;color:#586f69;font-weight:600}.ph{display:grid;grid-template-columns:repeat(2,1fr);gap:10px;margin-top:22px}.ph img{width:100%;border-radius:8px;border:1px solid #e3ebeb}small{display:block;margin-top:26px;color:#7a8196}button{margin-bottom:18px;padding:10px 16px;border-radius:999px;border:0;background:#14223f;color:#fff;font:600 14px inherit;cursor:pointer}@media print{button{display:none}body{margin:0}}</style></head><body>
<button onclick="window.print()">Drucken / Als PDF sichern</button>
<h1>${esc(INCIDENT_KIND_LABELS[i.kind])}</h1><p class="s">${esc(company.name)} · Meldung vom ${esc(when(i.createdAt))}</p>
<table>
${row("Betroffene Person", i.userName)}
${row("Zeitpunkt", when(i.occurredAt))}
${row("Objekt", i.siteName)}
${row("Ort genauer", i.place)}
${row("Was ist passiert?", i.description)}
${row("Verletzung", i.injury)}
${row("Schwere (Selbsteinschätzung)", SEV[i.severity])}
${row("Versorgung", CARE[i.care] + (i.careName ? ` – ${i.careName}` : ""))}
${row("Arbeitsunfähig", i.unfit ? "ja" : "nein / nicht angegeben")}
${row("Zeugen", i.witnesses)}
${row("Krankenkasse / Berufsgenossenschaft", i.insurance)}
${row("Stand", INCIDENT_STATUS_LABELS[i.status])}
${row("Notiz der Leitung", i.adminNote)}
</table>
${i.photos?.length ? `<div class="ph">${i.photos.map((p) => `<img src="${esc(p)}" alt="Foto">`).join("")}</div>` : ""}
<small>Erstellt mit Stundello aus den Angaben der meldenden Person. Die App dokumentiert nur; ob und wie der Fall der Berufsgenossenschaft oder Versicherung gemeldet wird, entscheidet die Leitung mit dem Versicherer.</small>
</body></html>`;
  return new Response(html, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });
}
