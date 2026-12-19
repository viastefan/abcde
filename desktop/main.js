// Stundello für den Mac: ein eigenes Fenster auf die Stundello-App, mit
// eigener Sitzung, Dock-Symbol und Mitteilungen. Fremde Links öffnen
// im Browser, das Fenster bleibt bei Stundello.
const { app, BrowserWindow, shell, Menu, nativeTheme, session } = require("electron");
const path = require("path");

const ORIGIN = process.env.SCHIFTA_URL || "https://www.stundello.de";
// Hier lief die App früher. Die Sitzung zieht einmal mit um.
const OLDS = ["https://www.schifta.de", "https://cleum.vercel.app"];
async function moveSession() {
  const jar = session.defaultSession.cookies;
  if ((await jar.get({ url: ORIGIN, name: "tmax_session" })).length) return;
  let c, from;
  for (from of OLDS) {
    [c] = await jar.get({ url: from, name: "tmax_session" });
    if (c) break;
  }
  if (!c) return;
  await jar.set({ url: ORIGIN, name: c.name, value: c.value, path: "/", secure: true, httpOnly: true, sameSite: "lax", expirationDate: c.expirationDate });
  await jar.remove(from, c.name);
}
const START = ORIGIN + "/app";
let win = null;

if (!app.requestSingleInstanceLock()) app.quit();

function sameSite(url) {
  try {
    return new URL(url).origin === new URL(ORIGIN).origin;
  } catch {
    return false;
  }
}

function createWindow() {
  win = new BrowserWindow({
    width: 1240,
    height: 820,
    minWidth: 380,
    minHeight: 600,
    title: "Stundello",
    backgroundColor: nativeTheme.shouldUseDarkColors ? "#0b0b0a" : "#ffffff",
    titleBarStyle: "hiddenInset",
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  win.loadURL(START);
  win.webContents.on("did-fail-load", (_e, code, _d, _u, isMain) => {
    if (isMain && code !== -3) win.loadFile(path.join(__dirname, "offline.html"));
  });
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (sameSite(url)) return { action: "allow" };
    shell.openExternal(url);
    return { action: "deny" };
  });
  win.webContents.on("will-navigate", (e, url) => {
    if (!sameSite(url) && !url.startsWith("file:")) {
      e.preventDefault();
      shell.openExternal(url);
    }
  });
  win.on("closed", () => (win = null));
}

app.whenReady().then(() => {
  // Nur was Stundello braucht: Standort, Mitteilungen, Kamera für Fotos.
  session.defaultSession.setPermissionRequestHandler((wc, permission, cb) => {
    const ok = sameSite(wc.getURL()) && ["geolocation", "notifications", "media", "clipboard-sanitized-write"].includes(permission);
    cb(ok);
  });
  Menu.setApplicationMenu(
    Menu.buildFromTemplate([
      { role: "appMenu" },
      { role: "editMenu" },
      {
        label: "Darstellung",
        submenu: [
          { label: "Neu laden", accelerator: "Cmd+R", click: () => win && win.loadURL(START) },
          { role: "togglefullscreen", label: "Vollbild" },
          { role: "zoomIn", label: "Größer" },
          { role: "zoomOut", label: "Kleiner" },
          { role: "resetZoom", label: "Originalgröße" },
        ],
      },
      { role: "windowMenu" },
    ]),
  );
  moveSession().catch(() => undefined).finally(createWindow);
  app.on("activate", () => (win ? win.show() : createWindow()));
});
app.on("second-instance", () => {
  if (win) {
    if (win.isMinimized()) win.restore();
    win.focus();
  }
});
app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
