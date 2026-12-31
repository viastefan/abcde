// Stundello für Mac und Windows: ein eigenes Fenster auf die Stundello-App, mit eigener Sitzung, Mitteilungen, Zahl am Symbol, deutschem Menü und
// Tastenkürzeln. Die App selbst kommt von stundello.com und ist darum immer aktuell; neu gebaut wird nur, wenn sich dieser Rahmen ändert.
const { app, BrowserWindow, Menu, Notification, dialog, nativeImage, nativeTheme, powerMonitor, screen, session, shell } = require("electron");
const fs = require("fs");
const path = require("path");

const ORIGIN = new URL(process.env.STUNDELLO_URL || "https://stundello.com").origin;
const START = ORIGIN + "/app";
// STUNDELLO_ANSICHT=mac zeigt zum Prüfen die Mac-Abstände auch auf anderen Rechnern.
const MAC = process.platform === "darwin" || process.env.STUNDELLO_ANSICHT === "mac";
const WIN = process.platform === "win32";
// Diese Seiten öffnen im Fenster, alles andere Fremde im Browser: die Kasse von Stripe führt danach zurück in die App.
const KASSE = ["checkout.stripe.com", "billing.stripe.com"];
let win = null, zahl = 0, letzterStand = null;

if (!app.requestSingleInstanceLock()) app.quit();
app.setAppUserModelId("de.stundello.desktop");
app.setAsDefaultProtocolClient("stundello");

/* ---------- Adressen ---------- */
const url = (s) => { try { return new URL(s); } catch { return null; } };
const eigene = (s) => { const u = url(s); return !!u && (u.origin === ORIGIN || s === "about:blank"); };
const drinnen = (s) => eigene(s) || (url(s)?.protocol === "https:" && KASSE.includes(url(s).hostname));
function draussen(s) {
  if (["https:", "http:", "mailto:", "tel:", "sms:"].includes(url(s)?.protocol)) shell.openExternal(s);
}
/** stundello://einladung/abc öffnet die Einladung in der App. Nur eigene, bekannte Bereiche. */
function ausLink(s) {
  const u = url(s);
  if (u?.protocol !== "stundello:") return null;
  const ziel = `/${u.host}${u.pathname}`.replace(/\/+$/, "") || "/app";
  return /^\/(app|login|register|einladung|verbinden|r)(\/|$)/.test(ziel) ? ORIGIN + ziel + u.search : START;
}

/* ---------- Gemerktes: Fenster und schon gezeigte Mitteilungen ---------- */
const DATEI = () => path.join(app.getPath("userData"), "fenster.json");
let merk = {};
const laden = () => { try { merk = JSON.parse(fs.readFileSync(DATEI(), "utf8")); } catch { merk = {}; } };
const sichern = () => { try { fs.writeFileSync(DATEI(), JSON.stringify(merk)); } catch { /* ohne Merken geht es auch */ } };
function lage() {
  const f = merk.fenster;
  if (!f) return { width: 1320, height: 860 };
  // Nur dorthin zurück, wo noch ein Bildschirm ist.
  const da = screen.getAllDisplays().some(({ workArea: a }) => f.x < a.x + a.width - 80 && f.x + f.width > a.x + 80 && f.y >= a.y - 10 && f.y < a.y + a.height - 60);
  return da ? f : { width: f.width, height: f.height };
}

/* ---------- Fenster ---------- */
// Am Mac sitzen die drei Knöpfe des Fensters oben links in der App: Seitenleiste, Anmeldung und Website rücken dafür ein Stück, der obere Rand lässt sich ziehen.
const MAC_STIL = `
  body::before { content: ""; position: fixed; inset: 0 0 auto; height: 30px; z-index: 2147483000; -webkit-app-region: drag; pointer-events: none; }
  a, button, input, textarea, select, label, [role=button], [role=menuitem], [role=tab], [role=separator] { -webkit-app-region: no-drag; }
  aside.sticky { padding-top: 46px !important; }
  [class*=login_links] { padding-top: 46px !important; }
  html:not(${"#_".repeat(30)}) [data-neu-kopf] .site-nav-in { padding-left: 92px !important; }
`;
const SCHMAL = "html, body, * { scrollbar-width: thin; }"; // Windows: schmale Rollbalken wie in der App
const SICHER = { contextIsolation: true, nodeIntegration: false, sandbox: true, webviewTag: false, spellcheck: true };
let stil = null;
async function rahmenStil() {
  if (!win) return;
  const wc = win.webContents;
  if (!MAC) return void wc.insertCSS(SCHMAL).catch(() => undefined);
  if (stil) { await wc.removeInsertedCSS(stil).catch(() => undefined); stil = null; }
  if (!win.isFullScreen() && eigene(wc.getURL())) stil = await wc.insertCSS(MAC_STIL).catch(() => null);
}

