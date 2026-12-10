/**
 * Formulare (Bündel 3): Der Admin legt Vorlagen an oder übernimmt die
 * mitgelieferten Reinigungs-Start-Vorlagen; Arbeitskräfte füllen sie
 * aus und sehen ihre Einreichungen, der Admin sieht alle — je Objekt
 * und Person nachvollziehbar.
 */
import { listJson } from "./store";
import type { FormField, FormSubmission, FormTemplate } from "./types";

export const formTemplatePath = (companyId: string, id: string) =>
  `tmax/forms/templates/${companyId}/${id}.json`;
export const formTemplatePrefix = (companyId: string) => `tmax/forms/templates/${companyId}/`;
export const formSubmissionPath = (companyId: string, id: string) =>
  `tmax/forms/submissions/${companyId}/${id}.json`;
export const formSubmissionPrefix = (companyId: string) => `tmax/forms/submissions/${companyId}/`;

/** Vorlagen einer Firma (aktive zuerst, dann nach Name). */
export async function listFormTemplates(companyId: string): Promise<FormTemplate[]> {
  const all = await listJson<FormTemplate>(formTemplatePrefix(companyId));
  return all.sort((a, b) => Number(b.active) - Number(a.active) || a.name.localeCompare(b.name));
}

/** Einreichungen einer Firma, neueste zuerst. */
export async function listFormSubmissions(companyId: string): Promise<FormSubmission[]> {
  const all = await listJson<FormSubmission>(formSubmissionPrefix(companyId));
  return all.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** Mitgelieferte Start-Vorlagen für Reinigungsbetriebe (ohne Firmen-Bezug). */
export type BuiltinFormTemplate = {
  key: string;
  name: string;
  description: string;
  fields: Omit<FormField, "id">[];
};

export const BUILTIN_FORM_TEMPLATES: BuiltinFormTemplate[] = [
  {
    key: "uebergabeprotokoll",
    name: "Übergabeprotokoll",
    description: "Zustand eines Objekts bei Übernahme oder Wechsel festhalten.",
    fields: [
      { label: "Objekt", type: "text", required: true },
      { label: "Übernommen von", type: "text" },
      { label: "Schlüssel erhalten", type: "checkbox" },
      { label: "Zustand bei Übernahme", type: "select", options: ["Sehr gut", "Gut", "Mängel vorhanden"], required: true },
      { label: "Auffälligkeiten / Mängel", type: "textarea" },
      { label: "Zählerstand / Sonstiges", type: "text" },
    ],
  },
  {
    key: "schadensmeldung",
    name: "Schadensmeldung",
    description: "Schaden am Objekt melden — was, wo, wie dringend.",
    fields: [
      { label: "Objekt", type: "text", required: true },
      { label: "Bereich / Raum", type: "text", required: true },
      { label: "Was ist kaputt?", type: "textarea", required: true },
      { label: "Dringlichkeit", type: "select", options: ["Normal", "Wichtig", "Dringend — Sicherheit"], required: true },
      { label: "Foto gemacht (liegt in der Session-Story)", type: "checkbox" },
    ],
  },
  {
    key: "material-checkliste",
    name: "Material-Checkliste",
    description: "Bestand auf dem Objekt prüfen — was ist da, was fehlt.",
    fields: [
      { label: "Objekt", type: "text", required: true },
      { label: "Reinigungsmittel vorhanden", type: "checkbox" },
      { label: "Tücher / Mopps vorhanden", type: "checkbox" },
      { label: "Müllbeutel vorhanden", type: "checkbox" },
      { label: "Was fehlt?", type: "textarea" },
    ],
  },
];
