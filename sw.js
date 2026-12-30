/* Service worker — O Pregador Digital */
const VERSION = 'pregador-v2.32.2';
const FONTS = 'pregador-fontes'; // as fontes ficam de uma versão para a outra (sem elas a página esperaria a internet para desenhar)
const READY = 'pregador-pronto'; // recado do App: a versão nova já foi baixada (vale uma vez, por 30 s)
const FONT_HOST = /^https:\/\/fonts\.(googleapis|gstatic)\.com\//;
const SHELL = ['./', './index.html', './manifest.webmanifest', './manifest-en.webmanifest', './manifest-fr.webmanifest', './manifest-es.webmanifest', './fonte-inter-latin.woff2', './fonte-inter-latin-ext.woff2', './fonte-cormorantgaramond-latin.woff2', './fonte-cormorantgaramond-latin-ext.woff2', './icon-192.png', './icon-512.png', './icon-maskable-192.png', './icon-maskable-512.png', './apple-touch-icon.png'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => Promise.all(SHELL.map(u => c.add(new Request(u, { cache: 'no-cache' })).catch(() => null)))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(async keys => {
    const f = await caches.open(FONTS), old = keys.filter(k => k !== VERSION && k !== FONTS && k !== READY);
    // se a internet caiu durante a instalação, o que faltou vem da cópia anterior: nunca apaga a única que existe
    const now = await caches.open(VERSION);
    for (const k of old) if (k.startsWith('pregador-v')) { try { const c = await caches.open(k); for (const u of SHELL) if (!await now.match(u)) { const r = await c.match(u); if (r) await now.put(u, r); } } catch { } }
    for (const k of old) { try { const c = await caches.open(k); for (const r of await c.keys()) if (FONT_HOST.test(r.url)) await f.put(r, await c.match(r)); } catch { } await caches.delete(k); }
  }).then(() => self.clients.claim()));
});
// avisos do administrador (Web Push): chegam em português; com o App em outra língua, as frases fixas são trocadas aqui
const AVISOS = { en: [['Novo tema sugerido', 'New suggested theme'], ['Nova pregação para aprovar', 'New sermon awaiting approval'], ['Edição para aprovar', 'Edit awaiting approval'], ['Caso grave na Moderação', 'Serious case in Moderation'], ['Pregação bloqueada, aguardando a sua decisão.', 'Sermon blocked, awaiting your decision.'], ['Bíblia baixada', 'Bible downloaded'], ['Nova instalação', 'New installation'], [' — Um Pregador', ' — A Preacher']],
  fr: [['Novo tema sugerido', 'Nouveau thème suggéré'], ['Nova pregação para aprovar', 'Nouvelle prédication à approuver'], ['Edição para aprovar', 'Modification à approuver'], ['Caso grave na Moderação', 'Cas grave dans la Modération'], ['Pregação bloqueada, aguardando a sua decisão.', 'Prédication bloquée, en attente de votre décision.'], ['Bíblia baixada', 'Bible téléchargée'], ['Nova instalação', 'Nouvelle installation'], [' — Um Pregador', ' — Un Prédicateur']],
  es: [['Novo tema sugerido', 'Nuevo tema sugerido'], ['Nova pregação para aprovar', 'Nueva prédica por aprobar'], ['Edição para aprovar', 'Edición por aprobar'], ['Caso grave na Moderação', 'Caso grave en la Moderación'], ['Pregação bloqueada, aguardando a sua decisão.', 'Prédica bloqueada, en espera de su decisión.'], ['Bíblia baixada', 'Biblia descargada'], ['Nova instalação', 'Nueva instalación'], [' — Um Pregador', ' — Un Predicador']] };
