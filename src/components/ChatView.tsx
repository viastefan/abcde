"use client";

import { useT } from "@/lib/i18n/client";
import { everyActive } from "@/lib/active";
import { useCallback, useRef, useEffect, useState } from "react";
import type { ChatMessage } from "@/lib/types";
import { EmptyState } from "./UiStates";
import { setChatTarget } from "@/lib/chat-context";
import { useDetailLevel } from "@/lib/detail-nav";

import { WordLoader } from "./Logo";
import ChatThread, { ChatFace } from "./ChatThread";
import { BlockedList, OpenReports, useSafety } from "./ChatSafety";
import Announcements, { AnnGlyph, annUnread, type AnnData } from "./Announcements";

/** Kennung der Ansagen in der Gesprächsliste (kein Gespräch, eigener Bereich). */
const ANN = "~ansagen";
/**
 * Team-Chat (Bündel 3): Konversationsliste mit Ungelesen-Markierung,
 * Verlauf je Person. Geschrieben wird über das EINE globale
 * Eingabefeld unten (Chat-Kontext, lib/chat-context.ts). Polling (5 s im
 * offenen Verlauf), keine Push-Behauptung — zusätzlich landet jede
 * Nachricht als Hinweis in den „Hinweisen" (System-Ansicht, Bündel
 * 10). Hier stehen nur Nachrichten ans Team.
 */

type Person = { name: string; email: string; role: string; avatarUrl?: string; site?: string; members?: { name: string; email: string; avatarUrl?: string }[] };
type Convo = { person: Person; blocked?: boolean; lastMessage?: { body: string; createdAt: string; fromEmail: string; fromName?: string }; unread: number };
function timeLabel(iso: string, locale: string): string {
  const d = new Date(iso);
  const today = new Date();
  return d.toDateString() === today.toDateString()
    ? d.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit", hour12: false })
    : d.toLocaleDateString(locale, { day: "numeric", month: "short" });
}

/** Das Gespräch mit der neuesten Nachricht. */
const newest = (list: Convo[]) => [...list].sort((a, b) => (b.lastMessage?.createdAt || "").localeCompare(a.lastMessage?.createdAt || "")).find((c) => !c.blocked)?.person.email || null;

