// In-process production build. Embeds both modules in a single offline page.
// usage: node tools/build.mjs [--no-minify]
import { rollup } from 'rollup';
import { nodeResolve } from '@rollup/plugin-node-resolve';
import { minify } from 'terser';
import fs from 'node:fs';

const t0 = Date.now();
// import shader/text files as strings:  import frag from './sky.frag';
const text = { name: 'text', transform(code, id) { return /\.(glsl|vert|frag|txt)$/.test(id) ? { code: `export default ${JSON.stringify(code)};`, map: null } : null; } };
// Keep the generated arrays out of the distribution. The worker runs
// locally from the same file, even when it is opened without a server.
const bake = await rollup({ input: 'src/atlas-worker.js' });
let program = (await bake.generate({format: 'es'})).output[0].code;
if (!process.argv.includes('--no-minify')) program = (await minify(program, { module: true })).code;
const embed = {name:'embed-atlas', transform(code,id) {
  if (!id.endsWith('preflight.js')) return null;
  if (!code.includes("const program=''")) throw Error('Missing atlas worker slot');
  code=code.replace("program?url:new URL('./atlas-worker.js',import.meta.url)", 'url');
  return {code:code.replace("const program=''",()=> 'const program=' + JSON.stringify(program)),map:null};
}};
const bundle = await rollup({ input: 'src/main.js', plugins: [embed, text, nodeResolve()], onwarn(w, warn) { if (w.code !== 'CIRCULAR_DEPENDENCY') warn(w); } });
const { output } = await bundle.generate({ format: 'es', inlineDynamicImports: true });
let js = output[0].code;
if (!js.includes('self.postMessage(')) throw Error('Height worker was not embedded');
if (!process.argv.includes('--no-minify')) js = (await minify(js, { module: true, compress: { passes: 2 }, mangle: true })).code;
js = js.replace(/<\/script/gi, '<\\/script');
let html = fs.readFileSync('index.html', 'utf8');
html = html.replace(/\s*<!-- dev only[\s\S]*?-->/, '').replace(/\s*<script type="importmap">[\s\S]*?<\/script>/, '');
const tag = /<script type="module" src="\/src\/main\.js"><\/script>/;
if (!tag.test(html)) throw new Error('index.html must contain <script type="module" src="/src/main.js"></script>');
html = html.replace(tag, () => `<script type="module">\n${js}\n</script>`);
fs.mkdirSync('dist', { recursive: true });
fs.writeFileSync('dist/index.html', html);
console.log(`dist/index.html ${fs.statSync('dist/index.html').size} bytes in ${Date.now() - t0} ms`);
