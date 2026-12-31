import { randomUUID } from "crypto";
import { clientStop } from "@/lib/client-gate";
import { after, NextResponse } from "next/server";
import { tasksFor } from "@/lib/task-index";
import { recordAudit } from "@/lib/audit";
import { findUser } from "@/lib/auth";
import { companyById, companyMembers, companyOfOwner, companyOfUser , adminCompanyOf } from "@/lib/company";
import { awardCoins, awardSafe, COIN_RULES, STAR_SHARE } from "@/lib/game";
import { explainTask } from "@/lib/taskexplain";
import { normalizeTask } from "@/lib/normalize";
import { currentUser } from "@/lib/session";
import { deleteJson, listJson, putFile, putJson, updateJson, getJson } from "@/lib/store";
import { suggestTaskIcon, TASK_ICON_KEYS } from "@/lib/taskicons";
import { notifyUser } from "@/lib/notify";
import { photoMissing } from "@/lib/task-photo";
import { tellTask } from "@/lib/task-tell";
import { byPriority, syncRooms, withRooms } from "@/lib/task-rooms";
import { taskProgress, type Company, type AreaNote, type AreaNoteKind, type AreaPhoto, type Task, type TaskArea, type TaskIssue, type TaskReview } from "@/lib/types";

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
    const item = raw as { id?: unknown; label?: unknown; icon?: unknown; priority?: unknown; hint?: unknown };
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
      doneBy: prev?.doneBy,
      photoUrl: prev?.photoUrl,
      note: prev?.note,
      priority: item.priority === "hoch" ? "hoch" : item.priority === "normal" ? undefined : prev?.priority,
      hint: item.hint !== undefined ? cleanText(item.hint, 200) : prev?.hint,
      photos: prev?.photos,
      notes: prev?.notes,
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

/**
 * Zeitpunkt einer Erfassung: Server-Zeit — außer ein offline erfasster
 * Eintrag bringt seine Geräte-Zeit mit (höchstens 72 Std. alt, nie in
 * der Zukunft). Dann ist er ehrlich als „offline" markiert.
 */
function captureTime(raw: unknown): { at: string; offline?: true } {
  const now = Date.now();
  if (typeof raw === "string") {
    const t = Date.parse(raw);
    if (Number.isFinite(t) && t <= now + 2 * 60_000 && t >= now - 72 * 3600_000 && now - t > 60_000) {
      return { at: new Date(t).toISOString(), offline: true };
    }
  }
  return { at: new Date(now).toISOString() };
}

const NOTE_KINDS: AreaNoteKind[] = ["hinweis", "schaden", "uebergabe", "frage"];
const NOTE_EDIT_MS = 15 * 60_000;

/**
 * Aufgaben lesen: Mitarbeiter sehen ihre eigenen, Admins alle Aufgaben
 * ihrer Firma.
 */
export async function GET() {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  // Nur die Aufgaben der eigenen Firma laden, nicht mehr die aller Firmen (lib/task-index, 19.12.2026).
  // Nach Tag und Uhrzeit, darin nach der Priorität der Räume, die in der Aufgabe stecken (lib/task-rooms).
  const inOrder = async (list: Task[], c: Company | null) => (await withRooms(list, c)).sort(byPriority);
  // Erklär-Text der App-KI zu jeder Aufgabe (lib/taskexplain.ts):
  // deterministisch aus den echten Daten erzeugt, per Daten-Hash
  // versioniert — bei jeder Änderung entsteht automatisch der neue Text.
  const withExplain = (list: Task[]) => list.map((t) => ({ ...t, explain: explainTask(t) }));
  const me = await findUser(user.email);
  const mail = user.email.toLowerCase();
  if (user.role === "lead") {
    const company = me ? await adminCompanyOf(me) : null;
    const visible = company ? await inOrder((await tasksFor({ companyIds: [company.id] })).filter((t) => t.companyId === company.id), company) : [];
    return NextResponse.json({
      tasks: withExplain(visible),
      scope: "company",
      viewer: { email: mail, isLead: true },
    });
  }
  // Firma mitnehmen: eine frisch umverteilte Aufgabe steht im Verzeichnis noch bei der alten Person.
  const co = me ? await companyOfUser(me).catch(() => null) : null;
  const own = await inOrder((await tasksFor({ companyIds: co ? [co.id] : [], email: mail })).filter((t) => t.forEmail === mail), co);
  return NextResponse.json({
    tasks: withExplain(own),
    scope: "own",
    viewer: { email: mail, isLead: false },
  });
}

