"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { BRAND } from "@/lib/brand";

export default function AuthForm({ mode }: { mode: "login" | "register" }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const res = await fetch(`/api/auth/${mode}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(mode === "register" ? { name, email, password } : { email, password }),
    });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) {
      setError(data.error || "Etwas ist schiefgegangen.");
      return;
    }
    router.push("/app");
    router.refresh();
  }

  const inputCls =
    "w-full rounded-2xl bg-neutral-100 px-4 py-3.5 text-base outline-none placeholder:text-neutral-400 focus:ring-2 focus:ring-neutral-900/70";

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col px-6">
      <header className="py-6">
        <Link href="/" className="text-[17px] font-bold tracking-tight">
          {BRAND.name}
        </Link>
      </header>
      <div className="flex flex-1 flex-col justify-center pb-24">
        <h1 className="text-3xl font-bold tracking-tight">
          {mode === "register" ? "Konto erstellen" : "Willkommen zurück"}
        </h1>
        <p className="mt-2 text-neutral-500">
          {mode === "register"
            ? "In unter einer Minute startklar."
            : "Melde dich an, um weiterzustempeln."}
        </p>
        <form onSubmit={submit} className="mt-8 flex flex-col gap-3">
          {mode === "register" && (
            <input
              className={inputCls}
              placeholder="Dein Name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoComplete="name"
              required
            />
          )}
          <input
            className={inputCls}
            placeholder="E-Mail"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
            required
          />
          <input
            className={inputCls}
            placeholder={mode === "register" ? "Passwort (mind. 8 Zeichen)" : "Passwort"}
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete={mode === "register" ? "new-password" : "current-password"}
            required
          />
          {error && <p className="text-sm text-red-600">{error}</p>}
          <button
            type="submit"
            disabled={busy}
            className="mt-2 rounded-full bg-neutral-900 py-3.5 text-base font-semibold text-white transition hover:bg-neutral-700 disabled:opacity-50"
          >
            {busy ? "Einen Moment …" : mode === "register" ? "Konto erstellen" : "Anmelden"}
          </button>
        </form>
        <p className="mt-6 text-center text-sm text-neutral-500">
          {mode === "register" ? (
            <>
              Schon ein Konto?{" "}
              <Link href="/login" className="font-medium text-neutral-900 underline underline-offset-4">
                Anmelden
              </Link>
            </>
          ) : (
            <>
              Neu bei {BRAND.name}?{" "}
              <Link href="/register" className="font-medium text-neutral-900 underline underline-offset-4">
                Konto erstellen
              </Link>
            </>
          )}
        </p>
      </div>
    </main>
  );
}
