"use client";

import { useRunning } from "@/lib/running";
import { useT } from "@/lib/i18n/client";
import PlaceCover, { placeQuery } from "../PlaceCover";
import { DueList } from "../DuePopup";
import OnSite from "../OnSite";
import RoomsPanel from "../RoomsPanel";
import PlanWithAi from "../PlanWithAi";
import { useCallback, useEffect, useRef, useState } from "react";
import Avatar from "../Avatar";
import ObjectIcon from "../ObjectIcon";
import { WordLoader } from "../Logo";
import { uploadSiteFile } from "@/lib/site-files";
import { SITES_CHANGED_EVENT } from "../ProjectCreateSheet";
import { INVITE_EVENT } from "../InviteSheet";
import KeysPanel, { KeyIcon } from "../KeysPanel";
import { TaskIcon, suggestTaskIcon, taskIconColor, taskIconTint } from "@/lib/taskicons";
import { planDaysLabel } from "@/lib/types";
import ObjectEditSheet, { type EditPanel } from "./ObjectEditSheet";
import ObjectPhotoSheet from "./ObjectPhotoSheet";
import {
  Calm,
  EditButton,
  Section,
  SoftButton,
  Tag,
  euro,
  fmtDate,
  fmtDay,
  mapsRoute,
  type ObjectDetail,
} from "./shared";

/** Bereich als Tag (Bereichs-Icon aus lib/taskicons, 14 px, einzeilig). */
function AreaPill({ label, done }: { label: string; done?: boolean }) {
  const icon = suggestTaskIcon(label);
  return (
    <span className="obj-area" style={{ backgroundColor: taskIconTint(icon) }}>
      <span style={{ color: taskIconColor(icon) }} className="flex shrink-0">
        <TaskIcon icon={icon} size={16} />
      </span>
      <span className={done ? "line-through opacity-60" : ""}>{label}</span>
    </span>
  );
}

const NOTICE_UNIT: Record<string, [string, string]> = {
  tage: ["Tag", "Tage"],
  wochen: ["Woche", "Wochen"],
  monate: ["Monat", "Monate"],
};

/**
 * Objekt-Akte: die Schaltzentrale des Admins je Objekt. Ein Fluss aus
 * Karten in fester Reihenfolge (Kopf, Vertrag & Kunde, Bereiche, Team &
 * Pläne, Aufgaben, Verlauf, Material & Hinweise, Zahlen). Alles steht
 * auf den echten Daten; bearbeitet wird im Drag-Sheet (Stift).
 */
/** Selbst hier anfangen: springt auf Heute und startet sofort (Stefan, 15.12.2026). */
export function StartHere({ name }: { name: string }) {
  const { t } = useT();
  const running = useRunning();
  // Läuft schon eine Schicht, führt die Taste zu ihr: eine zweite nähme der Server nicht an.
  if (running) {
    const here = (running.label || "").trim().toLowerCase() === name.trim().toLowerCase();
    return (
      <button type="button" className="obj-runs press" onClick={() => window.dispatchEvent(new CustomEvent("schifta:go", { detail: { tab: "home" } }))}>
        <span className="dc-bars" aria-hidden><i /><i /><i /><i /></span>
        {here ? t(running.status === "paused" ? "task.pauseHere" : "task.shiftHere") : `${t("day.running")}, ${running.label || t("shift.shift")}`}
      </button>
    );
  }
  return (
    <button type="button" className="obj-go press" onClick={() => window.dispatchEvent(new CustomEvent("schifta:start-at", { detail: { name, now: true } }))}>
      <svg width="19" height="19" viewBox="0 0 24 24" fill="currentColor" aria-hidden><path d="M8 4.9v14.2a1 1 0 0 0 1.53.85l11.2-7.1a1 1 0 0 0 0-1.7L9.53 4.05A1 1 0 0 0 8 4.9z" /></svg>
      {t("task.startShiftHere")}
    </button>
  );
}

