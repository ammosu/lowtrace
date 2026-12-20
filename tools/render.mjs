// Client for the render host (a process outside the sandbox that owns a real headless Chromium on the RX 9070 XT).
// It writes a request file, waits for the answer, prints it as JSON. Exit code 1 if the page had errors.
//
// quick form:  node tools/render.mjs out/shots/a.png [--url "/index.html?view=start"] [--wait 1500] [--size 1280x720] [--eval "js"]
//              (use --url "/dist/index.html" to check the production build)
// full form:   node tools/render.mjs --job .work/job.json
//   job = { "url": "/index.html?x=1", "size": [1280,720], "timeoutMs": 90000, "steps": [
//     {"wait": 500}, {"waitFor": "window.game && window.game.ready"}, {"eval": "window.game.debug.state()"},
//     {"keyDown": "KeyW"}, {"keyUp": "KeyW"}, {"press": "Space", "hold": 200},
//     {"mouseMove": [640,360]}, {"mouseDown": true}, {"mouseUp": true}, {"click": [640,360]},
//     {"shot": "out/shots/a.png"} ] }
//   Every step is answered in order in "steps" (ms, and "result" for eval; results must be JSON-serialisable).
//   Screenshots may only be written under out/ or .work/. Up to 400 steps and 300 s per request.
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const opt = (name, def) => { const i = args.indexOf('--' + name); return i >= 0 ? args[i + 1] : def; };
let job;
if (args.includes('--job')) job = JSON.parse(fs.readFileSync(opt('job'), 'utf8'));
else {
  const out = args[0];
  if (!out || out.startsWith('--')) { console.error('usage: node tools/render.mjs <out.png> [--url path] [--wait ms] [--size WxH] [--eval js] | --job file.json'); process.exit(2); }
  const steps = [{ wait: Number(opt('wait', '1500')) }];
  const ev = opt('eval', '');
  if (ev) steps.push({ eval: ev }, { wait: 300 });
  steps.push({ shot: out.replace(/\\/g, '/') });
  job = { url: opt('url', '/index.html'), size: opt('size', '1280x720').split('x').map(Number), steps };
}
const dir = path.join('.work', 'render');
fs.mkdirSync(path.join(dir, 'req'), { recursive: true });
fs.mkdirSync(path.join(dir, 'res'), { recursive: true });
const id = `${Date.now()}_${process.pid}.json`;
fs.writeFileSync(path.join(dir, 'req', id + '.tmp'), JSON.stringify(job));
fs.renameSync(path.join(dir, 'req', id + '.tmp'), path.join(dir, 'req', id));
const resFile = path.join(dir, 'res', id);
const deadline = Date.now() + (Number(job.timeoutMs) || 90000) + 30000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
while (!fs.existsSync(resFile)) {
  if (Date.now() > deadline) { console.error('render host did not answer. Is it running? (see AGENTS.md)'); process.exit(3); }
  await sleep(100);
}
const res = JSON.parse(fs.readFileSync(resFile, 'utf8'));
fs.unlinkSync(resFile);
console.log(JSON.stringify(res, null, 1));
process.exit(res.ok && !(res.errors || []).length ? 0 : 1);
