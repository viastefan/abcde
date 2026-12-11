"use client";

/**
 * Preise-Pop-up (Stefan, 11.12.2026, 20:37 Uhr — Muster festag.app):
 * Klick aufs Preise-Icon in der Sidebar öffnet DIESES Pop-up mit allen
 * Plänen — keine eigene Seite. Alle Wege, die früher zu „Tarifen"
 * führten, landen hier. Preise kommen aus lib/tarif.ts (eine Stelle);
 * solange ein Preis offen ist, steht ehrlich „Preis folgt".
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
  const [stand, setStand] = useState<{ tarif: TarifId; isOwner: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");

  const load = useCallback(async () => {
    const res = await fetch("/api/company", { cache: "no-store" }).catch(() => null);
    if (!res?.ok) return;
    const d = await res.json().catch(() => null);
    if (d?.company) setStand({ tarif: tarifIdOf(d.company), isOwner: Boolean(d.isOwner) });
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

  return (
    <Sheet open={open} onClose={onClose} label="Preise">
      <div className="px-1 pb-2">
        <p className="text-[21px] font-bold tracking-tight">Preise</p>
        <p className="mt-1 text-[14px] font-medium leading-snug text-soft">
          Drei Pläne, keine versteckten Kosten. Die Auto-Einteilung ist Teil von Ultra.
        </p>
        <div className="mt-4 flex flex-col gap-2.5">
          {(Object.keys(TARIFE) as TarifId[]).map((id) => {
            const plan = TARIFE[id];
            const aktiv = stand?.tarif === id;
            const upgrade = stand !== null && stufe[id] > stufe[stand.tarif];
            return (
              <section
                key={id}
                className={`rounded-[20px] p-4 ${
                  aktiv ? "bg-primary-faint ring-1 ring-primary/25" : "bg-fill"
                }`}
              >
                <div className="flex items-baseline justify-between gap-3">
                  <h3 className="text-[18px] font-bold tracking-tight">Schifta {plan.name}</h3>
                  <span className="shrink-0 text-[13.5px] font-bold text-primary">
                    {preisLabelFuer(id)}
                  </span>
                </div>
                <p className="mt-0.5 text-[13.5px] font-medium text-soft">{plan.claim}</p>
                <ul className="mt-2.5 flex flex-col gap-1">
                  {plan.features.slice(0, 4).map((f) => (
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
                ) : upgrade && stand?.isOwner ? (
                  <button
                    type="button"
                    onClick={() => void wechseln(id)}
                    disabled={busy}
                    className="btn-gradient mt-3 w-full rounded-full py-2.5 text-[14px] font-bold text-white transition disabled:opacity-50"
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
        <p className="mt-3 text-[12.5px] font-medium leading-snug text-soft">
          Ehrlich: Solange ein Preis noch nicht feststeht, wird nichts abgebucht.
        </p>
        {note && (
          <p className="mt-3 rounded-2xl bg-secondary-soft px-4 py-3 text-[13.5px] font-medium">{note}</p>
        )}
      </div>
    </Sheet>
  );
}