function kein(grund) { if (win) win.loadFile(path.join(__dirname, "offline.html"), { query: { ziel: START, grund } }); }

function fenster(ziel = START) {
  win = new BrowserWindow({
    ...lage(), minWidth: 400, minHeight: 600, show: false, title: "Stundello", autoHideMenuBar: true,
    backgroundColor: nativeTheme.shouldUseDarkColors ? "#0b0b0a" : "#f7f7f7",
    ...(process.platform === "darwin" ? { titleBarStyle: "hiddenInset", trafficLightPosition: { x: 18, y: 17 } } : {}),
    webPreferences: SICHER,
  });
  if (merk.gross) win.maximize();
  const wc = win.webContents;
  win.once("ready-to-show", () => win && win.show());
  setTimeout(() => win && !win.isVisible() && win.show(), 4000); // langsames Netz: lieber ein leeres Fenster als keins
  wc.on("dom-ready", () => { stil = null; rahmenStil(); });
  if (MAC) { win.on("enter-full-screen", rahmenStil); win.on("leave-full-screen", rahmenStil); }
  wc.on("did-fail-load", (_e, code, _d, _u, haupt) => { if (haupt && code !== -3) kein("netz"); });
  wc.on("render-process-gone", (_e, d) => { if (d.reason !== "clean-exit") kein("absturz"); });
  wc.on("did-navigate", () => setTimeout(nachsehen, 2500));
  wc.setWindowOpenHandler(({ url: s }) => {
    if (eigene(s)) return { action: "allow", overrideBrowserWindowOptions: { autoHideMenuBar: true, titleBarStyle: "default", webPreferences: SICHER } };
    draussen(s);
    return { action: "deny" };
  });
  const halt = (e, s) => { if (!drinnen(s) && !s.startsWith("file:")) { e.preventDefault(); draussen(s); } };
  wc.on("will-navigate", (e, s) => halt(e, s));
  wc.on("will-redirect", (e, s) => { if (e.isMainFrame !== false) halt(e, s); });
  wc.on("context-menu", (_e, p) => rechtsklick(p));
  const stand = () => { if (!win || win.isMinimized()) return; merk.gross = win.isMaximized(); if (!merk.gross && !win.isFullScreen()) merk.fenster = win.getBounds(); };
  win.on("resize", stand); win.on("move", stand);
  win.on("close", () => { stand(); sichern(); });
  win.on("closed", () => { win = null; stil = null; });
  win.on("focus", nachsehen);
  win.loadURL(ziel);
}

function zeigen(ziel) {
  if (!win) return fenster(ziel);
  if (win.isMinimized()) win.restore();
  win.show(); win.focus();
  if (ziel) win.loadURL(ziel);
}

/** Bereich in der App öffnen, ohne neu zu laden; steht das Fenster woanders, über die Adresse. */
function geheZu(was) {
  zeigen();
  const [art, name] = Object.entries(was)[0];
  if (url(win.webContents.getURL())?.pathname === "/app") win.webContents.executeJavaScript(`window.dispatchEvent(new CustomEvent("schifta:go",{detail:${JSON.stringify(was)}}))`).catch(() => undefined);
  else win.loadURL(`${START}?${art}=${name}`);
}

