"use client";

/**
 * Personen-Menü (13.12.2026): Tipp auf das Bild eines Mitwirkenden,
 * egal wo in der App, öffnet ein kleines Sheet mit dem, was man mit
 * dieser Person tun kann. Das eigene Bild öffnet die Einstellungen.
 */
import { useEffect, useState } from "react";
import Sheet from "./Sheet";
import ProfilKarte, { MailIcon, PhoneIcon, useCard } from "./ProfilKarte";
import { QUICK_TASK_EVENT } from "./QuickTask";
import { useT } from "@/lib/i18n/client";

export const PERSON_EVENT = "schifta:person";
export type PersonDetail = { email: string; name: string; avatarUrl?: string };

export default function PersonMenuHost({ onChat, onPlan }: { onChat: (email: string) => void; onPlan: () => void }) {
  const { t } = useT();
  const [person, setPerson] = useState<PersonDetail | null>(null);
  const [me, setMe] = useState("");

  useEffect(() => {
    fetch("/api/profile", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((p) => setMe(String(p?.me?.email || "").toLowerCase()))
      .catch(() => undefined);
    const on = (e: Event) => {
      const d = (e as CustomEvent<PersonDetail>).detail;
      if (!d?.email) return;
      setPerson(d);
    };
    window.addEventListener(PERSON_EVENT, on);
    return () => window.removeEventListener(PERSON_EVENT, on);
  }, []);

  useEffect(() => {
    if (person && me && person.email.toLowerCase() === me) {
      setPerson(null);
      window.dispatchEvent(new Event("schifta:open-settings"));
    }
  }, [person, me]);

  const card = useCard(person?.email);
  const own = Boolean(person && me && person.email.toLowerCase() === me);
  const first = (person?.name || "").trim().split(/\s+/)[0] || person?.name || "";
  const close = () => setPerson(null);
  const run = (fn: () => void) => {
    close();
    window.setTimeout(fn, 260);
  };

  const rows = person
    ? [
        { label: t("person.taskFor", { name: first }), icon: "/icons3d/aufgaben.png", go: () => window.dispatchEvent(new CustomEvent(QUICK_TASK_EVENT, { detail: { forEmail: person.email } })) },
        { label: t("person.planShift"), icon: "/icons3d/kalender.png", go: onPlan },
      ]
    : [];

  return (
    <Sheet open={Boolean(person) && !own} onClose={close} label={person?.name || t("person.person")}>
      {person && (
        <div className="pm">
          <ProfilKarte card={card?.email.toLowerCase() === person.email.toLowerCase() ? card : null} name={person.name} avatarUrl={person.avatarUrl}>
            <button type="button" onClick={() => run(() => onChat(person.email))}><MailIcon />{t("pk.message")}</button>
            {card?.phone && card.email.toLowerCase() === person.email.toLowerCase() && <a href={`tel:${card.phone.replace(/[^+0-9]/g, "")}`} aria-label={t("pk.call")} title={t("pk.call")}><PhoneIcon /></a>}
          </ProfilKarte>
          <div className="pm-rows">
            {rows.map((r) => (
              <button key={r.label} type="button" className="pm-row" onClick={() => run(r.go)}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={r.icon} alt="" width={30} height={30} className="h-[30px] w-[30px] object-contain" />
                <span>{r.label}</span>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="ml-auto text-faint">
                  <path d="m9 6 6 6-6 6" />
                </svg>
              </button>
            ))}
          </div>
        </div>
      )}
    </Sheet>
  );
}
