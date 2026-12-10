"use client";

import { useCallback, useEffect, useState } from "react";
import type { ScheduleEntry, SwapRequest } from "@/lib/types";

type Offer = ScheduleEntry & { ownerName: string };

function dateLabel(iso: string): string {
  return new Date(`${iso}T12:00:00`).toLocaleDateString("de-DE", { weekday: "short", day: "numeric", month: "short" });
}
function todayStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/**
 * Tausch-Börse: eigene Einsätze anbieten, Angebote von Kollegen übernehmen.
 * Die Freigabe macht der Admin — erst dann wechselt der Einsatz den Besitzer.
 */
export default function SwapBoard() {
  const [hasCompany, setHasCompany] = useState<boolean | null>(null);
  const [offers, setOffers] = useState<Offer[]>([]);
  const [myRequests, setMyRequests] = useState<SwapRequest[]>([]);
  const [ownEntries, setOwnEntries] = useState<ScheduleEntry[]>([]);
  const [myEmail, setMyEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [hint, setHint] = useState("");

  const load = useCallback(async () => {
    const [swapRes, schedRes] = await Promise.all([
      fetch("/api/swaps", { cache: "no-store" }).catch(() => null),
      fetch("/api/schedule", { cache: "no-store" }).catch(() => null),
    ]);
    if (swapRes?.ok) {
      const data = await swapRes.json();
      setHasCompany(true);
      setMyEmail(String(data.me?.email || "").toLowerCase());
      setOffers(Array.isArray(data.offers) ? data.offers : []);
      setMyRequests(Array.isArray(data.myRequests) ? data.myRequests : []);
    } else {
      setHasCompany(false);
    }
    if (schedRes?.ok) {
      const data = await schedRes.json();
      const today = todayStr();
      setOwnEntries((data.entries || []).filter((e: ScheduleEntry) => e.date >= today));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // Nach Composer-Aktionen (Anbieten/Übernehmen) die Börse auffrischen.
  useEffect(() => {
    const refresh = () => void load();
    window.addEventListener("schifta:assignments-changed", refresh);
    return () => window.removeEventListener("schifta:assignments-changed", refresh);
  }, [load]);

  if (hasCompany === null || !hasCompany) return null;

  async function act(body: Record<string, unknown>, okText: string) {
    setBusy(true);
    setHint("");
    const res = await fetch("/api/swaps", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }).catch(() => null);
    setBusy(false);
    if (!res?.ok) {
      const data = res ? await res.json().catch(() => ({})) : {};
      setHint(data.error || "Das hat nicht geklappt.");
      return;
    }
    setHint(okText);
    void load();
  }

  const foreignOffers = offers.filter((o) => !myRequests.some((r) => r.entryId === o.id && r.status === "genehmigt"));
  return (
    <div className="mt-14">
      <h2 className="text-section font-bold tracking-tight">Tausch-Börse</h2>

      {ownEntries.length > 0 && (
        <div className="mt-4 rounded-card bg-white p-5 ring-1 ring-line">
          <p className="text-[15px] font-semibold">Meine kommenden Einsätze</p>
          <ul className="mt-2 flex flex-col">
            {ownEntries.map((e) => (
              <li key={e.id} className="flex items-center justify-between gap-3 border-b border-divider py-3 last:border-0">
                <div className="min-w-0">
                  <p className="truncate text-[15px] font-semibold">{e.title}</p>
                  <p className="text-[13px] text-faint">
                    {dateLabel(e.date)} · {e.startTime}
                    {e.endTime ? `–${e.endTime}` : ""} Uhr
                  </p>
                </div>
                {e.swapOffer ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => act({ action: "withdraw", entryId: e.id }, "Angebot zurückgenommen.")}
                    className="shrink-0 rounded-full bg-fill px-4 py-2 text-[13px] font-semibold text-soft transition hover:text-ink disabled:opacity-50"
                  >
                    Angeboten — zurücknehmen
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => act({ action: "offer", entryId: e.id }, "Einsatz ist in der Börse.")}
                    className="shrink-0 rounded-full bg-ink px-4 py-2 text-[13px] font-semibold text-white transition hover:bg-ink/70 disabled:opacity-50"
                  >
                    Zum Tausch anbieten
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      {foreignOffers.length > 0 && (
        <div className="mt-4 rounded-card bg-white p-5 ring-1 ring-line">
          <p className="text-[15px] font-semibold">Angebote im Team</p>
          <ul className="mt-2 flex flex-col">
            {foreignOffers.map((o) => {
              const requested = myRequests.some((r) => r.entryId === o.id && r.status === "offen");
              const own = o.userEmail.toLowerCase() === myEmail;
              return (
                <li key={o.id} className="flex items-center justify-between gap-3 border-b border-divider py-3 last:border-0">
                  <div className="min-w-0">
                    <p className="truncate text-[15px] font-semibold">{o.title}</p>
                    <p className="text-[13px] text-faint">
                      {dateLabel(o.date)} · {o.startTime}
                      {o.endTime ? `–${o.endTime}` : ""} Uhr · von {o.ownerName}
                    </p>
                  </div>
                  {!own &&
                    (requested ? (
                      <span className="shrink-0 rounded-full bg-fill px-4 py-2 text-[13px] font-semibold text-soft">
                        Angefragt — Admin entscheidet
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          act(
                            { action: "accept", entryId: o.id, ownerEmail: o.userEmail },
                            "Übernahme angefragt — dein Admin gibt sie frei.",
                          )
                        }
                        className="shrink-0 rounded-full bg-ink px-4 py-2 text-[13px] font-semibold text-white transition hover:bg-ink/70 disabled:opacity-50"
                      >
                        Übernehmen
                      </button>
                    ))}
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {myRequests.length > 0 && (
        <ul className="mt-4 flex flex-col">
          {myRequests.map((r) => (
            <li key={r.id} className="flex items-center justify-between gap-3 border-b border-divider py-3">
              <p className="min-w-0 truncate text-[15px]">
                „{r.entryTitle}" · {dateLabel(r.entryDate)} — {r.fromName} → {r.toName}
              </p>
              <span
                className={`shrink-0 rounded-full px-3 py-1 text-[13px] font-semibold ${
                  r.status === "genehmigt" ? "bg-ink text-white" : r.status === "abgelehnt" ? "bg-white text-faint ring-1 ring-line" : "bg-fill text-soft"
                }`}
              >
                {r.status === "offen" ? "Offen" : r.status === "genehmigt" ? "Genehmigt" : "Abgelehnt"}
              </span>
            </li>
          ))}
        </ul>
      )}

      {hint && <p className="mt-3 text-[13px] text-soft">{hint}</p>}
    </div>
  );
}
