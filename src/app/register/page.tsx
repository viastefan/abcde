import type { Metadata } from "next";
import MobileGate from "@/components/MobileGate";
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
  searchParams: Promise<{ oauth?: string; invite?: string }>;
}) {
  const { oauth, invite } = await searchParams;
  const gate = invite || oauth ? null : await mobileGate({});
  if (gate) return <MobileGate {...gate} />;
  return (
    <NeuLogin
      mode="register"
      oauth={{ google: oauthEnabled("google"), apple: oauthEnabled("apple") }}
      oauthNotice={oauthNoticeFor(oauth)}
      inviteToken={isInviteToken(invite) ? invite : undefined}
    />
  );
}