export default function ChatView({ embedded = false }: { myName?: string; /** Im Team-Bereich der Leitung: Überschrift steht schon darüber. */ embedded?: boolean }) {
  const { t: tr, locale } = useT();
  const [hasCompany, setHasCompany] = useState<boolean | null>(null);
  const [conversations, setConversations] = useState<Convo[]>([]);
  const [myEmail, setMyEmail] = useState("");
  const [openEmail, setOpenEmail] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const safety = useSafety();
  const [wide, setWide] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const on = () => setWide(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  // Am Desktop ist immer ein Gespräch offen: zuerst das mit der neuesten Nachricht.
  useEffect(() => {
    if (!wide || openEmail || !conversations.length) return;
    const best = newest(conversations);
    if (best) setOpenEmail(best);
  }, [wide, openEmail, conversations]);

  // Offener Verlauf = Detail-Ebene im App-Verlauf (kein Zurück-Knopf
  // auf der Seite; Seitenleiste bzw. Desktop-Zurück schließt ihn).
  useDetailLevel(Boolean(openEmail) && !wide, () => setOpenEmail(null));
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

  const loadOverview = useCallback(async () => {
    const res = await fetch("/api/chat", { cache: "no-store" }).catch(() => null);
    if (!res?.ok) return;
    const data = await res.json();
    setHasCompany(Boolean(data.company));
    setConversations(data.conversations || []);
    if (data.me?.email) setMyEmail(data.me.email);
  }, []);

  const [ann, setAnn] = useState<AnnData | null>(null);
  const loadAnn = useCallback(async () => {
    const d = await fetch("/api/chat/ansagen", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    if (d) setAnn(d);
  }, []);
  useEffect(() => {
    void loadAnn();
    const t = everyActive(() => void loadAnn(), 60_000);
    return () => clearInterval(t);
  }, [loadAnn]);

  const loadThread = useCallback(async (email: string) => {
    const res = await fetch(`/api/chat?with=${encodeURIComponent(email)}`, { cache: "no-store" }).catch(() => null);
    if (res?.ok) setMessages((await res.json()).messages || []);
  }, []);

  // Erster Aufruf: Liste, Gespräch und Verlauf kommen zusammen. Vorher stand kurz ein
  // geteilter, halb leerer Kasten da („Wähle links ein Gespräch", Stefan, 17.12.2026).
  const ready = useRef<string | null>(null);
  const loadFirst = useCallback(async () => {
    const d = await fetch("/api/chat", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    if (!d) return;
    const list: Convo[] = d.conversations || [];
    const best = window.matchMedia("(min-width: 1024px)").matches ? newest(list) : null;
    const first = best ? await fetch(`/api/chat?with=${encodeURIComponent(best)}`, { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null) : null;
    if (d.me?.email) setMyEmail(d.me.email);
    setConversations(list);
    setOpenEmail((now) => {
      if (now || !best) return now;
      ready.current = best;
      return best;
    });
    if (best && first) setMessages((now) => (now.length ? now : first.messages || []));
    setHasCompany(Boolean(d.company));
  }, []);

  useEffect(() => {
    void loadFirst();
    const t = everyActive(() => void loadOverview(), 30_000);
    return () => clearInterval(t);
  }, [loadFirst, loadOverview]);

  useEffect(() => {
    if (!openEmail) return;
    if (openEmail === ANN) {
      void loadAnn();
      return;
    }
    if (ready.current !== openEmail) {
      setMessages([]);
      void loadThread(openEmail);
    }
    ready.current = null;
    // Öffnen = gelesen markieren.
    void fetch("/api/chat", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "read", with: openEmail }),
    }).then(() => void loadOverview());
    const t = everyActive(() => void loadThread(openEmail), 15_000, true);
    return () => clearInterval(t);
  }, [openEmail, loadThread, loadOverview, loadAnn]);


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
      if (openEmail && openEmail !== ANN) void loadThread(openEmail);
      void loadOverview();
      void loadAnn();
    };
    window.addEventListener("schifta:chat-sent", onSent);
    return () => window.removeEventListener("schifta:chat-sent", onSent);
  }, [openEmail, loadThread, loadOverview, loadAnn]);

  if (hasCompany === null)
    return (
      <section>
        {!embedded && <h2 className="page-title">{tr("hub.team.chat")}</h2>}
        <WordLoader className="py-10" />
      </section>
    );
  if (!hasCompany) {
    return (
      <section>
        {!embedded && <h2 className="page-title">{tr("tab.chat")}</h2>}
        <p className="mt-3 max-w-md text-[16px] leading-[1.55] text-soft">{tr("chat.joinCompany")}</p>
      </section>
    );
  }

  const partner = conversations.find((c) => c.person.email === openEmail)?.person;
  const thread = openEmail === ANN ? <Announcements data={ann} pane={wide} onChanged={loadAnn} /> : partner && (
    <ChatThread
      key={partner.email}
      partner={partner}
      myEmail={myEmail}
      messages={messages}
      pane={wide}
      rules={safety ? safety.rules : true}
      blocked={Boolean(safety?.blocked.some((b) => b.email === partner.email))}
      onSent={async () => {
        await loadThread(partner.email);
        void loadOverview();
      }}
    />
  );
  // Offenes Gespräch am Handy: Der Name steht oben, die Überschrift „Chat" wäre doppelt.
  if (!wide && thread) return <div className="tc-only">{thread}</div>;

  const q = query.trim().toLowerCase();
  const shown = conversations.filter((c) => !q || c.person.name.toLowerCase().includes(q) || c.person.members?.some((m) => m.name.toLowerCase().includes(q)));
  const groups = shown.filter((c) => c.person.role === "room");
  const direct = shown.filter((c) => c.person.role !== "room" && !c.blocked);
  const row = (c: Convo) => {
    const mine = c.lastMessage?.fromEmail === myEmail;
    const who = mine ? tr("chat.youPrefix") : c.person.role === "room" && c.lastMessage?.fromName ? `${c.lastMessage.fromName.split(" ")[0]}: ` : "";
    return (
      <li key={c.person.email}>
        <button type="button" onClick={() => setOpenEmail(c.person.email)} className={`tc-row ${wide && openEmail === c.person.email ? "is-on" : ""} ${c.unread ? "is-new" : ""}`}>
          <ChatFace p={c.person} size={50} />
          <span className="min-w-0 flex-1">
            <span className="tc-top"><b>{c.person.name}</b>{c.lastMessage && <time>{timeLabel(c.lastMessage.createdAt, locale)}</time>}</span>
            <span className="tc-last">
              {c.lastMessage ? `${who}${c.lastMessage.body}` : c.person.role === "room" ? (c.person.site ? tr("chat.nPeople", { n: c.person.members?.length || 0 }) : tr("chat.everyone")) : tr("chat.noMessages")}
            </span>
          </span>
          {c.unread > 0 && <span className="tc-n">{c.unread}</span>}
        </button>
      </li>
    );
  };

  return (
    <section>
      {!embedded && <h2 className="page-title">{tr("hub.team.chat")}</h2>}
      <div className="tc">
        <div className="tc-side">
          <label className="tc-find">
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden><circle cx="11" cy="11" r="6.5" /><path d="m20 20-4.2-4.2" /></svg>
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={tr("chat.search")} aria-label={tr("chat.search")} />
          </label>
          {conversations.length === 0 && <EmptyState title={tr("chat.noMembers")} icon="chat" />}
          <OpenReports s={safety} />
          {ann && (ann.lead || ann.items.length > 0) && !q && (
            <ul>
              <li>
                <button type="button" onClick={() => setOpenEmail(ANN)} className={`tc-row ${wide && openEmail === ANN ? "is-on" : ""} ${annUnread(ann) ? "is-new" : ""}`}>
                  <span className="an-face is-row"><AnnGlyph size={24} /></span>
                  <span className="min-w-0 flex-1">
                    <span className="tc-top"><b>{tr("ann.title")}</b>{ann.items[0] && <time>{timeLabel(ann.items[0].createdAt, locale)}</time>}</span>
                    <span className="tc-last">{ann.items[0] ? ann.items[0].body : tr("ann.sub")}</span>
                  </span>
                  {annUnread(ann) > 0 && <span className="tc-n">{annUnread(ann)}</span>}
                </button>
              </li>
            </ul>
          )}
          {groups.length > 0 && <><h3>{tr("chat.groups")}</h3><ul>{groups.map(row)}</ul></>}
          {direct.length > 0 && <><h3>{tr("chat.direct")}</h3><ul>{direct.map(row)}</ul></>}
          <BlockedList s={safety} />
        </div>
        {wide && <div className="tc-main">{thread || <p className="tc-pick">{tr("chat.pick")}</p>}</div>}
      </div>
    </section>
  );
}
