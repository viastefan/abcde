"use client";

import { EmptyState } from "./UiStates";
import { useCallback, useEffect, useState } from "react";

import { WordLoader } from "./Logo";

/**
 * Fortschritt (Belohnungs-System, ausgebaut 13.12.2026): eigener Weg
 * mit Stufen, Meilensteine, Prämien mit Anfrage → Bestätigung → aktiv
 * → eingelöst, Team-Momente mit „Danke" und das eigene Punkte-Konto
 * mit Prüfsummen-Status. Keine Rangliste, kein Vergleich, keine Abzüge
 * außer der Korrektur mit Grund. Admins verwalten darunter Anfragen,
 * Katalog, Korrekturen und Einstellungen.
 */

type LevelInfo = { level: number; name: string; from: number; nextAt: number | null; nextName: string | null; progress: number; toGo: number };
type LedgerEntry = { id: string; kind: string; coins: number; reason: string; at: string };
type Trophy = { id: string; title: string; hint: string; glyph: string; unlocked: boolean; at: string | null };
type Station = { key: string; label: string; sub: string; reached: boolean; current: boolean };
type Reward = { id: string; title: string; description?: string; cost: number; active: boolean };
type Status = "angefragt" | "aktiv" | "eingeloest" | "abgelehnt";
type Redemption = { id: string; rewardId?: string; title: string; cost: number; userEmail: string; userName: string; status: Status; createdAt: string; message?: string };
type Rule = { kind: string; label: string; points: number };
type MeState = {
  enabled: boolean;
  balance: number;
  available: number;
  lifetime: number;
  level: LevelInfo;
  ledger: LedgerEntry[];
  chain: { ok: boolean; checked: number; legacy: number; broken: number };
  trophies: Trophy[];
  stations: Station[];
  rules: Rule[];
  bonuses?: BonusRow[];
  rewards: Reward[];
  redemptions: Redemption[];
};
type EventKind = "schicht" | "puenktlich" | "checkliste" | "kontrolle" | "eingesprungen" | "kunde" | "schaden" | "uebergabe" | "material" | "rundgang" | "bewertung";
type Settings = { enabled: boolean; points: Record<EventKind, number>; levels: { at: number; name: string }[]; inspectionMin: number };
type AdminState = {
  settings: Settings;
  team: { email: string; name: string; balance: number; level: LevelInfo; milestone: string | null; chainOk: boolean }[];
  rewards: Reward[];
  redemptions: Redemption[];
  reliability?: { email: string; name: string; shifts: number; sickDays: number; suggest: boolean; given: boolean }[];
  bonuses?: BonusRow[];
  month?: string;
};
type BonusRow = { id: string; userEmail: string; userName: string; month: string; kind: "prozent" | "freier-tag" | "punkte"; value: number; reason: string; at: string };
const bonusText = (b: Pick<BonusRow, "kind" | "value">) =>
  b.kind === "prozent" ? `${String(b.value).replace(".", ",")} % Bonus` : b.kind === "freier-tag" ? "Ein freier Tag" : `${b.value} Punkte`;
const monthName = (m: string) => new Date(`${m}-15T12:00:00`).toLocaleDateString("de-DE", { month: "long", year: "numeric" });
type Mate = { email: string; name: string; moment: { title: string; at: string } | null };

const TROPHY_ICON: Record<string, string> = {
  "erste-schicht": "/icons3d/sanduhr.png",
  "zehn-schichten": "/icons3d/uhr.png",
  "fuenfzig-schichten": "/icons3d/kontrolle.png",
  "hundert-schichten": "/icons3d/pokal.png",
  "ein-jahr": "/icons3d/kalender.png",
};

const KIND_LABEL: Record<EventKind, string> = {
  schicht: "Schicht abgeschlossen",
  puenktlich: "Pünktlich gestartet",
  checkliste: "Checkliste vollständig",
  kontrolle: "Gute Kontrolle",
  eingesprungen: "Eingesprungen",
  kunde: "Lob vom Kunden",
  schaden: "Schaden mit Foto gemeldet",
  uebergabe: "Übergabe-Notiz geschrieben",
  material: "Materialbedarf gemeldet",
  rundgang: "Rundgang dokumentiert",
  bewertung: "Aufgabe abgenommen, bei 5 Sternen",
};

