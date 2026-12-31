import { NextResponse } from "next/server";
import { findUser } from "@/lib/auth";
import { companyMembers, companyOfUser } from "@/lib/company";
import { currentUser } from "@/lib/session";
import { reportSource } from "@/lib/shift-check-load";
import { protocolFileName, shiftProtocolPdf } from "@/lib/shift-protocol";
import { entriesAt, shiftsAt } from "@/lib/workdata";

/**
 * Schichtprotokoll mit Zertifikat als PDF (Stefan, 31.12.2026, 02:39): GET ?id=<Schicht>[&email=<Person>].
 * Jede Person lädt ihre eigenen Schichten. Die Leitung lädt auch die ihres Teams (`email`), sonst niemand.
 * Die PDF wird bei jedem Abruf frisch aus den gespeicherten Daten gebaut und bekommt ihre eigene Prüfnummer.
 */
export async function GET(req: Request) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const params = new URL(req.url).searchParams;
  const id = params.get("id") || "";
  const asked = (params.get("email") || "").trim().toLowerCase();
  const me = await findUser(user.email);
  const company = me ? await companyOfUser(me) : null;
  if (!me || !company) return NextResponse.json({ error: "Dazu brauchst du eine Firma." }, { status: 400 });

  let email = user.email.toLowerCase();
  let name = me.name;
  if (asked && asked !== email) {
    if (user.role !== "lead") return NextResponse.json({ error: "Das darf nur die Leitung." }, { status: 403 });
    const member = (await companyMembers(company.id)).find((m) => m.email.toLowerCase() === asked);
    if (!member) return NextResponse.json({ error: "Diese Person gehört nicht zu deiner Firma." }, { status: 404 });
    email = asked;
    name = member.name;
  }

  const all = await shiftsAt(company.id, email);
  const shift = all.find((s) => s.id === id);
  if (!shift) return NextResponse.json({ error: "Schicht nicht gefunden." }, { status: 404 });
  if (shift.status !== "done") return NextResponse.json({ error: "Das Protokoll entsteht, sobald die Schicht beendet ist." }, { status: 400 });

  const [report, plan] = await Promise.all([reportSource(company), entriesAt(company.id, email)]);
  const pdf = await shiftProtocolPdf({ shift, report: report(shift, { plan, others: all }), person: name, company: company.name, plan });
  return new NextResponse(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${protocolFileName(shift)}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
