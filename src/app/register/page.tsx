import type { Metadata } from "next";
import NeuTor from "@/components/neu/NeuTor";
import { gemerkterGutschein } from "@/lib/gutschein";
import { mobileGate } from "@/lib/mobile-gate";
import NeuLogin from "@/components/neu/NeuLogin";
import { isInviteToken } from "@/lib/invites";
import { oauthEnabled, oauthNoticeFor } from "@/lib/oauth";

export const metadata: Metadata = {
  title: "Kostenlos starten — Stundello",
  description: "Lege dein Stundello-Konto an und starte kostenlos, ohne Demo-Termin und ohne Kreditkarte.",
  alternates: { canonical: "/register" },
  robots: { index: false, follow: true },
};

export default async function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ oauth?: string; invite?: string; tarif?: string; zahlung?: string }>;
}) {
  const { oauth, invite, tarif, zahlung } = await searchParams;
  const gutschein = !invite && Boolean(await gemerkterGutschein());
  // Mit Gutschein geht es am Handy im Browser weiter: Er soll am Konto stehen, bevor die App dran ist.
  const gate = invite || oauth || gutschein ? null : await mobileGate({});
  if (gate) return <NeuTor {...gate} />;
  return (
    <NeuLogin
      mode="register"
      oauth={{ google: oauthEnabled("google"), apple: oauthEnabled("apple") }}
      oauthNotice={oauthNoticeFor(oauth)}
      inviteToken={isInviteToken(invite) ? invite : undefined}
      gutschein={gutschein}
      // Auf /preise gewählt: Hier steht, wie es weitergeht. Gebucht wird erst danach in den Einstellungen.
      wahl={!invite && (tarif === "team" || tarif === "ultra") ? { tarif, jahr: zahlung === "jahr" } : undefined}
    />
  );
}
