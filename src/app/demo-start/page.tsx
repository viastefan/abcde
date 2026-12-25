"use client";

import { useEffect, useState } from "react";
import Logo from "@/components/Logo";
import KineticType from "@/components/KineticType";
import ShaderLogo from "@/components/ShaderLogo";

/**
 * Demo-Einstieg für die Einbettung auf der Website (interaktive
 * Website, 11.12.2026): Diese Seite wird im Geräte-Rahmen der
 * Startseite geladen, legt per POST /api/auth/demo eine Demo-Sitzung
 * an (Beispiel-Daten, keine echten Konten) und wechselt dann in die
 * echte App unter /app. Nur diese Route + die App mit Demo-Sitzung
 * dürfen eingebettet werden (Middleware, frame-ancestors 'self') —
 * die authentifizierte App bleibt DENY.
 */
export default function DemoStartPage() {
  const [failed, setFailed] = useState(false);
  /** Echt angemeldet: erst fragen, sonst wäre die Anmeldung ohne Ansage weg. */
  const [ask, setAsk] = useState("");
  const [go, setGo] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const q = new URLSearchParams(window.location.search);
        const as = ["worker", "free"].includes(q.get("as") || "") ? q.get("as") : "lead";
        if (!go) {
          const me = await fetch("/api/auth/me").then((r) => (r.ok ? r.json() : null)).catch(() => null);
          if (me?.user && !me.user.demo && !/^demo-.*@beispiel\.de$/.test(me.user.email)) {
            if (!cancelled) setAsk(me.user.name || me.user.email);
            return;
          }
        }
        const res = await fetch("/api/auth/demo", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ as, fresh: q.get("neu") === "1" }),
        });
        if (!res.ok) throw new Error("demo failed");
        // Ohne Einführung und Hinweise: man will ausprobieren, nicht lesen.
        const who = await fetch("/api/auth/me").then((r) => r.json()).catch(() => null);
        try {
          const day = new Date().toISOString().slice(0, 10);
          if (who?.user?.email) localStorage.setItem(`schifta-onboarding-${String(who.user.email).toLowerCase()}`, "demo");
          localStorage.setItem("schifta:connector-welcome-seen", "1");
          localStorage.setItem(`schifta:due-seen:${day}`, "1");
          localStorage.setItem("schifta:home-hidden", JSON.stringify(["firstSteps"]));
        } catch {}
        // Eingebettet (Website-Vorschau): begrenzte Vorschau — nur der
        // Anfang der App ist zu sehen, kein Durchscrollen durch alles
        // (Stefan, 11.12.2026, 16:09 Uhr). Im Vollbild (eigener Tab)
        // läuft die Demo uneingeschränkt.
        const embedded = window.self !== window.top && q.get("ganz") !== "1";
        // Website-Ausschnitt: optional direkt auf einen Reiter/Bereich (?tab=, ?section=).
        const extra = ["tab", "section"].filter((k) => q.get(k)).map((k) => `${k}=${encodeURIComponent(q.get(k) || "")}`);
        const base = embedded || q.get("fest") === "1" ? ["preview=1", ...extra] : extra;
        if (!cancelled) window.location.replace(base.length ? `/app?${base.join("&")}` : "/app");
      } catch {
        if (!cancelled) setFailed(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [go]);

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-5 bg-paper px-8 text-center">
      {failed || ask ? <Logo size={42} /> : /* Beim Laden läuft „Demo wird geladen" als Ring im Raum um das leuchtende S (Stefan, 25.12.2026, 12:38 Uhr; vorher kurz nur Nello). */ <KineticType text="Demo wird geladen"><ShaderLogo size={96} /></KineticType>}
      {ask && !go ? (
        <>
          <p className="max-w-[34ch] text-[17px] font-medium leading-[1.45] text-ink">Du bist als {ask} angemeldet. Zum Ausprobieren melden wir dich in diesem Browser ab.</p>
          <div className="flex flex-wrap justify-center gap-2">
            <button type="button" onClick={() => setGo(true)} className="rounded-full bg-ink px-6 py-3 text-[16px] font-semibold text-paper">Abmelden und ausprobieren</button>
            <button type="button" onClick={() => window.location.replace("/app")} className="rounded-full bg-fill px-6 py-3 text-[16px] font-semibold text-ink">In meiner App bleiben</button>
          </div>
        </>
      ) : failed ? (
        <>
          <p className="text-[15px] font-medium leading-[1.5] text-soft">
            Die Demo konnte gerade nicht starten. Bitte lade die Seite neu.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="rounded-full bg-ink px-6 py-3 text-sm font-semibold text-paper"
          >
            Nochmal versuchen
          </button>
        </>
      ) : null}
    </main>
  );
}
