/**
 * AppShowcase — die tragende App-Präsentation der Startseite,
 * gebaut nach dem Muster der Praxio-Website (Stefan, 11.12.2026,
 * 05:43 Uhr: „genau so wie die Praxio-Website mit ihren Mockups").
 *
 * Übernommen aus dem Praxio-Auftritt (app/page.tsx „app-section" +
 * globals.css), in unser Website-System übersetzt (Tailwind,
 * Site-Farben, Inter Tight):
 *  1. Browser-Mock als Hauptfläche: feine Bar mit drei Punkten und
 *     mittiger URL-Pille, darin ein echtes Foto des Betriebs (wie
 *     bei Praxio trägt der Browser das Betriebs-Bild, nicht einen
 *     Screen) und unten eine Glas-Karte (weiß, leicht transparent
 *     + Blur) mit starker Zeile, ruhiger Unterzeile und dunkler
 *     Mini-CTA-Pille (nur Desktop — mobil tragen Portal + Handy).
 *  2. Portal-Karte vorn links überlappend: weiße Karte mit Titel,
 *     Unterzeile und Status-Zeilen (Label links, Wert in Primär-Blau).
 *  3. Handy-Mock vorn rechts überlappend: dicker Fast-Schwarz-Rahmen
 *     (6 px, Radius 24), echter App-Screen oben (Cover), darunter
 *     eine kurze Body-Karte mit dunkler Mini-CTA-Pille.
 *  4. Darunter die Caption-Chips, die die drei Ansichten benennen.
 * Maße wie im Vorbild (Portal 250 px, Handy 132 px, beide unten
 * überstehend; mobil 210/112 px).
 *
 * SCREENS: Der Handy-Screen ist ein echter App-Screen aus
 * public/screens/ — er wird im Final-Push durch den finalen
 * Bündel-11-Screen ersetzt (gleicher Dateiname/Weg).
 */
export default function AppShowcase() {
  return (
    <div>
      {/* Komposition: Browser + überlappende Karten */}
      <div className="relative">
        {/* 1 · Browser-Mock (Hauptfläche) */}
        <div className="overflow-hidden rounded-xl bg-white shadow-[0_8px_30px_rgba(0,0,0,0.08)] ring-1 ring-line">
          <div className="flex items-center gap-2 border-b border-line bg-[#FAFAF7] px-3 py-2.5">
            <span className="h-[9px] w-[9px] rounded-full bg-line" />
            <span className="h-[9px] w-[9px] rounded-full bg-line" />
            <span className="h-[9px] w-[9px] rounded-full bg-line" />
            <span className="mx-auto w-full max-w-[280px] flex-1 rounded-full bg-white px-2.5 py-[3px] text-center text-[11px] text-soft ring-1 ring-line">
              cleum.vercel.app
            </span>
            <span className="w-[45px]" aria-hidden />
          </div>
          <div className="relative">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/photos/reinigung-einsatz.jpg"
              alt="Reinigungsteam bei der Arbeit — der Betrieb, den die App organisiert"
              className="block h-[220px] w-full object-cover sm:h-[320px]"
              loading="eager"
            />
            <div className="absolute inset-x-4 bottom-4 hidden rounded-[10px] bg-white/95 p-3.5 backdrop-blur-md sm:left-[17.5rem] sm:right-auto sm:block sm:max-w-sm">
              <strong className="block text-[15px] font-semibold tracking-tight text-inkfix">
                Dein Betrieb. Eine App.
              </strong>
              <span className="mt-0.5 block text-[12.5px] leading-[1.45] text-[#5d594f]">
                Planen, starten, nachweisen — alles an einem Ort.
              </span>
              <span className="mt-2 inline-block rounded-full bg-inkfix px-3 py-[5px] text-[12px] font-medium text-white">
                Kostenlos starten
              </span>
            </div>
          </div>
        </div>

        {/* 2 · Portal-Karte (vorn links, überlappend) */}
        <div className="absolute -bottom-2 left-4 z-[2] w-[210px] rounded-xl bg-white p-3.5 shadow-[0_12px_32px_rgba(0,0,0,0.14)] ring-1 ring-line sm:w-[250px]">
          <strong className="text-[13px] font-semibold tracking-tight text-ink">
            Stundenzettel · Heute
          </strong>
          <p className="mt-0.5 text-[12px] text-soft">Dein Team — live</p>
          <div className="mt-2 flex items-center justify-between rounded-lg bg-fill px-2.5 py-[7px] text-[12px] text-ink">
            <span>Praxis Dr. Sommer</span>
            <b className="font-semibold text-primary">läuft</b>
          </div>
          <div className="mt-[7px] flex items-center justify-between rounded-lg bg-fill px-2.5 py-[7px] text-[12px] text-ink">
            <span>Büro am Stadtpark</span>
            <b className="font-semibold text-primary">Fertig ✓</b>
          </div>
        </div>

        {/* 3 · Handy-Mock (vorn rechts, überlappend) */}
        <div className="absolute -bottom-6 right-2 z-[3] w-[112px] overflow-hidden rounded-[24px] border-[6px] border-inkfix bg-white shadow-[0_16px_40px_rgba(0,0,0,0.22)] sm:w-[132px]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/screens/heute.png"
            alt="Schifta App auf dem Handy — Heute-Ansicht"
            className="block h-[150px] w-full object-cover object-top"
            loading="eager"
          />
          <div className="px-2.5 py-2.5">
            <strong className="block text-[12px] font-semibold tracking-tight text-ink">Heute</strong>
            <span className="block text-[11px] leading-[1.4] text-soft">3 Einsätze · 1 läuft</span>
            <span className="mt-2 inline-block rounded-full bg-inkfix px-2.5 py-1 text-[11px] font-medium text-white">
              Starten
            </span>
          </div>
        </div>
      </div>

      {/* 4 · Caption-Chips (Abstand räumt den Überhang der Karten) */}
      <div className="mt-10 flex flex-wrap gap-2">
        {["Desktop · Web-App im Browser", "Mobil · Als App installiert", "Admin · Heute & Live-Übersicht"].map(
          (c) => (
            <span
              key={c}
              className="rounded-full bg-fill px-2.5 py-1 text-[12px] font-medium text-ink"
            >
              {c}
            </span>
          ),
        )}
      </div>
    </div>
  );
}
