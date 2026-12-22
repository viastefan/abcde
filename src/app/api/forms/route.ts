import { randomUUID } from "crypto";
import { clientStop } from "@/lib/client-gate";
import { NextResponse } from "next/server";
import { recordAudit } from "@/lib/audit";
import { findUser } from "@/lib/auth";
import { companyOfUser } from "@/lib/company";
import {
  BUILTIN_FORM_TEMPLATES,
  formSubmissionPath,
  formTemplatePath,
  listFormSubmissions,
  listFormTemplates,
} from "@/lib/forms";
import { notifyUser } from "@/lib/notify";
import { currentUser } from "@/lib/session";
import { deleteJson, getJson, putJson } from "@/lib/store";
import type { FormField, FormFieldType, FormSubmission, FormTemplate } from "@/lib/types";

function cleanText(value: unknown, max: number): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, max) : undefined;
}

const FIELD_TYPES: FormFieldType[] = ["text", "textarea", "number", "checkbox", "select"];

function cleanFields(value: unknown): FormField[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const fields: FormField[] = [];
  for (const raw of value.slice(0, 25)) {
    if (!raw || typeof raw !== "object") continue;
    const r = raw as { label?: unknown; type?: unknown; options?: unknown; required?: unknown };
    const label = cleanText(r.label, 120);
    const type = FIELD_TYPES.includes(r.type as FormFieldType) ? (r.type as FormFieldType) : undefined;
    if (!label || !type) continue;
    let options: string[] | undefined;
    if (type === "select") {
      const rawOptions = Array.isArray(r.options)
        ? r.options
        : typeof r.options === "string"
          ? r.options.split(",")
          : [];
      options = rawOptions.map((o) => String(o).trim().slice(0, 60)).filter(Boolean).slice(0, 12);
      if (!options.length) continue;
    }
    fields.push({ id: randomUUID(), label, type, options, required: Boolean(r.required) });
  }
  return fields.length ? fields : undefined;
}

async function context() {
  const session = await currentUser();
  if (!session) return { error: NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 }) };
  const me = await findUser(session.email);
  if (!me) return { error: NextResponse.json({ error: "Dein Konto wurde nicht gefunden. Bitte melde dich neu an." }, { status: 404 }) };
  const company = await companyOfUser(me);
  return { session, me, company };
}

/** Vorlagen (Firma + Start-Katalog) und Einreichungen (Admin: alle, sonst eigene). */
export async function GET() {
  const ctx = await context();
  if ("error" in ctx) return ctx.error;
  const { me, company } = ctx;
  if (!company) return NextResponse.json({ company: null, templates: [], builtins: [], submissions: [] });
  const templates = await listFormTemplates(company.id);
  const all = await listFormSubmissions(company.id);
  const submissions =
    me.role === "lead" ? all : all.filter((s) => s.byEmail.toLowerCase() === me.email.toLowerCase());
  return NextResponse.json({
    company: { id: company.id, name: company.name },
    me: { email: me.email, name: me.name, role: me.role },
    templates,
    builtins: BUILTIN_FORM_TEMPLATES.map((b) => ({
      ...b,
      adopted: templates.some((t) => t.builtinKey === b.key),
    })),
    submissions,
  });
}