/* ---------- Mitteilungen ---------- */
// Web-Push gibt es in diesem Fenster nicht. Darum fragt die App selbst nach: neue Nachrichten zeigt das System, die Zahl der ungelesenen steht am Symbol.
async function nachsehen() {
  if (nachsehen.laeuft) return;
  nachsehen.laeuft = true;
  try {
    const r = await session.defaultSession.fetch(`${ORIGIN}/api/notifications?limit=30`, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(20000) });
    if (r.status === 401) { zeichen(0); letzterStand = null; return; }
    if (!r.ok) return;
    const d = await r.json(), liste = Array.isArray(d.notifications) ? d.notifications : [];
    zeichen(Number(d.unread) || 0);
    const gesehen = letzterStand;
    letzterStand = new Set(liste.map((n) => n.id));
    if (!gesehen || (win && win.isFocused())) return; // beim ersten Mal nur merken, im offenen Fenster zeigt die App es selbst
    for (const n of liste.filter((x) => !gesehen.has(x.id) && !x.readAt).slice(0, 3)) {
      if (!Notification.isSupported()) break;
      const m = new Notification({ title: String(n.title || "Stundello").slice(0, 120), body: String(n.body || "").slice(0, 300) });
      m.on("click", () => geheZu({ tab: "inbox" }));
      m.show();
    }
  } catch { /* kein Netz: beim nächsten Mal */ } finally { nachsehen.laeuft = false; }
}
function zeichen(n) {
  if (n === zahl) return;
  zahl = n;
  if (!WIN) return void app.setBadgeCount(n);
  // Windows kennt keine Zahl am Symbol, nur ein kleines Bild: ein blauer Punkt.
  if (win) win.setOverlayIcon(n ? punkt() : null, n ? `${n} ungelesen` : "");
}
function punkt() {
  const g = 16, b = Buffer.alloc(g * g * 4);
  for (let y = 0; y < g; y++) for (let x = 0; x < g; x++) { const a = Math.max(0, Math.min(1, 7.5 - Math.hypot(x - 7.5, y - 7.5))), i = (y * g + x) * 4; b[i] = 232 * a; b[i + 1] = 116 * a; b[i + 2] = 10 * a; b[i + 3] = 255 * a; }
  return nativeImage.createFromBitmap(b, { width: g, height: g });
}

/* ---------- Menüs ---------- */
function rechtsklick(p) {
  const m = [];
  for (const w of p.dictionarySuggestions.slice(0, 4)) m.push({ label: w, click: () => win.webContents.replaceMisspelling(w) });
  if (p.misspelledWord) m.push({ label: "Zum Wörterbuch hinzufügen", click: () => session.defaultSession.addWordToSpellCheckerDictionary(p.misspelledWord) }, { type: "separator" });
  if (p.isEditable) m.push({ role: "cut", label: "Ausschneiden", enabled: p.editFlags.canCut }, { role: "copy", label: "Kopieren", enabled: p.editFlags.canCopy }, { role: "paste", label: "Einfügen", enabled: p.editFlags.canPaste });
  else if (p.selectionText.trim()) m.push({ role: "copy", label: "Kopieren" });
  if (m.length) Menu.buildFromTemplate(m).popup({ window: win });
}

function menue() {
  const seite = (label, accelerator, ziel) => ({ label, accelerator, click: () => geheZu(ziel) }), strich = { type: "separator" };
  const ueber = { label: "Über Stundello", click: () => (process.platform === "darwin" ? app.showAboutPanel() : dialog.showMessageBox({ title: "Stundello", message: "Stundello für den Rechner", detail: `Version ${app.getVersion()}\nDie App selbst ist immer auf dem neuesten Stand.`, buttons: ["Gut"] })) };
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    ...(process.platform === "darwin" ? [{ label: "Stundello", submenu: [ueber, strich, { label: "Einstellungen …", accelerator: "Cmd+,", click: einstellungen }, strich, { role: "hide", label: "Stundello ausblenden" }, { role: "hideOthers", label: "Andere ausblenden" }, { role: "unhide", label: "Alle einblenden" }, strich, { role: "quit", label: "Stundello beenden" }] }] : []),
    { label: "Ablage", submenu: [{ label: "Drucken …", accelerator: "CmdOrCtrl+P", click: () => win && win.webContents.print() }, strich, ...(process.platform === "darwin" ? [{ role: "close", label: "Fenster schließen" }] : [{ label: "Einstellungen …", accelerator: "Ctrl+,", click: einstellungen }, strich, { role: "quit", label: "Beenden" }])] },
    { label: "Bearbeiten", submenu: [{ role: "undo", label: "Rückgängig" }, { role: "redo", label: "Wiederholen" }, strich, { role: "cut", label: "Ausschneiden" }, { role: "copy", label: "Kopieren" }, { role: "paste", label: "Einfügen" }, { role: "selectAll", label: "Alles auswählen" }] },
    { label: "Gehe zu", submenu: [seite("Heute", "CmdOrCtrl+1", { tab: "home" }), seite("Nachrichten", "CmdOrCtrl+2", { tab: "inbox" }), seite("Plan", "CmdOrCtrl+3", { tab: "schedule" }), seite("Zeiten", "CmdOrCtrl+4", { tab: "timesheet" }), strich, seite("Objekte", "CmdOrCtrl+5", { section: "objects" }), seite("Aufgaben", "CmdOrCtrl+6", { section: "tasks" }), seite("Team", "CmdOrCtrl+7", { tab: "admin" }), strich, { label: "Zurück", accelerator: process.platform === "darwin" ? "Cmd+[" : "Alt+Left", click: () => win && win.webContents.navigationHistory.canGoBack() && win.webContents.navigationHistory.goBack() }] },
    { label: "Darstellung", submenu: [{ label: "Neu laden", accelerator: "CmdOrCtrl+R", click: () => win && (eigene(win.webContents.getURL()) ? win.webContents.reload() : win.loadURL(START)) }, strich, { role: "zoomIn", label: "Größer", accelerator: "CmdOrCtrl+Plus" }, { role: "zoomOut", label: "Kleiner" }, { role: "resetZoom", label: "Originalgröße" }, strich, { role: "togglefullscreen", label: "Vollbild" }] },
    { role: "window", label: "Fenster", submenu: [{ role: "minimize", label: process.platform === "darwin" ? "Im Dock ablegen" : "Minimieren" }, { role: "zoom", label: "Zoomen" }, ...(process.platform === "darwin" ? [strich, { role: "front", label: "Alle nach vorn bringen" }] : [{ role: "close", label: "Schließen" }])] },
    { role: "help", label: "Hilfe", submenu: [{ label: "Docs & Hilfe", click: () => draussen(`${ORIGIN}/docs`) }, { label: "Schreib uns", click: () => draussen(`${ORIGIN}/kontakt?thema=support`) }, ...(process.platform === "darwin" ? [] : [strich, ueber])] },
  ]));
}
function einstellungen() { zeigen(); if (url(win.webContents.getURL())?.pathname === "/app") win.webContents.executeJavaScript('window.dispatchEvent(new CustomEvent("schifta:open-settings"))').catch(() => undefined); }

