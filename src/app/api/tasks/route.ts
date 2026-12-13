import { randomUUID } from "crypto";
import { NextResponse } from "next/server";
import { recordAudit } from "@/lib/audit";
import { findUser } from "@/lib/auth";
import { companyMembers, companyOfOwner, companyOfUser , adminCompanyOf } from "@/lib/company";
import { awardCoins, awardSafe, COIN_RULES } from "@/lib/game";
import { explainTask } from "@/lib/taskexplain";
import { normalizeTask } from "@/lib/normalize";
import { currentUser } from "@/lib/session";
import { deleteJson, listJson, putFile, putJson, updateJson } from "@/lib/store";
import { suggestTaskIcon, TASK_ICON_KEYS } from "@/lib/taskicons";
import { notifyUser } from "@/lib/notify";
import { taskProgress, type Task, type TaskArea, type TaskIssue } from "@/lib/types";

const taskPrefix = "tmax/tasks/";
const taskPath = (id: string) => `${taskPrefix}${id}.json`;

function cleanText(value: unknown, max: number): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, max) : undefined;
}
function cleanDate(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : undefined;
}
function cleanTime(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(value) ? value : undefined;
}
function todayStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Bereiche aus der Eingabe säubern; Icon wird vorgeschlagen, wenn keins/ungültiges kommt. */
function cleanAreas(input: unknown, existing: TaskArea[] = []): TaskArea[] | null {
  if (!Array.isArray(input) || input.length === 0 || input.length > 24) return null;
  const out: TaskArea[] = [];
  for (const raw of input) {
    if (!raw || typeof raw !== "object") return null;
    const item = raw as { id?: unknown; label?: unknown; icon?: unknown };
    const label = cleanText(item.label, 60);
    if (!label) return null;
    const icon =
      typeof item.icon === "string" && TASK_ICON_KEYS.includes(item.icon)
        ? item.icon
        : suggestTaskIcon(label);
    const prev = typeof item.id === "string" ? existing.find((a) => a.id === item.id) : undefined;
    out.push({
      id: prev?.id || randomUUID(),
      label,
      icon,
      done: prev?.done || false,
      doneAt: prev?.doneAt,
      photoUrl: prev?.photoUrl,
      note: prev?.note,
    });
  }
  return out;
}

/** Bereichs-Foto entgegennehmen: Data-URL → Blob-Datei (produktiv) oder Data-URL behalten (Vorschau). */
async function storeAreaPhoto(taskId: string, dataUrl: unknown): Promise<string | undefined> {
  if (typeof dataUrl !== "string" || !dataUrl.startsWith("data:image/")) return undefined;
  if (dataUrl.length > 2_800_000) return undefined;
  const match = /^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/.exec(dataUrl);
  if (!match) return undefined;
  const buffer = Buffer.from(match[2], "base64");
  const ext = match[1].includes("png") ? "png" : "jpg";
  const url = await putFile(`tmax/tasks/${taskId}/${randomUUID()}.${ext}`, buffer, match[1]);
  return url ?? dataUrl;
}

async function allTasks(): Promise<Task[]> {
  const tasks = (await listJson<Task>(taskPrefix)).map(normalizeTask);
  tasks.sort((a, b) => `${a.date}T${a.dueTime || ""}`.localeCompare(`${b.date}T${b.dueTime || ""}`));
  return tasks;
}

/**
 * Aufgaben lesen: Mitarbeiter sehen ihre eigenen, Admins alle Aufgaben
 * ihrer Firma.
 */
