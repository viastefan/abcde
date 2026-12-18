import { NextResponse } from "next/server";
import { currentUser } from "@/lib/session";
import { invoicePdf } from "@/lib/pdf";
import { listJson } from "@/lib/store";
import type { Invoice } from "@/lib/types";

const invoicePrefix = (email: string) => `tmax/invoices/${encodeURIComponent(email.toLowerCase())}/`;

export async function GET(req: Request) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const id = new URL(req.url).searchParams.get("id") || "";
  const invoices = await listJson<Invoice>(invoicePrefix(user.email));
  const invoice = invoices.find((i) => i.id === id);
  if (!invoice) return NextResponse.json({ error: "Rechnung nicht gefunden." }, { status: 404 });
  const pdf = await invoicePdf(invoice, user.name);
  return new NextResponse(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${invoice.number}.pdf"`,
    },
  });
}
