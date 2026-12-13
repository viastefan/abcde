"use client";

import { useEffect, useState } from "react";
import TaskEditor, { type TaskDraft } from "./TaskEditor";
import TasksView from "./TasksView";
import Sheet from "./Sheet";

function todayStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/**
 * Aufgaben (Bündel 3): erstellen und verwalten — andockend an die
 * bestehenden Aufgaben mit Bereichs-Checklisten. Arbeitskräfte legen
 * eigene Aufgaben an, Admins für jedes Mitglied; die Liste darunter
 * ist die bekannte Aufgaben-Ansicht mit Abhak-Checklisten.
 */
export default function TasksManageView({ myEmail, myName }: { myEmail: string; myName: string }) {
  const [isLead, setIsLead] = useState(false);
  const [members, setMembers] = useState<{ name: string; email: string }[]>([]);
  const [draft, setDraft] = useState<TaskDraft>({ title: "", forEmail: myEmail, date: todayStr(), areas: [] });
  const [busy, setBusy] = useState(false);
  const [hint, setHint] = useState("");
  const [formOpen, setFormOpen] = useState(false);

  // Erstellen-Menü (Stefan, 12.12.2026, 11:15 Uhr): Kommt der Nutzer
  // über das Plus hierher, ist das Formular direkt offen.
  useEffect(() => {
    const on = () => setFormOpen(true);
    window.addEventListener("schifta:open-task-form", on);
    return () => window.removeEventListener("schifta:open-task-form", on);
  }, []);

  useEffect(() => {
    void (async () => {
      const res = await fetch("/api/company", { cache: "no-store" }).catch(() => null);
      if (!res?.ok) return;
      const data = await res.json();
      setIsLead(Boolean(data.isOwner));
      const list = (data.members || [])
        .filter((m: { memberRole?: string }) => (m.memberRole || "worker") !== "client")
        .map((m: { name: string; email: string }) => ({ name: m.name, email: m.email }));
      setMembers(list.length ? list : [{ name: myName, email: myEmail }]);
    })();
  }, [myEmail, myName]);

  async function create() {
    if (!draft.title.trim() || !draft.areas.some((a) => a.label.trim())) return;
    setBusy(true);
    setHint("");
    const res = await fetch("/api/tasks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: draft.title.trim(),
        forEmail: isLead ? draft.forEmail : myEmail,
        date: draft.date,
        areas: draft.areas.filter((a) => a.label.trim()),
      }),
    }).catch(() => null);
    setBusy(false);
    if (!res?.ok) {
      const data = res ? await res.json().catch(() => ({})) : {};
      setHint(data.error || "Anlegen fehlgeschlagen.");
      return;
    }
    setDraft({ title: "", forEmail: isLead ? draft.forEmail : myEmail, date: todayStr(), areas: [] });
    setFormOpen(false);
    window.dispatchEvent(new Event("schifta:tasks-changed"));
  }

  const canCreate = Boolean(draft.title.trim() && draft.areas.some((a) => a.label.trim()));

  return (
    <section>
      <TasksView
        heading={false}
        action={
          <button
            type="button"
            onClick={() => setFormOpen(true)}
            className="flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-primary pl-3.5 pr-4 text-[15px] font-semibold text-white transition active:scale-95"
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden>
              <path d="M12 5v14M5 12h14" />
            </svg>
            Neu
          </button>
        }
      />
      <Sheet open={formOpen} onClose={() => setFormOpen(false)} label="Neue Aufgabe">
        <h2 className="text-[22px] font-bold tracking-tight">Neue Aufgabe</h2>
        <div className="mt-4">
          <TaskEditor draft={draft} onChange={setDraft} members={isLead ? members : [{ name: myName, email: myEmail }]} />
        </div>
        <button
          type="button"
          onClick={create}
          disabled={busy || !canCreate}
          className="mt-5 w-full rounded-full bg-primary py-3.5 text-[15.5px] font-bold text-white transition active:scale-[0.99] disabled:opacity-50"
        >
          {busy ? "Wird angelegt …" : "Anlegen"}
        </button>
        {hint && <p className="mt-3 text-[14px] font-medium text-danger">{hint}</p>}
      </Sheet>
    </section>
  );
}
