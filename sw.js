// Abre na hora, mesmo sem internet. Arquivos do app: guardados juntos, e trocados todos de uma vez quando sai versão nova (o publicar.py muda o nome). Detector de movimentos (versão fixa, pesado): guardado uma vez.
const APP = 'app-48ec3541aa', PESADO = 'detector-0.10.14', FIXOS = ['https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/', 'https://storage.googleapis.com/mediapipe-models/'];
const ARQ = ['./', 'app.js', 'articulacao.js', 'compasso.js', 'corte.js', 'entradas.js', 'leitor.js', 'maos.js', 'modelo.js', 'orquestra.js', 'partitura.js', 'peca.js', 'rastreador.js', 'regencia.js', 'registro.js', 'manifest.webmanifest', 'icone-192.png', 'icone-512.png'];
oninstall = e => { e.waitUntil(caches.open(APP).then(c => c.addAll(ARQ.map(u => new Request(u, { cache: 'reload' })))).then(() => skipWaiting())); };
onactivate = e => { e.waitUntil(caches.keys().then(l => Promise.all(l.filter(k => (k.startsWith('app-') || k.startsWith('detector-')) && k !== APP && k !== PESADO).map(k => caches.delete(k)))).then(() => clients.claim())); };
onfetch = e => {
  const r = e.request; if (r.method !== 'GET') return;
  if (FIXOS.some(f => r.url.startsWith(f))) { e.respondWith((async () => { const c = await caches.open(PESADO), g = await c.match(r.url); if (g) return g; const n = await fetch(r.url, { mode: 'cors', credentials: 'omit' }); if (n.ok) await c.put(r.url, n.clone()); return n; })()); return; }
  if (new URL(r.url).origin !== location.origin) return;
  e.respondWith((async () => { const c = await caches.open(APP); return await c.match(r, { ignoreSearch: true }) || fetch(r); })());
};
