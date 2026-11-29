// tools/shots.mjs — render the four dossier screenshots with Playwright.
// Serves ../game/ over a tiny HTTP server, opens each ?shot= scene at
// 1280x720, waits for window.__ready, saves JPEGs to ../screenshots/.
// Also reports any console errors seen while loading the game.
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { join, extname, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '/home/hatch/workspace/.makefun/node_modules/playwright-core/index.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const gameDir = join(here, '..', 'game');
const shotDir = join(here, '..', 'screenshots');
const CHROME = '/home/hatch/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome';
const PORT = 8931;

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const server = createServer(async (req, res) => {
  try {
    const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const file = join(gameDir, path === '/' ? 'index.html' : path);
    const data = await readFile(file);
    res.writeHead(200, { 'content-type': MIME[extname(file)] || 'application/octet-stream' });
    res.end(data);
  } catch {
    res.writeHead(404); res.end('not found');
  }
});
await new Promise((r) => server.listen(PORT, r));

const browser = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('console', (msg) => { if (msg.type() === 'error') errors.push(msg.text()); });
page.on('pageerror', (err) => errors.push(String(err)));

const shots = [
  ['cover', '1-cover.jpg'],
  ['collapse', '2-collapse.jpg'],
  ['build', '3-build.jpg'],
  ['result', '4-result.jpg'],
];
for (const [shot, file] of shots) {
  await page.goto(`http://127.0.0.1:${PORT}/index.html?shot=${shot}&seed=1`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__ready === true, null, { timeout: 20000 });
  await page.waitForTimeout(150);
  const out = join(shotDir, file);
  await page.screenshot({ path: out, type: 'jpeg', quality: 80 });
  const st = await stat(out);
  console.log(`${file}: ${st.size} bytes ${st.size < 262144 ? 'OK' : 'TOO BIG'}`);
}

// Sanity: free-play mode loads clean too.
await page.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
await page.waitForTimeout(1200);
console.log('console errors:', errors.length ? errors : 'none');

await browser.close();
server.close();
