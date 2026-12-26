import { randomUUID } from "crypto";
import { recordAudit } from "@/lib/audit";
import { formSubmissionPath, formTemplatePath } from "@/lib/forms";
import { notifyUser } from "@/lib/notify";
import { getJson, putJson } from "@/lib/store";
import type { Company, FormSubmission, FormTemplate, StoredUser } from "@/lib/types";
import { cleanText, type Outcome } from "./shared";

/** Formular einreichen: aus der App, über Nello und über die eigene KI (Konnektor) derselbe Weg. */
export async function submitForm(me: StoredUser, company: Company, body: Record<string, unknown>): Promise<Outcome> {
  const templateId = String(body.templateId || "");
  const template = templateId
    ? await getJson<FormTemplate>(formTemplatePath(company.id, templateId))
    : null;
  if (!template || !template.active) {
    return { status: 404, data: { error: "Vorlage nicht gefunden oder deaktiviert." } };
  }
  const rawValues = (body.values && typeof body.values === "object" ? body.values : {}) as Record<string, unknown>;
  const values: Record<string, string> = {};
  for (const field of template.fields) {
    const raw = rawValues[field.id];
    if (field.type === "checkbox") {
      values[field.id] = raw === true || raw === "true" || raw === "Ja" ? "Ja" : "Nein";
      continue;
    }
    const v = cleanText(raw, 1000) || "";
    if (field.required && !v) {
      return { status: 400, data: { error: `„${field.label}" ist ein Pflichtfeld.` } };
    }
    if (field.type === "select" && v && field.options && !field.options.includes(v)) {
      return { status: 400, data: { error: `„${field.label}": Auswahl ungültig.` } };
    }
    values[field.id] = v;
  }
  const submission: FormSubmission = {
    id: randomUUID(),
    companyId: company.id,
    templateId: template.id,
    templateName: template.name,
    byEmail: me.email.toLowerCase(),
    byName: me.name,
    site: cleanText(body.site, 120),
    values,
    createdAt: new Date().toISOString(),
  };
  await putJson(formSubmissionPath(company.id, submission.id), submission);
  await recordAudit({
    actorEmail: me.email,
    actorName: me.name,
    targetEmail: me.email,
    action: "form.submit",
    summary: `Formular eingereicht: „${template.name}"${submission.site ? ` · Objekt ${submission.site}` : ""}`,
  });
  if (company.ownerEmail !== me.email.toLowerCase()) {
    await notifyUser({
      userEmail: company.ownerEmail,
      companyId: company.id,
      kind: "form.submitted",
      title: `Formular eingereicht: ${template.name}`,
      body: `${me.name} hat „${template.name}" ausgefüllt${submission.site ? ` · Objekt: ${submission.site}` : ""}.`,
    });
  }
  return { status: 201, data: { submission } };
}
