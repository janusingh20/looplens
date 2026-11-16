// Packs the built site into one self contained file, LoopLens.html, that
// runs by double clicking it: no install, no server, no account. The script,
// the styles, the fonts, the icon, and the Java verification report all go
// inline, because browsers block a page opened from disk from loading other
// files next to it. Run `npm run build:file` (it builds first).

import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const dist = join(root, 'dist');
const assets = join(dist, 'assets');
let html = readFileSync(join(dist, 'index.html'), 'utf8');

const dataUri = (file: string, type: string) => `data:${type};base64,${readFileSync(file).toString('base64')}`;

// styles, with every font turned into a data URI
html = html.replace(/<link rel="stylesheet"[^>]*href="\.\/assets\/([^"]+\.css)"[^>]*>/, (_m, name: string) => {
  let css = readFileSync(join(assets, name), 'utf8');
  css = css.replace(/url\(\.?\/?([^)'"]+\.woff2)\)/g, (_u, font: string) => `url(${dataUri(join(assets, font.replace(/^assets\//, '')), 'font/woff2')})`);
  return `<style>\n${css}\n</style>`;
});

// the app, as an inline module
html = html.replace(/<script type="module"[^>]*src="\.\/assets\/([^"]+\.js)"[^>]*><\/script>/, (_m, name: string) => {
  const js = readFileSync(join(assets, name), 'utf8').replace(/<\/script/gi, '<\\/script');
  return `<script type="module">\n${js}\n</script>`;
});

// the icon
html = html.replace(/href="\.\/favicon\.svg"/, `href="${dataUri(join(dist, 'favicon.svg'), 'image/svg+xml')}"`);

// the OpenJDK verification report, read by the problem bank page
const report = join(dist, 'verification.json');
if (existsSync(report)) {
  const json = readFileSync(report, 'utf8').replace(/<\/script/gi, '<\\/script');
  html = html.replace('</head>', `<script>window.__LOOPLENS_VERIFICATION__ = ${json};</script>\n</head>`);
}

if (/\.\/assets\//.test(html)) throw new Error('an asset reference was not inlined');
const out = join(root, 'LoopLens.html');
writeFileSync(out, html);
console.log(`wrote ${out} (${(Buffer.byteLength(html) / 1024).toFixed(0)} KB), from ${readdirSync(assets).length} assets`);
