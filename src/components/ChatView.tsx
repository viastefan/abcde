"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { ChatMessage } from "@/lib/types";
import Avatar from "./Avatar";
import { EmptyState } from "./UiStates";
import { setChatTarget } from "@/lib/chat-context";
import { useDetailLevel } from "@/lib/detail-nav";

import { IrisLoader } from "./IrisMoments";
/**
 * Team-Chat (Bündel 3): Konversationsliste mit Ungelesen-Markierung,
 * Verlauf je Person. Geschrieben wird über das EINE globale
 * Eingabefeld unten (Chat-Kontext, lib/chat-context.ts). Polling (5 s im
 * offenen Verlauf), keine Push-Behauptung — zusätzlich landet jede
 * Nachricht als Hinweis in den „Hinweisen" (System-Ansicht, Bündel
 * 10). Hier stehen nur Nachrichten ans Team.
 */

type Person = { name: string; email: string; role: string; avatarUrl?: string };
type Convo = { person: Person; lastMessage?: { body: string; createdAt: string; fromEmail: string }; unread: number };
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

  // Offener Verlauf = Detail-Ebene im App-Verlauf (kein Zurück-Knopf
  // auf der Seite; Seitenleiste bzw. Desktop-Zurück schließt ihn).
  useDetailLevel(Boolean(openEmail), () => setOpenEmail(null));
  // Suche → Person: Gespräch direkt öffnen (sessionStorage-Übergabe,
  // weil die Ansicht erst nach dem Tab-Wechsel entsteht).
  useEffect(() => {
    const take = () => {
      try {
        const want = sessionStorage.getItem("schifta:open-chat-with");
        if (want) {
          sessionStorage.removeItem("schifta:open-chat-with");
          setOpenEmail(want);
        }
      } catch {
        /* egal */
      }
    };
    take();
    window.addEventListener("schifta:open-chat-with", take);
    return () => window.removeEventListener("schifta:open-chat-with", take);
  }, []);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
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

  // Das EINE Eingabefeld unten bekommt den Chat-Kontext (Stefan,
  // 11.12.2026): Geschriebenes geht an die offene Unterhaltung.
  useEffect(() => {
    const name = openEmail
      ? conversations.find((c) => c.person.email === openEmail)?.person.name
      : undefined;
    setChatTarget(openEmail && name ? { email: openEmail, name } : null);
    return () => setChatTarget(null);
  }, [openEmail, conversations]);

  // Composer hat eine Nachricht geschickt → Verlauf sofort neu laden.
  useEffect(() => {
    const onSent = () => {
      if (openEmail) {
        void loadThread(openEmail);
        void loadOverview();
      }
    };
    window.addEventListener("schifta:chat-sent", onSent);
    return () => window.removeEventListener("schifta:chat-sent", onSent);
  }, [openEmail, loadThread, loadOverview]);

  if (hasCompany === null) return <IrisLoader className="py-10" />;
  if (!hasCompany) {
    return (
      <section>
        <h2 className="text-headline font-bold tracking-tight">Chat</h2>
        <p className="mt-3 max-w-md text-[15px] leading-[1.55] text-soft">
          Tritt einer Firma bei, um zu chatten.
        </p>
      </section>
    );
  }

  const partner = conversations.find((c) => c.person.email === openEmail)?.person;

  if (openEmail && partner) {
    return (
      <section className="flex min-h-[55dvh] flex-col">
        <div className="flex items-center gap-3">
          <Avatar name={partner.name} email={partner.email} avatarUrl={partner.avatarUrl} size={40} />
          <h2 className="text-section font-bold tracking-tight">{partner.name}</h2>
        </div>

        <div className="mt-5 flex flex-1 flex-col gap-2 overflow-y-auto pb-2">
          {messages.length === 0 && (
            <EmptyState title="Noch keine Nachrichten — schreib die erste." />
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
                  <p className={`mt-1 text-right text-[14px] ${mine ? "text-white/70" : "text-faint"}`}>
                    {timeLabel(m.createdAt)}
                    {mine && m.readAt ? " · gelesen" : ""}
                  </p>
                </div>
              </div>
            );
          })}
          <div ref={bottomRef} />
        </div>

        <p className="mt-3 text-center text-[14px] font-medium text-soft">
          Schreib unten ins Feld — deine Nachricht geht an {partner.name.split(" ")[0]}.
        </p>
      </section>
    );
  }

  return (
    <section>
      <h2 className="text-headline font-bold tracking-tight">Chat</h2>
      <p className="mt-1 text-sm text-soft">Nachrichten ans Team.</p>
      <ul className="mt-5 flex flex-col">
        {conversations.map((c) => (
          <li key={c.person.email} className="">
            <button onClick={() => setOpenEmail(c.person.email)} className="flex w-full items-center gap-3.5 py-3.5 text-left transition hover:opacity-75">
              <Avatar name={c.person.name} email={c.person.email} avatarUrl={c.person.avatarUrl} size={48} />
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline justify-between gap-2">
                  <span className="truncate text-[16px] font-semibold tracking-tight">{c.person.name}</span>
                  {c.lastMessage && <span className="shrink-0 text-[14px] text-faint">{timeLabel(c.lastMessage.createdAt)}</span>}
                </span>
                <span className={`mt-0.5 block truncate text-sm ${c.unread > 0 ? "font-semibold text-ink" : "text-soft"}`}>
                  {c.lastMessage
                    ? `${c.lastMessage.fromEmail === myEmail ? "Du: " : ""}${c.lastMessage.body}`
                    : "Noch keine Nachrichten"}
                </span>
              </span>
              {c.unread > 0 && (
                <span className="flex h-6 min-w-6 shrink-0 items-center justify-center rounded-full bg-primary px-1.5 text-[14px] font-bold text-white">
                  {c.unread}
                </span>
              )}
            </button>
          </li>
        ))}
        {conversations.length === 0 && (
          <li>
            <EmptyState title="Noch keine Team-Mitglieder." />
          </li>
        )}
      </ul>
    </section>
  );
}
