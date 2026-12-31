import { randomUUID } from "crypto";
import { companyMembers, leadsCompany } from "@/lib/company";
import { complaintPath } from "@/lib/complaints";
import { notifyUser } from "@/lib/notify";
import { putJson } from "@/lib/store";
import type { Company, Complaint, StoredUser } from "@/lib/types";
import { cleanText, type Outcome } from "./shared";

const same = (a?: string, b?: string) => Boolean(a && b && a.toLowerCase() === b.toLowerCase());
const lean = ({ photos, ...rest }: Complaint) => ({ ...rest, photoCount: photos?.length || 0 });

export async function leadMails(company: { id: string; ownerEmail: string }): Promise<string[]> {
  const members = await companyMembers(company.id);
  return [...new Set([company.ownerEmail.toLowerCase(), ...members.filter((m) => m.role === "lead").map((m) => m.email.toLowerCase())])];
}

/** Beanstandung anlegen: aus der App, über Nello und über die eigene KI (Konnektor) derselbe Weg. */
export async function submitComplaint(me: StoredUser, company: Company, body: Record<string, unknown>): Promise<Outcome> {
  const text = cleanText(body.text, 1500);
  if (!text) return { status: 400, data: { error: "Beschreibe kurz, was nicht in Ordnung ist." } };
  const lead = leadsCompany(me, company);
  const want = cleanText(body.siteName, 120)?.toLowerCase();
  const siteName = want ? (company.sites || []).find((s) => s.name.trim().toLowerCase() === want)?.name : undefined;
  const photos = (Array.isArray(body.photos) ? body.photos : [])
    .filter((p: unknown): p is string => typeof p === "string" && p.startsWith("data:image/") && p.length <= 2_500_000)
    .slice(0, 3);
  // Zuteilen kann nur die Leitung, und nur an jemanden aus dem eigenen Team.
  const wanted = lead ? cleanText(body.assigneeEmail, 200)?.toLowerCase() : undefined;
  const assignee = wanted ? (await companyMembers(company.id)).find((m) => same(m.email, wanted) && m.memberRole !== "client") : undefined;
  if (wanted && !assignee) return { status: 400, data: { error: "Diese Person gehört nicht zu deinem Team." } };
  const complaint: Complaint = {
    id: randomUUID(),
    companyId: company.id,
    fromEmail: me.email.toLowerCase(),
    fromName: me.name,
    fromLead: lead,
    ...(siteName ? { siteName } : {}),
    ...(cleanText(body.room, 80) ? { room: cleanText(body.room, 80) } : {}),
    text,
    ...(photos.length ? { photos } : {}),
    ...(assignee ? { assigneeEmail: assignee.email.toLowerCase(), assigneeName: assignee.name } : {}),
    status: "offen",
    createdAt: new Date().toISOString(),
  };
  await putJson(complaintPath(company.id, complaint.id), complaint);
  const where = [siteName, complaint.room].filter(Boolean).join(", ");
  const to = assignee ? [assignee.email.toLowerCase()] : lead ? [] : await leadMails(company);
  for (const email of to.filter((e) => !same(e, me.email))) {
    await notifyUser({
      userEmail: email,
      companyId: company.id,
      kind: "report",
      title: assignee ? `Beanstandung für dich${where ? `: ${where}` : ""}` : `Beanstandung von ${me.name}${where ? `: ${where}` : ""}`,
      body: text.slice(0, 200),
      ref: { type: "complaint", id: complaint.id, email: me.email.toLowerCase() },
    }).catch(() => undefined);
  }
  return { status: 201, data: { complaint: lean(complaint) } };
}
