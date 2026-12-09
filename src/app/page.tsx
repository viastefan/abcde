import Link from "next/link";
import { BRAND } from "@/lib/brand";

const features = [
  {
    title: "Ein Tipp. Eingestempelt.",
    text: "Start drücken — Zeit und Standort sind erfasst. Pause und Stopp genauso. Kein Zettel, kein Nachtragen am Abend.",
  },
  {
    title: "Für jeden Einsatzort.",
    text: `Fitnessstudio um 23 Uhr, Baustelle um 6 Uhr, Kunde um 12 Uhr: ${BRAND.name} weiß, wo die Schicht war — mit gemessener Genauigkeit.`,
  },
  {
    title: "Abrechnung fast von allein.",
    text: "Kalender, Verträge und Rechnungen entstehen aus denselben Zeiten. Rundgänge dokumentiert die App, die KI schreibt den Bericht.",
  },
];

export default function Home() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-3xl flex-col px-6">
      <header className="flex items-center justify-between py-6">
        <span className="text-[17px] font-bold tracking-tight">{BRAND.name}</span>
        <Link
          href="/login"
          className="rounded-full bg-neutral-100 px-4 py-2 text-sm font-medium text-neutral-900 transition hover:bg-neutral-200"
        >
          Anmelden
        </Link>
      </header>

      <section className="flex flex-1 flex-col items-center justify-center py-16 text-center">
        <h1 className="max-w-xl text-5xl font-bold leading-[1.05] tracking-tight sm:text-6xl">
          {BRAND.tagline}
        </h1>
        <p className="mt-6 max-w-md text-lg leading-relaxed text-neutral-500">
          Ein Tipp genügt: Arbeitszeit und Standort sind erfasst — Pausen inklusive,
          für jeden Beruf und jeden Einsatzort.
        </p>
        <Link
          href="/register"
          className="mt-10 rounded-full bg-neutral-900 px-8 py-3.5 text-base font-semibold text-white transition hover:bg-neutral-700"
        >
          Kostenlos starten
        </Link>
      </section>

      <section className="grid gap-4 pb-20 sm:grid-cols-3">
        {features.map((f) => (
          <div key={f.title} className="rounded-3xl bg-neutral-50 p-6">
            <h2 className="text-base font-semibold tracking-tight">{f.title}</h2>
            <p className="mt-2 text-sm leading-relaxed text-neutral-500">{f.text}</p>
          </div>
        ))}
      </section>

      <footer className="flex items-center justify-between border-t border-neutral-100 py-6 text-[13px] text-neutral-400">
        <span>{BRAND.name}</span>
        <span>{BRAND.claim}</span>
      </footer>
    </main>
  );
}
