"use client";

/**
 * Profilkarte (Stefan, 17.12.2026): so sieht jedes Profil aus, Mitarbeit wie Leitung. Das Foto füllt die
 * Karte, Name, Rolle und drei Kennzahlen des Monats liegen unten auf dem Bild, darunter die Tasten auf Glas.
 * Ohne Foto trägt die Karte den Markenverlauf mit den Anfangsbuchstaben. Gleich auf iPhone (`ProfileCard`)
 * und Android (`ProfileCard`). Daten: /api/profile/card.
 */
import { useEffect, useState, type ReactNode } from "react";
import { useT } from "@/lib/i18n/client";
import { CARD_LOOKS, cardGradient, type CardLookName } from "./CardLook";

export type Card = { email: string; name: string; avatarUrl: string | null; tone?: string | null; role: "owner" | "admin" | "worker"; company: string; since: string | null; monthMinutes: number; shifts: number; sites: number; working: boolean; phone: string | null; self: boolean; about?: string | null; city?: string | null; stars?: number | null; ratings?: number; jobs?: number; hasCard?: boolean };

export function useCard(email: string | undefined, tick = 0): Card | null {
  const [card, setCard] = useState<Card | null>(null);
  useEffect(() => {
    if (email === undefined) return;
    let live = true;
    void fetch(`/api/profile/card${email ? `?email=${encodeURIComponent(email)}` : ""}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => live && d?.card && setCard(d.card))
      .catch(() => undefined);
    return () => { live = false; };
  }, [email, tick]);
  return card;
}

const initials = (name: string) => name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() || "").join("");

export default function ProfilKarte({ card, name, avatarUrl, look, children }: { card: Card | null; /** Gewählte Farbwelt (nur die eigene Karte). */ look?: CardLookName; /** Solange die Karte lädt. */ name?: string; avatarUrl?: string | null; /** Tasten unten auf der Karte. */ children?: ReactNode }) {
  const { t, locale } = useT();
  const shown = card?.name || name || "";
  const photo = card ? card.avatarUrl : avatarUrl;
  const hours = card ? Math.floor(card.monthMinutes / 60) : 0;
  const since = card?.since ? new Date(card.since).toLocaleDateString(locale, { month: "short", year: "numeric" }) : "–";
  const lead = card && card.role !== "worker";
  return (
    <article className={`pk2 ${photo ? "" : "is-plain"} ${photo && card?.tone ? "is-avatar" : ""} ${look ? "has-look" : ""}`} style={look ? ({ background: cardGradient(look), "--pk-look": CARD_LOOKS[look][1] } as React.CSSProperties) : photo && card?.tone ? { background: `#${card.tone}` } : undefined}>
      {photo ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img className="pk2-photo" src={photo} alt="" draggable={false} />
      ) : (
        <span className="pk2-letters" aria-hidden>{initials(shown)}</span>
      )}
      <div className="pk2-in">
        {card?.working && <span className="pk2-live"><i />{t("pk.working")}</span>}
        <h2>
          {shown}
          {lead && (
            <svg width="20" height="20" viewBox="0 0 24 24" aria-label={t("pf.role.owner")} role="img"><path fill="#4597ee" d="m12 1.800 2.500 1.900 3.100-.1 1 3 2.600 1.800-1 3 1 3-2.600 1.800-1 3-3.100-.1L12 22.200l-2.500-1.900-3.100.1-1-3-2.600-1.800 1-3-1-3L5.400 6.600l1-3 3.100.1Z" /><path d="m8.300 12.200 2.500 2.500 4.900-5.200" fill="none" stroke="#fff" strokeWidth="2.200" strokeLinecap="round" strokeLinejoin="round" /></svg>
          )}
        </h2>
        <p>{card ? `${t(`pf.role.${card.role}`)} · ${card.company}` : "\u00a0"}</p>
        {card?.about && <p className="pk2-about">{card.about}</p>}
        {/* Arbeitszahlen anderer gibt der Server nur der Leitung (stats: false = nur Nullen): dann stehen sie nicht da. */}
        {(card as { stats?: boolean } | null)?.stats !== false && (
          <dl>
            <div><dt>{card ? `${hours} h` : "–"}</dt><dd>{t("pk.month")}</dd></div>
            {card?.stars ? <div><dt><span aria-hidden>★ </span>{card.stars.toLocaleString(locale)}</dt><dd>{t("pk.rating")}</dd></div> : <div><dt>{card ? card.shifts : "–"}</dt><dd>{t("pk.shifts")}</dd></div>}
            <div><dt>{since}</dt><dd>{t("pk.since")}</dd></div>
          </dl>
        )}
        {children && <div className="pk2-do">{children}</div>}
      </div>
    </article>
  );
}

export const MailIcon = () => <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.200" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M20 15.500a2.500 2.500 0 0 1-2.500 2.500H9l-5 3.500V7A2.500 2.500 0 0 1 6.500 4.500h11A2.500 2.500 0 0 1 20 7Z" /></svg>;
export const PhoneIcon = () => <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.200" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M5 4h3.500l1.700 4.300-2.200 1.500a11 11 0 0 0 6.200 6.200l1.500-2.200L20 15.500V19a1.500 1.500 0 0 1-1.600 1.500C10.600 20 4 13.400 3.500 5.600A1.500 1.500 0 0 1 5 4Z" /></svg>;
export const CameraIcon = () => <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.200" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M9 5 7.600 7H5.500A2.500 2.500 0 0 0 3 9.500v7A2.500 2.500 0 0 0 5.500 19h13a2.500 2.500 0 0 0 2.500-2.500v-7A2.500 2.500 0 0 0 18.500 7h-2.100L15 5Z" /><circle cx="12" cy="13" r="3.400" /></svg>;
