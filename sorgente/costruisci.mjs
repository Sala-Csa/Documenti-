// npm install && npm run build  → rigenera app.js, app.css, pdf.worker.js e sw.js nella cartella principale
import { build } from 'esbuild';
import { copyFileSync, readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
const F = new URL('..', import.meta.url).pathname, r = createRequire(import.meta.url);
await build({ entryPoints: [new URL('main.js', import.meta.url).pathname], bundle: true, minify: true, format: 'iife', target: 'chrome110', jsx: 'automatic', loader: { '.txt': 'text' }, outfile: F + 'app.js', define: { 'process.env.NODE_ENV': '"production"' }, legalComments: 'none' });
await build({ entryPoints: [r.resolve('pdfjs-dist/build/pdf.worker.mjs')], bundle: true, minify: true, format: 'esm', outfile: F + 'pdf.worker.js' });
const file = ['index.html', 'app.js', 'app.css', 'foglio.css', 'pdf.worker.js', 'manifest.webmanifest', 'icone/icona-192.png', 'icone/icona-512.png', ...readdirSync(F + 'fonts').filter(f => /\.(ttf|woff2)$/.test(f)).map(f => 'fonts/' + f)];
const h = createHash('sha1'); file.forEach(f => h.update(readFileSync(F + f)));
writeFileSync(F + 'sw.js', `// Generato da sorgente/costruisci.mjs: tiene l'app disponibile anche senza internet
const V = 'foglio-${h.digest('hex').slice(0, 10)}', FILE = ${JSON.stringify(['./', ...file])};
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(FILE.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('foglio-') && x !== V).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => { if (e.request.method === 'GET' && new URL(e.request.url).origin === location.origin) e.respondWith(caches.open(V).then(c => c.match(e.request, { ignoreSearch: true })).then(r => r || fetch(e.request))); });
`);