/**
 * Aufgabe anlegen: Admins für Mitglieder der eigenen Firma;
 * Arbeitskräfte für sich selbst (eigene Aufgabe, Bündel 3).
 */
export async function POST(req: Request) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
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
  // Auftraggeber gehören nicht zum Team (lib/client-gate).
  const stop = clientStop(me, company);
  if (stop) return stop;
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
    ...(user.role === "lead" && body.priority === "hoch" ? { priority: "hoch" as const } : {}),
    ...(user.role === "lead" && body.needsPhoto === true ? { needsPhoto: true } : {}),
    areas,
    createdAt: new Date().toISOString(),
  };
  // Aufgabe am Objekt (Objekt-Akte, 13.12.2026): nur Objekte der eigenen Firma.
  const siteName = cleanText(body.siteName, 80);
  if (siteName) {
    const site = (company.sites || []).find((s) => s.name.trim().toLowerCase() === siteName.toLowerCase());
    if (!site) return NextResponse.json({ error: "Objekt nicht gefunden." }, { status: 404 });
    task.siteName = site.name;
  }
  await putJson(taskPath(task.id), task);
  after(() => tellTask(task, { email: user.email, name: user.name }));
  await recordAudit({
    actorEmail: user.email,
    actorName: user.name,
    targetEmail: forEmail,
    action: "task.create",
    summary: `Aufgabe erstellt: „${title}" · ${areas.length} ${areas.length === 1 ? "Bereich" : "Bereiche"} (${areas.map((a) => a.label).join(", ")})`,
  });
  return NextResponse.json({ task: (await withRooms([task], company))[0] }, { status: 201 });
}

/** toggle (Bereich abhaken, optional Foto/Notiz) · update (Admin) · delete (Admin) */
export async function PATCH(req: Request) {
  const res = await patchTask(req);
  if (res.ok) {
    const d = (await res.clone().json().catch(() => null)) as { task?: Task } | null;
    // Die Apps ersetzen die Aufgabe durch diese Antwort: ohne Verknüpfung verschwände die Priorität nach jedem Haken.
    if (d?.task) return NextResponse.json({ ...d, task: (await withRooms([d.task]))[0] }, { status: res.status });
  }
  return res;
}

