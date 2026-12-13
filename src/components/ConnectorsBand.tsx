import BrandLogo, { type BrandId } from "./BrandLogo";
import { getServerT } from "@/lib/i18n/server";

/**
 * Konnektoren (Website-Umbau 13.12.2026): die eigene KI verbinden — über
 * den MCP-Endpunkt aus der App (Einstellungen → „Verbinde deine KI").
 * Echte Anbieter-Formen ohne Kachel, gleich groß. Keine Taste.
 */
const KI: { id: BrandId; name: string }[] = [
  { id: "claude", name: "Claude" },
  { id: "openai", name: "ChatGPT" },
  { id: "meta", name: "Muse" },
  { id: "cursor", name: "Cursor" },
];

export default async function ConnectorsBand() {
  const { t } = await getServerT();
  return (
    <section id="konnektoren" className="scroll-mt-28 py-20 sm:py-32">
      <h2 className="max-w-3xl">{t("site.connectors.h2")}</h2>
      <p className="mt-5 max-w-2xl text-soft">
        {t("site.connectors.text")}
      </p>
      <ul className="site-keep mt-12 flex flex-wrap items-center gap-x-12 gap-y-8">
        {KI.map((k) => (
          <li key={k.id} className="flex items-center gap-3 text-ink">
            <BrandLogo id={k.id} size={40} label={k.name} />
            <span className="text-[20px] font-bold tracking-[-0.01em]">{k.name}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