const NOMES = { en: "The Digital Preacher", fr: "Le Prédicateur Numérique", es: "El Predicador Digital" };
const nomeDoApp = async () => { try { const m = await (await caches.open(READY)).match('./lingua'); return (m && NOMES[await m.text()]) || 'O Pregador Digital'; } catch { return 'O Pregador Digital'; } };
const avisoNaLingua = async t => { try { const m = await (await caches.open(READY)).match('./lingua'), l = m ? AVISOS[await m.text()] : null; return l ? l.reduce((s, [a, b]) => s.replace(a, b), t) : t; } catch { return t; } };
self.addEventListener('push', e => {
  let d = {}; try { d = e.data ? e.data.json() : {}; } catch { d = { body: e.data ? e.data.text() : '' }; }
  // pregação nova na Biblioteca: já vem na língua da pessoa, sem som, e a mais nova substitui a anterior
  if (d.tag === 'nova-pregacao') { e.waitUntil((async () => self.registration.showNotification(d.title || await nomeDoApp(), { body: d.body || '', icon: 'icon-192.png', badge: 'icon-96.png', data: { url: d.url || './' }, tag: d.tag, silent: true }))()); return; }
  e.waitUntil((async () => self.registration.showNotification(d.title && d.title !== 'O Pregador Digital' ? await avisoNaLingua(d.title) : await nomeDoApp(), { body: await avisoNaLingua(d.body || ''), icon: 'icon-192.png', badge: 'icon-96.png', data: { url: d.url || './' }, tag: d.tag || undefined }))());
});
self.addEventListener('notificationclick', e => {
  e.notification.close(); const url = new URL((e.notification.data && e.notification.data.url) || './', self.registration.scope).href;
  // com o App aberto, a pregação nova abre nele, sem recarregar a página nem interromper o púlpito
  const nova = new URL(url).searchParams.get('nova');
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => { if (nova) { const c = list.find(x => x.url.startsWith(self.registration.scope)); if (c) { c.postMessage({ nova }); return c.focus(); } } for (const c of list) { if (c.url.startsWith(self.registration.scope) && 'navigate' in c) { return c.navigate(url).then(w => (w || c).focus()); } } return self.clients.openWindow(url); }));
});
self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.hostname === 'api.anthropic.com') return; // nunca interceptar a API
  // Fontes do Google: cache em tempo de execução (funciona offline após o 1º acesso)
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    e.respondWith(caches.open(FONTS).then(async c => { const hit = await c.match(req); if (hit) return hit; try { const r = await fetch(req); if (r.ok || r.type === 'opaque') c.put(req, r.clone()); return r; } catch { return hit || Response.error(); } }));
    return;
  }
  if (url.origin !== location.origin) return;
  if (req.cache === 'reload' && req.mode !== 'navigate') return; // a atualização confere a página nova direto na rede
  if (url.pathname.endsWith('manifest.webmanifest') && url.searchParams.has('t')) return; // conferência de versão: sempre da rede, sem cache
  // Página: rede primeiro (recebe atualizações), cache como reserva offline
  // o App só começa a abrir com a página inteira na mão; se a rede não entregar em 8 s, abre a que está guardada
  if (req.mode === 'navigate' && /\/(index\.html)?$/.test(url.pathname)) {
    const saved = () => caches.match('./index.html');
    const ready = async () => { const c = await caches.open(READY), m = await c.match('./pronto'); if (!m) return null; await c.delete('./pronto'); return Date.now() - (+await m.text()) < 30000 ? saved() : null; };
    const net = () => fetch(req).then(async r => {
      if (!r.ok) return r.type === 'opaqueredirect' ? r : (await saved()) || r;
      const b = await r.blob(), mk = () => new Response(b, { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
      caches.open(VERSION).then(c => c.put('./index.html', mk())).catch(() => { }); return mk();
    });
    e.respondWith((async () => {
      const h = await ready().catch(() => null); if (h) return h;
      const n = net();
      return (await Promise.race([n.catch(() => null), new Promise(r => setTimeout(r, 8000, null))])) || (await saved()) || n;
    })());
    return;
  }
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).catch(() => caches.match('./index.html')));
    return;
  }
  e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(r => { if (r.ok) { const cp = r.clone(); caches.open(VERSION).then(c => c.put(req, cp)); } return r; })));
});