const STATUS_LABEL: Record<Status, string> = { angefragt: "Angefragt", aktiv: "Aktiv", eingeloest: "Eingelöst", abgelehnt: "Abgelehnt" };
const STATUS_CLS: Record<Status, string> = {
  angefragt: "bg-[#56a1f1] text-[#141414] dark:bg-[#3a3122] dark:text-[#509ef0]",
  aktiv: "bg-live/15 text-live",
  eingeloest: "bg-fill text-ink",
  abgelehnt: "bg-danger/10 text-danger",
};

const primary = "inline-flex h-10 shrink-0 items-center justify-center rounded-full bg-ink px-4 text-[14.5px] font-semibold text-paper transition active:scale-[0.98] disabled:opacity-40";
const secondary = "inline-flex h-10 shrink-0 items-center justify-center rounded-full bg-fill px-4 text-[14.5px] font-semibold text-ink transition active:scale-[0.98] disabled:opacity-40";
const card = "rounded-[22px] bg-white";
const field = "h-10 rounded-full bg-fill px-4 text-[15px] outline-none placeholder:text-faint focus:ring-2 focus:ring-primary/40";

const dateLabel = (iso: string) => new Date(iso).toLocaleDateString("de-DE", { day: "numeric", month: "short" });

function H({ children, id }: { children: React.ReactNode; id?: string }) {
  return <h3 id={id} className="mt-9 scroll-mt-24 text-[19px] font-bold tracking-tight">{children}</h3>;
}

