"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { ChatMessage } from "@/lib/types";

/**
 * Team-Chat (Bündel 3): Konversationsliste (= Inbox des Chats) mit
 * Ungelesen-Markierung, Verlauf je Person, Nachrichten schicken.
 * Schlankes Polling (5 s im offenen Verlauf), keine Push-Behauptung —
 * zusätzlich landet jede Nachricht als Benachrichtigung in der Inbox.
 */

type Person = { name: string; email: string; role: string };
type Convo = { person: Person; lastMessage?: { body: string; createdAt: string; fromEmail: string }; unread: number };

function initials(name: string): string {
  return name.split(" ").map((p) => p[0]).filter(Boolean).slice(0, 2).join("").toUpperCase();
}
function timeLabel(iso: string): string {
  const d = new Date(iso);
  const today = new Date();
  return d.toDateString() === today.toDateString()
    ? d.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" })
    : d.toLocaleDateString("de-DE", { day: "numeric", month: "short" });
}

export default function ChatView({ myName }: { myName: string }) {
  const [hasCompany, setHasCompany] = useState<boolean | null>(null);
  const [conversations, setConversations] = useState<Convo[]>([]);
  const [myEmail, setMyEmail] = useState("");
  const [openEmail, setOpenEmail] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const loadOverview = useCallback(async () => {
    const res = await fetch("/api/chat", { cache: "no-store" }).catch(() => null);
    if (!res?.ok) return;
    const data = await res.json();
    setHasCompany(Boolean(data.company));
    setConversations(data.conversations || []);
    if (data.me?.email) setMyEmail(data.me.email);
  }, []);

  const loadThread = useCallback(async (email: string) => {
    const res = await fetch(`/api/chat?with=${encodeURIComponent(email)}`, { cache: "no-store" }).catch(() => null);
    if (res?.ok) setMessages((await res.json()).messages || []);
  }, []);

  useEffect(() => {
    void loadOverview();
    const t = setInterval(() => void loadOverview(), 15_000);
    return () => clearInterval(t);
  }, [loadOverview]);

  useEffect(() => {
    if (!openEmail) return;
    void loadThread(openEmail);
    // Öffnen = gelesen markieren.
    void fetch("/api/chat", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "read", with: openEmail }),
    }).then(() => void loadOverview());
    const t = setInterval(() => void loadThread(openEmail), 5_000);
    return () => clearInterval(t);
  }, [openEmail, loadThread, loadOverview]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages.length, openEmail]);

  async function send() {
    const text = draft.trim();
    if (!text || !openEmail) return;
    setBusy(true);
    const res = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ toEmail: openEmail, body: text }),
    }).catch(() => null);
    setBusy(false);
    if (res?.ok) {
      setDraft("");
      void loadThread(openEmail);
      void loadOverview();
    }
  }

  if (hasCompany === null) return <p className="text-sm text-faint">Einen Moment …</p>;
  if (!hasCompany) {
    return (
      <section>
        <h2 className="text-headline font-bold tracking-tight">Chat</h2>
        <p className="mt-3 max-w-md text-[15px] leading-[1.55] text-soft">
          Der Team-Chat läuft über deine Firma — tritt einer Firma bei oder lege eine an, dann schreibst du hier
          mit deinem Team.
        </p>
      </section>
    );
  }

  const partner = conversations.find((c) => c.person.email === openEmail)?.person;

  if (openEmail && partner) {
    return (
      <section className="flex min-h-[55dvh] flex-col">
        <div className="flex items-center gap-3">
          <button
            onClick={() => setOpenEmail(null)}
            className="text-sm font-medium text-faint transition hover:text-ink"
            aria-label="Zurück zur Übersicht"
          >
            ← Chats
          </button>
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-primary-faint text-[13px] font-bold text-primary">
            {initials(partner.name)}
          </span>
          <h2 className="text-section font-bold tracking-tight">{partner.name}</h2>
        </div>

        <div className="mt-5 flex flex-1 flex-col gap-2 overflow-y-auto pb-2">
          {messages.length === 0 && (
            <p className="py-6 text-center text-sm text-faint">Noch keine Nachrichten — schreib die erste.</p>
          )}
          {messages.map((m) => {
            const mine = m.fromEmail === myEmail;
            return (
              <div key={m.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                <div
                  className={`max-w-[80%] rounded-3xl px-4 py-2.5 ${
                    mine ? "rounded-br-lg bg-primary text-white" : "rounded-bl-lg bg-fill text-ink"
                  }`}
                >
                  <p className="whitespace-pre-wrap text-[15px] leading-[1.45]">{m.body}</p>
                  <p className={`mt-1 text-right text-[11px] ${mine ? "text-white/70" : "text-faint"}`}>
                    {timeLabel(m.createdAt)}
                    {mine && m.readAt ? " · gelesen" : ""}
                  </p>
                </div>
              </div>
            );
          })}
          <div ref={bottomRef} />
        </div>

        <div className="mt-3 flex gap-2">
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void send();
              }
            }}
            placeholder={`Nachricht an ${partner.name.split(" ")[0]} …`}
            className="min-w-0 flex-1 rounded-full bg-fill px-5 py-3 text-base outline-none placeholder:text-faint focus:ring-2 focus:ring-primary/60"
            aria-label="Nachricht"
          />
          <button
            onClick={() => void send()}
            disabled={busy || !draft.trim()}
            className="shrink-0 rounded-full bg-primary px-5 py-3 text-base font-semibold text-white transition hover:bg-primary/80 disabled:opacity-50"
          >
            Senden
          </button>
        </div>
      </section>
    );
  }

  return (
    <section>
      <h2 className="text-headline font-bold tracking-tight">Chat</h2>
      <p className="mt-1 text-sm text-soft">Nachrichten an dein Team — tippe eine Person an.</p>
      <ul className="mt-5 flex flex-col">
        {conversations.map((c) => (
          <li key={c.person.email} className="border-b border-divider">
            <button onClick={() => setOpenEmail(c.person.email)} className="flex w-full items-center gap-3.5 py-3.5 text-left transition hover:opacity-75">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-primary-faint text-sm font-bold text-primary">
                {initials(c.person.name)}
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline justify-between gap-2">
                  <span className="truncate text-[16px] font-semibold tracking-tight">{c.person.name}</span>
                  {c.lastMessage && <span className="shrink-0 text-[12px] text-faint">{timeLabel(c.lastMessage.createdAt)}</span>}
                </span>
                <span className={`mt-0.5 block truncate text-sm ${c.unread > 0 ? "font-semibold text-ink" : "text-soft"}`}>
                  {c.lastMessage
                    ? `${c.lastMessage.fromEmail === myEmail ? "Du: " : ""}${c.lastMessage.body}`
                    : "Noch keine Nachrichten"}
                </span>
              </span>
              {c.unread > 0 && (
                <span className="flex h-6 min-w-6 shrink-0 items-center justify-center rounded-full bg-primary px-1.5 text-[12px] font-bold text-white">
                  {c.unread}
                </span>
              )}
            </button>
          </li>
        ))}
        {conversations.length === 0 && (
          <li className="py-6 text-[15px] text-faint">Noch keine Team-Mitglieder — lade dein Team ein, dann könnt ihr hier schreiben.</li>
        )}
      </ul>
      <p className="mt-4 text-[13px] text-faint">Du schreibst als {myName}.</p>
    </section>
  );
}
