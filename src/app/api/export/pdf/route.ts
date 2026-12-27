/** Downloads im Konto als PDF, siehe `lib/account-pdf.ts` für alle Arten. Hier nur: wer angemeldet ist, bekommt das eigene. */
import { NextResponse } from "next/server";
import { accountPdf } from "@/lib/account-pdf";
import { findUser } from "@/lib/auth";
import { currentUser } from "@/lib/session";

export const maxDuration = 60;

export async function GET(req: Request) {
  const session = await currentUser();
  if (!session) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const me = await findUser(session.email);
  if (!me) return NextResponse.json({ error: "Dein Konto wurde nicht gefunden. Bitte melde dich neu an." }, { status: 404 });
  return accountPdf(me, new URL(req.url).searchParams);
}
