"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { BRAND } from "@/lib/brand";
import Logo from "./Logo";

/**
 * Pflicht-Schritt nach dem ersten Login mit vorläufigem Passwort:
 * eigenes Passwort vergeben — erst danach geht es in die App.
 */
export default function SetPasswordForm({ next }: { next?: string }) {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [repeat, setRepeat] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (password !== repeat) {
      setError("Die beiden Passwörter stimmen nicht überein.");
      return;
    }
    setBusy(true);
    setError("");
    const res = await fetch("/api/auth/set-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password }),
    }).catch(() => null);
    const data = res ? await res.json().catch(() => ({})) : {};
    if (!res?.ok) {
      setBusy(false);
      setError(data.error || "Etwas ist schiefgegangen.");
      return;
    }
    router.push(next && next.startsWith("/") ? next : "/app");
    router.refresh();
  }

  const inputCls =
    "w-full rounded-2xl bg-fill px-4 py-3.5 text-base outline-none placeholder:text-faint focus:ring-2 focus:ring-ink/70";

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col px-6 pb-16">
      <div className="flex flex-1 flex-col justify-center py-12">
        <div className="animate-rise flex flex-col items-center text-center">
          <Logo size={88} />
          <p className="mt-4 text-[30px] font-bold tracking-tight">{BRAND.name}</p>
          <h1 className="mt-8 text-headline font-bold tracking-tight">Eigenes Passwort vergeben</h1>
          <p className="mt-3 max-w-xs text-[15px] leading-[1.5] text-soft">
            Du bist mit einem vorläufigen Passwort eingeloggt. Vergib jetzt dein eigenes — danach ist der
            vorläufige Zugang ungültig.
          </p>
        </div>
        <form
          onSubmit={submit}
          className="animate-rise mt-8 flex flex-col gap-3 rounded-card p-6 shadow-card ring-1 ring-line"
          style={{ animationDelay: "90ms" }}
        >
          <input
            className={inputCls}
            placeholder="Neues Passwort (mind. 8 Zeichen)"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="new-password"
            required
          />
          <input
            className={inputCls}
            placeholder="Passwort wiederholen"
            type="password"
            value={repeat}
            onChange={(e) => setRepeat(e.target.value)}
            autoComplete="new-password"
            required
          />
          {error && <p className="text-sm text-danger">{error}</p>}
          <button
            type="submit"
            disabled={busy || password.length < 8}
            className="mt-2 rounded-full bg-primary py-3.5 text-base font-semibold text-white transition hover:bg-primary/80 disabled:opacity-50"
          >
            {busy ? "Einen Moment …" : "Passwort speichern und los"}
          </button>
        </form>
      </div>
    </main>
  );
}
