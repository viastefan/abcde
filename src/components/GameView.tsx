"use client";

import { useCallback, useEffect, useState } from "react";

/**
 * Fortschritt (Gamification, Stefan 11.12.2026): Die Spiel-Ansicht
 * der Mitarbeiter — Meilenstein-Strecke (eigener Weg mit erreichten
 * und kommenden Stationen), Level mit Fortschritt zum Aufstieg,
 * Coins-Konto (jede Buchung einzeln), Pokal-Sammlung und Prämien
 * zum Einlösen. Für Admins zusätzlich: Team-Fortschritt, Prämien
 * verwalten, Einlösungen bestätigen, Ranglisten-Schalter.
 * Durchgehend positiv: Es gibt nur Plus für echte Leistung.
 */

type LevelInfo = {
  level: number;
  name: string;
  from: number;
  nextAt: number | null;
  nextName: string | null;
  progress: number;
  toGo: number;
};
type LedgerEntry = { id: string; kind: string; coins: number; reason: string; at: string };
type Trophy = { id: string; title: string; hint: string; glyph: string; unlocked: boolean; at: string | null };
type Station = { key: string; label: string; sub: string; reached: boolean; current: boolean };
type Reward = { id: string; title: string; description?: string; cost: number; active: boolean };
type Redemption = {
  id: string;
  title: string;
  cost: number;
  userEmail: string;
  userName: string;
  status: "angefragt" | "eingeloest" | "abgelehnt";
  createdAt: string;
};
type MeState = {
  balance: number;
  lifetime: number;
  level: LevelInfo;
  ledger: LedgerEntry[];
  trophies: Trophy[];
  stations: Station[];
  rewards: Reward[];
  redemptions: Redemption[];
};
type AdminState = {
  team: { email: string; name: string; balance: number; lifetime: number; level: LevelInfo; trophies: number }[];
  rewards: Reward[];
  redemptions: Redemption[];
  leaderboardEnabled: boolean;
};
type TeamRow = { email: string; name: string; lifetime: number; level: LevelInfo; me: boolean };

function CoinDot({ size = 18 }: { size?: number }) {
  return (
    <span
      aria-hidden
      className="inline-flex shrink-0 items-center justify-center rounded-full bg-primary font-bold text-white"
      style={{ width: size, height: size, fontSize: size * 0.52 }}
    >
      C
    </span>
  );
}

function dateLabel(iso: string): string {
  return new Date(iso).toLocaleDateString("de-DE", { day: "numeric", month: "short" });
}

const STATUS_LABEL: Record<Redemption["status"], string> = {
  angefragt: "Angefragt",
  eingeloest: "Eingelöst",
  abgelehnt: "Abgelehnt",
};
const STATUS_CLS: Record<Redemption["status"], string> = {
  angefragt: "bg-secondary-soft text-secondary",
  eingeloest: "bg-primary-faint text-primary",
  abgelehnt: "bg-fill text-faint",
};

