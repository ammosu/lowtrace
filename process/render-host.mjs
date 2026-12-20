// Render host for the freeride-descent project. Runs OUTSIDE the Codex sandbox.
// It never executes project code in Node: it only serves the project directory as static files
// to a headless Chromium and drives that page according to JSON requests.
// usage: node server.mjs <projectRoot>
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';

const ROOT = fs.realpathSync(path.resolve(process.argv[2] || '.'));
const REQ = path.join(ROOT, '.work', 'render', 'req');
const RES = path.join(ROOT, '.work', 'render', 'res');
fs.mkdirSync(REQ, { recursive: true });
fs.mkdirSync(RES, { recursive: true });
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml',
  '.wasm': 'application/wasm', '.glsl': 'text/plain; charset=utf-8', '.txt': 'text/plain; charset=utf-8', '.map': 'application/json' };
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);

function inside(p) {
  const rel = path.relative(ROOT, p);
  return rel && !rel.startsWith('..') && !path.isAbsolute(rel);
}
// resolve a project-relative path for reading; refuses anything that leaves the project (also through links)
function safeRead(rel) {
  const p = path.resolve(ROOT, '.' + path.posix.normalize('/' + rel));
  if (p !== ROOT && !inside(p)) return null;
  let real;
  try { real = fs.realpathSync(p); } catch { return null; }
  if (real !== ROOT && !inside(real)) return null;
  const top = path.relative(ROOT, real).split(path.sep)[0];
  if (top === '.git' || top === 'logs') return null;
  return real;
}
// resolve a project-relative path for writing a PNG
function safeWrite(rel) {
  if (typeof rel !== 'string' || !/\.(png|jpg)$/i.test(rel)) return null;
  const p = path.resolve(ROOT, rel);
  if (!inside(p)) return null;
  const top = path.relative(ROOT, p).split(path.sep)[0];
  if (top !== 'out' && top !== '.work') return null;
  const dir = path.dirname(p);
  fs.mkdirSync(dir, { recursive: true });
  const realDir = fs.realpathSync(dir);
  if (!inside(realDir)) return null;
  return path.join(realDir, path.basename(p));
}

