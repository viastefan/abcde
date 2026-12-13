/**
 * Kunden / Auftraggeber einer Firma (Daten-Übernahme, 13.12.2026):
 * Firmenname, Ansprechpartner, Kontakt, Adresse. Objekte verweisen über
 * JobSite.customerId auf ihren Kunden. Ein Datensatz je Kunde.
 */
import { deleteJson, getJson, listJson, putJson } from "./store";

export type Customer = {
  id: string;
  companyId: string;
  name: string;
  contact?: string;
  email?: string;
  phone?: string;
  street?: string;
  zip?: string;
  city?: string;
  importBatchId?: string;
  createdAt: string;
  updatedAt?: string;
};

export const customerPrefix = (companyId: string) => `tmax/customers/${companyId}/`;
export const customerPath = (companyId: string, id: string) => `${customerPrefix(companyId)}${id}.json`;

export async function listCustomers(companyId: string): Promise<Customer[]> {
  const all = await listJson<Customer>(customerPrefix(companyId));
  return all.sort((a, b) => a.name.localeCompare(b.name, "de"));
}

export async function getCustomer(companyId: string, id: string): Promise<Customer | null> {
  if (!/^[a-zA-Z0-9-]+$/.test(id)) return null;
  return getJson<Customer>(customerPath(companyId, id));
}

export async function saveCustomer(c: Customer): Promise<void> {
  await putJson(customerPath(c.companyId, c.id), c);
}

export async function deleteCustomer(companyId: string, id: string): Promise<void> {
  await deleteJson(customerPath(companyId, id));
}
