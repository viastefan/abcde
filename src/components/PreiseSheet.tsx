"use client";

/**
 * Preise-Pop-up (Stefan, 11.12.2026, 20:37 Uhr — Muster festag.app):
 * Klick aufs Preise-Icon in der Sidebar öffnet DIESES Pop-up mit allen
 * Plänen — keine eigene Seite. Preise kommen aus lib/tarif.ts (eine
 * Stelle); solange ein Preis offen ist, steht ehrlich „Preis folgt".
 *
 * CLEANER + SOFORT (Stefan, 23:49 Uhr): Wenig Text, ruhige Karten,
 * KEIN Verlauf-Knopf (solides Primär-Blau). Der Inhalt rendert SOFORT
 * aus den lokalen Tarif-Daten — der Firmen-Stand (aktueller Plan,
 * Inhaber) lädt asynchron nach und blockiert nichts; bis er da ist,
 * gilt Free als Ausgangspunkt und die Aktivieren-Knöpfe sind da.
 */
import { useCallback, useEffect, useState } from "react";
import { TARIFE, preisLabelFuer, tarifIdOf, type TarifId } from "@/lib/tarif";
import Sheet from "./Sheet";

export default function PreiseSheet({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const [stand, setStand] = useState<{ tarif: TarifId; isOwner: boolean; ultraJemals?: boolean; ultraRabattProzent?: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");

  const load = useCallback(async () => {
    const res = await fetch("/api/company", { cache: "no-store" }).catch(() => null);
    if (!res?.ok) return;
    const d = await res.json().catch(() => null);
    if (d?.company) setStand({ tarif: tarifIdOf(d.company), isOwner: Boolean(d.isOwner), ultraJemals: d.company.ultraJemals, ultraRabattProzent: d.company.ultraRabattProzent });
  }, []);

  useEffect(() => {
    if (open) {
      setNote("");
      void load();
    }
  }, [open, load]);

  async function wechseln(ziel: TarifId) {
    setBusy(true);
    setNote("");
    const res = await fetch("/api/company/tarif", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tarif: ziel }),
    }).catch(() => null);
    const d = res ? await res.json().catch(() => null) : null;
    setBusy(false);
    if (res?.ok) {
      setNote(
        ziel === "free"
          ? "Zurück auf Free — deine Daten bleiben alle erhalten."
          : `${TARIFE[ziel].name} ist aktiv. Viel Spaß!`,
      );
      void load();
    } else {
      setNote(d?.error || "Das hat nicht geklappt — bitte erneut versuchen.");
    }
  }

  const stufe: Record<TarifId, number> = { free: 0, team: 1, ultra: 2 };
  // Bis der Stand da ist: Free annehmen (häufigster Fall) — Knöpfe und
  // Markierung korrigieren sich, sobald die Daten eintreffen.
  const aktuell: TarifId = stand?.tarif ?? "free";
  const darfWechseln = stand === null || stand.isOwner;

  return (
    <Sheet open={open} onClose={onClose} label="Preise">
      <div className="px-1 pb-2">
        <p className="text-[21px] font-bold tracking-[-0.02em]">Preise</p>
        <div className="mt-4 flex flex-col gap-2.5">
          {(Object.keys(TARIFE) as TarifId[]).map((id) => {
            const plan = TARIFE[id];
            const aktiv = aktuell === id;
            const upgrade = stufe[id] > stufe[aktuell];
            return (
              <section
                key={id}
                className={`rounded-[20px] p-4 ${
                  aktiv ? "bg-primary-faint ring-1 ring-primary/25" : "bg-fill"
                }`}
              >
                <div className="flex items-baseline justify-between gap-3">
                  <h3 className="text-[17px] font-bold tracking-[-0.01em]">Schifta {plan.name}</h3>
                  <span className="shrink-0 text-[13px] font-bold text-primary">
                    {preisLabelFuer(id, stand ? { tarif: stand.tarif, ultraJemals: stand.ultraJemals, ultraRabattProzent: stand.ultraRabattProzent } : null)}
                  </span>
                </div>
                <ul className="mt-2.5 flex flex-col gap-1">
                  {plan.features.slice(0, 3).map((f) => (
                    <li key={f} className="flex items-start gap-2 text-[13.5px] font-medium leading-snug">
                      <span aria-hidden className="mt-0.5 font-bold text-primary">✓</span>
                      <span className="min-w-0">{f}</span>
                    </li>
                  ))}
                </ul>
                {aktiv ? (
                  <p className="mt-3 inline-block rounded-full bg-primary px-3 py-1 text-[12px] font-bold text-white">
                    Dein Plan
                  </p>
                ) : upgrade && darfWechseln ? (
                  <button
                    type="button"
                    onClick={() => void wechseln(id)}
                    disabled={busy}
                    className="mt-3 w-full rounded-full bg-primary py-2.5 text-[14px] font-bold text-white transition hover:bg-primary/85 disabled:opacity-50"
                  >
                    {busy ? "Einen Moment …" : `${plan.name} aktivieren`}
                  </button>
                ) : upgrade ? (
                  <p className="mt-3 text-[12.5px] font-medium text-soft">
                    Das Upgrade aktiviert dein Admin.
                  </p>
                ) : null}
              </section>
            );
          })}
        </div>
        {stand?.isOwner && stand.tarif !== "free" && (
          <button
            type="button"
            onClick={() => void wechseln("free")}
            disabled={busy}
            className="mt-3 w-full rounded-full bg-fill py-2.5 text-[13.5px] font-semibold text-soft transition hover:bg-line disabled:opacity-50"
          >
            Zu Free wechseln
          </button>
        )}
        {note && (
          <p className="mt-3 rounded-2xl bg-secondary-soft px-4 py-3 text-[13.5px] font-medium">{note}</p>
        )}
      </div>
    </Sheet>
  );
}
