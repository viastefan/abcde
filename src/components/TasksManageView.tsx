"use client";

import { useEffect, useState } from "react";
import TaskEditor, { type TaskDraft } from "./TaskEditor";
import TasksView from "./TasksView";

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
      setHint(data.error || "Aufgabe konnte nicht angelegt werden.");
      return;
    }
    setDraft({ title: "", forEmail: isLead ? draft.forEmail : myEmail, date: todayStr(), areas: [] });
    setFormOpen(false);
    window.dispatchEvent(new Event("schifta:tasks-changed"));
  }

  return (
    <section>
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-headline font-bold tracking-tight">Aufgaben</h2>
        <button
          onClick={() => setFormOpen((v) => !v)}
          className="shrink-0 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-primary/80"
        >
          {formOpen ? "Schließen" : "+ Neue Aufgabe"}
        </button>
      </div>

      {formOpen && (
        <div className="mt-5 rounded-card bg-white p-5 ring-1 ring-line">
          <TaskEditor draft={draft} onChange={setDraft} members={isLead ? members : [{ name: myName, email: myEmail }]} />
          <button
            onClick={create}
            disabled={busy || !draft.title.trim() || !draft.areas.some((a) => a.label.trim())}
            className="mt-4 rounded-full bg-primary px-6 py-3 text-base font-semibold text-white transition hover:bg-primary/80 disabled:opacity-50"
          >
            Aufgabe anlegen
          </button>
          {hint && <p className="mt-3 text-[13px] text-danger">{hint}</p>}
        </div>
      )}

      <TasksView heading={false} />
    </section>
  );
}
