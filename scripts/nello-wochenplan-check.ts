/**
 * Nello plant die Woche (Stefan, 02.01.2027: „Plane diese Woche die Schichten für mein Objekt Injoy"), die Leitung gibt frei oder ändert,
 * und sagt Einsätze mit Grund ab. Alles mit festen Regeln, ohne Sprachmodell, ohne Netz, im Arbeitsspeicher:
 *   NODE_OPTIONS='--require /tmp/reactglobal.cjs' npx tsx scripts/nello-wochenplan-check.ts
 * Geprüft wird die echte Logik (lib/ai/week-plan, lib/ai/week-answer, lib/plan-cancel) und die echten Wege (api/ai/plan, api/schedule/cancel,
 * Werkzeuge über runTool). Das Wetter ist eine Attrappe mit Beispielwerten.
 */
process.env.SCHIFTA_DATA_BACKEND = "memory";
process.env.WETTER_BASE = "http://127.0.0.1:9"; // kein Dienst: das Wetter darf nie die Planung aufhalten
// Der Weg `api/ai/ask` liest die Sprache aus dem Cookie der Anfrage. Hier gibt es keine Anfrage: leeres Cookie, also Deutsch.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const headersPath = require.resolve("next/headers");
require.cache[headersPath] = { id: headersPath, filename: headersPath, loaded: true, exports: { cookies: async () => ({ get: () => undefined }), headers: async () => new Headers() } } as unknown as NodeJS.Module;

let bad = 0, good = 0;
const ok = (name: string, pass: boolean, got?: unknown) => { if (pass) { good++; console.log("PASS ", name); } else { bad++; console.log("FAIL ", name, got === undefined ? "" : JSON.stringify(got).slice(0, 900)); } };

