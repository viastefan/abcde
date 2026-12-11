"use client";

import Link from "next/link";
import KiFigur from "@/components/KiFigur";

/**
 * Sektion „Service & Vertrauen" (Startseite, 11.12.2026).
 *
 * Blickfang ist die dunkle Service-Karte: Die KI-Figur (Maskottchen)
 * ist das Gesicht des Kundenservice — „Frag einfach." Darunter die
 * Deutschland-Vertrauens-Zeile (Hosting Frankfurt / DSGVO /
 * Prüfsicherheit als Anker auf die Vertrauens-Sektion von Bündel 13).
 *
 * MERGE-VERTRAG Chat-Knopf: Der Website-Chat (eigener Strang) öffnet
 * sich über das Fenster-Ereignis „schifta:open-chat" (der Knopf trägt
 * zusätzlich data-open-chat). Trägt der Chat beim Merge ein anderes
 * Öffnungs-API, ist nur openChat() hier anzupassen.
 *
 * OFFEN — SERVICE_MAIL: Es gibt im Produkt noch keine bestätigte
 * öffentliche Kontakt-Adresse (Bündel 4: Impressum/Kontakt steht aus).
 * Eingesetzt ist Stefans echte Geschäfts-Adresse von der geparkten
 * Reinigungs-Site — vor dem Livegang von Stefan bestätigen lassen;
 * die Adresse steht NUR an dieser einen Stelle.
 */
const SERVICE_MAIL = "stefandirnberger@viawen.com";

function openChat() {
  window.dispatchEvent(new CustomEvent("schifta:open-chat"));
}

export default function ServiceSection() {
  return (
    <section id="service" className="scroll-mt-28 py-16 sm:py-24">
      {/* Blickfang: dunkle Karte, weiße Figur — wie Stefans Vorlage */}
      <div className="rounded-card bg-inkfix p-8 text-paperfix sm:p-12">
        <div className="grid items-center gap-10 md:grid-cols-[auto_1fr] md:gap-14">
          <KiFigur
            variante="weiss"
            zustand="sprechen"
            className="mx-auto h-36 w-36 shrink-0 sm:h-44 sm:w-44"
          />
          <div>
            <p className="inline-flex rounded-full bg-paper/10 px-3 py-1 text-[12px] font-bold text-paperfix">
              Kundenservice
            </p>
            <h2 className="mt-5 text-4xl font-bold leading-[1.05] tracking-tight sm:text-5xl">
              Frag einfach.
            </h2>
            <p className="mt-4 max-w-lg text-[16px] leading-[1.55] text-paperfix/75">
              Unsere KI hilft dir in der App sofort — Tag und Nacht. Und wenn es ernst
              wird, übernimmt ein Mensch: Kundenservice aus Deutschland.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={openChat}
                data-open-chat
                className="rounded-full bg-primary px-7 py-3.5 text-[15px] font-semibold text-white transition hover:bg-primary/85"
              >
                Im Chat fragen
              </button>
              <a
                href={`mailto:${SERVICE_MAIL}`}
                className="rounded-full bg-paper px-7 py-3.5 text-[15px] font-semibold text-ink transition hover:bg-paper/85"
              >
                E-Mail schreiben
              </a>
            </div>
            <p className="mt-5 text-[13px] font-medium text-paperfix/55">
              Im Chat antworten dir Ramon &amp; Stefan — echte Menschen, keine Warteschleife.
            </p>
          </div>
        </div>
      </div>

      {/* Persönlicher Support (Stefan, 13:56 Uhr; Feinschliff
          15:17 Uhr): echte Menschen, aber DEZENT — kleine Porträts
          als ruhige Zeile statt großer Bühne, Wege kompakt daneben. */}
      <div className="mt-6 rounded-card p-7 ring-1 ring-line sm:p-8">
        <div className="flex flex-wrap items-center gap-x-10 gap-y-6">
          <div className="min-w-0">
            <div className="flex items-center gap-4">
              <div className="flex -space-x-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/images/stefan-480w.webp"
                  alt="Stefan Dirnberger, Gründer von Schifta"
                  width={96}
                  height={96}
                  loading="lazy"
                  className="h-12 w-12 rounded-full object-cover ring-2 ring-paper"
                  style={{ objectPosition: "50% 25%" }}
                />
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/images/team-hardware-480w.webp"
                  alt="Ramon, Support und Betreuung bei Schifta"
                  width={96}
                  height={96}
                  loading="lazy"
                  className="h-12 w-12 rounded-full object-cover ring-2 ring-paper"
                  style={{ objectPosition: "50% 30%" }}
                />
              </div>
              <div>
                <h3 className="text-[19px] font-bold leading-tight tracking-tight">Echte Menschen. Kein Callcenter.</h3>
                <p className="mt-0.5 text-[13.5px] font-medium text-soft">
                  Stefan (Gründer) &amp; Ramon (Support) — die Leute, die Schifta bauen und betreuen.
                </p>
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 sm:ml-auto">
            <button
              type="button"
              onClick={openChat}
              data-open-chat
              className="rounded-full bg-primary px-5 py-2.5 text-[14px] font-semibold text-white transition hover:bg-primary/85"
            >
              Chat starten
            </button>
            <a
              href={`mailto:${SERVICE_MAIL}`}
              className="rounded-full bg-fill px-5 py-2.5 text-[14px] font-semibold transition hover:bg-line"
            >
              E-Mail
            </a>
            <Link
              href="/kontakt"
              className="rounded-full bg-fill px-5 py-2.5 text-[14px] font-semibold transition hover:bg-line"
            >
              Rückruf anfragen
            </Link>
            <Link href="/faq" className="px-2 text-[14px] font-semibold text-primary">
              Häufige Fragen →
            </Link>
          </div>
        </div>
      </div>

      {/* Deutschland-Vertrauen — drei kurze Fakten, keine Siegel-Erfindungen */}
      <div className="mt-6 grid gap-4 md:grid-cols-3">
        <article className="rounded-card p-7 ring-1 ring-line">
          <h3 className="text-section font-bold tracking-tight">Hosting in Deutschland</h3>
          <p className="mt-2 text-[15px] leading-[1.55] text-soft">
            Deine Daten: Hosting in Deutschland (Frankfurt).
          </p>
        </article>
        <article className="rounded-card p-7 ring-1 ring-line">
          <h3 className="text-section font-bold tracking-tight">DSGVO</h3>
          <p className="mt-2 text-[15px] leading-[1.55] text-soft">
            Verarbeitung nach DSGVO — deine Daten gehören dir, Löschung jederzeit.
          </p>
        </article>
        <Link
          href="#vertrauen"
          className="group rounded-card p-7 ring-1 ring-line transition hover:bg-fill"
        >
          <h3 className="text-section font-bold tracking-tight">Prüfsicherheit</h3>
          <p className="mt-2 text-[15px] leading-[1.55] text-soft">
            Fälschungssicher protokolliert — mit Garantie.
            <span className="mt-1 block font-semibold text-primary">So sichern wir das →</span>
          </p>
        </Link>
      </div>
    </section>
  );
}