export async function GET() {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Nicht eingeloggt." }, { status: 401 });
  const tasks = await allTasks();
  // Erklär-Text der App-KI zu jeder Aufgabe (lib/taskexplain.ts):
  // deterministisch aus den echten Daten erzeugt, per Daten-Hash
  // versioniert — bei jeder Änderung entsteht automatisch der neue Text.
  const withExplain = (list: Task[]) => list.map((t) => ({ ...t, explain: explainTask(t) }));
  if (user.role === "lead") {
    const me = await findUser(user.email);
    const company = me ? await adminCompanyOf(me) : null;
    const visible = company ? tasks.filter((t) => t.companyId === company.id) : [];
    return NextResponse.json({ tasks: withExplain(visible), scope: "company" });
  }
  return NextResponse.json({
    tasks: withExplain(tasks.filter((t) => t.forEmail === user.email.toLowerCase())),
    scope: "own",
  });
}

/**
 * Aufgabe anlegen: Admins für Mitglieder der eigenen Firma;
 * Arbeitskräfte für sich selbst (eigene Aufgabe, Bündel 3).
 */
export async function POST(req: Request) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Nicht eingeloggt." }, { status: 401 });
  const me = await findUser(user.email);
  const company = me
    ? user.role === "lead"
      ? await adminCompanyOf(me)
      : await companyOfUser(me)
    : null;
  if (!company) {
    return NextResponse.json(
      { error: user.role === "lead" ? "Lege zuerst deine Firma an." : "Tritt zuerst einer Firma bei." },
      { status: 400 },
    );
  }
  const body = await req.json().catch(() => ({}));
  const forEmail =
    user.role === "lead"
      ? String(body.forEmail || "").trim().toLowerCase()
      : user.email.toLowerCase();
  const members = await companyMembers(company.id);
  const isMember = forEmail === user.email.toLowerCase() || members.some((m) => m.email.toLowerCase() === forEmail);
  if (!forEmail || !isMember) {
    return NextResponse.json({ error: "Die Person gehört nicht zu deiner Firma." }, { status: 404 });
  }
  const title = cleanText(body.title, 120);
  const areas = cleanAreas(body.areas);
  if (!title || !areas) {
    return NextResponse.json({ error: "Titel und mindestens ein Bereich werden gebraucht." }, { status: 400 });
  }
  const task: Task = {
    id: randomUUID(),
    companyId: company.id,
    title,
    forEmail,
    createdBy: user.email.toLowerCase(),
    date: cleanDate(body.date) || todayStr(),
    dueTime: cleanTime(body.dueTime),
    note: cleanText(body.note, 300),
    areas,
    createdAt: new Date().toISOString(),
  };
  await putJson(taskPath(task.id), task);
  await recordAudit({
    actorEmail: user.email,
    actorName: user.name,
    targetEmail: forEmail,
    action: "task.create",
    summary: `Aufgabe erstellt: „${title}" · ${areas.length} ${areas.length === 1 ? "Bereich" : "Bereiche"} (${areas.map((a) => a.label).join(", ")})`,
  });
  return NextResponse.json({ task }, { status: 201 });
}

