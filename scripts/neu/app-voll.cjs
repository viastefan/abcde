// Standbilder der vollen App-Ansichten für die Spots (02.01.2027): node scripts/neu/app-voll.cjs <port>  (Website läuft auf dem Port; NODE_PATH=$(npm root -g))
// Nimmt HandyApp.tsx (Heute, Plan, Team, Objekte) und das Fenster „Plan" aus NeuApp.tsx auf -> public/media/neu/app/voll-*.webp. In telefon() die Nummer ?v= hochzählen.
const { chromium } = require('playwright'), { execFileSync } = require('child_process'), os = require('os'), T = os.tmpdir(), port = process.argv[2] || 3100;
(async () => {
  const b = await chromium.launch(), vor = () => { localStorage.setItem('schifta-consent', '{"v":1,"statistics":false,"at":"x"}'); sessionStorage.setItem('schifta-storebar', 'x'); };
  const h = await b.newContext({ viewport: { width: 390, height: 848 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, locale: 'de-DE', reducedMotion: 'reduce' }); await h.addInitScript(vor);
  const p = await h.newPage(); await p.goto(`http://localhost:${port}/`, { waitUntil: 'load' }); const s = p.locator('section[aria-labelledby=neu-einblick]'); await s.scrollIntoViewIfNeeded(); await p.waitForTimeout(1200);
  for (const [i, n] of ['heute', 'plan', 'team', 'objekte'].entries()) {
    await s.locator('[role=group] button').nth(i).evaluate((e) => e.click()); await p.waitForTimeout(700);
    await s.locator('.iph18-glas > div').evaluate((e) => { document.getElementById('voll')?.remove(); const d = document.createElement('div'); d.id = 'voll'; d.style.cssText = 'position:fixed;inset:0;z-index:2147483647;background:#fff;text-align:left'; d.append(e.cloneNode(true)); document.body.append(d); d.querySelectorAll('img').forEach((x) => { x.loading = 'eager'; }); });
    await p.waitForTimeout(700); await p.screenshot({ path: `${T}/voll-${n}.png` }); await p.evaluate(() => document.getElementById('voll').remove());
  }
  const d = await b.newContext({ viewport: { width: 1440, height: 950 }, deviceScaleFactor: 2, locale: 'de-DE', reducedMotion: 'reduce' }); await d.addInitScript(vor);
  const q = await d.newPage(); await q.goto(`http://localhost:${port}/`, { waitUntil: 'load' }); const f = q.locator('section[aria-labelledby=neu-einblick]'); await f.scrollIntoViewIfNeeded(); await f.locator('[role=group] button').nth(1).evaluate((e) => e.click()); await q.waitForTimeout(1500);
  for (const o of await f.locator('[data-ziel^=o]').all()) await o.evaluate((e) => e.click()).catch(() => 0); await q.waitForTimeout(700); await f.locator('[data-neu-app-ansicht]').screenshot({ path: `${T}/voll-fenster.png` }); await b.close();
  execFileSync('python3', ['-I', '-c', `
from PIL import Image
for n in ('heute','plan','team','objekte'): Image.open('${T}/voll-'+n+'.png').convert('RGB').resize((780,1696)).save('${process.cwd()}/public/media/neu/app/voll-'+n+'.webp', quality=86, method=6)
i=Image.open('${T}/voll-fenster.png').convert('RGB'); i.resize((1600,round(i.height*1600/i.width)),Image.LANCZOS).save('${process.cwd()}/public/media/neu/app/voll-fenster.webp', quality=86, method=6); print(i.size)`], { stdio: 'inherit' });
})();
