import type { Metadata } from "next";
import MobileGate from "@/components/MobileGate";
import { mobileGate } from "@/lib/mobile-gate";
import NeuLogin from "@/components/neu/NeuLogin";
import { isInviteToken } from "@/lib/invites";
import { oauthEnabled, oauthNoticeFor } from "@/lib/oauth";

export const metadata: Metadata = {
  title: "Anmelden — Stundello",
  description: "Melde dich bei Stundello an: mit E-Mail-Code, Google oder Apple.",
  alternates: { canonical: "/login" },
  robots: { index: false, follow: true },
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ oauth?: string; invite?: string; id?: string; fehler?: string }>;
}) {
  const { oauth, invite, id, fehler } = await searchParams;
  // Eingeladene kommen immer durch, sonst zuerst zur App.
  const gate = invite || oauth || fehler ? null : await mobileGate({});
  if (gate) return <MobileGate {...gate} />;
  return (
    <NeuLogin
      mode="login"
      oauth={{ google: oauthEnabled("google"), apple: oauthEnabled("apple") }}
      oauthNotice={
        fehler === "link-ungueltig"
          ? "Dieser Anmelde-Link ist abgelaufen oder wurde schon benutzt — fordere einfach einen neuen Code an."
          : oauthNoticeFor(oauth)
      }
      inviteToken={isInviteToken(invite) ? invite : undefined}
      initialIdentifier={id ? id.slice(0, 120) : undefined}
    />
  );
}
