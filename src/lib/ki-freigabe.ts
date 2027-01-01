/**
 * Einträge über die eigene KI: sofort oder erst nach Freigabe (Stefan, 26.12.2026, 10:13: „ohne oder mit Freigabe, je nach
 * Einstellung"). Jede Person wählt für sich. Die Leitung kann für alle im Betrieb „erst freigeben" verlangen, dann gilt das.
 * Mit Freigabe wird nichts ausgeführt: der Wunsch liegt in der App, bis die Person ihn bestätigt oder verwirft.
 */
import { randomUUID } from "crypto";
import { MORE_TITLES } from "./mcp/titel";
import { notifyUser } from "./notify";
import { getJson, listJson, putJson, updateJson } from "./store";

export type KiMode = "sofort" | "freigabe";
type Setting = { mode: KiMode; updatedAt: string };
export type KiWish = {
  id: string; companyId: string; userEmail: string; tool: string; args: Record<string, unknown>;
  /** Was eingetragen werden soll, in Worten. */
  title: string; lines: string[];
  clientKey: string; client: string; tokenId?: string;
  status: "wartet" | "eingetragen" | "verworfen" | "fehler"; createdAt: string; decidedAt?: string; result?: string;
};

const enc = (e: string) => encodeURIComponent(e.toLowerCase());
const settingPath = (companyId: string, who: string) => `tmax/ki-modus/${companyId}/${who}.json`;
const wishPrefix = (companyId: string, email: string) => `tmax/ki-wartet/${companyId}/${enc(email)}/`;
const wishPath = (companyId: string, email: string, id: string) => `${wishPrefix(companyId, email)}${id}.json`;
const ALL = "_alle";
/** So lange liegt ein Wunsch, danach verfällt er. */
const DAYS = 14;

export async function kiModes(companyId: string, email: string): Promise<{ own: KiMode; company: KiMode; effective: KiMode }> {
  const [own, all] = await Promise.all([getJson<Setting>(settingPath(companyId, enc(email))), getJson<Setting>(settingPath(companyId, ALL))]);
  const o = own?.mode === "freigabe" ? "freigabe" : "sofort", c = all?.mode === "freigabe" ? "freigabe" : "sofort";
  return { own: o, company: c, effective: o === "freigabe" || c === "freigabe" ? "freigabe" : "sofort" };
}
export async function setKiMode(companyId: string, email: string | null, mode: KiMode): Promise<void> {
  await putJson(settingPath(companyId, email ? enc(email) : ALL), { mode, updatedAt: new Date().toISOString() } satisfies Setting);
}

