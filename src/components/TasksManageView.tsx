"use client";

import { useT } from "@/lib/i18n/client";
import { useEffect, useState } from "react";
import TaskEditor, { type TaskDraft } from "./TaskEditor";
import TasksView from "./TasksView";
import Sheet from "./Sheet";
import PageAction from "./PageAction";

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
  const { t } = useT();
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
      setHint(data.error || t("tm.failed"));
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
          <PageAction onClick={() => window.dispatchEvent(new CustomEvent("schifta:quick-task", { detail: {} }))}>{t("tm.new")}</PageAction>
        }
      />
      <Sheet open={formOpen} onClose={() => setFormOpen(false)} label={t("plus.task")}>
        <h2 className="text-[22px] font-bold tracking-tight">{t("plus.task")}</h2>
        <div className="mt-4">
          <TaskEditor draft={draft} onChange={setDraft} members={isLead ? members : [{ name: myName, email: myEmail }]} />
        </div>
        <button
          type="button"
          onClick={create}
          disabled={busy || !canCreate}
          className="mt-5 w-full rounded-full bg-ink py-3 text-[15.5px] font-bold text-paper transition active:scale-[0.99] disabled:opacity-50"
        >
          {busy ? t("tm.creating") : t("tm.create")}
        </button>
        {hint && <p className="mt-3 text-[14px] font-medium text-danger">{hint}</p>}
      </Sheet>
    </section>
  );
}
