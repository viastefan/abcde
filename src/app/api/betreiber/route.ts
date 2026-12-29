import qrcode from "qrcode-generator";
import { NextResponse } from "next/server";
import { abmelden, anmelden, betreiberStand, eigeneSeite, einrichten, einrichtenFertig, einrichtenMail, frisch, protokoll, PROTOKOLL_ART, protokollLesen, ZugangFehler } from "@/lib/betreiber";
import { export_, kontoDetail, mailNochmal, rauswerfen, sperren, uebersicht } from "@/lib/betreiber-daten";
import { rateLimitOk } from "@/lib/ratelimit";

/** Betreiber-Bereich (Regeln: lib/betreiber.ts). Wer nicht hineindarf, bekommt 404, egal warum. Nichts davon wird zwischengespeichert. */
export const dynamic = "force-dynamic";
const HEAD = { "Cache-Control": "no-store, private, max-age=0", "X-Robots-Tag": "noindex, nofollow", "Referrer-Policy": "no-referrer" };
const antwort = (body: unknown, status = 200, cookie?: string) => NextResponse.json(body, { status, headers: { ...HEAD, ...(cookie ? { "Set-Cookie": cookie } : {}) } });
const nichts = () => antwort({ error: "Nicht gefunden." }, 404);

function qr(text: string): { n: number; d: string } {
  const q = qrcode(0, "M"); q.addData(text); q.make();
  const n = q.getModuleCount(); let d = "";
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c} ${r}h1v1h-1z`;
  return { n, d };
}

export async function GET(req: Request) {
  const s = await betreiberStand();
  if (s.stand === "fremd") return nichts();
  if (s.stand !== "drin") return antwort({ stand: s.stand }, 401);
  const url = new URL(req.url);
  if (url.searchParams.get("was") === "protokoll") return antwort({ zeilen: (await protokollLesen()).map((z) => ({ ...z, art: PROTOKOLL_ART[z.art] || z.art })) }, 200, s.cookie);
  return antwort(await uebersicht(s.me.email, s.schein.von), 200, s.cookie);
}

export async function POST(req: Request) {
  const s = await betreiberStand();
  if (s.stand === "fremd" || !eigeneSeite(req)) return nichts();
  if (s.stand === "zu") return antwort({ error: "AUTH_SECRET fehlt oder ist zu kurz. So lange bleibt dieser Bereich zu." }, 503);
  const b = (await req.json().catch(() => null)) || {}, me = s.me.email;
  try {
    if (s.stand === "neu") {
      if (b.tun === "mail") return antwort({ ok: true, ...(await einrichtenMail(me)) });
      if (b.tun === "einrichten") { const r = await einrichten(req, me, String(b.code || "")); return antwort({ secret: r.secret, qr: qr(r.uri) }); }
      if (b.tun === "fertig") { const r = await einrichtenFertig(req, me, String(b.code || "")); return antwort({ ersatz: r.ersatz }, 200, r.cookie); }
      return nichts();
    }
    if (s.stand === "code") return b.tun === "anmelden" ? antwort({ ok: true }, 200, await anmelden(req, me, String(b.code || "").slice(0, 20))) : antwort({ stand: "code" }, 401);

    if (!(await rateLimitOk(`betreiber-tun:${me}`, 240, 10 * 60_000))) return antwort({ error: "Gerade zu viel auf einmal. Warte einen Moment." }, 429);
    if (b.tun === "abmelden") return antwort({ ok: true }, 200, await abmelden(req, me));
    if (b.tun === "konto") {
      const k = await kontoDetail(String(b.email || ""));
      if (!k) return nichts();
      await protokoll(req, me, "konto", k.email);
      return antwort(k, 200, s.cookie);
    }
    if (b.tun === "mail") { const an = await mailNochmal(b.id); await protokoll(req, me, "mail", an); return antwort({ ok: true }, 200, s.cookie); }

    // Ab hier heikel: der Code aus der App muss frisch sein (428 = bitte noch einmal eingeben).
    if (!["export", "rauswurf", "sperre", "entsperrt"].includes(b.tun)) return nichts();
    const cookie = await frisch(req, s, b.code);
    if (b.tun === "export") {
      const f = await export_(b.was);
      await protokoll(req, me, "export", `${b.was === "konten" ? "Konten" : "Newsletter"}, ${f.zeilen} Zeilen`);
      return new NextResponse(f.text, { headers: { ...HEAD, "Set-Cookie": cookie, "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${f.name}"` } });
    }
    const email = b.tun === "rauswurf" ? await rauswerfen(b.email) : await sperren(b.email, b.tun === "sperre");
    await protokoll(req, me, b.tun, email);
    return antwort({ ok: true }, 200, cookie);
  } catch (e) {
    if (e instanceof ZugangFehler) return antwort({ error: e.message === "code" ? "Bitte bestätige mit deinem Code." : e.message, ...(e.status === 428 ? { code: true } : {}) }, e.status);
    throw e;
  }
}