const NAMES: Record<string, string> = {
  ...MORE_TITLES,
  schifta_correction_create: "Zeit nachtragen", schifta_complaint_create: "Beanstandung melden", schifta_material_order: "Material melden", schifta_form_submit: "Formular einreichen",
  schifta_absence_request: "Abwesenheit beantragen", schifta_note_create: "Notiz anlegen", schifta_task_create: "Aufgabe anlegen", schifta_schedule_create: "Schicht planen", schifta_schedule_move: "Schicht verschieben",
  schifta_chat_send: "Nachricht senden", schifta_announcement_create: "Ansage senden", schifta_rooms_set: "Räume ordnen", schifta_team_invite: "Person einladen", schifta_site_create: "Objekt anlegen", schifta_import: "Liste übernehmen", schifta_report_create: "Kunden-Bericht erstellen",
  schifta_plan_propose: "Plan vorschlagen", schifta_plan_auto: "Plan erstellen", schifta_busy_set: "Belegte Zeit eintragen", schifta_busy_clear: "Belegte Zeit löschen",
};
const LABELS: Record<string, string> = {
  date: "Tag", from: "Von", to: "Bis", startTime: "Beginn", endTime: "Ende", breakMinutes: "Pause", siteName: "Objekt", site: "Objekt", name: "Name", title: "Titel", text: "Text", note: "Notiz", reason: "Grund", room: "Raum",
  kind: "Art", forEmail: "Für", toEmail: "An", email: "E-Mail", assigneeEmail: "Für", items: "Artikel", areas: "Bereiche", address: "Adresse", urgent: "Dringend", message: "Nachricht", month: "Monat", values: "Antworten", body: "Text", sites: "Objekte", people: "Personen", options: "Antworten", important: "Wichtig", until: "Gültig bis",
};
const day = (v: string) => (/^\d{4}-\d{2}-\d{2}$/.test(v) ? `${v.slice(8)}.${v.slice(5, 7)}.${v.slice(0, 4)}` : v);
const say = (v: unknown): string => {
  if (typeof v === "string") return day(v.trim());
  if (typeof v === "number") return String(v);
  if (typeof v === "boolean") return v ? "Ja" : "Nein";
  if (Array.isArray(v)) return v.slice(0, 20).map((x) => (x && typeof x === "object" ? [(x as { qty?: string }).qty, (x as { label?: string; name?: string; title?: string }).label || (x as { name?: string }).name || (x as { title?: string }).title].filter(Boolean).join(" ") : say(x))).filter(Boolean).join(", ") + (v.length > 20 ? ` und ${v.length - 20} weitere` : "");
  if (v && typeof v === "object") return Object.values(v as Record<string, unknown>).map(say).filter(Boolean).join(", ");
  return "";
};
/** Der Wunsch in Worten, jede Angabe in einer Zeile. Unbekannte Angaben stehen mit ihrem Namen da: nichts bleibt verborgen. */
export function describeWish(tool: string, args: Record<string, unknown>): { title: string; lines: string[] } {
  const lines = Object.entries(args).flatMap(([k, v]) => { const t = say(v).slice(0, 400); return t && !["templateId", "id", "consent", "entryId", "taskId", "deviceId", "keyId", "complaintId", "ratingId", "noteId", "orderId", "contractId"].includes(k) ? [`${LABELS[k] || k}: ${t}`] : []; });
  return { title: NAMES[tool] || tool.replace(/^schifta_/, "").replace(/_/g, " "), lines };
}

export async function addWish(input: Omit<KiWish, "id" | "status" | "createdAt" | "title" | "lines"> & { about?: string }): Promise<KiWish> {
  const { about, ...rest } = input, told = describeWish(input.tool, input.args);
  const wish: KiWish = { ...rest, ...told, lines: about ? [about, ...told.lines] : told.lines, id: randomUUID(), status: "wartet", createdAt: new Date().toISOString() };
  await putJson(wishPath(input.companyId, input.userEmail, wish.id), wish);
  await notifyUser({ userEmail: input.userEmail, companyId: input.companyId, kind: "ki.wartet", title: `${input.client} möchte etwas eintragen`, body: `${wish.title}${wish.lines.length ? `: ${wish.lines.slice(0, 3).join(", ")}` : ""}` }).catch(() => undefined);
  return wish;
}
export async function openWishes(companyId: string, email: string): Promise<KiWish[]> {
  const old = new Date(Date.now() - DAYS * 86_400_000).toISOString();
  return (await listJson<KiWish>(wishPrefix(companyId, email))).filter((w) => w.status === "wartet" && w.createdAt > old).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}
/** Nimmt den Wunsch genau einmal aus der Warteschlange: ein zweiter Tipp findet nichts mehr. */
export async function takeWish(companyId: string, email: string, id: string, status: "eingetragen" | "verworfen"): Promise<KiWish | null> {
  if (!/^[\w-]{1,64}$/.test(id)) return null;
  let taken: KiWish | null = null;
  await updateJson<KiWish>(wishPath(companyId, email, id), (cur) => {
    taken = cur && cur.status === "wartet" ? cur : null;
    return taken ? { ...taken, status, decidedAt: new Date().toISOString() } : cur ?? undefined;
  });
  return taken;
}
export async function noteWish(w: KiWish, ok: boolean, result: string): Promise<void> {
  await updateJson<KiWish>(wishPath(w.companyId, w.userEmail, w.id), (cur) => (cur ? { ...cur, status: ok ? "eingetragen" : "fehler", result: result.slice(0, 300) } : undefined));
}
