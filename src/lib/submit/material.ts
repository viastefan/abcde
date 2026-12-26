import { randomUUID } from "crypto";
import { recordAudit } from "@/lib/audit";
import { materialPath } from "@/lib/materials";
import { notifyUser } from "@/lib/notify";
import { putJson } from "@/lib/store";
import { MATERIAL_CATEGORIES, type Company, type MaterialCategory, type MaterialItem, type MaterialOrder, type StoredUser } from "@/lib/types";
import { cleanText, type Outcome } from "./shared";

function cleanItems(value: unknown): MaterialItem[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const items: MaterialItem[] = [];
  for (const raw of value.slice(0, 30)) {
    if (!raw || typeof raw !== "object") continue;
    const label = cleanText((raw as { label?: unknown }).label, 120);
    if (!label) continue;
    items.push({ label, qty: cleanText((raw as { qty?: unknown }).qty, 40) || "" });
  }
  return items.length ? items : undefined;
}

/** Material bestellen: aus der App, über Nello und über die eigene KI (Konnektor) derselbe Weg. */
export async function submitMaterial(me: StoredUser, company: Company, body: Record<string, unknown>): Promise<Outcome> {
  const lead = me.role === "lead";
  const category: MaterialCategory = (MATERIAL_CATEGORIES as string[]).includes(String(body.category))
    ? (body.category as MaterialCategory)
    : "material";
  const urgent = body.urgent === true;
  const note = cleanText(body.note, 300);
  // Ein Objekt gilt nur, wenn es in der Firma existiert.
  const known = (value: unknown) => {
    const want = cleanText(value, 120)?.toLowerCase();
    return want ? (company.sites || []).find((s) => s.name.trim().toLowerCase() === want)?.name : undefined;
  };
  // Mehrere Objekte auf einmal: jedes mit seiner eigenen Liste (Stefan, 16.12.2026). Je Objekt eine Bestellung.
  const raw: { siteName?: unknown; items?: unknown }[] = Array.isArray(body.orders) ? body.orders.slice(0, 40) : [{ siteName: body.siteName, items: body.items }];
  const parts: { siteName?: string; items: MaterialItem[] }[] = [];
  for (const r of raw) {
    const items = cleanItems(r?.items);
    if (!items) continue;
    const siteName = known(r?.siteName);
    // Mitarbeitende bestellen immer für ein Objekt, „für alle Objekte" gibt es nur für die Leitung.
    if (!siteName && !lead) {
      return { status: 400, data: { error: (company.sites || []).length ? "Wähle zuerst, für welches Objekt." : "Es gibt noch kein Objekt. Deine Leitung legt zuerst eins an." } };
    }
    parts.push({ siteName, items });
  }
  if (!parts.length) return { status: 400, data: { error: "Mindestens eine Position (Artikel) wird gebraucht." } };

  const list = (items: MaterialItem[]) => items.map((i) => `${i.label}${i.qty ? ` × ${i.qty}` : ""}`).join(", ");
  const orders: MaterialOrder[] = parts.map(({ siteName, items }) => ({
    id: randomUUID(),
    companyId: company.id,
    userEmail: me.email.toLowerCase(),
    userName: me.name,
    category,
    items,
    note,
    ...(siteName ? { siteName } : {}),
    ...(urgent ? { urgent: true } : {}),
    status: "offen",
    createdAt: new Date().toISOString(),
  }));
  await Promise.all(orders.map((o) => putJson(materialPath(company.id, o.id), o)));
  for (const o of orders) {
    await recordAudit({
      actorEmail: me.email,
      actorName: me.name,
      targetEmail: me.email,
      action: "material.create",
      summary: `Materialbestellung für ${o.siteName || "alle Objekte"} eingereicht${urgent ? " (dringend)" : ""}: ${list(o.items)}`,
    });
  }
  if (company.ownerEmail !== me.email.toLowerCase()) {
    const where = orders.length === 1 ? orders[0].siteName || "alle Objekte" : `${orders.length} Objekte`;
    await notifyUser({
      userEmail: company.ownerEmail,
      companyId: company.id,
      kind: "material.request",
      title: `${urgent ? "Dringend: " : ""}Material für ${where} von ${me.name}`,
      body: `${orders.map((o) => `${orders.length > 1 ? `${o.siteName || "Alle Objekte"}: ` : ""}${list(o.items)}`).join(". ")}${note ? `. Notiz: ${note}` : ""}`,
    });
  }
  return { status: 201, data: { order: orders[0], orders } };
}