const server = http.createServer((req, res) => {
  let rel;
  try { rel = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { res.writeHead(400).end(); return; }
  if (rel.endsWith('/')) rel += 'index.html';
  const file = safeRead(rel);
  if (!file || !fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404, { 'content-type': 'text/plain' }).end('not found'); return; }
  res.writeHead(200, { 'content-type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream', 'cache-control': 'no-store' });
  fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${server.address().port}`;
log('serving', ROOT, 'at', BASE);

let browser = null;
async function getBrowser() {
  if (browser && browser.isConnected()) return browser;
  browser = await chromium.launch({ headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11',
    '--autoplay-policy=no-user-gesture-required', '--disable-background-timer-throttling', '--disable-renderer-backgrounding'] });
  log('browser launched');
  return browser;
}

async function handle(job) {
  const out = { ok: true, steps: [], console: [], errors: [], shots: [] };
  const size = Array.isArray(job.size) ? job.size : [1280, 720];
  const w = Math.min(Math.max(size[0] | 0, 160), 2560), h = Math.min(Math.max(size[1] | 0, 120), 1440);
  const b = await getBrowser();
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  // the page may only talk to this static server
  await ctx.route('**/*', (route) => (route.request().url().startsWith(BASE + '/') || /^(data|blob):/.test(route.request().url())) ? route.continue() : route.abort());
  const page = await ctx.newPage();
  page.on('console', (m) => { if (out.console.length < 200) out.console.push(`[${m.type()}] ${m.text()}`.slice(0, 2000)); });
  page.on('pageerror', (e) => { out.errors.push(String(e.stack || e.message).slice(0, 4000)); });
  page.on('requestfailed', (r) => { if (out.errors.length < 50) out.errors.push('request failed: ' + r.url().replace(BASE, '')); });
  page.on('response', (r) => { if (r.status() >= 400 && out.errors.length < 50) out.errors.push(`http ${r.status()}: ` + r.url().replace(BASE, '')); });
  try {
    const url = typeof job.url === 'string' && job.url.startsWith('/') ? job.url : '/index.html';
    await page.goto(BASE + url, { waitUntil: 'load', timeout: 30000 });
    for (const st of (Array.isArray(job.steps) ? job.steps : [{ wait: 1500 }, { shot: 'out/shots/shot.png' }]).slice(0, 400)) {
      const t0 = Date.now(); let r;
      if (st.wait != null) await page.waitForTimeout(Math.min(Number(st.wait) || 0, 60000));
      else if (st.waitFor) await page.waitForFunction(String(st.waitFor), null, { timeout: Math.min(Number(st.timeout) || 20000, 120000) });
      else if (st.eval != null) { r = await page.evaluate(String(st.eval)); }
      else if (st.keyDown) await page.keyboard.down(String(st.keyDown));
      else if (st.keyUp) await page.keyboard.up(String(st.keyUp));
      else if (st.press) await page.keyboard.press(String(st.press), { delay: Math.min(Number(st.hold) || 50, 10000) });
      else if (st.mouseMove) await page.mouse.move(Number(st.mouseMove[0]), Number(st.mouseMove[1]), { steps: Math.min(Number(st.moveSteps) || 1, 100) });
      else if (st.mouseDown) await page.mouse.down({ button: st.mouseDown === true ? 'left' : String(st.mouseDown) });
      else if (st.mouseUp) await page.mouse.up({ button: st.mouseUp === true ? 'left' : String(st.mouseUp) });
      else if (st.click) await page.mouse.click(Number(st.click[0]), Number(st.click[1]));
      else if (st.shot) {
        const p = safeWrite(st.shot);
        if (!p) throw new Error('shot path must be a .png/.jpg under out/ or .work/: ' + st.shot);
        await page.screenshot({ path: p, type: /\.jpg$/i.test(p) ? 'jpeg' : 'png' });
        out.shots.push(st.shot);
      } else throw new Error('unknown step: ' + JSON.stringify(st).slice(0, 200));
      const rec = { ms: Date.now() - t0 };
      if (r !== undefined) rec.result = r;
      out.steps.push(rec);
    }
  } catch (e) {
    out.ok = false; out.errors.push('host: ' + String(e.message || e).slice(0, 4000));
  } finally {
    await ctx.close().catch(() => {});
  }
  return out;
}

const seen = new Set();
async function loop() {
  for (;;) {
    let names = [];
    try { names = (await fsp.readdir(REQ)).filter((n) => n.endsWith('.json') && !seen.has(n)).sort(); } catch {}
    for (const name of names) {
      const id = name.replace(/[^A-Za-z0-9_.-]/g, '_');
      let job = null;
      for (let i = 0; i < 5 && !job; i++) { try { job = JSON.parse(await fsp.readFile(path.join(REQ, name), 'utf8')); } catch { await new Promise((r) => setTimeout(r, 100)); } }
      seen.add(name);
      const t0 = Date.now(); let out;
      if (!job) out = { ok: false, errors: ['host: request is not valid JSON'] };
      else {
        const limit = Math.min(Math.max(Number(job.timeoutMs) || 90000, 5000), 300000);
        try {
          out = await Promise.race([handle(job), new Promise((_, rej) => setTimeout(() => rej(new Error(`request exceeded timeoutMs ${limit}`)), limit))]);
        } catch (e) {
          out = { ok: false, errors: ['host: ' + String(e.message || e)] };
          try { await browser?.close(); } catch {} browser = null;   // start clean after a hang or crash
        }
      }
      out.ms = Date.now() - t0;
      const tmp = path.join(RES, id + '.tmp');
      await fsp.writeFile(tmp, JSON.stringify(out, null, 1));
      await fsp.rename(tmp, path.join(RES, id));
      await fsp.unlink(path.join(REQ, name)).catch(() => {});
      log(name, out.ok ? 'ok' : 'FAILED', out.ms + 'ms', (out.shots || []).join(','), (out.errors || []).slice(0, 2).join(' | '));
    }
    await fsp.writeFile(path.join(ROOT, '.work', 'render', 'host_alive.txt'), new Date().toISOString()).catch(() => {});
    await new Promise((r) => setTimeout(r, 150));
  }
}
process.on('unhandledRejection', (e) => log('unhandledRejection', e?.message || e));
process.on('uncaughtException', (e) => log('uncaughtException', e?.message || e));
loop();
