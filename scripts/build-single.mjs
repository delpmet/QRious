// Bundles index.html and everything it loads into one self-contained file: dist/qrious.html
// Usage: node scripts/build-single.mjs
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(root, p), 'utf8');

let css = read('css/styles.css').replace(/url\(\.\.\/(fonts\/[^)]+\.woff2)\)/g, (_, p) =>
  `url(data:font/woff2;base64,${readFileSync(join(root, p)).toString('base64')})`);

// Keep "</script" out of inlined code so it can't close the tag early.
const safe = (js) => js.replace(/<\/script/gi, '<\\/script');

let html = read('index.html')
  .replace('<link rel="stylesheet" href="css/styles.css">', () => `<style>\n${css}\n</style>`)
  .replace(/<script src="([^"]+)"( defer)?><\/script>/g, (_, src) => `<script>\n${safe(read(src))}\n</script>`);

if (/(src|href)="(css|js|vendor|fonts)\//.test(html)) throw new Error('A local reference was left un-inlined.');
mkdirSync(join(root, 'dist'), { recursive: true });
writeFileSync(join(root, 'dist/qrious.html'), html);
console.log(`dist/qrious.html  ${(html.length / 1024).toFixed(0)} KB`);
