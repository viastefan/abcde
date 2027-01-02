/** Speicher zu `ki-rechte.ts`: je Firma und Person eine kleine Datei mit dem, was für ihre verbundenen KIs ausgeschaltet ist. */
import { KI_CLIENTS, rightsOf, stoppedBy, withRight, type KiGroup, type KiRights, type KiRightsFile } from "./ki-rechte";
import { getJson, updateJson } from "./store";

const path = (companyId: string, email: string) => `tmax/ki-rechte/${companyId}/${encodeURIComponent(email.toLowerCase())}.json`;

export async function kiRights(companyId: string, email: string): Promise<Record<string, KiRights>> {
  const file = await getJson<KiRightsFile>(path(companyId, email));
  return Object.fromEntries(KI_CLIENTS.map((c) => [c, rightsOf(file, c)]));
}

/** Vor jedem Werkzeug im Konnektor: der Bereich, der es sperrt, sonst null. Ein Lesefehler sperrt (lieber einmal zu streng). */
export async function kiStop(companyId: string, email: string, client: string, tool: string, readOnly: boolean): Promise<KiGroup | null> {
  return stoppedBy(await getJson<KiRightsFile>(path(companyId, email)), client, tool, readOnly);
}

export async function setKiRight(companyId: string, email: string, client: string, group: KiGroup, on: boolean): Promise<Record<string, KiRights>> {
  const next = await updateJson<KiRightsFile>(path(companyId, email), (cur) => withRight(cur, client, group, on));
  return Object.fromEntries(KI_CLIENTS.map((c) => [c, rightsOf(next, c)]));
}
