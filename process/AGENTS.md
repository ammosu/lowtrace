# Environment notes for this project

These facts were verified on this machine in a smoke test inside the Codex sandbox just before the session. Trust them; do not spend time rediscovering them.

## Shell and limits

- Windows 11, Windows PowerShell 5.1: no `&&`, use `;` and check `$LASTEXITCODE`. Git Bash is available via `bash -lc "..."`.
- Node 22.14 and npm are installed. **Node cannot start child processes in this sandbox**: every `child_process.spawn` fails with `spawn EPERM`. That rules out Vite, esbuild (also esbuild-wasm), Playwright and Puppeteer launched from here, and anything else that shells out. Chromium itself cannot start inside the sandbox either. Do not try to work around this; the tools below replace them.
- npm network access works only with a local cache: `npm install <pkg> --cache .work/npm-cache`. You should rarely need it: `three` 0.180.0 is installed, plus `rollup`, `@rollup/plugin-node-resolve` and `terser` for the build. If you add a package it must be pure JavaScript with no install scripts and no native binaries, and under a permissive licence.
- `.git` is not writable from the sandbox. Do not run git. An outside process commits a snapshot every 10 minutes, so whatever is on disk at that moment becomes part of the recorded history: keep `JOURNAL.md` current.
- Do not write outside this directory. Temporary files go in `.work/` (not committed).

## How the game is run, built and seen

- Development: `index.html` loads `src/main.js` as native ES modules; an import map maps `three` and `three/addons/` to `node_modules/three`. No build step in development. Keep the line `<script type="module" src="/src/main.js"></script>` and the import map in `index.html`.
- Production: `npm run build` (`tools/build.mjs`: Rollup in-process + terser) writes one self-contained `dist/index.html` (about 1.7 s for a bare three.js scene). Files ending `.glsl`, `.vert`, `.frag`, `.txt` can be imported as strings in the build, but not in development, so prefer shader source in JS template strings.
- Seeing it: a **render host** runs outside the sandbox for the whole session. It serves this directory over HTTP to a real headless Chromium with WebGL2 on the AMD Radeon RX 9070 XT (ANGLE Direct3D 11) and drives the page from request files. `node tools/render.mjs` is the client:
  - `node tools/render.mjs out/shots/a.png --url "/index.html?view=start" --wait 1500 --size 1280x720 --eval "window.game.debug.something()"`
  - `node tools/render.mjs --job .work/job.json` for a scripted sequence: waits, `waitFor` a JS condition, `eval` (the value comes back in the answer), key down/up/press, mouse move/down/up/click, any number of screenshots. The header of `tools/render.mjs` documents the job format.
  - The answer is JSON: per-step timings and eval results, the page's console output, page errors, failed requests. Exit code 1 means the page had errors. Read it every time: this is your browser console.
  - One request takes about 2 s for a simple page. Requests run one at a time, up to 400 steps and 300 s each. Screenshots can only be written under `out/` or `.work/`. The page can only load files from this directory (no CDN, no external URLs).
  - Use `--url "/dist/index.html"` to check the production build.
  - Time in the page is real time: `requestAnimationFrame` runs at about 60 Hz, WebAudio is allowed without a user gesture, the Gamepad API reports no pads, and Pointer Lock is not available in headless mode. Build debug hooks into the game (`window.game.debug...`, URL parameters such as `?seed=`, `?line=`, `?t=`, `?cam=`, `?autopilot=1`, `?freeze=1`, `?hud=0`) so a single request can put the game in any state and photograph it, and so a scripted run can be measured (frame times via `performance.now()`, draw calls and triangles via `renderer.info`).
  - If `node tools/render.mjs` reports that the host did not answer, wait 20 seconds and try again (it is restarted automatically); carry on with Node-only tests meanwhile.
- You have an image viewer tool: use it on your screenshots and on `reference/frames/*`.
- Logic tests run in plain Node: `npm test` (`tests/run.mjs`). Keep flight, terrain, collision, line and scoring code free of DOM and three.js renderer dependencies so it can be imported and simulated in Node at fixed time steps, thousands of times faster than real time.

## Other

- You have a goal tool (`create_goal` / `update_goal`). At the very start, create a goal that states the deliverable and the deadline, and keep it updated, so the session keeps going until the deadline.
- You have web search. Use it for technique (rendering, wingsuit aerodynamics, how terrain flying is flown and scored), not for assets.