export default function GameView({ isAdmin }: { isAdmin: boolean }) {
  const [me, setMe] = useState<MeState | null>(null);
  const [admin, setAdmin] = useState<AdminState | null>(null);
  const [team, setTeam] = useState<{ enabled: boolean; team: TeamRow[] } | null>(null);
  const [msg, setMsg] = useState("");
  const [tarif, setTarif] = useState<"free" | "team" | "ultra">("free");
  const [busy, setBusy] = useState("");
  // Prämien-Formular (Admin)
  const [rTitle, setRTitle] = useState("");
  const [rCost, setRCost] = useState("");
  const [rDesc, setRDesc] = useState("");

  const load = useCallback(async () => {
    const [meRes, teamRes] = await Promise.all([
      fetch("/api/game/me", { cache: "no-store" }).catch(() => null),
      fetch("/api/game/team", { cache: "no-store" }).catch(() => null),
    ]);
    if (meRes?.ok) setMe((await meRes.json()) as MeState);
    const cRes = await fetch("/api/company", { cache: "no-store" }).catch(() => null);
    if (cRes?.ok) {
      const cd = await cRes.json().catch(() => null);
      if (cd?.company)
        setTarif(cd.company.tarif === "ultra" ? "ultra" : cd.company.tarif === "team" ? "team" : "free");
    }
    if (teamRes?.ok) setTeam((await teamRes.json()) as { enabled: boolean; team: TeamRow[] });
    if (isAdmin) {
      const aRes = await fetch("/api/game/admin", { cache: "no-store" }).catch(() => null);
      if (aRes?.ok) setAdmin((await aRes.json()) as AdminState);
    }
  }, [isAdmin]);

  useEffect(() => {
    void load();
  }, [load]);

  async function redeem(reward: Reward) {
    setBusy(reward.id);
    setMsg("");
    const res = await fetch("/api/game/redeem", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ rewardId: reward.id }),
    }).catch(() => null);
    const data = res ? await res.json().catch(() => null) : null;
    setBusy("");
    if (res?.ok) {
      setMsg(`Stark — „${reward.title}" ist angefragt! Dein Admin bestätigt die Einlösung.`);
      await load();
    } else {
      setMsg(data?.error || "Das hat nicht geklappt — bitte erneut versuchen.");
    }
  }

  async function adminPost(payload: Record<string, unknown>, okMsg: string) {
    setBusy("admin");
    setMsg("");
    const res = await fetch("/api/game/admin", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }).catch(() => null);
    const data = res ? await res.json().catch(() => null) : null;
    setBusy("");
    if (res?.ok) {
      setMsg(okMsg);
      await load();
    } else {
      setMsg(data?.error || "Das hat nicht geklappt — bitte erneut versuchen.");
    }
  }

  if (!me) {
    return <p className="py-16 text-center text-[15px] text-faint">Dein Fortschritt lädt …</p>;
  }

  const levelStations = me.stations.filter((s) => s.key.startsWith("level-"));
  const unlockedCount = me.trophies.filter((t) => t.unlocked).length;

  return (
    <div className="mx-auto w-full max-w-2xl">
      {/* Kopf: Level + Coins */}
      <section className="rounded-[24px] bg-primary-faint p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-[14.5px] font-bold text-primary">Level {me.level.level}</p>
            <h2 className="mt-1 text-[34px] font-bold leading-[1.02] tracking-tight">{me.level.name}</h2>
            <p className="mt-2 text-[15px] font-medium text-soft">
              {me.level.nextAt
                ? `Noch ${me.level.toGo} Coins bis Level ${me.level.level + 1} · ${me.level.nextName}`
                : "Höchstes Level erreicht — Legenden-Status!"}
            </p>
          </div>
          <div className="flex items-center gap-2 rounded-full bg-white px-4 py-2.5 shadow-sm">
            <CoinDot size={24} />
            <span className="text-[22px] font-bold tabular-nums">{me.balance}</span>
          </div>
        </div>
        <div className="mt-5 h-3.5 overflow-hidden rounded-full bg-white">
          <div
            className="h-full rounded-full bg-primary transition-all duration-700"
            style={{ width: `${Math.round(me.level.progress * 100)}%` }}
          />
        </div>
      </section>

      {msg && (
        <p className="mt-4 rounded-2xl bg-secondary-soft px-4 py-3 text-[14px] font-medium text-ink">{msg}</p>
      )}

      {/* Upgrade-Fläche im Free-Tarif (nur Admins): positiv, kein Banner —
          Prämien & Rangliste entfalten sich mit Team für den ganzen Betrieb. */}
      {isAdmin && tarif === "free" && (
        <section className="mt-4 rounded-[24px] bg-primary p-5 text-white">
          <p className="text-[13px] font-bold uppercase tracking-[0.06em] text-white/70">Schifta Team</p>
          <h3 className="mt-1 text-[21px] font-bold leading-[1.1] tracking-tight">Mehr mit Team freischalten</h3>
          <p className="mt-1.5 text-[14.5px] font-medium leading-snug text-white/85">
            Eigene Prämien für dein Team und Rangliste auf Wunsch —
            dein Fortschritt-System wird zum Betriebs-System. Die Auto-Einteilung gibt es in Ultra.
          </p>
          <button
            type="button"
            onClick={() => window.dispatchEvent(new CustomEvent("schifta:open-settings"))}
            className="mt-3.5 rounded-full bg-white px-5 py-2.5 text-[14px] font-bold text-primary transition hover:bg-white/85"
          >
            Preise ansehen
          </button>
        </section>
      )}

      {/* Meilenstein-Strecke */}
      <h3 className="mt-8 text-[17px] font-bold tracking-tight">Dein Weg</h3>
      <ol className="mt-3">
        {levelStations.map((s, i) => (
          <li key={s.key} className="relative flex gap-4 pb-5 last:pb-0">
            {i < levelStations.length - 1 && (
              <span
                aria-hidden
                className={`absolute left-[17px] top-9 h-[calc(100%-28px)] w-0.5 ${s.reached ? "bg-primary" : "bg-line"}`}
              />
            )}
            <span
              aria-hidden
              className={`relative z-10 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[14px] font-bold ${
                s.reached
                  ? "bg-primary text-white"
                  : s.current
                    ? "bg-white text-primary ring-2 ring-primary"
                    : "bg-fill text-faint ring-1 ring-line"
              }`}
            >
              {s.reached ? "✓" : i + 2}
            </span>
            <span className="pt-1.5">
              <span className={`block text-[15px] font-semibold leading-tight ${s.reached || s.current ? "text-ink" : "text-faint"}`}>
                {s.label}
              </span>
              <span className="mt-0.5 block text-[13px] text-faint">
                {s.reached ? "Geschafft — stark!" : s.sub}
              </span>
            </span>
          </li>
        ))}
      </ol>

      {/* Pokale */}
      <h3 className="mt-8 text-[17px] font-bold tracking-tight">
        Pokale <span className="text-[14px] font-semibold text-faint">· {unlockedCount} von {me.trophies.length}</span>
      </h3>
      <div className="mt-3 grid grid-cols-3 gap-2.5">
        {me.trophies.map((t) => (
          <div
            key={t.id}
            className={`rounded-[18px] p-3.5 text-center ${t.unlocked ? "bg-secondary-soft" : "bg-fill"}`}
          >
            <span
              aria-hidden
              className={`mx-auto flex h-11 w-11 items-center justify-center rounded-full text-[19px] ${
                t.unlocked ? "bg-white text-secondary" : "bg-white/70 text-faint"
              }`}
            >
              {t.glyph}
            </span>
            <p className={`mt-2.5 text-[14.5px] font-bold leading-tight ${t.unlocked ? "text-ink" : "text-soft"}`}>
              {t.title}
            </p>
            <p className="mt-1 text-[13px] font-medium leading-snug text-soft">
              {t.unlocked ? `Geholt · ${t.at ? dateLabel(t.at) : ""}` : t.hint}
            </p>
          </div>
        ))}
      </div>

      {/* Prämien */}
      <h3 className="mt-8 text-[17px] font-bold tracking-tight">Prämien</h3>
      {me.rewards.length === 0 ? (
        <p className="mt-3 rounded-[18px] bg-fill px-4 py-3.5 text-[14px] text-soft">
          Noch keine Prämien angelegt — dein Admin kann hier Belohnungen für deine Coins einstellen.
        </p>
      ) : (
        <div className="mt-3 flex flex-col gap-2.5">
          {me.rewards.map((r) => {
            const afford = me.balance >= r.cost;
            return (
              <div key={r.id} className="flex items-center gap-3 rounded-[18px] bg-white p-4 ring-1 ring-line">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[15px] font-bold">{r.title}</p>
                  {r.description && <p className="mt-0.5 truncate text-[13px] text-soft">{r.description}</p>}
                  <p className="mt-1 flex items-center gap-1.5 text-[13px] font-semibold text-primary">
                    <CoinDot size={15} /> {r.cost} Coins
                  </p>
                </div>
                <button
                  type="button"
                  disabled={!afford || busy === r.id}
                  onClick={() => void redeem(r)}
                  className={`shrink-0 rounded-full px-4 py-2.5 text-[13.5px] font-semibold transition ${
                    afford ? "bg-primary text-white hover:bg-primary/85" : "bg-fill text-faint"
                  }`}
                >
                  {afford ? "Einlösen" : `Noch ${r.cost - me.balance}`}
                </button>
              </div>
            );
          })}
        </div>
      )}
      {me.redemptions.length > 0 && (
        <div className="mt-3 flex flex-col gap-1.5">
          {me.redemptions.map((r) => (
            <p key={r.id} className="flex items-center justify-between gap-3 rounded-[14px] bg-fill px-4 py-2.5 text-[13.5px]">
              <span className="min-w-0 truncate font-medium">{r.title}</span>
              <span className={`shrink-0 rounded-full px-2.5 py-1 text-[13px] font-bold ${STATUS_CLS[r.status]}`}>
                {STATUS_LABEL[r.status]}
              </span>
            </p>
          ))}
        </div>
      )}

      {/* Rangliste (nur wenn die Firma sie freigeschaltet hat) */}
      {team?.enabled && team.team.length > 0 && (
        <>
          <h3 className="mt-8 text-[17px] font-bold tracking-tight">Team</h3>
          <div className="mt-3 flex flex-col gap-1.5">
            {team.team.map((p, i) => (
              <p
                key={p.email}
                className={`flex items-center gap-3 rounded-[14px] px-4 py-2.5 text-[14px] ${
                  p.me ? "bg-primary-faint font-semibold" : "bg-fill"
                }`}
              >
                <span className="w-5 text-center font-bold text-faint">{i + 1}</span>
                <span className="min-w-0 flex-1 truncate">{p.name}{p.me ? " (du)" : ""}</span>
                <span className="text-[13.5px] font-semibold text-soft">Level {p.level.level}</span>
                <span className="flex items-center gap-1 font-bold tabular-nums">
                  <CoinDot size={14} /> {p.lifetime}
                </span>
              </p>
            ))}
          </div>
        </>
      )}

      {/* Coin-Konto */}
      <h3 className="mt-8 text-[17px] font-bold tracking-tight">Coin-Konto</h3>
      {me.ledger.length === 0 ? (
        <p className="mt-3 rounded-[18px] bg-fill px-4 py-3.5 text-[14px] text-soft">
          Noch leer — deine erste abgeschlossene Schicht bringt die ersten Coins. Los geht&apos;s!
        </p>
      ) : (
        <div className="mt-3 flex flex-col divide-y divide-divider rounded-[18px] bg-white ring-1 ring-line">
          {me.ledger.map((e) => (
            <p key={e.id} className="flex items-center gap-3 px-4 py-3 text-[14px]">
              <span
                className={`w-14 shrink-0 font-bold tabular-nums ${e.coins >= 0 ? "text-primary" : "text-soft"}`}
              >
                {e.coins >= 0 ? `+${e.coins}` : e.coins}
              </span>
              <span className="min-w-0 flex-1 truncate">{e.reason}</span>
              <span className="shrink-0 text-[13.5px] text-faint">{dateLabel(e.at)}</span>
            </p>
          ))}
        </div>
      )}
      <p className="mt-3 text-[13.5px] font-medium leading-relaxed text-soft">
        So gibt&apos;s Coins: Schicht abgeschlossen +10 · pünktlich gestartet +5 · Aufgabe erledigt +8 ·
        Rundgang dokumentiert +12 · starke Woche (5 Schichten) +25.
      </p>

      {/* Admin-Bereich */}
      {isAdmin && admin && (
        <>
          <h3 className="mt-10 border-t border-divider pt-8 text-[17px] font-bold tracking-tight">
            Team-Fortschritt
          </h3>
          {admin.team.length === 0 ? (
            <p className="mt-3 rounded-[18px] bg-fill px-4 py-3.5 text-[14px] text-soft">
              Noch keine Mitarbeiter in der Firma.
            </p>
          ) : (
            <div className="mt-3 flex flex-col gap-1.5">
              {admin.team.map((p) => (
                <p key={p.email} className="flex items-center gap-3 rounded-[14px] bg-fill px-4 py-2.5 text-[14px]">
                  <span className="min-w-0 flex-1 truncate font-medium">{p.name}</span>
                  <span className="text-[13.5px] font-semibold text-soft">
                    Level {p.level.level} · {p.level.name}
                  </span>
                  <span className="text-[13.5px] text-faint">{p.trophies} Pokale</span>
                  <span className="flex items-center gap-1 font-bold tabular-nums">
                    <CoinDot size={14} /> {p.balance}
                  </span>
                </p>
              ))}
            </div>
          )}

          <h4 className="mt-7 text-[15px] font-bold tracking-tight">Offene Einlösungen</h4>
          {admin.redemptions.filter((r) => r.status === "angefragt").length === 0 ? (
            <p className="mt-2 text-[13.5px] text-faint">Gerade nichts offen — alles erledigt.</p>
          ) : (
            <div className="mt-2 flex flex-col gap-2">
              {admin.redemptions
                .filter((r) => r.status === "angefragt")
                .map((r) => (
                  <div key={r.id} className="rounded-[16px] bg-white p-3.5 ring-1 ring-line">
                    <p className="text-[14px] font-semibold">
                      {r.title} <span className="font-medium text-soft">· {r.userName} · {r.cost} Coins</span>
                    </p>
                    <div className="mt-2.5 flex gap-2">
                      <button
                        type="button"
                        disabled={busy === "admin"}
                        onClick={() =>
                          void adminPost(
                            { action: "decide", redemptionId: r.id, decision: "eingeloest" },
                            `„${r.title}" für ${r.userName} als eingelöst markiert.`,
                          )
                        }
                        className="rounded-full bg-primary px-4 py-2 text-[13px] font-semibold text-white transition hover:bg-primary/85"
                      >
                        Eingelöst bestätigen
                      </button>
                      <button
                        type="button"
                        disabled={busy === "admin"}
                        onClick={() =>
                          void adminPost(
                            { action: "decide", redemptionId: r.id, decision: "abgelehnt" },
                            `Abgelehnt — die Coins sind wieder bei ${r.userName}.`,
                          )
                        }
                        className="rounded-full bg-fill px-4 py-2 text-[13px] font-semibold text-soft transition hover:text-ink"
                      >
                        Ablehnen
                      </button>
                    </div>
                  </div>
                ))}
            </div>
          )}

          <h4 className="mt-7 text-[15px] font-bold tracking-tight">Prämien verwalten</h4>
          <div className="mt-2 flex flex-col gap-2">
            <div className="flex flex-wrap gap-2">
              <input
                value={rTitle}
                onChange={(e) => setRTitle(e.target.value)}
                placeholder="Name — z. B. Gutschein 10 €"
                className="min-w-[180px] flex-1 rounded-full bg-fill px-4 py-2.5 text-[14px] outline-none ring-primary/30 placeholder:text-faint focus:ring-2"
              />
              <input
                value={rCost}
                onChange={(e) => setRCost(e.target.value.replace(/[^0-9]/g, ""))}
                placeholder="Coins"
                inputMode="numeric"
                className="w-24 rounded-full bg-fill px-4 py-2.5 text-[14px] outline-none ring-primary/30 placeholder:text-faint focus:ring-2"
              />
            </div>
            <input
              value={rDesc}
              onChange={(e) => setRDesc(e.target.value)}
              placeholder="Kurzbeschreibung (optional)"
              className="rounded-full bg-fill px-4 py-2.5 text-[14px] outline-none ring-primary/30 placeholder:text-faint focus:ring-2"
            />
            <button
              type="button"
              disabled={busy === "admin" || !rTitle.trim() || !rCost}
              onClick={() =>
                void adminPost(
                  { action: "reward-create", title: rTitle, cost: Number(rCost), description: rDesc || undefined },
                  "Prämie angelegt — dein Team sieht sie ab sofort.",
                ).then(() => {
                  setRTitle("");
                  setRCost("");
                  setRDesc("");
                })
              }
              className="self-start rounded-full bg-ink px-5 py-2.5 text-[13.5px] font-semibold text-white transition hover:bg-ink/85 disabled:opacity-40"
            >
              Prämie anlegen
            </button>
          </div>
          <div className="mt-3 flex flex-col gap-1.5">
            {admin.rewards.map((r) => (
              <p key={r.id} className="flex items-center gap-3 rounded-[14px] bg-fill px-4 py-2.5 text-[14px]">
                <span className="min-w-0 flex-1 truncate font-medium">
                  {r.title} <span className="text-soft">· {r.cost} Coins</span>
                  {!r.active && <span className="text-faint"> · pausiert</span>}
                </span>
                <button
                  type="button"
                  disabled={busy === "admin"}
                  onClick={() =>
                    void adminPost(
                      { action: "reward-update", id: r.id, title: r.title, cost: r.cost, active: !r.active },
                      r.active ? "Prämie pausiert." : "Prämie ist wieder aktiv.",
                    )
                  }
                  className="shrink-0 text-[13.5px] font-semibold text-primary"
                >
                  {r.active ? "Pausieren" : "Aktivieren"}
                </button>
                <button
                  type="button"
                  disabled={busy === "admin"}
                  onClick={() =>
                    void adminPost({ action: "reward-delete", id: r.id }, "Prämie gelöscht.")
                  }
                  className="shrink-0 text-[13.5px] font-semibold text-danger"
                >
                  Löschen
                </button>
              </p>
            ))}
          </div>

          <label className="mt-7 flex cursor-pointer items-center justify-between gap-4 rounded-[16px] bg-fill px-4 py-3.5">
            <span>
              <span className="block text-[14px] font-semibold">Rangliste im Team zeigen</span>
              <span className="mt-0.5 block text-[13.5px] text-soft">
                Freiwillig: Zeigt verdiente Coins + Level aller — als Ansporn, nicht als Druck.
              </span>
            </span>
            <input
              type="checkbox"
              checked={admin.leaderboardEnabled}
              disabled={busy === "admin"}
              onChange={(e) =>
                void adminPost(
                  { action: "leaderboard", enabled: e.target.checked },
                  e.target.checked ? "Rangliste ist an." : "Rangliste ist aus.",
                )
              }
              className="h-5 w-5 shrink-0 accent-[#2545d3]"
            />
          </label>
        </>
      )}
    </div>
  );
}
