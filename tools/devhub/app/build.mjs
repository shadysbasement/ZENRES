// Bundles the renderer (Monaco, Yjs) and Monaco's web workers into dist/.
import * as esbuild from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';

fs.rmSync('dist', { recursive: true, force: true });
fs.mkdirSync('dist');
const common = { bundle: true, minify: process.env.NODE_ENV === 'production', sourcemap: false, logLevel: 'warning', target: 'chrome130' };
await esbuild.build({ ...common, entryPoints: { app: 'src/renderer/app.js' }, outdir: 'dist', format: 'iife',
  loader: { '.ttf': 'file', '.woff': 'file', '.woff2': 'file' },
  alias: { 'monaco-editor/esm/vs/editor/editor.api.js': path.resolve('node_modules/monaco-editor/esm/vs/editor/editor.api.js') } });
const w = path.resolve('node_modules/monaco-editor/esm/vs');
await esbuild.build({ ...common, format: 'iife', outdir: 'dist', entryPoints: {
  'editor.worker': `${w}/editor/editor.worker.js`, 'json.worker': `${w}/language/json/json.worker.js`,
  'css.worker': `${w}/language/css/css.worker.js`, 'html.worker': `${w}/language/html/html.worker.js`,
  'ts.worker': `${w}/language/typescript/ts.worker.js` } });
for (const f of ['index.html', 'styles.css', 'orbit.css', 'orbit.png', 'ember.png', 'boot.js']) fs.copyFileSync(`src/renderer/${f}`, `dist/${f}`);
console.log('built dist/');
