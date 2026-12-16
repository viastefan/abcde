import MobileGate from "@/components/MobileGate";
import { mobileGate } from "@/lib/mobile-gate";
import AuthForm from "@/components/AuthForm";
import { isInviteToken } from "@/lib/invites";
import { oauthEnabled, oauthNoticeFor } from "@/lib/oauth";

export default async function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ oauth?: string; invite?: string }>;
}) {
  const { oauth, invite } = await searchParams;
  const gate = invite || oauth ? null : await mobileGate({});
  if (gate) return <MobileGate {...gate} />;
  return (
    <AuthForm
      mode="register"
      oauth={{ google: oauthEnabled("google"), apple: oauthEnabled("apple") }}
      oauthNotice={oauthNoticeFor(oauth)}
      inviteToken={isInviteToken(invite) ? invite : undefined}
    />
  );
}