export default function GameView({ isAdmin }: { isAdmin: boolean }) {
  const [me, setMe] = useState<MeState | null>(null);
  const [admin, setAdmin] = useState<AdminState | null>(null);
  const [mates, setMates] = useState<Mate[]>([]);
  const [thanked, setThanked] = useState<Record<string, boolean>>({});
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const [busy, setBusy] = useState("");
  const [failed, setFailed] = useState(false);
  const [rTitle, setRTitle] = useState("");
  const [rCost, setRCost] = useState("");
  const [declineId, setDeclineId] = useState<string | null>(null);
  const [declineMsg, setDeclineMsg] = useState("");
  const [fix, setFix] = useState<{ email: string; coins: string; reason: string } | null>(null);
  const [draft, setDraft] = useState<Settings | null>(null);
  const [openStation, setOpenStation] = useState<string | null>(null);
  const [bon, setBon] = useState<{ email: string; kind: "prozent" | "freier-tag" | "punkte"; value: string; reason: string } | null>(null);

  const load = useCallback(async () => {
    const [meRes, teamRes] = await Promise.all([
      fetch("/api/game/me", { cache: "no-store" }).catch(() => null),
      fetch("/api/game/team", { cache: "no-store" }).catch(() => null),
    ]);
    if (meRes?.ok) setMe((await meRes.json()) as MeState);
    setFailed(!meRes?.ok);
    if (teamRes?.ok) setMates(((await teamRes.json()) as { team: Mate[] }).team || []);
    if (isAdmin) {
      const aRes = await fetch("/api/game/admin", { cache: "no-store" }).catch(() => null);
      if (aRes?.ok) {
        const a = (await aRes.json()) as AdminState;
        setAdmin(a);
        setDraft((d) => d || a.settings);
      }
    }
  }, [isAdmin]);

  useEffect(() => {
    void load();
  }, [load]);

  async function send(url: string, payload: Record<string, unknown>, okText: string, key = "x") {
    setBusy(key);
    setMsg(null);
    const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) }).catch(() => null);
    const data = res ? await res.json().catch(() => null) : null;
    setBusy("");
    if (res?.ok) {
      setMsg({ text: okText, ok: true });
      await load();
      return true;
    }
    setMsg({ text: data?.error || "Das hat nicht geklappt — bitte noch einmal.", ok: false });
    return false;
  }

  if (!me && failed) return <EmptyState icon="pokal" title="Dein Fortschritt ist gerade nicht da." sub="Prüf dein Netz und versuch es noch einmal." actionLabel="Noch einmal" onAction={() => { setFailed(false); void load(); }} />;
  if (!me) return <WordLoader again={() => void load()} className="py-16" text="Dein Fortschritt lädt …" />;

  const open = admin?.redemptions.filter((r) => r.status === "angefragt") || [];
  const active = admin?.redemptions.filter((r) => r.status === "aktiv") || [];

  return (
    <div className="w-full">
      {msg && (
        <p role="status" className={`mb-4 rounded-2xl px-4 py-3 text-[15px] font-semibold ${msg.ok ? "bg-live/10 text-live" : "bg-danger/10 text-danger"}`}>
          {msg.text}
        </p>
      )}

      {!me.enabled ? (
        <section className={`${card} p-6`}>
          <h2 className="text-[24px] font-bold tracking-tight">Belohnungen sind aus</h2>
          <p className="mt-2 text-[16px] font-medium text-ink/80">
            {isAdmin ? "Du kannst sie unten in den Einstellungen einschalten." : "Deine Firma hat Belohnungen gerade ausgeschaltet."}
          </p>
        </section>
      ) : (
        <>
          {/* Fortschritt neu (13.12.2026): goldgelbe Hero-Karte mit großer
              Stufe und Punkten, drei Kacheln zum Springen, darunter der Weg
              als Strecke; jede Station lässt sich antippen und sagt, was sie
              bringt. */}
          <section className="gm-hero">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/icons3d/pokal.png" alt="" aria-hidden className="gm-cup" />
            <p className="gm-lvl">{me.level.name}</p>
            <p className="gm-pts">
              <span className="tabular-nums">{me.available}</span> {me.available === 1 ? "Punkt" : "Punkte"} frei
            </p>
            <div className="gm-bar" aria-hidden>
              <span style={{ transform: `scaleX(${Math.max(0.02, me.level.progress)})` }} />
            </div>
            <p className="gm-next">
              {me.level.nextAt ? `Noch ${me.level.toGo} Punkte bis ${me.level.nextName}` : "Höchste Stufe erreicht"}
            </p>
          </section>

          <div className="gm-tiles">
            {[
              { id: "gm-praemien", icon: "/icons3d/pokal.png", label: "Prämien", val: me.rewards.length ? `${me.rewards.length} zur Wahl` : "Noch keine" },
              { id: "gm-regeln", icon: "/icons3d/aufgaben.png", label: "Punkte sammeln", val: `${me.rules.length} Wege` },
              { id: "gm-konto", icon: "/icons3d/uhr.png", label: "Verlauf", val: `${me.lifetime} gesamt` },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                className="gm-tile"
                onClick={() => document.getElementById(t.id)?.scrollIntoView({ behavior: "smooth", block: "start" })}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={t.icon} alt="" aria-hidden />
                <span className="gm-tile-l">{t.label}</span>
                <span className="gm-tile-v">{t.val}</span>
              </button>
            ))}
          </div>

          <H>Dein Weg</H>
          <ol className="gm-path">
            {me.stations.map((s, i) => {
              const openIt = openStation === s.key;
              return (
                <li key={s.key} className={`gm-st ${s.reached ? "is-done" : ""} ${s.current ? "is-now" : ""}`} style={{ ["--i" as string]: i }}>
                  <span className="gm-track" aria-hidden />
                  <button type="button" className="gm-st-b" onClick={() => setOpenStation(openIt ? null : s.key)} aria-expanded={openIt}>
                    <span className="gm-node" aria-hidden>
                      {s.reached ? (
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
                      ) : s.current ? <span className="gm-dot" /> : null}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="gm-st-t">{s.label}</span>
                      <span className="gm-st-s">{s.reached ? "Erreicht" : s.current ? "Hier stehst du" : s.sub}</span>
                    </span>
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden className={`gm-chev ${openIt ? "is-open" : ""}`}><path d="m6 9 6 6 6-6" /></svg>
                  </button>
                  {openIt && (
                    <p className="gm-st-more">
                      {s.reached
                        ? `Geschafft: ${s.sub}. Das steht dauerhaft auf deinem Konto und zählt für deine Stufe.`
                        : s.current
                          ? `${s.sub}. ${me.level.nextAt ? `Noch ${me.level.toGo} Punkte, dann geht es weiter zu ${me.level.nextName}.` : ""} Jede Schicht, jede vollständige Checkliste bringt dich näher.`
                          : `${s.sub}. Erreichst du diese Station, bekommst du ein neues Abzeichen und mehr Prämien werden möglich.`}
                    </p>
                  )}
                </li>
              );
            })}
          </ol>

          {(me.bonuses || []).length > 0 && (
            <>
              <H>Deine Boni</H>
              <ul className="mt-3 flex flex-col gap-2">
                {(me.bonuses || []).map((b) => (
                  <li key={b.id} className={`${card} px-4 py-3`}>
                    <p className="text-[16px] font-semibold">{bonusText(b)}, {monthName(b.month)}</p>
                    <p className="text-[15px] font-medium text-ink/75">{b.reason}</p>
                  </li>
                ))}
              </ul>
            </>
          )}

          <H>Meilensteine</H>
          <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-5">
            {me.trophies.map((t) => (
              <div key={t.id} className={`${card} px-3 py-4 text-center`}>
                {/* 3D-Zeichen je Meilenstein (13.12.2026): farbig nur, wenn
                    erreicht — sonst grau wie der Text daneben. */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={TROPHY_ICON[t.id] || "/icons3d/pokal.png"}
                  alt=""
                  aria-hidden
                  className={`mx-auto h-14 w-14 object-contain transition ${t.unlocked ? "trophy-on" : "trophy-off"}`}
                />
                <p className={`mt-2.5 text-[15px] font-bold leading-tight ${t.unlocked ? "" : "text-soft"}`}>{t.title}</p>
                <p className={`mt-1 text-[14px] font-medium ${t.unlocked ? "text-ink/75" : "text-soft"}`}>{t.unlocked && t.at ? dateLabel(t.at) : t.hint}</p>
              </div>
            ))}
          </div>

          <H id="gm-praemien">Prämien</H>
          {me.rewards.length === 0 ? (
            <p className={`${card} mt-3 px-4 py-4 text-[15px] font-medium`}>
              {isAdmin ? "Lege unten die erste Prämie an." : "Dein Admin hat noch keine Prämien angelegt."}
            </p>
          ) : (
            <div className="mt-3 flex flex-col gap-2">
              {me.rewards.map((r) => {
                const pending = me.redemptions.some((x) => x.status === "angefragt" && (x.rewardId ? x.rewardId === r.id : x.title === r.title));
                const afford = me.available >= r.cost;
                return (
                  <div key={r.id} className={`${card} flex items-center gap-3 px-4 py-3.5`}>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[16px] font-bold">{r.title}</p>
                      <p className="text-[15px] font-semibold text-ink/75">{r.cost} Punkte</p>
                    </div>
                    {pending ? (
                      <span className={`rounded-full px-3 py-1.5 text-[14px] font-bold ${STATUS_CLS.angefragt}`}>Angefragt</span>
                    ) : (
                      <button
                        className={afford ? primary : secondary}
                        disabled={!afford || busy === r.id}
                        onClick={() => void send("/api/game/redeem", { rewardId: r.id }, `„${r.title}" ist angefragt. Dein Admin bestätigt.`, r.id)}
                      >
                        {afford ? "Anfragen" : `Noch ${r.cost - me.available}`}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
          {me.redemptions.length > 0 && (
            <ul className="mt-3 flex flex-col gap-2">
              {me.redemptions.slice(0, 10).map((r) => (
                <li key={r.id} className={`${card} px-4 py-3`}>
                  <div className="flex items-center gap-3">
                    <span className="min-w-0 flex-1 truncate text-[15.5px] font-semibold">{r.title}</span>
                    <span className={`rounded-full px-3 py-1 text-[14px] font-bold ${STATUS_CLS[r.status]}`}>{STATUS_LABEL[r.status]}</span>
                  </div>
                  {r.message && <p className="mt-1.5 text-[15px] font-medium">„{r.message}“</p>}
                </li>
              ))}
            </ul>
          )}

          {mates.length > 0 && (
            <>
              <H>Dein Team</H>
              <ul className="mt-3 flex flex-col gap-2">
                {mates.slice(0, 30).map((m) => (
                  <li key={m.email} className={`${card} flex items-center gap-3 px-4 py-3`}>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[16px] font-semibold">{m.name}</p>
                      {m.moment && <p className="truncate text-[15px] font-medium text-ink/80">{m.moment.title} erreicht</p>}
                    </div>
                    <button
                      className={secondary}
                      disabled={thanked[m.email] || busy === `t:${m.email}`}
                      onClick={() =>
                        void send("/api/game/team", { email: m.email }, `${m.name.split(" ")[0]} weiß jetzt, dass du dankst.`, `t:${m.email}`).then((ok) => {
                          if (ok) setThanked((t) => ({ ...t, [m.email]: true }));
                        })
                      }
                    >
                      {thanked[m.email] ? "Gedankt" : "Sag Danke"}
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}

          <H id="gm-konto">Dein Konto</H>
          <p className={`mt-3 rounded-2xl px-4 py-3 text-[15px] font-semibold ${me.chain.ok ? "bg-live/10 text-live" : "bg-danger/10 text-danger"}`}>
            {me.chain.ok
              ? `Geprüft: ${me.chain.checked} ${me.chain.checked === 1 ? "Buchung" : "Buchungen"} lückenlos in der Prüfsummen-Kette${me.chain.legacy ? `, ${me.chain.legacy} ältere ohne Prüfsumme` : ""}.`
              : `Achtung: ${me.chain.broken} ${me.chain.broken === 1 ? "Buchung passt" : "Buchungen passen"} nicht zur Prüfsumme. Bitte melde das deinem Admin.`}
          </p>
          {me.ledger.length === 0 ? (
            <p className={`${card} mt-2 px-4 py-4 text-[15px] font-medium`}>Deine erste abgeschlossene Schicht bringt die ersten Punkte.</p>
          ) : (
            <ul className={`${card} mt-2 flex flex-col py-1`}>
              {me.ledger.map((e) => (
                <li key={e.id} className="flex items-center gap-3 px-4 py-2.5 text-[15px]">
                  <span className={`w-14 shrink-0 font-bold tabular-nums ${e.coins >= 0 ? "text-live" : "text-ink/70"}`}>{e.coins >= 0 ? `+${e.coins}` : e.coins}</span>
                  <span className="min-w-0 flex-1 truncate font-medium">{e.reason}</span>
                  <span className="shrink-0 font-medium text-ink/70">{dateLabel(e.at)}</span>
                </li>
              ))}
            </ul>
          )}
          <H id="gm-regeln">So gibt es Punkte</H>
          <ul className="mt-3 grid gap-2 sm:grid-cols-2">
            {me.rules.map((r) => (
              <li key={r.kind} className={`${card} flex items-center gap-3 px-4 py-3`}>
                <span className="min-w-0 flex-1 text-[15.5px] font-semibold">{r.label}</span>
                <span className="font-bold tabular-nums text-live">+{r.points}</span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-[15px] font-medium text-ink/80">Punkte verfallen nicht. Abgezogen wird nur, was du selbst einlöst.</p>
        </>
      )}

      {isAdmin && admin && draft && (
        <>
          {open.length > 0 && (
            <>
              <H>Anfragen</H>
              <ul className="mt-3 flex flex-col gap-2">
                {open.map((r) => (
                  <li key={r.id} className={`${card} px-4 py-3.5`}>
                    <p className="text-[16px] font-bold">{r.title}</p>
                    <p className="text-[15px] font-semibold text-ink/75">
                      {r.userName}, {r.cost} Punkte
                    </p>
                    {declineId === r.id ? (
                      <div className="mt-3 flex flex-col gap-2">
                        <input className={field} value={declineMsg} onChange={(e) => setDeclineMsg(e.target.value)} placeholder="Nachricht (optional)" aria-label="Nachricht" />
                        <div className="flex gap-2">
                          <button className={secondary} onClick={() => setDeclineId(null)}>
                            Abbrechen
                          </button>
                          <button
                            className="inline-flex h-10 items-center rounded-full bg-danger px-4 text-[14.5px] font-semibold text-white"
                            disabled={busy === "d"}
                            onClick={() =>
                              void send("/api/game/admin", { action: "decide", redemptionId: r.id, decision: "abgelehnt", message: declineMsg }, "Abgelehnt — die Punkte bleiben.", "d").then(() => {
                                setDeclineId(null);
                                setDeclineMsg("");
                              })
                            }
                          >
                            Ablehnen
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="mt-3 flex gap-2">
                        <button
                          className={primary}
                          disabled={busy === "d"}
                          onClick={() => void send("/api/game/admin", { action: "decide", redemptionId: r.id, decision: "bestaetigt" }, `Bestätigt — „${r.title}" ist für ${r.userName} aktiv.`, "d")}
                        >
                          Bestätigen
                        </button>
                        <button className={secondary} onClick={() => setDeclineId(r.id)}>
                          Ablehnen
                        </button>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </>
          )}

          {active.length > 0 && (
            <>
              <H>Aktive Prämien</H>
              <ul className="mt-3 flex flex-col gap-2">
                {active.map((r) => (
                  <li key={r.id} className={`${card} flex items-center gap-3 px-4 py-3`}>
                    <span className="min-w-0 flex-1 text-[15.5px] font-semibold">
                      {r.title}, {r.userName}
                    </span>
                    <button className={secondary} disabled={busy === "u"} onClick={() => void send("/api/game/admin", { action: "used", redemptionId: r.id }, "Als eingelöst markiert.", "u")}>
                      Eingelöst
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}

          <H>Zuverlässigkeit {admin.month ? monthName(admin.month) : ""}</H>
          <p className="mt-2 text-[15px] font-medium text-ink/75">Wer im Monat nie krank war und regelmäßig da ist, kann einen Bonus bekommen.</p>
          {(admin.reliability || []).length === 0 ? (
            <p className={`${card} mt-3 px-4 py-4 text-[15px] font-medium`}>Noch keine Schichten in diesem Monat.</p>
          ) : (
            <ul className="mt-3 flex flex-col gap-2">
              {(admin.reliability || []).map((r) => (
                <li key={r.email} className={`${card} px-4 py-3`}>
                  <div className="flex items-center gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[16px] font-semibold">{r.name}</p>
                      <p className="truncate text-[15px] font-medium text-ink/75">
                        {r.shifts} Schichten, {r.sickDays === 0 ? "nie krank" : `${r.sickDays} Krankheitstage`}
                        {r.given ? ", Bonus vergeben" : r.suggest ? ", Vorschlag: Bonus" : ""}
                      </p>
                    </div>
                    <button className={r.suggest && !r.given ? primary : secondary} onClick={() => setBon(bon?.email === r.email ? null : { email: r.email, kind: "prozent", value: "10", reason: r.sickDays === 0 ? "Im Monat nie krank, zuverlässig da" : "" })}>
                      Bonus
                    </button>
                  </div>
                  {bon?.email === r.email && (
                    <div className="mt-3 flex flex-col gap-2">
                      <div className="flex gap-2">
                        <select className={`${field} min-w-0 flex-1`} value={bon.kind} onChange={(e) => setBon({ ...bon, kind: e.target.value as typeof bon.kind, value: e.target.value === "prozent" ? "10" : e.target.value === "punkte" ? "100" : "1" })} aria-label="Art des Bonus">
                          <option value="prozent">Prozent auf den Lohn</option>
                          <option value="freier-tag">Ein freier Tag</option>
                          <option value="punkte">Punkte</option>
                        </select>
                        {bon.kind !== "freier-tag" && (
                          <input className={`${field} w-24`} value={bon.value} onChange={(e) => setBon({ ...bon, value: e.target.value.replace(/[^0-9.,]/g, "").replace(",", ".") })} inputMode="decimal" aria-label="Wert" />
                        )}
                      </div>
                      <input className={`${field} w-full`} value={bon.reason} onChange={(e) => setBon({ ...bon, reason: e.target.value })} placeholder="Grund" aria-label="Grund" />
                      <button
                        className={`${primary} self-end`}
                        disabled={busy === "b" || bon.reason.trim().length < 3}
                        onClick={() =>
                          void send("/api/game/admin", { action: "bonus", email: r.email, kind: bon.kind, value: Number(bon.value), reason: bon.reason }, `Bonus für ${r.name} vergeben.`, "b").then((ok) => {
                            if (ok) setBon(null);
                          })
                        }
                      >
                        Bonus vergeben
                      </button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
          {(admin.bonuses || []).length > 0 && (
            <ul className="mt-3 flex flex-col gap-2">
              {(admin.bonuses || []).slice(0, 8).map((b) => (
                <li key={b.id} className={`${card} px-4 py-3`}>
                  <p className="text-[16px] font-semibold">{b.userName}: {bonusText(b)}, {monthName(b.month)}</p>
                  <p className="text-[15px] font-medium text-ink/75">{b.reason}</p>
                </li>
              ))}
            </ul>
          )}

          <H>Team</H>
          {admin.team.length === 0 ? (
            <p className={`${card} mt-3 px-4 py-4 text-[15px] font-medium`}>Noch niemand im Team.</p>
          ) : (
            <ul className="mt-3 flex flex-col gap-2">
              {admin.team.map((p) => (
                <li key={p.email} className={`${card} px-4 py-3`}>
                  <div className="flex items-center gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[16px] font-semibold">{p.name}</p>
                      <p className="truncate text-[15px] font-medium text-ink/75">
                        {p.level.name}, {p.balance} Punkte{p.milestone ? `, ${p.milestone}` : ""}
                        {!p.chainOk ? ", Prüfsumme weicht ab" : ""}
                      </p>
                    </div>
                    <button className={secondary} onClick={() => setFix(fix?.email === p.email ? null : { email: p.email, coins: "", reason: "" })}>
                      Korrigieren
                    </button>
                  </div>
                  {fix?.email === p.email && (
                    <div className="mt-3 flex flex-col gap-2">
                      <div className="flex gap-2">
                        <input
                          className={`${field} w-28`}
                          value={fix.coins}
                          onChange={(e) => setFix({ ...fix, coins: e.target.value.replace(/[^0-9-]/g, "") })}
                          placeholder="± Punkte"
                          inputMode="numeric"
                          aria-label="Punkte"
                        />
                        <input className={`${field} min-w-0 flex-1`} value={fix.reason} onChange={(e) => setFix({ ...fix, reason: e.target.value })} placeholder="Grund" aria-label="Grund" />
                      </div>
                      <button
                        className={`${primary} self-end`}
                        disabled={busy === "c" || !Number(fix.coins) || fix.reason.trim().length < 5}
                        onClick={() =>
                          void send("/api/game/admin", { action: "correct", email: p.email, coins: Number(fix.coins), reason: fix.reason }, `Korrektur für ${p.name} gebucht.`, "c").then((ok) => {
                            if (ok) setFix(null);
                          })
                        }
                      >
                        Korrektur buchen
                      </button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}

          <H>Prämien-Katalog</H>
          <div className="mt-3 flex flex-wrap gap-2">
            <input className={`${field} min-w-[12rem] flex-1`} value={rTitle} onChange={(e) => setRTitle(e.target.value)} placeholder="z. B. Extra-Pause 30 Minuten" aria-label="Prämie" />
            <input className={`${field} w-28`} value={rCost} onChange={(e) => setRCost(e.target.value.replace(/[^0-9]/g, ""))} placeholder="Punkte" inputMode="numeric" aria-label="Punkte" />
            <button
              className={primary}
              disabled={busy === "r" || !rTitle.trim() || !rCost}
              onClick={() =>
                void send("/api/game/admin", { action: "reward-create", title: rTitle, cost: Number(rCost) }, "Prämie angelegt.", "r").then((ok) => {
                  if (ok) {
                    setRTitle("");
                    setRCost("");
                  }
                })
              }
            >
              Anlegen
            </button>
          </div>
          <ul className="mt-3 flex flex-col gap-2">
            {admin.rewards.map((r) => (
              <li key={r.id} className={`${card} flex items-center gap-2 px-4 py-3`}>
                <span className={`min-w-0 flex-1 truncate text-[15.5px] font-semibold ${r.active ? "" : "text-ink/55"}`}>
                  {r.title}, {r.cost} Punkte{r.active ? "" : ", pausiert"}
                </span>
                <button
                  className={secondary}
                  onClick={() => void send("/api/game/admin", { action: "reward-update", id: r.id, title: r.title, cost: r.cost, active: !r.active }, r.active ? "Pausiert." : "Wieder aktiv.", "r")}
                >
                  {r.active ? "Pausieren" : "Aktivieren"}
                </button>
                <button className="h-10 px-2 text-[14.5px] font-semibold text-danger" onClick={() => void send("/api/game/admin", { action: "reward-delete", id: r.id }, "Prämie gelöscht.", "r")}>
                  Löschen
                </button>
              </li>
            ))}
          </ul>

          <H>Einstellungen</H>
          <div className={`${card} mt-3 flex items-center justify-between gap-4 p-4`}>
            <span className="text-[16px] font-semibold">Belohnungen für das Team</span>
            <button
              role="switch"
              aria-checked={draft.enabled}
              aria-label="Belohnungen für das Team"
              onClick={() => setDraft({ ...draft, enabled: !draft.enabled })}
              className={`relative h-8 w-[52px] shrink-0 rounded-full transition ${draft.enabled ? "bg-live" : "bg-line"}`}
            >
              <span className={`absolute top-1 h-6 w-6 rounded-full bg-white shadow transition-all ${draft.enabled ? "left-6" : "left-1"}`} />
            </button>
          </div>
          <h4 className="mt-5 text-[16px] font-bold">Punkte je Ereignis</h4>
          <ul className="mt-2 grid gap-2 sm:grid-cols-2">
            {(Object.keys(KIND_LABEL) as EventKind[]).map((k) => (
              <li key={k} className={`${card} flex items-center gap-3 px-4 py-2.5`}>
                <span className="min-w-0 flex-1 text-[15px] font-semibold">{KIND_LABEL[k]}</span>
                <input
                  className={`${field} w-20 text-right`}
                  inputMode="numeric"
                  aria-label={`Punkte für ${KIND_LABEL[k]}`}
                  value={String(draft.points[k])}
                  onChange={(e) => setDraft({ ...draft, points: { ...draft.points, [k]: Number(e.target.value.replace(/[^0-9]/g, "") || 0) } })}
                />
              </li>
            ))}
          </ul>
          <h4 className="mt-5 text-[16px] font-bold">Stufen</h4>
          <ul className="mt-2 flex flex-col gap-2">
            {draft.levels.map((l, i) => (
              <li key={i} className={`${card} flex items-center gap-2 px-4 py-2.5`}>
                <input
                  className={`${field} min-w-0 flex-1`}
                  value={l.name}
                  aria-label={`Name der Stufe ${i + 1}`}
                  onChange={(e) => setDraft({ ...draft, levels: draft.levels.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)) })}
                />
                <span className="text-[15px] font-semibold">ab</span>
                <input
                  className={`${field} w-24 text-right`}
                  inputMode="numeric"
                  disabled={i === 0}
                  aria-label={`Punkte für Stufe ${i + 1}`}
                  value={String(l.at)}
                  onChange={(e) => setDraft({ ...draft, levels: draft.levels.map((x, j) => (j === i ? { ...x, at: Number(e.target.value.replace(/[^0-9]/g, "") || 0) } : x)) })}
                />
              </li>
            ))}
          </ul>
          <div className={`${card} mt-3 flex items-center gap-3 px-4 py-2.5`}>
            <span className="min-w-0 flex-1 text-[15px] font-semibold">Gute Kontrolle ab erledigten Bereichen (%)</span>
            <input
              className={`${field} w-20 text-right`}
              inputMode="numeric"
              aria-label="Schwelle für gute Kontrolle in Prozent"
              value={String(Math.round(draft.inspectionMin * 100))}
              onChange={(e) => setDraft({ ...draft, inspectionMin: Math.min(100, Number(e.target.value.replace(/[^0-9]/g, "") || 0)) / 100 })}
            />
          </div>
          <ul className="mt-4 flex flex-col gap-1.5 text-[15px] font-medium text-ink/85">
            <li>Punkte zählen Taten, nicht Stunden — Teilzeit wird nicht benachteiligt.</li>
            <li>Es gibt keine Rangliste und keinen Vergleich im Team.</li>
            <li>Abzüge gibt es nur als Korrektur mit Grund; sie steht im Protokoll.</li>
          </ul>
          <div className="mt-4 flex justify-end">
            <button className={primary} disabled={busy === "s"} onClick={() => void send("/api/game/admin", { action: "settings", settings: draft }, "Einstellungen gespeichert.", "s")}>
              Speichern
            </button>
          </div>
        </>
      )}
    </div>
  );
}
