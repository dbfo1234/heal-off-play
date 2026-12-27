// 게임이 달라는 파일(garage/, play/)을 잠긴 채로 받아서 풀어 줍니다. 열쇠는 게임 화면이 들고 있고, 이 일꾼은 쉬었다 깨어나면 다시 물어봅니다. 컴퓨터에는 아무것도 남기지 않습니다.
const root = new URL(self.registration.scope).pathname, keys = new Map(), heard = new Map();
const types = { js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', jpg: 'image/jpeg', webp: 'image/webp', png: 'image/png', mp3: 'audio/mpeg', ogg: 'audio/ogg' };
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('message', e => { if (e.data && e.data.key) keys.set(e.source.id, e.data); e.waitUntil(self.clients.claim().then(() => e.ports[0] && e.ports[0].postMessage('ok'))); });
async function keyOf(id) {
  if (keys.has(id)) return keys.get(id); const c = await self.clients.get(id); if (!c) throw new Error('nobody');
  const got = await new Promise((ok, no) => { const m = new MessageChannel(); m.port1.onmessage = e => ok(e.data); setTimeout(() => no(new Error('no key')), 8000); c.postMessage('key', [m.port2]); }); keys.set(id, got); return got;
}
async function open(id, name) { // 노래는 조금씩 여러 번 달라고 하므로 마지막 세 곡은 풀어 둔 것을 다시 씁니다
  const { key, ver } = await keyOf(id), at = ver + '|' + name; if (heard.has(at)) return heard.get(at);
  const h = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(at)))].map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 32), r = await fetch(`${root}data/${ver}/${h}`); if (!r.ok) return null;
  const b = new Uint8Array(await r.arrayBuffer()), plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.subarray(0, 12) }, key, b.subarray(12)); if (/\.(mp3|ogg)$/.test(name)) { heard.set(at, plain); if (heard.size > 3) heard.delete(heard.keys().next().value); } return plain;
}
async function serve(e, name) {
  const type = types[name.split('.').pop()] || 'application/octet-stream', data = await open(e.clientId, name).catch(() => undefined); if (data === null) return new Response('', { status: 404 }); if (!data) return Response.error();
  if (/\.(js|css)$/.test(name)) return new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip')), { headers: { 'Content-Type': type } });
  const n = data.byteLength, m = /^bytes=(\d*)-(\d*)$/.exec(e.request.headers.get('range') || ''), head = { 'Content-Type': type, 'Accept-Ranges': 'bytes' }; if (!m || !(m[1] || m[2])) return new Response(data, { headers: { ...head, 'Content-Length': n } });
  const a = m[1] ? +m[1] : Math.max(0, n - m[2]), b = m[1] && m[2] ? Math.min(n - 1, +m[2]) : n - 1; if (a > b) return new Response('', { status: 416, headers: { 'Content-Range': `bytes */${n}` } });
  return new Response(data.slice(a, b + 1), { status: 206, headers: { ...head, 'Content-Range': `bytes ${a}-${b}/${n}`, 'Content-Length': b - a + 1 } });
}
self.addEventListener('fetch', e => { const u = new URL(e.request.url); if (e.request.method !== 'GET' || e.request.mode === 'navigate' || u.origin !== location.origin || !u.pathname.startsWith(root)) return; const name = decodeURIComponent(u.pathname.slice(root.length)); if (/^(garage|play)\//.test(name)) e.respondWith(serve(e, name)); });