/* ---------- Start ---------- */
// Hier lief die App früher. Die Sitzung zieht einmal mit um.
async function umzug() {
  const jar = session.defaultSession.cookies;
  if (ORIGIN !== "https://stundello.com" || (await jar.get({ url: ORIGIN, name: "tmax_session" })).length) return;
  for (const alt of ["https://www.stundello.de", "https://www.schifta.de", "https://cleum.vercel.app"]) {
    const [c] = await jar.get({ url: alt, name: "tmax_session" });
    if (!c) continue;
    await jar.set({ url: ORIGIN, name: c.name, value: c.value, path: "/", secure: true, httpOnly: true, sameSite: "lax", expirationDate: c.expirationDate });
    await jar.remove(alt, c.name);
    return;
  }
}

let offenerLink = null;
app.on("open-url", (e, s) => { e.preventDefault(); const z = ausLink(s); if (z) app.isReady() ? zeigen(z) : (offenerLink = z); });
app.on("second-instance", (_e, argv) => zeigen(ausLink(argv.find((x) => x.startsWith("stundello:")) || "") || undefined));

app.whenReady().then(async () => {
  laden();
  const s = session.defaultSession;
  // Die Website erkennt daran die installierte App (kein „App installieren" mehr).
  app.userAgentFallback = `${app.userAgentFallback.replace(/ (Electron|stundello-desktop|Stundello)\/\S+/gi, "")} Stundello-Desktop/${app.getVersion()}`;
  s.setUserAgent(app.userAgentFallback);
  if (process.platform !== "darwin") s.setSpellCheckerLanguages(["de-DE", "en-US"].filter((x) => s.availableSpellCheckerLanguages.includes(x)));
  // Nur was Stundello braucht: Standort, Kamera und Mikrofon, Zwischenablage, Vollbild. Und nur für die eigene Seite.
  const ERLAUBT = ["geolocation", "notifications", "media", "clipboard-sanitized-write", "fullscreen"];
  s.setPermissionRequestHandler((wc, was, antwort, d) => antwort(eigene(d.requestingUrl || wc.getURL()) && ERLAUBT.includes(was)));
  s.setPermissionCheckHandler((_wc, was, von) => eigene(von) && ERLAUBT.includes(was));
  app.setAboutPanelOptions({ applicationName: "Stundello", applicationVersion: app.getVersion(), copyright: "Schichtplanung und Zeiten für Reinigungsbetriebe" });
  menue();
  await umzug().catch(() => undefined);
  fenster(offenerLink || ausLink(process.argv.find((x) => x.startsWith("stundello:")) || "") || START);
  setInterval(nachsehen, 75_000);
  powerMonitor.on("resume", () => setTimeout(nachsehen, 4000));
  app.on("activate", () => zeigen());
});
app.on("window-all-closed", () => { if (process.platform !== "darwin") app.quit(); });
