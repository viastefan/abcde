import { SiteHeader, siteScopeClass } from "@/components/SiteChrome";

/**
 * Ladezustand der Unterseiten (Stefan, 17.12.2026: „wenn ich Unterseiten anklicke, dauert es, bis ich drüben bin").
 * Next.js holt diese Hülle beim Prefetch schon vorab: Der Klick wechselt sofort, Kopf bleibt stehen,
 * der Inhalt blendet ein, sobald der Server fertig ist.
 */
export default function SiteLaden() {
  return (
    <div className={siteScopeClass}>
      <SiteHeader />
      <main className="w-full" aria-busy="true">
        <div className="sl-hull mx-auto w-full max-w-6xl px-5 sm:px-8 lg:px-10">
          <span className="sl-z sl-h1" />
          <span className="sl-z sl-h1 sl-kurz" />
          <span className="sl-z sl-p" />
          <span className="sl-z sl-p sl-kurz" />
        </div>
      </main>
    </div>
  );
}