async function patchTask(req: Request): Promise<NextResponse> {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const id = String(body.id || "");
  const action = String(body.action || "");
  // Genau diese eine Aufgabe lesen, nicht alle (19.12.2026).
  const found = /^[\w-]+$/.test(id) ? await getJson<Task>(taskPath(id)) : null;
  const task = found ? normalizeTask(found) : null;
  if (!task) return NextResponse.json({ error: "Aufgabe nicht gefunden." }, { status: 404 });
  // Admin der Firma der Aufgabe — nicht nur, wer sie angelegt hat
  // (Putzplan-Aufgaben und Aufgaben anderer Admins, 13.12.2026).
  const meStored = user.role === "lead" ? await findUser(user.email) : null;
  const adminCo = meStored ? await adminCompanyOf(meStored) : null;
  const isAdmin =
    user.role === "lead" && (task.createdBy === user.email.toLowerCase() || adminCo?.id === task.companyId);
  const isAssignee = task.forEmail === user.email.toLowerCase();
  // Stand vor der Änderung: daran sieht syncRooms, welcher Bereich gerade umgesprungen ist.
  const before = structuredClone(task);

  if (action === "toggle") {
    if (!isAssignee && !isAdmin) return NextResponse.json({ error: "Nicht deine Aufgabe." }, { status: 403 });
    const areaId = String(body.areaId || "");
    if (!(task.areas || []).some((a) => a.id === areaId)) {
      return NextResponse.json({ error: "Bereich nicht gefunden." }, { status: 404 });
    }
    // Abgenommen ist abgenommen: danach ändert nur noch die Leitung etwas daran.
    if (!isAdmin && task.review?.state === "abgenommen" && typeof body.done === "boolean") {
      return NextResponse.json({ error: "Diese Aufgabe ist schon abgenommen." }, { status: 409 });
    }
    // Foto zuerst speichern, dann den Datensatz ATOMAR ändern: zwei
    // gleichzeitige Häkchen (zwei Leute, zwei Bereiche) überschreiben
    // sich nicht mehr gegenseitig (Sicherheits-Prüfung, 13.12.2026).
    const photoUrl = await storeAreaPhoto(task.id, body.photo);
    const note = cleanText(body.note, 300);
    const stamp = captureTime(body.at);
    let wasComplete = false;
    const saved = await updateJson<Task>(taskPath(task.id), (cur) => {
      if (!cur) return undefined;
      const next: Task = { ...cur, areas: (cur.areas || []).map((a) => ({ ...a })) };
      wasComplete = taskProgress(next).complete;
      const area = next.areas!.find((a) => a.id === areaId);
      if (!area) return undefined;
      if (typeof body.done === "boolean") {
        area.done = body.done;
        area.doneAt = body.done ? stamp.at : undefined;
        area.doneBy = body.done ? user.name || user.email : undefined;
      }
      if (note !== undefined) area.note = note;
      if (typeof body.note === "string" && !body.note.trim()) area.note = undefined;
      if (photoUrl) {
        area.photoUrl = photoUrl;
        const photo: AreaPhoto = {
          id: randomUUID(),
          url: photoUrl,
          kind: body.done === true ? "nachweis" : "kontrolle",
          by: user.name || user.email,
          byEmail: user.email.toLowerCase(),
          ...stamp,
          ...(note && body.done === true ? { note } : {}),
        };
        area.photos = [...(area.photos || []), photo].slice(-24);
      }
      if (body.removePhoto === true) area.photoUrl = undefined;
      next.completedAt = taskProgress(next).complete ? next.completedAt || new Date().toISOString() : undefined;
      if (!next.completedAt) {
        next.finishedAt = undefined; next.finishedBy = undefined; next.seenAt = undefined; next.seenBy = undefined;
        // Ein zurückgegebener Grund bleibt stehen, bis neu abgegeben wird.
        if (next.review?.state === "abgenommen") next.review = undefined;
      }
      return next;
    });
    if (saved) Object.assign(task, saved, { finishedAt: saved.finishedAt, finishedBy: saved.finishedBy, seenAt: saved.seenAt, review: saved.review, completedAt: saved.completedAt });
    if (saved) syncRooms(before, task, { email: user.email, name: user.name || user.email });
    // Bereich mit Nachweis-Foto erledigt: kleines Verdien-Ereignis und
    // ein Eintrag im Protokoll (Objekt-/Schicht-Verlauf liest es mit).
    if (body.done === true && photoUrl) {
      const area = task.areas.find((a) => a.id === areaId);
      await recordAudit({
        actorEmail: user.email,
        actorName: user.name,
        targetEmail: task.forEmail,
        action: "task.area",
        summary: `${area?.label || "Bereich"} erledigt mit Foto: „${task.siteName || task.title}"`,
      }).catch(() => undefined);
      if (isAssignee) {
        try {
          const me = await findUser(user.email);
          const company = me ? await companyOfUser(me) : null;
          if (company) {
            await awardCoins({
              companyId: company.id,
              userEmail: user.email,
              kind: "nachweis",
              coins: COIN_RULES.nachweis,
              reason: `${area?.label || "Bereich"} mit Foto belegt`,
              refId: `${task.id}:${areaId}`,
            });
          }
        } catch {
          /* nie blockierend */
        }
      }
    }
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

  /* Abschließen und weitergeben (Stefan, 15.12.2026): hakt alle offenen
     Bereiche ab, speichert und meldet es der Leitung, genau einmal. */
  if (action === "finish") {
    if (!isAssignee && !isAdmin) return NextResponse.json({ error: "Nicht deine Aufgabe." }, { status: 403 });
    if (!(task.areas || []).length) return NextResponse.json({ error: "Diese Aufgabe hat keine Bereiche." }, { status: 400 });
    const by = user.name || user.email;
    const { at } = captureTime(body.at);
    let first = false;
    // Ein Foto darf gleich mitkommen: „Abgeben" öffnet bei Foto-Pflicht die Kamera und schickt beides zusammen.
    const shot = await storeAreaPhoto(task.id, body.photo);
    if (body.photo && !shot) return NextResponse.json({ error: "Das Foto ließ sich nicht speichern." }, { status: 400 });
    const target = String(body.areaId || ""), proof: AreaPhoto | null = shot ? { id: randomUUID(), url: shot, kind: "nachweis", by, byEmail: user.email.toLowerCase(), at: new Date().toISOString() } : null;
    // Geprüft wird hier, nicht nur in der App. Die Leitung selbst darf jede Aufgabe abschließen.
    if (!isAdmin && !proof && !task.finishedAt && photoMissing(task)) return NextResponse.json({ error: "Für diese Aufgabe braucht es ein Foto.", needsPhoto: true }, { status: 409 });
    const saved = await updateJson<Task>(taskPath(task.id), (cur) => {
      if (!cur) return undefined;
      first = !cur.finishedAt;
      return {
        ...cur,
        // Neu abgegeben: die alte Entscheidung gilt nicht mehr. Gibt die Leitung selbst ab, ist es damit abgenommen.
        ...(first ? { seenAt: undefined, seenBy: undefined, review: isAdmin ? { state: "abgenommen" as const, at, by, byEmail: user.email.toLowerCase() } : undefined } : {}),
        areas: (cur.areas || []).map((a, i, all) => {
          const mine = proof && (all.some((x) => x.id === target) ? a.id === target : i === 0);
          return { ...a, ...(a.done ? {} : { done: true, doneAt: at, doneBy: by }), ...(mine ? { photoUrl: proof.url, photos: [...(a.photos || []), proof].slice(-24) } : {}) };
        }),
        completedAt: cur.completedAt || at,
        finishedAt: cur.finishedAt || at,
        finishedBy: cur.finishedBy || by,
      };
    });
    if (!saved) return NextResponse.json({ error: "Aufgabe nicht gefunden." }, { status: 404 });
    Object.assign(task, saved);
    syncRooms(before, task, { email: user.email, name: user.name || user.email });
    let told = 0;
    if (first) {
      const mine = user.email.toLowerCase();
      const company = await companyById(task.companyId);
      const admins = (await companyMembers(task.companyId).catch(() => [])).filter((m) => m.memberRole === "admin").map((m) => m.email.toLowerCase());
      const to = [...new Set([company?.ownerEmail.toLowerCase() || "", ...admins])].filter((e) => e && e !== mine);
      told = to.length;
      const n = task.areas.length;
      const pics = task.areas.reduce((s, a) => s + (a.photos || []).filter((p) => p.kind !== "soll").length, 0);
      after(async () => {
        for (const e of to)
          await notifyUser({
            userEmail: e,
            companyId: task.companyId,
            kind: "task.done",
            title: isAdmin ? `${by.split(" ")[0]} hat „${task.title}“ abgeschlossen` : `${by.split(" ")[0]} hat „${task.title}“ abgegeben`,
            body: [task.siteName, n === 1 ? "1 Bereich" : `${n} Bereiche`, pics ? (pics === 1 ? "1 Foto" : `${pics} Fotos`) : "", isAdmin ? "" : "wartet auf deine Abnahme"].filter(Boolean).join(", "),
            ref: { type: "task", id: task.id, email: task.forEmail },
          }).catch(() => undefined);
        await recordAudit({ actorEmail: user.email, actorName: user.name, targetEmail: task.forEmail, companyId: task.companyId, action: "task.finish", summary: `Aufgabe abgeschlossen: „${task.title}“${task.siteName ? `, ${task.siteName}` : ""}` }).catch(() => undefined);
        if (isAssignee) await awardSafe({ companyId: task.companyId, userEmail: user.email, kind: "aufgabe", coins: COIN_RULES.aufgabe, reason: `Checkliste vollständig: ${task.title}`, refId: task.id }).catch(() => undefined);
      });
    }
    return NextResponse.json({ task, told });
  }

  /* Zurückholen: solange die Leitung noch nicht entschieden hat, darf die Person ihre Abgabe zurücknehmen. */
  if (action === "withdraw") {
    if (!isAssignee && !isAdmin) return NextResponse.json({ error: "Nicht deine Aufgabe." }, { status: 403 });
    let late = false;
    const saved = await updateJson<Task>(taskPath(task.id), (cur) => {
      if (!cur?.finishedAt) return undefined;
      if (cur.review?.state === "abgenommen") { late = true; return undefined; }
      return { ...cur, finishedAt: undefined, finishedBy: undefined, seenAt: undefined, seenBy: undefined };
    });
    if (late) return NextResponse.json({ error: "Diese Aufgabe ist schon abgenommen." }, { status: 409 });
    return NextResponse.json({ task: saved || task });
  }

  /* Gesehen: die Leitung hat die abgegebene Aufgabe geöffnet. Die Person sieht das live. */
  if (action === "seen") {
    if (!isAdmin) return NextResponse.json({ error: "Das darf nur die Leitung." }, { status: 403 });
    const saved = isAssignee ? null : await updateJson<Task>(taskPath(task.id), (cur) =>
      cur?.finishedAt && !cur.seenAt ? { ...cur, seenAt: new Date().toISOString(), seenBy: user.name || user.email } : undefined,
    );
    return NextResponse.json({ task: saved || task });
  }

  /* Abnahme (Stefan, 26.12.2026): die Leitung nimmt ab, mit Sternen und Rückmeldung, oder gibt mit Grund zurück.
     Sterne bringen Punkte (lib/game.ts, Art „bewertung"), genau einmal je Aufgabe. */
  if (action === "review") {
    if (!isAdmin) return NextResponse.json({ error: "Das darf nur die Leitung." }, { status: 403 });
    const ok = body.decision === "ok";
    if (!ok && body.decision !== "back") return NextResponse.json({ error: "Bitte abnehmen oder zurückgeben." }, { status: 400 });
    const text = cleanText(body.text, 400);
    const n = Math.round(Number(body.stars));
    const stars = ok && n >= 1 && n <= 5 ? n : undefined;
    if (ok && !stars) return NextResponse.json({ error: "Bitte vergib noch Sterne." }, { status: 400 });
    if (!ok && !text) return NextResponse.json({ error: "Bitte kurz schreiben, was noch fehlt." }, { status: 400 });
    const again = Array.isArray(body.areaIds) ? body.areaIds.map(String) : [];
    const by = user.name || user.email;
    const review: TaskReview = { state: ok ? "abgenommen" : "zurueck", at: new Date().toISOString(), by, byEmail: user.email.toLowerCase(), ...(stars ? { stars } : {}), ...(text ? { text } : {}) };
    let stop = "";
    const saved = await updateJson<Task>(taskPath(task.id), (cur) => {
      if (!cur) return undefined;
      if (cur.review?.state === "abgenommen") { stop = "Diese Aufgabe ist schon abgenommen."; return undefined; }
      if (!cur.finishedAt) { stop = "Diese Aufgabe ist noch nicht abgegeben."; return undefined; }
      if (ok) return { ...cur, review, seenAt: cur.seenAt || review.at, seenBy: cur.seenBy || by };
      // Zurück: nur die genannten Bereiche gehen wieder auf, ohne Angabe alle.
      const some = (cur.areas || []).some((a) => again.includes(a.id));
      return {
        ...cur, review, completedAt: undefined, finishedAt: undefined, finishedBy: undefined, seenAt: undefined, seenBy: undefined,
        areas: (cur.areas || []).map((a) => (!some || again.includes(a.id) ? { ...a, done: false, doneAt: undefined, doneBy: undefined } : a)),
      };
    });
    if (stop || !saved) return NextResponse.json({ error: stop || "Aufgabe nicht gefunden." }, { status: stop ? 409 : 404 });
    let out = saved;
    if (ok && stars && task.forEmail !== user.email.toLowerCase()) {
      const game = await awardSafe({
        companyId: task.companyId, userEmail: task.forEmail, kind: "bewertung", coins: 0, share: STAR_SHARE[stars],
        reason: `${stars} von 5 Sternen: ${task.title}`, refId: task.id, byEmail: user.email,
      });
      if (game?.coinsAwarded) out = (await updateJson<Task>(taskPath(task.id), (cur) => (cur?.review ? { ...cur, review: { ...cur.review, points: game.coinsAwarded } } : undefined))) || saved;
    }
    const pts = out.review?.points;
    after(async () => {
      if (task.forEmail !== user.email.toLowerCase())
        await notifyUser({
          userEmail: task.forEmail, companyId: task.companyId, kind: "task.review",
          title: ok ? `„${task.title}“ ist abgenommen` : `Bitte noch einmal: „${task.title}“`,
          body: ok ? [`${stars} von 5 Sternen`, pts ? `+${pts} Punkte` : "", text ? `„${text}“` : ""].filter(Boolean).join(", ") : text || "",
          ref: { type: "task", id: task.id, email: task.forEmail },
        }).catch(() => undefined);
      await recordAudit({ actorEmail: user.email, actorName: user.name, targetEmail: task.forEmail, companyId: task.companyId, action: "task.review", summary: ok ? `Aufgabe abgenommen, ${stars} von 5 Sternen: „${task.title}“` : `Aufgabe zurückgegeben: „${task.title}“, ${(text || "").slice(0, 80)}` }).catch(() => undefined);
    });
    return NextResponse.json({ task: out });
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
        ref: { type: "task", id: task.id, email: task.forEmail },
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

  /* Erledigt geben heißt belegen: optional Foto + kurze Notiz. Die
     meldende Person bekommt die Rückmeldung, der Punkt wandert in den
     Verlauf, „Problem gelöst" ist ein Verdien-Ereignis. */
  if (action === "resolveIssue") {
    const issueId = String(body.issueId || "");
    const target = (task.issues || []).find((i) => i.id === issueId);
    if (!target) return NextResponse.json({ error: "Meldung nicht gefunden." }, { status: 404 });
    if (!isAdmin && !isAssignee && target.byEmail !== user.email.toLowerCase()) {
      return NextResponse.json({ error: "Nur der Admin, die Kraft oder wer gemeldet hat." }, { status: 403 });
    }
    if (target.resolvedAt) return NextResponse.json({ task });
    const url = await storeAreaPhoto(task.id, body.photo);
    const rnote = cleanText(body.note, 300);
    const stamp = captureTime(body.at);
    const by = user.name || user.email;
    const saved = await updateJson<Task>(taskPath(task.id), (cur) =>
      cur
        ? {
            ...cur,
            issues: (cur.issues || []).map((i) =>
              i.id === issueId
                ? {
                    ...i,
                    resolvedAt: stamp.at,
                    resolvedBy: by,
                    ...(url ? { resolvedPhotoUrl: url } : {}),
                    ...(rnote ? { resolvedNote: rnote } : {}),
                  }
                : i,
            ),
            areas:
              url && target.areaId
                ? (cur.areas || []).map((a) =>
                    a.id === target.areaId
                      ? {
                          ...a,
                          photos: [
                            ...(a.photos || []),
                            { id: randomUUID(), url, kind: "nachweis" as const, by, byEmail: user.email.toLowerCase(), ...stamp, note: rnote || target.text },
                          ].slice(-24),
                        }
                      : a,
                  )
                : cur.areas,
          }
        : undefined,
    );
    if (saved) Object.assign(task, saved);
    if (target.byEmail !== user.email.toLowerCase()) {
      void notifyUser({
        userEmail: target.byEmail,
        companyId: task.companyId,
        kind: "report",
        title: `${by.split(" ")[0]} hat „${target.text}" erledigt${url ? ", mit Foto" : ""}`,
        body: rnote || (task.siteName || task.title),
        ref: { type: "task", id: task.id, email: task.forEmail },
      }).catch(() => undefined);
    }
    await recordAudit({
      actorEmail: user.email,
      actorName: user.name,
      targetEmail: target.byEmail,
      action: "task.resolve",
      summary: `Erledigt${url ? " mit Foto" : ""}: „${target.text}" · ${task.siteName || task.title}`,
    }).catch(() => undefined);
    let game: unknown;
    if (isAssignee || target.byEmail !== user.email.toLowerCase()) {
      try {
        const meU = await findUser(user.email);
        const company = meU ? (user.role === "lead" ? await adminCompanyOf(meU) : await companyOfUser(meU)) : null;
        if (company && user.role !== "lead") {
          game = await awardCoins({
            companyId: company.id,
            userEmail: user.email,
            kind: "problem",
            coins: COIN_RULES.problem,
            reason: `Problem gelöst: ${target.text}`,
            refId: issueId,
          });
        }
      } catch {
        /* nie blockierend */
      }
    }
    return NextResponse.json(game ? { task, game } : { task });
  }

  /* Bereichs-Sheet (13.12.2026): Foto oder Notiz direkt an einen
     Bereich hängen — dieselbe Aufgabe, keine zweite Datenhaltung. */
  if (action === "areaPhoto" || action === "areaNote" || action === "editNote") {
    if (!isAssignee && !isAdmin) return NextResponse.json({ error: "Nicht deine Aufgabe." }, { status: 403 });
    const areaId = String(body.areaId || "");
    const area0 = (task.areas || []).find((a) => a.id === areaId);
    if (!area0) return NextResponse.json({ error: "Bereich nicht gefunden." }, { status: 404 });
    const stamp = captureTime(body.at);
    const me = { by: user.name || user.email, byEmail: user.email.toLowerCase() };

    if (action === "editNote") {
      const noteId = String(body.noteId || "");
      const text = cleanText(body.text, 400);
      if (!text) return NextResponse.json({ error: "Text fehlt." }, { status: 400 });
      const target = (area0.notes || []).find((n) => n.id === noteId);
      if (!target) return NextResponse.json({ error: "Notiz nicht gefunden." }, { status: 404 });
      if (target.byEmail !== me.byEmail) return NextResponse.json({ error: "Nur wer sie geschrieben hat." }, { status: 403 });
      if (Date.now() - Date.parse(target.at) > NOTE_EDIT_MS) {
        return NextResponse.json({ error: "Nach 15 Minuten lässt sich eine Notiz nicht mehr ändern." }, { status: 409 });
      }
      const saved = await updateJson<Task>(taskPath(task.id), (cur) =>
        cur
          ? {
              ...cur,
              areas: (cur.areas || []).map((a) =>
                a.id === areaId
                  ? { ...a, notes: (a.notes || []).map((n) => (n.id === noteId ? { ...n, text, editedAt: new Date().toISOString() } : n)) }
                  : a,
              ),
            }
          : undefined,
      );
      if (saved) Object.assign(task, saved);
      return NextResponse.json({ task });
    }

    const url = await storeAreaPhoto(task.id, body.photo);
    if (action === "areaPhoto") {
      if (!url) return NextResponse.json({ error: "Das Foto kam nicht an. Bitte nochmal." }, { status: 400 });
      const kind: AreaPhoto["kind"] = body.kind === "soll" && isAdmin ? "soll" : "kontrolle";
      const photo: AreaPhoto = { id: randomUUID(), url, kind, ...me, ...stamp };
      const saved = await updateJson<Task>(taskPath(task.id), (cur) =>
        cur
          ? { ...cur, areas: (cur.areas || []).map((a) => (a.id === areaId ? { ...a, photos: [...(a.photos || []), photo].slice(-24) } : a)) }
          : undefined,
      );
      if (saved) Object.assign(task, saved);
      return NextResponse.json({ task });
    }

    // areaNote
    const text = cleanText(body.text, 400);
    if (!text) return NextResponse.json({ error: "Bitte kurz schreiben, worum es geht." }, { status: 400 });
    const kind: AreaNoteKind = NOTE_KINDS.includes(body.kind) ? body.kind : "hinweis";
    const note: AreaNote = { id: randomUUID(), kind, text, ...(url ? { photoUrl: url } : {}), ...me, ...stamp };
    // Ein Schaden ist immer auch ein offener Punkt (nichts versteckt sich im Verlauf).
    const issue: TaskIssue | null =
      kind === "schaden" ? { id: randomUUID(), text, areaId, ...me, at: stamp.at } : null;
    const saved = await updateJson<Task>(taskPath(task.id), (cur) =>
      cur
        ? {
            ...cur,
            areas: (cur.areas || []).map((a) =>
              a.id === areaId
                ? {
                    ...a,
                    notes: [...(a.notes || []), note].slice(-30),
                    ...(url && kind === "schaden"
                      ? { photos: [...(a.photos || []), { id: randomUUID(), url, kind: "schaden" as const, ...me, ...stamp, note: text }].slice(-24) }
                      : {}),
                  }
                : a,
            ),
            ...(issue ? { issues: [...(cur.issues || []), issue].slice(-20) } : {}),
          }
        : undefined,
    );
    if (saved) Object.assign(task, saved);
    // Frage, Übergabe und Schaden gehen an die Gegenseite.
    const to = me.byEmail === task.forEmail ? task.createdBy : task.forEmail;
    if (kind !== "hinweis" && to && to !== me.byEmail) {
      const word = kind === "schaden" ? "Schaden" : kind === "frage" ? "Frage" : "Übergabe";
      void notifyUser({
        userEmail: to,
        companyId: task.companyId,
        kind: "report",
        title: `${word}: ${area0.label}, ${task.siteName || task.title}`,
        body: `${me.by}: ${text}`,
        ref: { type: "task", id: task.id, email: task.forEmail },
        mail: kind === "schaden",
      }).catch(() => undefined);
    }
    return NextResponse.json({ task });
  }

  if (action === "reopenIssue") {
    if (!isAdmin) return NextResponse.json({ error: "Nur der Admin öffnet wieder." }, { status: 403 });
    const issueId = String(body.issueId || "");
    const reason = cleanText(body.reason, 200);
    if (!reason) return NextResponse.json({ error: "Bitte kurz begründen." }, { status: 400 });
    const target = (task.issues || []).find((i) => i.id === issueId);
    if (!target?.resolvedAt) return NextResponse.json({ error: "Dieser Punkt ist offen." }, { status: 409 });
    const saved = await updateJson<Task>(taskPath(task.id), (cur) =>
      cur
        ? {
            ...cur,
            issues: (cur.issues || []).map((i) =>
              i.id === issueId
                ? {
                    ...i,
                    resolvedAt: undefined,
                    resolvedBy: undefined,
                    resolvedPhotoUrl: undefined,
                    resolvedNote: undefined,
                    reopenedAt: new Date().toISOString(),
                    reopenedBy: user.name || user.email,
                    reopenReason: reason,
                  }
                : i,
            ),
          }
        : undefined,
    );
    if (saved) Object.assign(task, saved);
    if (task.forEmail && task.forEmail !== user.email.toLowerCase()) {
      void notifyUser({
        userEmail: task.forEmail,
        companyId: task.companyId,
        kind: "report",
        title: `Wieder offen: ${target.text}`,
        body: reason,
        ref: { type: "task", id: task.id, email: task.forEmail },
      }).catch(() => undefined);
    }
    return NextResponse.json({ task });
  }

  // Eigene, selbst angelegte Aufgabe löschen darf auch die Arbeitskraft.
  const isOwnSelfCreated =
    task.createdBy === user.email.toLowerCase() && task.forEmail === user.email.toLowerCase();
  if (action === "delete" && isOwnSelfCreated && !task.planId) {
    await deleteJson(taskPath(task.id));
    return NextResponse.json({ ok: true });
  }

  if (!isAdmin) return NextResponse.json({ error: "Das darf nur die Leitung." }, { status: 403 });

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
    if (isAdmin && (body.priority === "hoch" || body.priority === "normal")) {
      task.priority = body.priority === "hoch" ? "hoch" : undefined;
    }
    if (isAdmin && typeof body.needsPhoto === "boolean") task.needsPhoto = body.needsPhoto || undefined;
    if (body.areas !== undefined) {
      const areas = cleanAreas(body.areas, task.areas);
      if (!areas) return NextResponse.json({ error: "Mindestens ein Bereich wird gebraucht." }, { status: 400 });
    }
    // Atomar: ein gleichzeitiges Abhaken oder Abschließen geht nicht verloren.
    const saved = await updateJson<Task>(taskPath(task.id), (cur) => {
      if (!cur) return undefined;
      const next: Task = { ...cur, title: task.title, date: task.date, dueTime: task.dueTime, note: task.note, priority: task.priority, needsPhoto: task.needsPhoto };
      if (body.areas !== undefined) {
        next.areas = cleanAreas(body.areas, cur.areas) || cur.areas;
        next.completedAt = taskProgress(next).complete ? cur.completedAt || new Date().toISOString() : undefined;
        if (!next.completedAt) { next.finishedAt = undefined; next.finishedBy = undefined; next.seenAt = undefined; next.seenBy = undefined; next.review = undefined; }
      }
      return next;
    });
    if (saved) Object.assign(task, saved);
    return NextResponse.json({ task });
  }

  return NextResponse.json({ error: "Das hat nicht geklappt. Bitte aktualisiere die App und versuche es noch einmal." }, { status: 400 });
}
