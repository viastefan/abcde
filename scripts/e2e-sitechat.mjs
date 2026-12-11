/**
 * E2E: Website-Chat (Cleum) — gegen einen laufenden Server der Kopie.
 * Reihenfolge je Viewport: Pille fotografieren → Panel öffnen →
 * Anliegen „App testen" → Name → Kontakt → Abschluss „Wir melden uns
 * bei dir." Screenshots nach ~/workspace/t-max/website-chat-2026-12/.
 * Aufruf: BASE_URL=http://127.0.0.1:3109 node e2e-sitechat.mjs
 * (playwright-core muss im selben Ordner bzw. per NODE_PATH auflösbar
 * sein — für den Lauf wurde es unter /tmp/shots installiert und das
 * Skript von dort ausgeführt.)
 */
import { chromium } from "playwright-core";
import { mkdirSync } from "fs";

const BASE = process.env.BASE_URL || "http://127.0.0.1:3109";
const OUT = "/home/hatch/workspace/t-max/website-chat-2026-12";
mkdirSync(OUT, { recursive: true });

const exe =
  process.env.CHROME_EXE ||
  "/home/hatch/.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell";

const browser = await chromium.launch({ executablePath: exe, args: ["--no-sandbox"] });

async function flow(name, viewport, prefix) {
  const page = await browser.newPage({ viewport });
  page.on("pageerror", (e) => console.log(name, "PAGEERROR:", String(e).slice(0, 300)));
  page.on("console", (m) => {
    if (m.type() === "error") console.log(name, "CONSOLE-ERROR:", m.text().slice(0, 300));
  });
  await page.goto(BASE + "/", { waitUntil: "networkidle", timeout: 90000 });
  const pill = page.locator("button.site-chat__pill");
  await pill.waitFor({ state: "visible", timeout: 20000 });
  await page.waitForTimeout(3500); // Hydration abwarten (Server unter Last)
  await page.screenshot({ path: `${OUT}/${prefix}-pille.png` });
  console.log(name, "Pille OK");

  let opened = false;
  for (let attempt = 1; attempt <= 3 && !opened; attempt++) {
    await pill.click();
    try {
      await page.locator(".site-chat__panel").waitFor({ state: "visible", timeout: 8000 });
      opened = true;
    } catch {
      console.log(name, `Panel nach Klick ${attempt} nicht sichtbar — neuer Versuch`);
    }
  }
  if (!opened) throw new Error("Panel öffnet nicht");
  console.log(name, "Panel OK");
  await page.waitForTimeout(700);
  await page.screenshot({ path: `${OUT}/${prefix}-panel.png` });

  const panel = page.locator(".site-chat__panel");
  await panel.getByRole("button", { name: "App testen" }).click();
  await page.waitForTimeout(400);
  await panel.locator("input").fill("E2E Testperson");
  await panel.locator('button[aria-label="Senden"]').click();
  await page.waitForTimeout(400);
  await panel.locator("input").fill("e2e-test@example.com");
  await panel.locator('button[aria-label="Senden"]').click();
  await page.getByText("Wir melden uns bei dir.").waitFor({ state: "visible", timeout: 15000 });
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${OUT}/${prefix}-fertig.png` });
  console.log(name, "Flow OK — Abschluss sichtbar");
  await page.close();
}

await flow("desktop", { width: 1440, height: 900 }, "desktop");
await flow("mobil", { width: 390, height: 844 }, "mobil");

await browser.close();
console.log("E2E-SITECHAT-OK");