export default function ObjectFileView({ id, onGone }: { id: string; onGone: () => void }) {
  const [data, setData] = useState<ObjectDetail | null>(null);
  const [error, setError] = useState("");
  const [edit, setEdit] = useState<EditPanel | null>(null);
  const [photoOpen, setPhotoOpen] = useState(false);
  const [inviteMail, setInviteMail] = useState("");
  const [inviteNote, setInviteNote] = useState("");
  const [uploading, setUploading] = useState(false);
  const fileInput = useRef<HTMLInputElement | null>(null);

  const load = useCallback(async () => {
    const res = await fetch(`/api/objects?id=${encodeURIComponent(id)}`, { cache: "no-store" }).catch(() => null);
    if (res?.status === 404) {
      onGone();
      return;
    }
    if (!res?.ok) {
      setError("Die Akte konnte nicht geladen werden.");
      return;
    }
    setError("");
    setData((await res.json()).object);
  }, [id, onGone]);

  useEffect(() => {
    void load();
    const on = () => void load();
    window.addEventListener("schifta:objects-changed", on);
    window.addEventListener(SITES_CHANGED_EVENT, on);
    window.addEventListener("schifta:live-tick", on);
    return () => {
      window.removeEventListener("schifta:objects-changed", on);
      window.removeEventListener(SITES_CHANGED_EVENT, on);
      window.removeEventListener("schifta:live-tick", on);
    };
  }, [load]);

  if (!data) {
    return error ? (
      <Calm action={<SoftButton onClick={() => void load()}>Nochmal</SoftButton>}>{error}</Calm>
    ) : (
      <WordLoader className="py-24" />
    );
  }

  const { site, file } = data;
  const c = file?.contract;
  const cu = file?.customer;
  const h = file?.hints;
  const today = new Date().toISOString().slice(0, 10);
  const openTasks = data.tasks.filter((t) => !t.progress.complete && t.date <= today);
  const doneTasks = data.tasks.filter((t) => t.progress.complete).slice(0, 5);
  const clientChecks = data.inspections.filter((i) => i.byRole === "client").length;
  const personName = (email: string) => data.people.find((p) => p.email === email)?.name || email;

  async function invite() {
    const to = inviteMail.trim().toLowerCase();
    if (!to) return;
    setInviteNote("");
    const res = await fetch("/api/company", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "invite", email: to, client: true, siteId: site.id }),
    }).catch(() => null);
    const d = res ? await res.json().catch(() => ({})) : {};
    if (res?.ok) {
      setInviteMail("");
      setInviteNote(d.mailSent ? "Einladung ist raus." : "Einladung angelegt — der Link steht in den Einladungen.");
      void load();
    } else setInviteNote(d.error || "Einladen hat nicht geklappt.");
  }

  async function upload(f: File) {
    setUploading(true);
    setError("");
    try {
      await uploadSiteFile(f, site.name, "lead");
      void load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Die Datei ließ sich nicht ablegen.");
    }
    setUploading(false);
  }

  const tags = [
    data.absences.length ? <Tag key="a" tone="warn">{data.absences.length === 1 ? "1 Ausfall" : `${data.absences.length} Ausfälle`}</Tag> : null,
    data.deadline?.remind ? <Tag key="d" tone="warn">Frist {fmtDate(data.deadline.deadline)}</Tag> : null,
    openTasks.length ? <Tag key="o" tone="info">{openTasks.length} offen</Tag> : null,
    <Tag key="b">{data.areas.length === 1 ? "1 Bereich" : `${data.areas.length} Bereiche`}</Tag>,
    <Tag key="p">{data.plans.filter((p) => p.active).length === 1 ? "1 Plan" : `${data.plans.filter((p) => p.active).length} Pläne`}</Tag>,
    file?.demo ? <Tag key="demo">Beispiel-Daten</Tag> : null,
  ].filter(Boolean);

  return (
    <div className="obj-file flex flex-col gap-5">
      {/* 1 · Kopf: großes, breites Titelbild, darunter Name und Adresse */}
      <header className="obj-head2">
        <button type="button" onClick={() => setPhotoOpen(true)} className={`obj-cover press ${data.imageUrl || placeQuery(site) ? "" : "is-empty"}`} aria-label={data.imageUrl ? "Objektbild ändern" : "Bild hinzufügen"}>
          {data.imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={data.imageUrl} alt={`Bild von ${site.name}`} />
          ) : placeQuery(site) ? (
            <PlaceCover place={site} pin={60} />
          ) : (
            <span className="obj-cover-ph">
              <ObjectIcon name={site.name} size={56} />
              <span>Bild hinzufügen</span>
            </span>
          )}
          <span className="obj-cover-edit" aria-hidden>
            <CameraGlyph />
          </span>
        </button>
        <div className="obj-titlerow">
          <div className="min-w-0 flex-1">
            <h1 className="obj-h1 break-words">{site.name}</h1>
            {(cu?.company || data.client.name) && (
              <p className="mt-1 truncate text-[15px] font-bold text-soft">{cu?.company || data.client.name}</p>
            )}
          </div>
          <EditButton size={38} onClick={() => setEdit("root")} label="Objekt bearbeiten" />
        </div>
        {data.people.filter((x) => x.assigned).length > 0 && (
          <div className="obj-crewstack" aria-label="Wer hier mitwirkt">
            {data.people.filter((x) => x.assigned).slice(0, 6).map((x) => (
              <Avatar key={x.email} name={x.name} email={x.email} avatarUrl={x.avatarUrl} size={34} noMenu />
            ))}
            {data.people.filter((x) => x.assigned).length > 6 && (
              <span className="obj-crewmore">+{data.people.filter((x) => x.assigned).length - 6}</span>
            )}
          </div>
        )}
        <StartHere name={site.name} />
        <p className="obj-summary obj-summary-lg">{data.summary.join(" ")}</p>
        <div className="obj-tags">{tags}</div>
        <a href={mapsRoute(site)} target="_blank" rel="noreferrer" className="task-card obj-card obj-addr press flex items-center gap-3 rounded-[20px] px-4 py-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icons3d/rundgang.png" alt="" aria-hidden className="h-7 w-7 shrink-0 object-contain" />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[15.5px] font-extrabold">{site.address || "Adresse ergänzen"}</span>
            <span className="block text-[14px] font-bold text-soft">Route in Google Maps</span>
          </span>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="opacity-50">
            <path d="M7 17 17 7M9 7h8v8" />
          </svg>
        </a>
        <a href={`/api/export/pdf?kind=object&name=${encodeURIComponent(site.name)}`} download className="task-card obj-card obj-addr press flex items-center gap-3 rounded-[20px] px-4 py-3">
          <span className="pdf-sheet is-mini" style={{ ["--tone" as string]: "#48463f" }} aria-hidden />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[15.5px] font-extrabold">Objekt als PDF</span>
            <span className="block text-[14px] font-bold text-soft">Kunde, Vertrag, Stunden und Aufgaben</span>
          </span>
        </a>
      </header>
      <ObjectPhotoSheet
        open={photoOpen}
        onClose={() => setPhotoOpen(false)}
        name={site.name}
        address={site.address}
        imageUrl={data.imageUrl}
        onChange={(url) => {
          setData((d) => (d ? { ...d, imageUrl: url || undefined } : d));
          window.dispatchEvent(new Event(SITES_CHANGED_EVENT));
        }}
      />

      <div className="obj-flow">
      {/* 1b · Mitwirkende: wer am Objekt mitarbeitet, plus Einladen */}
      <Section
        icon="team"
        title="Mitwirkende"
        action={
          <button type="button" className="obj-addbtn press" onClick={() => window.dispatchEvent(new Event(INVITE_EVENT))}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden><path d="M12 5v14M5 12h14" /></svg>
            Hinzufügen
          </button>
        }
      >
        {data.people.filter((x) => x.assigned).length === 0 ? (
          <Calm action={<SoftButton onClick={() => window.dispatchEvent(new Event(INVITE_EVENT))}>Person einladen</SoftButton>}>
            Noch niemand am Objekt. Lade Mitarbeiter, Admins oder Auftraggeber per E-Mail ein.
          </Calm>
        ) : (
          <ul className="obj-people">
            {data.people.filter((x) => x.assigned).map((x) => (
              <li key={x.email}>
                <Avatar name={x.name} email={x.email} avatarUrl={x.avatarUrl} size={40} />
                <span className="min-w-0 flex-1">
                  <strong>{x.name}</strong>
                  <em>{x.email}</em>
                </span>
              </li>
            ))}
          </ul>
        )}
      </Section>

      {/* 1c · Schlüssel: Anzahl und wer sie hat */}
      <Section icon="geraet" iconNode={<span className="text-primary"><KeyIcon size={24} /></span>} title="Schlüssel">
        <KeysPanel site={data.site.name} />
      </Section>

      {/* 1c · Räume A bis F und was wieder dran ist (Stefan, 15.12.2026) */}
      <Section icon="objekte" title="Räume nach Priorität">
        <RoomsPanel site={data.site.name} />
        <DueList site={data.site.name} />
      </Section>

      {/* 1d · Vor Ort: Reinigungsart, Tücher, Putzmittel, Geräte */}
      <Section icon="preise" title="Vor Ort">
        <OnSite site={data.site.name} />
      </Section>

      {/* 2 · Vertrag & Kunde */}
      <Section icon="vertrag" title="Vertrag & Kunde" action={<EditButton size={36} onClick={() => setEdit("contract")} label="Vertrag bearbeiten" />}>
        {!c && !cu ? (
          <Calm action={<SoftButton onClick={() => setEdit("contract")}>Vertrag ergänzen</SoftButton>}>Noch kein Vertrag hinterlegt.</Calm>
        ) : (
          <div className="flex flex-col gap-4">
            {cu && (
              <div className="obj-kv">
                {cu.company && <Row k="Kunde" v={cu.company} />}
                {cu.contactName && <Row k="Ansprechpartner" v={cu.contactName} />}
                {cu.phone && <Row k="Telefon" v={<a className="obj-link" href={`tel:${cu.phone.replace(/\s/g, "")}`}>{cu.phone}</a>} />}
                {cu.email && <Row k="E-Mail" v={<a className="obj-link" href={`mailto:${cu.email}`}>{cu.email}</a>} />}
                {cu.billingAddress && <Row k="Rechnung an" v={cu.billingAddress} />}
              </div>
            )}
            {c && (
              <div className="obj-kv">
                {c.startDate && <Row k="Beginn" v={fmtDate(c.startDate)} />}
                <Row
                  k="Laufzeit"
                  v={c.term === "befristet" ? `befristet bis ${fmtDate(c.endDate)}` : c.term === "unbefristet" ? "unbefristet" : "offen"}
                />
                {typeof c.noticeAmount === "number" && (
                  <Row
                    k="Kündigungsfrist"
                    v={`${c.noticeAmount} ${NOTICE_UNIT[c.noticeUnit || "monate"][c.noticeAmount === 1 ? 0 : 1]}${c.term === "befristet" ? " zum Laufzeitende" : ""}`}
                  />
                )}
                {c.term === "befristet" && (
                  <Row k="Verlängerung" v={c.renewal === "auto" ? `automatisch um ${c.renewalMonths || 12} Monate` : "keine"} />
                )}
                {c.billing && (
                  <Row k="Abrechnung" v={`${typeof c.amount === "number" ? `${euro(c.amount)} ` : ""}${data.billingLabels[c.billing]}`} />
                )}
              </div>
            )}
            {c?.scope && c.scope.length > 0 && (
              <div className="flex flex-col gap-2">
                {c.scope.map((l, i) => (
                  <div key={i} className="obj-calm flex items-center justify-between gap-3 rounded-[16px] px-4 py-3">
                    <AreaPill label={l.area} />
                    <span className="text-[15px] font-bold">{l.interval}</span>
                  </div>
                ))}
              </div>
            )}
            {c?.special && <p className="text-[15.5px] font-semibold leading-relaxed">{c.special}</p>}
            {data.deadline && (
              <div className={`flex items-center gap-3 rounded-[18px] px-4 py-3.5 ${data.deadline.remind ? "obj-warn" : "obj-calm"}`}>
                <span className={`obj-dot ${data.deadline.remind ? "is-warn" : ""}`} aria-hidden />
                <span className="text-[15.5px] font-bold">
                  {data.deadline.kind === "auto"
                    ? `Kündigen bis ${fmtDate(data.deadline.deadline)} — sonst verlängert er sich.`
                    : `Endet am ${fmtDate(data.deadline.endDate)} — bis ${fmtDate(data.deadline.deadline)} klären.`}
                </span>
              </div>
            )}
          </div>
        )}

        {/* Vertrags-Dokumente */}
        <div className="mt-5 flex flex-col gap-2">
          {data.documents.map((d) => (
            <a
              key={d.id}
              href={d.fileUrl || undefined}
              target="_blank"
              rel="noreferrer"
              className="obj-calm press flex items-center gap-3 rounded-[16px] px-4 py-3"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/icons3d/dokumente.png" alt="" aria-hidden className="h-8 w-8 shrink-0 object-contain" />
              <span className="min-w-0 flex-1 truncate text-[15.5px] font-bold">{d.title}</span>
              <span className="shrink-0 text-[14px] font-bold text-soft">{fmtDate(d.createdAt)}</span>
            </a>
          ))}
          <input
            ref={fileInput}
            type="file"
            accept=".pdf,.png,.jpg,.jpeg,.webp,.doc,.docx,.xls,.xlsx,.txt"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void upload(f);
              e.target.value = "";
            }}
          />
          <div>
            <SoftButton onClick={() => fileInput.current?.click()} disabled={uploading}>
              {uploading ? "Wird abgelegt …" : "Dokument ablegen"}
            </SoftButton>
          </div>
        </div>

        {/* Kunden-Zugang */}
        <div className="mt-5">
          {data.client.state === "none" ? (
            <div className="obj-calm flex flex-col gap-3 rounded-[18px] px-4 py-3.5">
              <span className="text-[15.5px] font-bold">Kunde sieht Kontrollen und Abnahmen selbst — einladen?</span>
              <div className="flex gap-2">
                <input
                  value={inviteMail}
                  onChange={(e) => setInviteMail(e.target.value)}
                  type="email"
                  placeholder={cu?.email || "E-Mail des Kunden"}
                  className="obj-input h-10 min-w-0 flex-1 rounded-full px-4 text-[15px] font-semibold"
                  onFocus={() => !inviteMail && cu?.email && setInviteMail(cu.email)}
                />
                <button type="button" onClick={() => void invite()} className="press h-10 shrink-0 rounded-full bg-primary px-4 text-[14.5px] font-bold">
                  Einladen
                </button>
              </div>
              {inviteNote && <span className="text-[14.5px] font-bold">{inviteNote}</span>}
            </div>
          ) : (
            <div className="obj-calm flex items-center gap-3 rounded-[18px] px-4 py-3.5">
              <span className={`obj-dot ${data.client.state === "active" ? "is-ok" : ""}`} aria-hidden />
              <span className="min-w-0 flex-1 text-[15.5px] font-bold">
                {data.client.name || data.client.email} {data.client.state === "active" ? "ist dabei" : "ist eingeladen"}
              </span>
              <span className="shrink-0 text-[15px] font-bold">
                {clientChecks === 1 ? "1 eigene Kontrolle" : `${clientChecks} eigene Kontrollen`}
              </span>
            </div>
          )}
        </div>
      </Section>

      {/* 3 · Bereiche & Checklisten */}
      <Section icon="kontrolle" title="Bereiche & Checklisten" action={<EditButton size={36} onClick={() => setEdit("areas")} label="Bereiche bearbeiten" />}>
        {data.plans.length === 0 ? (
          <Calm>Bereiche entstehen mit dem ersten Plan.</Calm>
        ) : (
          <div className="flex flex-col gap-4">
            {data.plans.map((p) => (
              <div key={p.id}>
                {data.plans.length > 1 && <p className="mb-2 text-[15.5px] font-extrabold">{p.title}</p>}
                <div className="flex flex-wrap gap-2">
                  {p.areas.map((a) => (
                    <AreaPill key={a.label} label={a.label} />
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </Section>

      {/* 4 · Team & Pläne */}
      <Section icon="kalender" title="Team & Pläne" action={<EditButton size={36} onClick={() => setEdit("team")} label="Einteilung bearbeiten" />}>
        {data.plans.length === 0 ? (
          <div className="obj-calm flex flex-col items-start gap-3 rounded-[18px] px-4 py-4">
            <span className="text-[16px] font-extrabold">Hier ist noch kein Plan festgelegt.</span>
            <span className="text-[15px] font-semibold">Lege fest, wer an welchen Tagen kommt — die Einsätze entstehen dann von selbst.</span>
            <div className="flex flex-wrap gap-2">
              <SoftButton onClick={() => setEdit("team")}>Plan anlegen</SoftButton>
              <PlanWithAi siteId={site.id} variant="button" />
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            {data.plans.map((p) => {
              const person = data.people.find((x) => x.email === p.assigneeEmail.toLowerCase());
              const absence = data.absences.find((a) => a.userEmail.toLowerCase() === p.assigneeEmail.toLowerCase());
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setEdit(absence ? "absence" : "team")}
                  className={`press flex items-center gap-3 rounded-[18px] px-3.5 py-3 text-left ${absence ? "obj-warn" : "obj-calm"} ${p.active ? "" : "opacity-60"}`}
                >
                  <Avatar name={p.assigneeName} email={p.assigneeEmail} avatarUrl={person?.avatarUrl} size={40} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[16px] font-extrabold">{p.assigneeName}</span>
                    <span className="block truncate text-[15px] font-bold text-soft">
                      {planDaysLabel(p.weekdays)}, {p.startTime}
                      {p.endTime ? `–${p.endTime}` : ""}
                    </span>
                  </span>
                  {absence ? (
                    <Tag tone="warn">{absence.kind === "krank" ? "krank" : absence.kind === "urlaub" ? "Urlaub" : "abwesend"}</Tag>
                  ) : !p.active ? (
                    <Tag>pausiert</Tag>
                  ) : null}
                </button>
              );
            })}
            {data.entries.length > 0 && (
              <div className="mt-3 flex gap-2 overflow-x-auto pb-1" data-hscroll>
                {data.entries.slice(0, 10).map((e) => (
                  <div key={e.id} className="obj-calm shrink-0 rounded-[16px] px-3.5 py-2.5">
                    <span className="block text-[14.5px] font-extrabold">{fmtDay(e.date)}</span>
                    <span className="block text-[14.5px] font-bold text-soft">
                      {e.startTime} {personName(e.userEmail).split(" ")[0]}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </Section>

      {/* 5 · Aufgaben */}
      <Section icon="aufgaben" title="Aufgaben" action={<EditButton size={36} onClick={() => setEdit("task")} label="Aufgabe anlegen" />}>
        {openTasks.length === 0 && doneTasks.length === 0 ? (
          <Calm action={<SoftButton onClick={() => setEdit("task")}>Aufgabe anlegen</SoftButton>}>Keine Aufgaben am Objekt.</Calm>
        ) : (
          <div className="flex flex-col gap-2">
            {[...openTasks, ...doneTasks].map((t) => (
              <div key={t.id} className="obj-calm flex items-center gap-3 rounded-[16px] px-4 py-3">
                <span className={`obj-ring ${t.progress.complete ? "is-done" : ""}`} aria-hidden>
                  {t.progress.complete ? "✓" : `${t.progress.done}/${t.progress.total}`}
                </span>
                <span className="min-w-0 flex-1">
                  <span className={`block truncate text-[15.5px] font-extrabold ${t.progress.complete ? "opacity-60" : ""}`}>{t.title}</span>
                  <span className="block truncate text-[14.5px] font-bold text-soft">
                    {fmtDay(t.date)}, {personName(t.forEmail).split(" ")[0]}
                  </span>
                </span>
              </div>
            ))}
          </div>
        )}
      </Section>

      {/* 6 · Verlauf & Nachweise */}
      <Section icon="freigabe" title="Verlauf & Nachweise">
        {data.inspections.length === 0 && data.reports.length === 0 ? (
          <Calm>Noch keine Kontrollen — der erste Rundgang landet hier.</Calm>
        ) : (
          <ol className="flex flex-col gap-2">
            {data.inspections.map((i) => {
              const total = i.areas.length;
              const ok = i.areas.filter((a) => a.done).length;
              return (
                <li key={i.id} className="obj-calm flex items-center gap-3 rounded-[16px] px-4 py-3">
                  <span className={`obj-dot ${ok === total ? "is-ok" : "is-warn"}`} aria-hidden />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15.5px] font-extrabold">
                      {i.byRole === "client" ? "Abnahme Kunde" : "Kontrolle"}, {i.byName}
                    </span>
                    <span className="block truncate text-[14.5px] font-bold text-soft">
                      {fmtDate(i.at)}, {ok} von {total} in Ordnung{i.photo ? ", mit Foto" : ""}
                    </span>
                  </span>
                </li>
              );
            })}
            {data.reports.map((r) => (
              <li key={r.id} className="obj-calm flex items-center gap-3 rounded-[16px] px-4 py-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/icons3d/dokumente.png" alt="" aria-hidden className="h-7 w-7 shrink-0 object-contain" />
                <span className="min-w-0 flex-1 truncate text-[15.5px] font-extrabold">
                  Bericht {fmtDate(r.from)} – {fmtDate(r.to)}
                </span>
                <span className="shrink-0 text-[14.5px] font-bold">{r.shiftCount} Einsätze</span>
              </li>
            ))}
          </ol>
        )}
      </Section>

      {/* 7 · Material & Hinweise */}
      <Section icon="geraet" title="Material & Hinweise" action={<EditButton size={36} onClick={() => setEdit("hints")} label="Hinweise bearbeiten" />}>
        {!h ? (
          <Calm action={<SoftButton onClick={() => setEdit("hints")}>Hinweise ergänzen</SoftButton>}>Zugang, Alarm, Material vor Ort.</Calm>
        ) : (
          <div className="obj-kv">
            {h.todo && <Row k="Zu tun" v={h.todo} />}
            {h.wifiName && <Row k="WLAN" v={h.wifiPassword ? `${h.wifiName}, Passwort ${h.wifiPassword}` : h.wifiName} />}
            {h.access && <Row k="Zugang" v={h.access} />}
            {h.parking && <Row k="Parken" v={h.parking} />}
            {h.onSite && <Row k="Vor Ort" v={h.onSite} />}
            {h.alarmHint && <Row k="Alarm" v={h.alarmHint} />}
            {h.materials && <Row k="Material" v={h.materials} />}
          </div>
        )}
      </Section>

      {/* 8 · Zahlen am Objekt (nur echte Daten) */}
      <Section icon="pokal" title="Zahlen der letzten 30 Tage">
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
          <Figure n={String(data.numbers.shifts)} label={data.numbers.shifts === 1 ? "Einsatz" : "Einsätze"} />
          <Figure n={data.numbers.hours.toLocaleString("de-DE")} label="Stunden" />
          {c?.billing && typeof c.amount === "number" && (
            <Figure
              n={euro(
                c.billing === "pauschale"
                  ? c.amount
                  : c.billing === "einsatz"
                    ? c.amount * data.numbers.shifts
                    : Math.round(c.amount * data.numbers.hours * 100) / 100,
              )}
              label={c.billing === "pauschale" ? "Pauschale" : "nach Vertrag"}
            />
          )}
        </div>
      </Section>

      </div>

      <ObjectEditSheet panel={edit} onPanel={setEdit} data={data} onSaved={() => void load()} />
    </div>
  );
}

function Row({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div className="obj-kv-row">
      <span className="obj-kv-k">{k}</span>
      <span className="obj-kv-v">{v}</span>
    </div>
  );
}

function Figure({ n, label }: { n: string; label: string }) {
  return (
    <div className="obj-calm rounded-[18px] px-4 py-3.5">
      <span className="block text-[26px] font-extrabold leading-none tracking-tight tabular-nums">{n}</span>
      <span className="mt-1.5 block text-[15px] font-bold">{label}</span>
    </div>
  );
}

function CameraGlyph() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 8.5A2.5 2.5 0 0 1 6.5 6h1.2l1.3-2h6l1.3 2h1.2A2.5 2.5 0 0 1 20 8.5v8A2.5 2.5 0 0 1 17.5 19h-11A2.5 2.5 0 0 1 4 16.5z" />
      <circle cx="12" cy="12.5" r="3.4" />
    </svg>
  );
}