export async function POST(req: Request) {
  const ctx = await context();
  if ("error" in ctx) return ctx.error;
  const { me, company } = ctx;
  if (!company) {
    return NextResponse.json(
      { error: "Formulare laufen über deine Firma — tritt zuerst einer bei oder lege eine an." },
      { status: 400 },
    );
  }
  // Auftraggeber gehören nicht zum Team (lib/client-gate).
  const stop = clientStop(me, company);
  if (stop) return stop;
  const body = await req.json().catch(() => ({}));
  const action = String(body.action || "");

  if (action === "template" || action === "adopt") {
    if (me.role !== "lead") return NextResponse.json({ error: "Das darf nur die Leitung." }, { status: 403 });
    let template: FormTemplate;
    if (action === "adopt") {
      const builtin = BUILTIN_FORM_TEMPLATES.find((b) => b.key === String(body.builtinKey || ""));
      if (!builtin) return NextResponse.json({ error: "Start-Vorlage nicht gefunden." }, { status: 404 });
      const existing = await listFormTemplates(company.id);
      if (existing.some((t) => t.builtinKey === builtin.key)) {
        return NextResponse.json({ error: "Diese Vorlage ist bereits übernommen." }, { status: 400 });
      }
      template = {
        id: randomUUID(),
        companyId: company.id,
        name: builtin.name,
        description: builtin.description,
        fields: builtin.fields.map((f) => ({ ...f, id: randomUUID() })),
        active: true,
        builtinKey: builtin.key,
        createdBy: me.email.toLowerCase(),
        createdAt: new Date().toISOString(),
      };
    } else {
      const name = cleanText(body.name, 120);
      const fields = cleanFields(body.fields);
      if (!name || !fields) {
        return NextResponse.json({ error: "Name und mindestens ein Feld werden gebraucht." }, { status: 400 });
      }
      template = {
        id: randomUUID(),
        companyId: company.id,
        name,
        description: cleanText(body.description, 300),
        fields,
        active: true,
        createdBy: me.email.toLowerCase(),
        createdAt: new Date().toISOString(),
      };
    }
    await putJson(formTemplatePath(company.id, template.id), template);
    await recordAudit({
      actorEmail: me.email,
      actorName: me.name,
      targetEmail: me.email,
      action: "form.template",
      summary: `Formular-Vorlage angelegt: „${template.name}" (${template.fields.length} Felder)`,
    });
    return NextResponse.json({ template }, { status: 201 });
  }

  if (action === "submit") {
    const templateId = String(body.templateId || "");
    const template = templateId
      ? await getJson<FormTemplate>(formTemplatePath(company.id, templateId))
      : null;
    if (!template || !template.active) {
      return NextResponse.json({ error: "Vorlage nicht gefunden oder deaktiviert." }, { status: 404 });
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
        return NextResponse.json({ error: `„${field.label}" ist ein Pflichtfeld.` }, { status: 400 });
      }
      if (field.type === "select" && v && field.options && !field.options.includes(v)) {
        return NextResponse.json({ error: `„${field.label}": Auswahl ungültig.` }, { status: 400 });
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
    return NextResponse.json({ submission }, { status: 201 });
  }

  return NextResponse.json({ error: "Das hat nicht geklappt. Bitte aktualisiere die App und versuche es noch einmal." }, { status: 400 });
}

/** Vorlage aktivieren/deaktivieren oder löschen (Admin). */
export async function PATCH(req: Request) {
  const ctx = await context();
  if ("error" in ctx) return ctx.error;
  const { me, company } = ctx;
  if (!company) return NextResponse.json({ error: "Du bist noch in keiner Firma." }, { status: 400 });
  if (me.role !== "lead") return NextResponse.json({ error: "Das darf nur die Leitung." }, { status: 403 });
  const body = await req.json().catch(() => ({}));
  const id = String(body.id || "");
  if (!id) return NextResponse.json({ error: "Vorlage fehlt." }, { status: 400 });
  const template = await getJson<FormTemplate>(formTemplatePath(company.id, id));
  if (!template) return NextResponse.json({ error: "Vorlage nicht gefunden." }, { status: 404 });
  const action = String(body.action || "");
  if (action === "delete") {
    await deleteJson(formTemplatePath(company.id, id));
    return NextResponse.json({ ok: true });
  }
  if (action === "active") {
    const updated = { ...template, active: Boolean(body.active) };
    await putJson(formTemplatePath(company.id, id), updated);
    return NextResponse.json({ template: updated });
  }
  return NextResponse.json({ error: "Das hat nicht geklappt. Bitte aktualisiere die App und versuche es noch einmal." }, { status: 400 });
}