/** toggle (Bereich abhaken, optional Foto/Notiz) · update (Admin) · delete (Admin) */
export async function PATCH(req: Request) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Nicht eingeloggt." }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const id = String(body.id || "");
  const action = String(body.action || "");
  const tasks = await allTasks();
  const task = tasks.find((t) => t.id === id);
  if (!task) return NextResponse.json({ error: "Aufgabe nicht gefunden." }, { status: 404 });
  // Admin der Firma der Aufgabe — nicht nur, wer sie angelegt hat
  // (Putzplan-Aufgaben und Aufgaben anderer Admins, 13.12.2026).
  const meStored = user.role === "lead" ? await findUser(user.email) : null;
  const adminCo = meStored ? await adminCompanyOf(meStored) : null;
  const isAdmin =
    user.role === "lead" && (task.createdBy === user.email.toLowerCase() || adminCo?.id === task.companyId);
  const isAssignee = task.forEmail === user.email.toLowerCase();

  if (action === "toggle") {
    if (!isAssignee && !isAdmin) return NextResponse.json({ error: "Nicht deine Aufgabe." }, { status: 403 });
    const areaId = String(body.areaId || "");
    if (!(task.areas || []).some((a) => a.id === areaId)) {
      return NextResponse.json({ error: "Bereich nicht gefunden." }, { status: 404 });
    }
    // Foto zuerst speichern, dann den Datensatz ATOMAR ändern: zwei
    // gleichzeitige Häkchen (zwei Leute, zwei Bereiche) überschreiben
    // sich nicht mehr gegenseitig (Sicherheits-Prüfung, 13.12.2026).
    const photoUrl = await storeAreaPhoto(task.id, body.photo);
    const note = cleanText(body.note, 300);
    let wasComplete = false;
    const saved = await updateJson<Task>(taskPath(task.id), (cur) => {
      if (!cur) return undefined;
      const next: Task = { ...cur, areas: (cur.areas || []).map((a) => ({ ...a })) };
      wasComplete = taskProgress(next).complete;
      const area = next.areas!.find((a) => a.id === areaId);
      if (!area) return undefined;
      if (typeof body.done === "boolean") {
        area.done = body.done;
        area.doneAt = body.done ? new Date().toISOString() : undefined;
        area.doneBy = body.done ? user.name || user.email : undefined;
      }
      if (note !== undefined) area.note = note;
      if (typeof body.note === "string" && !body.note.trim()) area.note = undefined;
      if (photoUrl) area.photoUrl = photoUrl;
      if (body.removePhoto === true) area.photoUrl = undefined;
      next.completedAt = taskProgress(next).complete ? next.completedAt || new Date().toISOString() : undefined;
      return next;
    });
    if (saved) Object.assign(task, saved);
    // Gamification: Aufgabe selbst komplett abgehakt → Coins an die
    // ausführende Person (serverseitig, idempotent — lib/game.ts).
    if (!wasComplete && task.completedAt && isAssignee) {
      try {
        const me = await findUser(user.email);
        const company = me ? await companyOfUser(me) : null;
        if (company) {
          const game = await awardCoins({
            companyId: company.id,
            userEmail: user.email,
            kind: "aufgabe",
            coins: COIN_RULES.aufgabe,
            reason: `Checkliste vollständig: ${task.title}`,
            refId: task.id,
          });
          return NextResponse.json({ task, game });
        }
      } catch {
        /* Spiel-Feedback darf das Abhaken nie blockieren. */
      }
    }
    return NextResponse.json({ task });
  }

  /* Problem melden (Stefan, 13.12.2026): die ausführende Person meldet
     an den Admin, der Admin an die ausführende Person. Atomar gespeichert,
     höchstens 20 je Aufgabe; die Gegenseite bekommt eine Benachrichtigung
     (In-App, Push, auf Wunsch Mail). */
  if (action === "issue") {
    if (!isAssignee && !isAdmin) return NextResponse.json({ error: "Nicht deine Aufgabe." }, { status: 403 });
    const text = cleanText(body.text, 300);
    if (!text) return NextResponse.json({ error: "Bitte kurz beschreiben, was los ist." }, { status: 400 });
    const areaId = typeof body.areaId === "string" && (task.areas || []).some((a) => a.id === body.areaId) ? body.areaId : undefined;
    const issue: TaskIssue = {
      id: randomUUID(),
      text,
      areaId,
      by: user.name || user.email,
      byEmail: user.email.toLowerCase(),
      at: new Date().toISOString(),
    };
    const saved = await updateJson<Task>(taskPath(task.id), (cur) =>
      cur ? { ...cur, issues: [...(cur.issues || []), issue].slice(-20) } : undefined,
    );
    if (saved) Object.assign(task, saved);
    const to = user.email.toLowerCase() === task.forEmail ? task.createdBy : task.forEmail;
    if (to && to !== user.email.toLowerCase()) {
      const area = areaId ? task.areas.find((a) => a.id === areaId) : undefined;
      void notifyUser({
        userEmail: to,
        companyId: task.companyId,
        kind: "report",
        title: `Problem bei ${task.siteName || task.title}`,
        body: `${issue.by}: ${area ? `${area.label}, ` : ""}${text}`,
        mail: true,
      }).catch(() => undefined);
    }
    // Belohnung „Hilfe fürs Team": Schaden gemeldet MIT Foto-Beleg am
    // Bereich, von der ausführenden Person — höchstens 3 am Tag.
    const issueArea = areaId ? task.areas.find((a) => a.id === areaId) : undefined;
    if (isAssignee && issueArea?.photoUrl) {
      await awardSafe({
        companyId: task.companyId,
        userEmail: user.email,
        kind: "schaden",
        coins: 0,
        reason: `Schaden mit Foto gemeldet: ${task.siteName || task.title}`,
        refId: issue.id,
        dailyCap: 3,
      });
    }
    await recordAudit({
      actorEmail: user.email,
      actorName: user.name,
      targetEmail: to || "",
      action: "task.issue",
      summary: `Problem gemeldet: „${task.siteName || task.title}" · ${text.slice(0, 80)}`,
    }).catch(() => undefined);
    return NextResponse.json({ task });
  }

  if (action === "resolveIssue") {
    const issueId = String(body.issueId || "");
    const target = (task.issues || []).find((i) => i.id === issueId);
    if (!target) return NextResponse.json({ error: "Meldung nicht gefunden." }, { status: 404 });
    if (!isAdmin && target.byEmail !== user.email.toLowerCase()) {
      return NextResponse.json({ error: "Nur der Admin oder wer gemeldet hat." }, { status: 403 });
    }
    const saved = await updateJson<Task>(taskPath(task.id), (cur) =>
      cur
        ? {
            ...cur,
            issues: (cur.issues || []).map((i) =>
              i.id === issueId ? { ...i, resolvedAt: new Date().toISOString(), resolvedBy: user.name || user.email } : i,
            ),
          }
        : undefined,
    );
    if (saved) Object.assign(task, saved);
    return NextResponse.json({ task });
  }

  // Eigene, selbst angelegte Aufgabe löschen darf auch die Arbeitskraft.
  const isOwnSelfCreated =
    task.createdBy === user.email.toLowerCase() && task.forEmail === user.email.toLowerCase();
  if (action === "delete" && isOwnSelfCreated && !task.planId) {
    await deleteJson(taskPath(task.id));
    return NextResponse.json({ ok: true });
  }

  if (!isAdmin) return NextResponse.json({ error: "Nur für Admins." }, { status: 403 });

  if (action === "delete") {
    await deleteJson(taskPath(task.id));
    await recordAudit({
      actorEmail: user.email,
      actorName: user.name,
      targetEmail: task.forEmail,
      action: "task.delete",
      summary: `Aufgabe gelöscht: „${task.title}"`,
    });
    return NextResponse.json({ ok: true });
  }

  if (action === "update") {
    const title = cleanText(body.title, 120);
    if (title) task.title = title;
    const date = cleanDate(body.date);
    if (date) task.date = date;
    const dueTime = cleanTime(body.dueTime);
    if (dueTime) task.dueTime = dueTime;
    if (body.dueTime === null) task.dueTime = undefined;
    const note = cleanText(body.note, 300);
    if (note !== undefined) task.note = note;
    if (typeof body.note === "string" && !body.note.trim()) task.note = undefined;
    if (body.areas !== undefined) {
      const areas = cleanAreas(body.areas, task.areas);
      if (!areas) return NextResponse.json({ error: "Mindestens ein Bereich wird gebraucht." }, { status: 400 });
      task.areas = areas;
      task.completedAt = taskProgress(task).complete ? task.completedAt || new Date().toISOString() : undefined;
    }
    await putJson(taskPath(task.id), task);
    return NextResponse.json({ task });
  }

  return NextResponse.json({ error: "Unbekannte Aktion." }, { status: 400 });
}
