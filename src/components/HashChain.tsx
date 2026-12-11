/**
 * Hash-Kette als Grafik (Vergleichs-Seite): Jeder Protokoll-Eintrag
 * trägt eine Prüfsumme, die aus dem vorherigen Eintrag entsteht.
 * Wird ein Eintrag nachträglich geändert, passt seine Prüfsumme
 * nicht mehr — die Kette bricht sichtbar. Prinzip-Darstellung mit
 * Beispiel-Werten, CSS-Animation (Reduced Motion = statisch).
 */
const BLOCKS = [
  { label: "Schicht", time: "07:02", hash: "a3f9…c21e", state: "ok" },
  { label: "Pause", time: "09:40", hash: "7bd1…04aa", state: "ok" },
  { label: "Rundgang", time: "11:15", hash: "e58c…9f07", state: "changed" },
  { label: "Feierabend", time: "15:30", hash: "41d6…b8e3", state: "broken" },
] as const;

export default function HashChain() {
  return (
    <div className="hash-chain" role="img" aria-label="Prinzip der Prüfsummen-Kette: Vier Protokoll-Einträge sind verkettet. Der dritte wurde nachträglich geändert — seine Prüfsumme passt nicht mehr, die Kette ist ab dort als gebrochen markiert.">
      <div className="flex flex-col items-stretch gap-0 md:flex-row md:items-center">
        {BLOCKS.map((b, i) => (
          <div key={b.label} className="flex flex-col items-center md:flex-1 md:flex-row">
            <div
              className={`hash-chain__node w-full rounded-2xl p-4 ring-1 md:min-w-0 ${
                b.state === "ok"
                  ? "bg-paper/10 ring-paper/20"
                  : b.state === "changed"
                    ? "bg-[#e5484d]/15 ring-[#e5484d]/50"
                    : "bg-paper/5 ring-paper/15 opacity-70"
              }`}
              style={{ animationDelay: `${i * 0.45}s` }}
            >
              <p className="flex items-center justify-between gap-2">
                <span className="text-[15px] font-bold tracking-tight text-paperfix">{b.label}</span>
                <span className="text-[12.5px] font-semibold text-paperfix/60">{b.time} Uhr</span>
              </p>
              <p className="mt-2 font-mono text-[13px] font-semibold tracking-[0.02em] text-paperfix/85">
                ✓ {b.hash}
              </p>
              {b.state === "changed" && (
                <p className="mt-1.5 text-[12.5px] font-bold text-[#ff8589]">Nachträglich geändert — Prüfsumme passt nicht mehr</p>
              )}
              {b.state === "broken" && (
                <p className="mt-1.5 text-[12.5px] font-bold text-paperfix/55">Kette ab hier gebrochen — für immer sichtbar</p>
              )}
            </div>
            {i < BLOCKS.length - 1 && (
              <span
                aria-hidden
                className={`hash-chain__link mx-auto h-6 w-0.5 shrink-0 md:mx-1 md:h-0.5 md:w-full ${
                  i >= 1 ? "bg-[#e5484d]/70" : "bg-paper/40"
                }`}
              />
            )}
          </div>
        ))}
      </div>
      <p className="mt-4 text-center text-[12.5px] font-medium text-paperfix/50">
        Prinzip-Darstellung mit Beispiel-Werten — so verkettet Schifta jeden Eintrag im echten Protokoll.
      </p>
    </div>
  );
}
