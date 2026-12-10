import AuthForm from "@/components/AuthForm";
import { isInviteToken } from "@/lib/invites";
import { oauthEnabled, oauthNoticeFor } from "@/lib/oauth";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ oauth?: string; invite?: string; id?: string }>;
}) {
  const { oauth, invite, id } = await searchParams;
  return (
    <AuthForm
      mode="login"
      oauth={{ google: oauthEnabled("google"), apple: oauthEnabled("apple") }}
      oauthNotice={oauthNoticeFor(oauth)}
      inviteToken={isInviteToken(invite) ? invite : undefined}
      initialIdentifier={id ? id.slice(0, 40) : undefined}
    />
  );
}