async function main() {
  const { putJson, listJson, getJson } = await import("../src/lib/store");
  const { saveUser, findUser } = await import("../src/lib/auth");
  const { createCompany, joinCompany, companyById } = await import("../src/lib/company");
  const { actAs } = await import("../src/lib/acting");
  const { listNotifications } = await import("../src/lib/notify");
  const { entriesAt } = await import("../src/lib/workdata");
  const { absencePath } = await import("../src/lib/planning");
  const wp = await import("../src/lib/ai/week-plan");
  const { planAnswer } = await import("../src/lib/ai/week-answer");
  const { getDraft } = await import("../src/lib/ai/plan-draft");
  const { readCancelOrder } = await import("../src/lib/plan-cancel");
  const { warnung } = await import("../src/lib/wetter");
  const { contextFromUser, runTool } = await import("../src/lib/mcp/tools");
  const planRoute = await import("../src/app/api/ai/plan/route");
  const cancelRoute = await import("../src/app/api/schedule/cancel/route");
  type Company = import("../src/lib/types").Company;
  type StoredUser = import("../src/lib/types").StoredUser;
  type WeekShow = import("../src/lib/ai/week-plan").WeekShow;

  const TODAY = "2038-01-04", NOW = "05:00"; // ein Montag früh weit voraus (die Freigabe trägt nie Vergangenes ein); Mittwoch, 6.1., ist in Bayern Feiertag
  const plus = (d: string, n: number) => { const x = new Date(`${d}T12:00:00Z`); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
  const user = async (name: string, mail: string): Promise<StoredUser> => { const u = { id: `u-${mail}`, name, email: `${mail}@test.local`, role: "lead" } as StoredUser; await saveUser(u); return u; };
  const chef = await user("Karin Chefin", "karin"), volker = await user("Volker Putz", "volker"), lena = await user("Lena Kraft", "lena"), anna = await user("Anna Berger", "anna");
  let firma = await createCompany(chef, "Glanz GmbH");
  for (const p of [volker, lena, anna]) await joinCompany(p, firma.inviteCode);
  const sites = [
    { id: "s-injoy", name: "Injoy", lat: 48.5369, lng: 12.1522, radiusM: 150, city: "Landshut" },
    { id: "s-praxis", name: "Praxis Dr. Sommer", lat: 48.5436, lng: 12.1389, radiusM: 150, city: "Landshut" },
    { id: "s-buero", name: "Büro Nord", lat: 48.14, lng: 11.58, radiusM: 150, city: "München" },
  ];
  const save = async (extra: Partial<Company>) => { firma = { ...(await companyById(firma.id))!, ...extra } as Company; await putJson(`tmax/companies/${firma.id}.json`, firma); };
  await save({ sites, tarif: "team" } as Partial<Company>);
  let n = 0;
  const entry = async (who: StoredUser, date: string, startTime: string, endTime: string, site: string) => {
    const id = `e${++n}`;
    await putJson(`tmax/schedule/${encodeURIComponent(who.email)}/${id}.json`, { id, userEmail: who.email, companyId: firma.id, date, startTime, endTime, title: site, label: site, createdAt: "2026-11-01T08:00:00.000Z" });
    return id;
  };
  // Verlauf Injoy, acht Wochen: Mo, Mi, Fr Volker; Di, Do Lena; jeden zweiten Samstag Anna (zuletzt vor zwei Wochen).
  for (let k = 1; k <= 8; k++) {
    const mon = plus(TODAY, -7 * k);
    for (const d of [0, 2, 4]) await entry(volker, plus(mon, d), "08:00", "12:00", "Injoy");
    for (const d of [1, 3]) await entry(lena, plus(mon, d), "08:00", "12:00", "Injoy");
    if (k % 2 === 0) await entry(anna, plus(mon, 5), "09:00", "12:00", "Injoy");
  }
  const me = { user: chef, company: firma, isAdmin: true };
  const who = () => ({ ...me, company: firma });
  const ask = (text: string, more: Partial<Parameters<typeof planAnswer>[2]> = {}) => planAnswer(who(), text, { cards: true, free: false, today: TODAY, now: NOW, weather: null, ...more });
  const plan = (r: Awaited<ReturnType<typeof ask>>) => (r && r.kind === "card" && r.show.kind === "weekplan" ? (r.show as WeekShow).plan : null);
  const rows = (p: NonNullable<ReturnType<typeof plan>>) => p.days.flatMap((d) => d.rows.map((r) => ({ ...r, date: d.date })));
  const on = (p: NonNullable<ReturnType<typeof plan>>, date: string) => rows(p).filter((r) => r.date === date);
  const first = (s?: string) => (s || "").split(" ")[0];
  const countAll = async () => (await Promise.all([chef, volker, lena, anna].map((p) => entriesAt(firma.id, p.email)))).flat().length;
  const before = await countAll();

  /* 1. Sätze erkennen */
  ok("Satz: Wochenauftrag erkannt", wp.isWeekOrder("Plane diese Woche die Schichten für mein Objekt Injoy") && wp.isWeekOrder("Teil bitte nächste Woche alle ein") && wp.isWeekOrder("Mach den Wochenplan für Injoy"));
  ok("Satz: einzelner Einsatz und Frage sind kein Wochenauftrag", !wp.isWeekOrder("Plane Volker morgen 8-12 Uhr Injoy") && !wp.isWeekOrder("Wer arbeitet diese Woche?") && !wp.isWeekOrder("Wie sieht der Plan diese Woche aus"));
  ok("Satz: die Vorschläge zum Antippen kommen in allen Sprachen der App an", ["Plan next week’s shifts for Injoy", "Zaplanuj zmiany na przyszły tydzień dla Injoy", "Спланируй смены на следующую неделю для Injoy", "خطّط ورديات الأسبوع القادم لـ Injoy", "Planifiko turnet e javës tjetër për Injoy"].every((x) => wp.isWeekOrder(x) && wp.readWeekOrder(x, { today: TODAY, people: [], sites: [{ id: "s-injoy", name: "Injoy" }] }).order.monday === "2038-01-11" && wp.readWeekOrder(x, { today: TODAY, people: [], sites: [{ id: "s-injoy", name: "Injoy" }] }).order.siteIds[0] === "s-injoy"));
  ok("Absage-Satz in allen Sprachen der App", ["Cancel tomorrow’s shift at Injoy", "Odwołaj jutrzejszą zmianę w Injoy", "Отмени завтрашнюю смену в Injoy", "ألغِ وردية الغد في Injoy", "Anulo turnin e nesërm te Injoy"].every((x) => { const o = readCancelOrder(x, { today: TODAY, people: [], sites: [{ id: "s-injoy", name: "Injoy" }] }); return o?.date === "2038-01-05" && o.siteId === "s-injoy"; }));
  const team = [chef, volker, lena, anna].map((p) => ({ name: p.name, email: p.email })), ctx = { today: TODAY, people: team, sites: sites.map((s) => ({ id: s.id, name: s.name })) };
  const o1 = wp.readWeekOrder("Plane nächste Woche Injoy und Büro Nord ohne Volker und Anna, Lena nur vormittags", ctx).order;
  ok("Satz: nächste Woche, zwei Objekte, ohne zwei, Grenze für eine", o1.monday === "2038-01-11" && o1.siteIds.length === 2 && o1.without.length === 2 && o1.limits[0]?.email === lena.email && o1.limits[0]?.to === "13:00", o1);
  const o2 = wp.readWeekOrder("Plane diese Woche Injoy wie letzte Woche, Dienstag lieber Anna, Volker nur montags", ctx).order;
  ok("Satz: wie letzte Woche, Wunsch am Dienstag, nur montags", o2.likeLastWeek && o2.wishes[0]?.email === anna.email && o2.wishes[0]?.weekday === 1 && JSON.stringify(o2.limits[0]?.days) === "[0]", o2);
  const o3 = wp.readWeekOrder("Plane diese Woche Injoy von 14 bis 18 Uhr, nur Montag bis Mittwoch", ctx).order;
  ok("Satz: feste Uhrzeit und Tage", o3.times?.[0]?.startTime === "14:00" && o3.times?.[0]?.endTime === "18:00" && JSON.stringify(o3.days) === "[0,1,2]", o3);

  const o4 = wp.readWeekOrder("Plane diese Woche Injoy nur mit Anna und Lena", ctx).order, o5 = wp.readWeekOrder("Plane diese Woche Injoy für Anna", ctx).order;
  ok("Satz: „nur mit Anna und Lena“ nimmt alle anderen aus, „für Anna“ ist ein Wunsch", o4.without.length === 2 && !o4.without.includes(anna.email) && !o4.without.includes(lena.email) && o4.limits.length === 0 && o5.wishes[0]?.email === anna.email && o5.without.length === 0, [o4, o5]);

  /* 2. Woche für ein Objekt aus dem Verlauf */
  const a = plan(await ask("Plane diese Woche die Schichten für mein Objekt Injoy"));
  ok("Verlauf: Mo, Di, Do, Fr und der Samstag alle zwei Wochen", Boolean(a) && JSON.stringify(a!.days.map((d) => d.date)) === JSON.stringify(["2038-01-04", "2038-01-05", "2038-01-07", "2038-01-08", "2038-01-09"]), a?.days.map((d) => d.date));
  ok("Verlauf: wer dort meist arbeitet, bekommt den Tag", Boolean(a) && first(on(a!, "2038-01-04")[0]?.name) === "Volker" && first(on(a!, "2038-01-05")[0]?.name) === "Lena" && first(on(a!, "2038-01-08")[0]?.name) === "Volker" && first(on(a!, "2038-01-09")[0]?.name) === "Anna", a && rows(a).map((r) => [r.date, r.name]));
  ok("Verlauf: kurze Begründung je Zeile", Boolean(a) && /meist montags|wie letzte Woche/.test(on(a!, "2038-01-04")[0]?.why || "") && /alle zwei Wochen/.test(on(a!, "2038-01-09")[0]?.why || ""), a && rows(a).map((r) => r.why));
  ok("Verlauf: Uhrzeiten aus dem Verlauf", Boolean(a) && on(a!, "2038-01-04")[0]?.startTime === "08:00" && on(a!, "2038-01-09")[0]?.startTime === "09:00");
  ok("Feiertag (6.1.) wird ausgelassen und genannt", Boolean(a) && !on(a!, "2038-01-06").length && a!.notes.some((x) => /Mi 6\.1\. ist .*nichts geplant/.test(x)), a?.notes);
  ok("Noch nichts eingetragen", (await countAll()) === before);
  const text = await ask("Plane diese Woche Injoy", { cards: false });
  ok("Ohne Karte: Text mit Rückfrage und dem Werkzeug zum Eintragen", text?.kind === "pending" && text.actions[0]?.tool === "schifta_week_plan_confirm" && /Mo 4\.1\. 08:00–12:00: Volker/.test(text.reply), text);

  /* 3. Abwesenheit: die Person wird ausgelassen, der Grund steht nirgends */
  await putJson(absencePath(firma.id, "ab1"), { id: "ab1", companyId: firma.id, userEmail: volker.email, userName: volker.name, kind: "urlaub", from: "2038-01-08", to: "2038-01-08", status: "genehmigt", createdAt: "2026-12-01T08:00:00.000Z" });
  const b = await ask("Plane diese Woche Injoy");
  const bp = plan(b);
  ok("Abwesend: Volker steht am Freitag nicht im Plan, der Tag ist trotzdem besetzt", Boolean(bp) && Boolean(on(bp!, "2038-01-08")[0]?.name) && first(on(bp!, "2038-01-08")[0]?.name) !== "Volker", bp && on(bp, "2038-01-08"));
  ok("Abwesend: kein Grund (Urlaub, krank) in der Antwort", !/urlaub|krank/i.test(JSON.stringify(b)));

  /* 4. Doppelbelegung und Ruhezeit */
  await entry(lena, "2038-01-07", "08:00", "12:00", "Praxis Dr. Sommer"); // Lena ist Donnerstag früh schon woanders
  await entry(anna, "2038-01-07", "20:00", "23:30", "Praxis Dr. Sommer"); // Anna arbeitet Donnerstag spät: Freitag 8 Uhr wären 8,5 Std. Ruhe
  const c = plan(await ask("Plane diese Woche Injoy"));
  ok("Doppelbelegung verhindert: Donnerstag nicht Lena", Boolean(c) && Boolean(on(c!, "2038-01-07")[0]?.name) && first(on(c!, "2038-01-07")[0]?.name) !== "Lena", c && on(c, "2038-01-07"));
  ok("Ruhezeit verhindert: Freitag nicht Anna (und nicht der abwesende Volker), sondern Lena", Boolean(c) && first(on(c!, "2038-01-08")[0]?.name) === "Lena", c && on(c, "2038-01-08"));
  const fri = c && on(c, "2038-01-08")[0];
  ok("Zum Tauschen stehen nur Leute, die wirklich können", Boolean(fri) && !fri!.options.some((x) => /Anna|Volker/.test(x.name)), fri?.options);

  /* 5. „ohne X" und „nur vormittags" */
  const d = plan(await ask("Plane diese Woche Injoy ohne Lena"));
  ok("Ohne Lena: sie steht in keiner Zeile", Boolean(d) && rows(d!).length >= 4 && !rows(d!).some((r) => first(r.name) === "Lena"), d && rows(d).map((r) => r.name));
  const e = plan(await ask("Plane diese Woche Injoy von 14 bis 18 Uhr, Lena nur vormittags"));
  ok("Lena nur vormittags: nachmittags nie Lena", Boolean(e) && rows(e!).every((r) => r.startTime === "14:00" && first(r.name) !== "Lena"), e && rows(e).map((r) => [r.startTime, r.name]));

  /* 6. Lücke wird ehrlich gemeldet */
  const f = await ask("Plane diese Woche Injoy ohne Lena, Anna und Karin");
  const fp = plan(f), hole = fp && on(fp, "2038-01-08")[0];
  ok("Lücke: Freitag bleibt offen, mit Grund", Boolean(hole) && !hole!.email && /Niemand frei: .*Volker abwesend/.test(hole!.gap || "") && fp!.open >= 1, hole);
  ok("Lücke: steht im Text und ohne Grund der Abwesenheit", f?.kind === "card" && /offen\./.test(f.reply) && /Lücke/.test(f.intro) && !/urlaub|krank/i.test(JSON.stringify(f)), f && f.kind === "card" ? f.intro : f);

  /* 7. Weg zwischen zwei Objekten */
  ok("Weg: München bis Landshut braucht lange, Nachbarobjekte kaum", (wp.travelMinutes(sites[2], sites[0]) || 0) > 90 && (wp.travelMinutes(sites[1], sites[0]) || 99) <= 15 && wp.travelMinutes({ lat: 0, lng: 0 }, sites[0]) === null, [wp.travelMinutes(sites[2], sites[0]), wp.travelMinutes(sites[1], sites[0])]);
  await entry(volker, "2038-01-05", "08:00", "12:30", "Büro Nord");
  const g = plan(await ask("Plane diese Woche Injoy von 13 bis 16 Uhr ohne Lena, Anna und Karin"));
  const tue = g && on(g, "2038-01-05")[0];
  ok("Weg: nach München um 12:30 Uhr nicht um 13 Uhr in Landshut", Boolean(tue) && !tue!.email && /Weg von Büro Nord/.test(tue!.gap || ""), tue);

  /* 8. Ändern: per Satz und von Hand */
  const base = plan(await ask("Plane diese Woche Injoy"))!;
  const h1 = plan(await ask("Dienstag lieber Anna", { planId: base.id }));
  ok("Ändern per Satz: Dienstag lieber Anna", Boolean(h1) && h1!.id === base.id && first(on(h1!, "2038-01-05")[0]?.name) === "Anna" && /gewünscht/.test(on(h1!, "2038-01-05")[0]?.why || ""), h1 && on(h1, "2038-01-05"));
  const h2 = plan(await ask("Samstag raus", { planId: base.id }));
  ok("Ändern per Satz: Samstag raus, der Rest bleibt", Boolean(h2) && !on(h2!, "2038-01-09").length && first(on(h2!, "2038-01-05")[0]?.name) === "Anna", h2?.days.map((x) => x.date));
  const h3 = await ask("Freitag lieber Volker", { planId: base.id });
  ok("Ändern per Satz: ein Wunsch, der nicht geht, wird gesagt", Boolean(plan(h3)) && plan(h3)!.notes.some((x) => /Volker kann am Fr 8\.1\. nicht: abwesend/.test(x)), plan(h3)?.notes);
  ok("Eine Frage ändert den offenen Vorschlag nicht", (await ask("Wer arbeitet heute?", { planId: base.id })) === null);
  const monKey = on(plan(h3)!, "2038-01-04")[0].key;
  const post = (body: Record<string, unknown>) => actAs({ id: chef.id, email: chef.email, name: chef.name, role: "lead" }, async () => { const r = (await planRoute.POST(new Request("http://stundello.local/", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })))!; return { s: r.status, d: (await r.json()) as Record<string, unknown> }; });
  const e1 = await post({ action: "edit", id: base.id, key: monKey, email: anna.email });
  const e1p = (e1.d.show as WeekShow | undefined)?.plan;
  ok("Ändern von Hand: Montag auf Anna (echter Weg api/ai/plan)", e1.s === 200 && Boolean(e1p) && first(on(e1p!, "2038-01-04")[0]?.name) === "Anna", e1.d);
  const e2 = await post({ action: "edit", id: base.id, key: monKey, startTime: "09:00", endTime: "13:00" });
  const e2p = (e2.d.show as WeekShow | undefined)?.plan;
  ok("Ändern von Hand: andere Uhrzeit, Person bleibt", Boolean(e2p) && on(e2p!, "2038-01-04")[0]?.startTime === "09:00" && first(on(e2p!, "2038-01-04")[0]?.name) === "Anna", e2p && on(e2p, "2038-01-04"));
  const thuKey = on(e2p!, "2038-01-07")[0].key;
  const e3 = await post({ action: "edit", id: base.id, key: thuKey, remove: true });
  ok("Ändern von Hand: Zeile entfernen", !on((e3.d.show as WeekShow).plan, "2038-01-07").length, (e3.d.show as WeekShow).plan.days.map((x) => x.date));
  const am = await post({ action: "amend", id: base.id, text: "Blabla xyz" });
  ok("Unverständliche Änderung wird abgelehnt, nichts geht kaputt", am.s === 400 && Boolean((await getDraft(firma.id, base.id))?.slots.length), am.d);
  ok("Bis hierher ist nichts eingetragen", (await countAll()) === before + 3);

  /* 9. Rechte und Tarif */
  const worker = await planAnswer({ user: volker, company: firma, isAdmin: false }, "Plane diese Woche Injoy", { cards: true, free: false, today: TODAY, now: NOW, weather: null });
  ok("Mitarbeit plant nicht für andere", worker === null);
  ok("Kostenloser Tarif: Hinweis auf Plus statt Plan", (await ask("Plane diese Woche Injoy", { free: true }))?.kind === "wall");
  const fremd = await actAs({ id: volker.id, email: volker.email, name: volker.name, role: "solo" }, async () => (await planRoute.POST(new Request("http://stundello.local/", { method: "POST", body: JSON.stringify({ action: "confirm", id: base.id }) })))!.status);
  ok("Freigeben darf nur die Leitung", fremd === 403, fremd);
  const nix = await ask("Plane diese Woche das Objekt Sonnenhof");
  ok("Unbekanntes Objekt: Nachfrage statt alles zu planen", nix?.kind === "text" && /Sonnenhof/.test(nix.reply) && /Injoy/.test(nix.reply), nix);

  /* 10. Freigabe legt an und gibt Bescheid */
  const final = (await getDraft(firma.id, base.id))!;
  const wanted = final.slots.filter((s) => s.email).length;
  const done = await post({ action: "confirm", id: base.id });
  ok("Freigabe: alle besetzten Zeilen sind echte Einsätze", done.s === 200 && done.d.created === wanted && (await countAll()) === before + 3 + wanted && (done.d.show as WeekShow).plan.status === "uebernommen", { created: done.d.created, wanted, skipped: done.d.skipped });
  const annaPlan = await entriesAt(firma.id, anna.email);
  ok("Freigabe: Anna hat Montag 09:00 und Dienstag 08:00 bei Injoy", annaPlan.some((x) => x.date === "2038-01-04" && x.startTime === "09:00" && x.label === "Injoy" && x.assignedBy === chef.email) && annaPlan.some((x) => x.date === "2038-01-05" && x.startTime === "08:00"), annaPlan.filter((x) => x.date >= TODAY));
  const annaNews = (await listNotifications(anna.email)).filter((x) => x.kind === "assignment" && /neue Einsätze|Neuer Einsatz/.test(x.title));
  ok("Freigabe: die Eingeplanten bekommen eine Nachricht mit dem ersten Einsatz", annaNews.length === 1 && annaNews[0].plan?.change === "neu" && annaNews[0].plan?.date === "2038-01-04" && annaNews[0].ref?.type === "shift", annaNews);
  ok("Freigabe: zweimal geht nicht", (await post({ action: "confirm", id: base.id })).s === 400);
  const again = plan(await ask("Plane diese Woche Injoy"));
  ok("Danach: was schon im Plan steht, wird nicht noch einmal vorgeschlagen", !again || !on(again, "2038-01-04").length, again?.days.map((x) => x.date));

  const alt = await wp.buildWeekPlan({ company: firma, order: { monday: "2026-12-07", siteIds: ["s-buero"], without: [], limits: [], wishes: [], likeLastWeek: false }, createdBy: chef.email, today: "2026-12-07", now: "05:00" });
  const altDone = await post({ action: "confirm", id: alt.id });
  ok("Freigabe einer alten Karte: vergangene Tage werden nie eingetragen", alt.slots.filter((x) => x.email).length === 5 && altDone.s === 200 && altDone.d.created === 0, [alt.slots.length, altDone.d]);

  /* 11. Wie letzte Woche */
  const l = plan(await ask("Plane übernächste Woche Büro Nord wie letzte Woche"));
  ok("Wie letzte Woche ohne Vorwoche: ehrlicher Hinweis, dann das Übliche (dienstags)", Boolean(l) && l!.notes.some((x) => /Letzte Woche stand bei Büro Nord nichts/.test(x)) && JSON.stringify(l!.days.map((x) => x.date)) === JSON.stringify(["2038-01-19"]), l && [l.notes, l.days.map((x) => x.date)]);
  await save({ sites: [...sites, { id: "s-neu", name: "Kita Sonnenhof", lat: 0, lng: 0, radiusM: 150 }] } as Partial<Company>);
  const neu = plan(await ask("Plane nächste Woche Kita Sonnenhof"));
  ok("Neues Objekt ohne Verlauf: Arbeitstage als Vorschlag, ehrlich gesagt", Boolean(neu) && neu!.days.length === 5 && neu!.notes.some((x) => /noch keinen Verlauf/.test(x)), neu && [neu.notes, neu.days.map((x) => x.date)]);
  const w = plan(await ask("Plane nächste Woche Injoy wie letzte Woche", { today: "2038-01-08" }));
  ok("Wie letzte Woche: dieselben Leute an denselben Tagen", Boolean(w) && first(on(w!, "2038-01-11")[0]?.name) === "Anna" && on(w!, "2038-01-11")[0]?.startTime === "09:00" && first(on(w!, "2038-01-12")[0]?.name) === "Anna" && /wie letzte Woche/.test(on(w!, "2038-01-12")[0]?.why || ""), w && rows(w).map((r) => [r.date, r.startTime, r.name, r.why]));

  /* 12. Werkzeuge für Nello und die verbundene KI */
  const kctx = await contextFromUser((await findUser(chef.email))!, firma);
  const t1 = await runTool(kctx, "schifta_week_plan", { satz: "Plane die Woche für Injoy", woche: "2038-02-03", ohne: ["Volker"] });
  const t1d = t1.data as { draftId?: string; zeilen?: { person: string | null; tag: string }[]; stand?: string };
  ok("Werkzeug week_plan: Vorschlag mit Kennung, nichts eingetragen", t1.ok && Boolean(t1d.draftId) && (t1d.zeilen || []).length >= 4 && !(t1d.zeilen || []).some((z) => /Volker/.test(z.person || "")) && /noch nichts/.test(t1d.stand || ""), t1);
  const cnt = await countAll();
  const t2 = await runTool(kctx, "schifta_week_plan_confirm", { draftId: t1d.draftId });
  ok("Werkzeug week_plan_confirm: trägt über den echten Weg ein", t2.ok && (await countAll()) > cnt && /eingetragen/.test(t2.summary), t2);
  ok("Werkzeug week_plan: vier Wochen voraus bleibt der Rhythmus (Mo bis Fr, Samstag alle zwei Wochen)", (t1d.zeilen || []).filter((z) => z.tag >= "2038-02-01" && z.tag <= "2038-02-05").length === 5 && (t1d.zeilen || []).some((z) => z.tag === "2038-02-06" && /Anna/.test(z.person || "")), t1d.zeilen);
  const t3 = await runTool(await contextFromUser((await findUser(volker.email))!, firma), "schifta_week_plan", { satz: "Plane nächste Woche Injoy" });
  ok("Werkzeug: nur für die Leitung", !t3.ok && /Leitung/.test(t3.summary), t3);

  /* 13. Absagen mit Grund */
  ok("Absage-Satz: Tag, Objekt und Grund gelesen", (() => { const o = readCancelOrder("Sag den Einsatz morgen bei Injoy ab wegen Schnee", ctx); return o?.date === "2038-01-05" && o.siteId === "s-injoy" && o.reason === "unwetter"; })());
  ok("Absage-Satz: „der nächste Termin“ bleibt beim alten Weg", readCancelOrder("Sag den nächsten Termin ab", ctx) === null && readCancelOrder("Wer arbeitet morgen bei Injoy?", ctx) === null);
  const snow = async (_ort: unknown, days: string[]) => days.map((tag) => ({ tag, art: "schnee" as const, text: "starker Schnee gemeldet" }));
  const ca = await ask("Sag den Einsatz morgen bei Injoy ab", { weather: snow });
  const card = ca && ca.kind === "card" && ca.show.kind === "cancel" ? ca.show.cancel : null;
  ok("Absage: Karte mit genau dem Einsatz (Anna, Injoy, Dienstag)", Boolean(card) && card!.items.length === 1 && /Anna/.test(card!.items[0].name) && card!.items[0].site === "Injoy" && card!.items[0].date === "2038-01-05", card);
  ok("Absage: Gründe zur Wahl, Unwetter vorgewählt wegen der Warnlage", Boolean(card) && card!.reasons.some((r) => r.id === "unwetter" && /Schnee/.test(r.label)) && card!.pick === "unwetter" && /starker Schnee/.test(card!.weather || ""), card);
  const stillThere = (await entriesAt(firma.id, anna.email)).some((x) => x.date === "2038-01-05" && x.label === "Injoy");
  ok("Absage: vor der Freigabe ist nichts gestrichen", stillThere);
  const sagAb = (as: StoredUser, role: "lead" | "solo", body: Record<string, unknown>) => actAs({ id: as.id, email: as.email, name: as.name, role }, async () => { const r = (await cancelRoute.POST(new Request("http://stundello.local/", { method: "POST", body: JSON.stringify(body) })))!; return { s: r.status, d: (await r.json()) as Record<string, unknown> }; });
  const no = await sagAb(volker, "solo", { items: card!.items, reason: "unwetter" });
  ok("Absage: Mitarbeit darf nicht für andere absagen", no.s === 403, no);
  const yes = await sagAb(chef, "lead", { items: card!.items.map((i) => ({ entryId: i.entryId, email: i.email })), reason: "unwetter", note: "Bitte bleibt zu Hause" });
  ok("Absage: Freigabe streicht den Einsatz", yes.s === 200 && yes.d.cancelled === 1 && yes.d.told === 1 && !(await entriesAt(firma.id, anna.email)).some((x) => x.date === "2038-01-05" && x.label === "Injoy"), yes);
  const gone = (await listNotifications(anna.email)).find((x) => x.title === "Einsatz abgesagt");
  ok("Absage: Nachricht an die Betroffene mit Grund", Boolean(gone) && /Injoy am .*05\.01\..*fällt aus/.test(gone!.body) && /Unwetter oder Schnee/.test(gone!.body) && /Bitte bleibt zu Hause/.test(gone!.body) && gone!.plan?.change === "gestrichen", gone);
  ok("Absage: zweimal derselbe Einsatz wird ehrlich gemeldet", (await sagAb(chef, "lead", { items: card!.items, reason: "unwetter" })).s === 404);
  const sick = await sagAb(chef, "lead", { items: (await entriesAt(firma.id, anna.email)).filter((x) => x.date === "2038-01-04" && x.label === "Injoy").map((x) => ({ entryId: x.id, email: anna.email })), note: "Anna ist krank" });
  const sickNote = (await listNotifications(anna.email)).filter((x) => x.title === "Einsatz abgesagt").find((x) => /04\.01\./.test(x.body));
  ok("Absage: Krankheit steht nie in der Nachricht", sick.s === 200 && Boolean(sickNote) && !/krank/i.test(sickNote!.body), sickNote);
  const leer = await ask("Sag alle Einsätze am Sonntag bei Injoy ab");
  ok("Absage: nichts geplant wird gesagt", leer?.kind === "text" && /nichts geplant/.test(leer.reply), leer);
  const viele = await ask("Sag diese Woche alles bei Injoy ab", { cards: false });
  ok("Absage ohne Karte: Rückfrage mit dem Werkzeug für mehrere", viele?.kind === "pending" && viele.actions[0]?.tool === "schifta_schedule_cancel_many" && (viele.actions[0].input.entries as unknown[]).length >= 1 && /Lena, Injoy, Fr/.test(viele.reply), viele);
  const t4 = await runTool(kctx, "schifta_schedule_cancel_many", { date: "2038-01-08", siteName: "Injoy", reason: "kunde" });
  const lenaNews = (await listNotifications(lena.email)).find((x) => x.title === "Einsatz abgesagt");
  ok("Werkzeug schedule_cancel_many: sagt den Freitag ab, Lena weiß Bescheid", t4.ok && /1 Einsatz abgesagt/.test(t4.summary) && !(await entriesAt(firma.id, lena.email)).some((x) => x.date === "2038-01-08" && x.label === "Injoy") && /Der Kunde hat abgesagt/.test(lenaNews?.body || ""), [t4, lenaNews]);

  /* 14. Wetter: feste Schwellen mit Beispielwerten */
  ok("Wetter: Sturm ab 50 km/h", warnung({ tag: "2038-01-05", windKmh: 62 })?.art === "sturm" && warnung({ tag: "2038-01-05", windKmh: 35 }) === null);
  ok("Wetter: starker Schnee ab 5 mm", warnung({ tag: "2038-01-05", von: -3, schneeMm: 8, regenMm: 8 })?.art === "schnee" && warnung({ tag: "2038-01-05", von: -1, schneeMm: 1.5, regenMm: 1.5 }) === null);
  ok("Wetter: Regen bei Frost ist Glätte, Regen bei 8 Grad nichts", warnung({ tag: "2038-01-05", von: -1, regenMm: 3, schneeMm: 0 })?.art === "glaette" && warnung({ tag: "2038-01-05", von: 8, regenMm: 12, schneeMm: 0 }) === null);
  const storm = async (_ort: unknown, days: string[]) => days.filter((x) => x === "2038-01-14" || x === "2038-01-12").map((tag) => ({ tag, art: "sturm" as const, text: "Sturm gemeldet" }));
  const wx = plan(await ask("Plane nächste Woche Praxis Dr. Sommer", { weather: storm }));
  ok("Wetter: Hinweis nur für Tage mit Einsatz, der Einsatz bleibt stehen", Boolean(wx) && wx!.notes.filter((x) => /Sturm gemeldet in Landshut/.test(x)).length === 1 && on(wx!, "2038-01-14").length === 2, wx?.notes);
  const wx2 = plan(await ask("Donnerstag lieber Volker", { planId: wx!.id, weather: null }));
  ok("Wetter: der Hinweis bleibt beim Ändern stehen", Boolean(wx2) && wx2!.notes.some((x) => /Sturm/.test(x)) && on(wx2!, "2038-01-14").some((r) => first(r.name) === "Volker"), wx2 && [wx2.notes, on(wx2, "2038-01-14")]);
  const t0 = Date.now();
  await planAnswer(who(), "Plane übernächste Woche Praxis Dr. Sommer", { cards: true, free: false, today: TODAY, now: NOW });
  ok("Wetter nicht erreichbar: die Planung kommt trotzdem, ohne zu hängen", Date.now() - t0 < 4000, Date.now() - t0);

  /* 14b. Vertragsstunden */
  const { saveTerms } = await import("../src/lib/terms");
  await saveTerms({ companyId: firma.id, userEmail: anna.email, validFrom: "2038-01-01", weeklyTarget: { 0: 180 }, vacationDays: 24 });
  await saveTerms({ companyId: firma.id, userEmail: volker.email, validFrom: "2038-01-01", weeklyTarget: { 0: 480, 1: 480, 2: 480, 3: 480, 4: 480 }, vacationDays: 24 });
  const vt = plan(await ask("Plane übernächste Woche Kita Sonnenhof"));
  const vrows = vt ? rows(vt) : [];
  ok("Vertragsstunden: wer noch Stunden offen hat, geht vor; wer drüber käme, steht nur mit Hinweis da", vrows.length === 5 && vrows.filter((r) => first(r.name) === "Volker").length >= 2 && vrows.some((r) => /Vertragsstunden offen/.test(r.why || "")) && vrows.filter((r) => first(r.name) === "Anna").every((r) => /über den Vertragsstunden/.test(r.warn || "")), vrows.map((r) => [r.date, r.name, r.why, r.warn]));

  /* 15. Im Gespräch mit Nello: der echte Weg api/ai/ask, ohne Sprachmodell (mit dem Datum von heute) */
  const askRoute = await import("../src/app/api/ai/ask/route");
  const nello = (as: StoredUser, role: "lead" | "solo", body: Record<string, unknown>) => actAs({ id: as.id, email: as.email, name: as.name, role }, async () => { const r = await askRoute.POST(new Request("http://stundello.local/", { method: "POST", body: JSON.stringify(body) })); return { s: r.status, d: (await r.json()) as Record<string, any> }; });
  const g1 = await nello(chef, "lead", { text: "Plane nächste Woche die Schichten für mein Objekt Kita Sonnenhof", plans: 1 });
  ok("Gespräch: die Leitung bekommt den Wochenplan als Karte, ohne Sprachmodell", g1.s === 200 && g1.d.mode === "regeln" && g1.d.show?.kind === "weekplan" && g1.d.show.plan.status === "entwurf" && g1.d.show.plan.days.length >= 3 && !g1.d.pendingId && typeof g1.d.reply === "string", g1.d);
  const g2 = await nello(chef, "lead", { text: "ohne Volker", plans: 1, planId: g1.d.show.plan.id });
  ok("Gespräch: ein zweiter Satz bessert dieselbe Karte nach", g2.d.show?.plan?.id === g1.d.show.plan.id && !JSON.stringify(g2.d.show).includes("Volker"), g2.d.show?.plan?.days);
  const g3 = await nello(chef, "lead", { text: "Plane nächste Woche Kita Sonnenhof", lens: "worker", plans: 1 });
  ok("Gespräch: in der Mitarbeitersicht kommt kein Wochenplan mit Namen", !g3.d.show && g3.d.pending?.[0]?.tool !== "schifta_week_plan_confirm" && !/Lena|Volker|Anna/.test(JSON.stringify(g3.d)), g3.d);
  const g4 = await nello(volker, "solo", { text: "Plane nächste Woche Kita Sonnenhof", plans: 1 });
  ok("Gespräch: Mitarbeit bekommt keinen Plan für das Team", !g4.d.show && !JSON.stringify(g4.d).includes("Lena"), g4.d);
  const g5 = await nello(chef, "lead", { text: "Plane nächste Woche Kita Sonnenhof" });
  ok("Gespräch ohne Karten (Web, Android): Vorschlag als Text mit Rückfrage", Boolean(g5.d.pendingId) && g5.d.pending?.[0]?.tool === "schifta_week_plan_confirm" && /Wochenplan eintragen/.test(g5.d.pending[0].label) && /Kita Sonnenhof/.test(g5.d.reply), g5.d);
  const vorher = await countAll();
  const g6 = await nello(chef, "lead", { confirm: true, pendingId: g5.d.pendingId });
  ok("Gespräch ohne Karten: nach dem Ja ist die Woche eingetragen", /Wochenplan eingetragen/.test(g6.d.reply || "") && !(g6.d.failed || []).length && (await countAll()) > vorher, g6.d);
  const g7 = await nello(chef, "lead", { text: "Sag nächste Woche alle Einsätze bei Kita Sonnenhof ab wegen Schnee", plans: 1 });
  ok("Gespräch: Absage als Karte mit Grund", g7.d.show?.kind === "cancel" && g7.d.show.cancel.items.length >= 3 && g7.d.show.cancel.pick === "unwetter" && g7.d.show.cancel.reasons.length === 4, g7.d);
  const g8 = await nello(chef, "lead", { text: "Sag den nächsten Termin ab" });
  ok("Gespräch: „der nächste Termin“ läuft wie bisher (Rückfrage, welcher)", !g8.d.show && (g8.d.pending?.[0]?.tool === "schifta_schedule_cancel" || /Welcher davon/.test(g8.d.reply || "")), g8.d);
  await save({ tarif: undefined } as Partial<Company>);
  const g9 = await nello(chef, "lead", { text: "Plane nächste Woche Kita Sonnenhof", plans: 1 });
  ok("Gespräch im kostenlosen Tarif: Hinweis auf Plus", g9.d.upgrade === "team" && !g9.d.show, g9.d);

  void listJson; void getJson;
  console.log(bad ? `${bad} FAIL, ${good} PASS` : `alle ${good} PASS`);
  process.exit(bad ? 1 : 0);
}
main().catch((e) => { console.error(e); process.exit(1); });
