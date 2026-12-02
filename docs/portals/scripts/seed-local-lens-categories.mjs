// Creates and activates the Local Lens service categories through the real admin API (idempotent).
// Needs the local backend and an admin account from solomate-backend/.env.local-test-accounts.
import fs from 'node:fs';
process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
const t = fs.readFileSync('C:/Users/RAVI/Desktop/backend solomate/solomate-backend/.env.local-test-accounts', 'utf8').split('\r').join('');
const section = t.split('ADMIN (')[1];
const email = /email\s*:\s*(\S+)/.exec(section)[1];
const password = /password\s*:\s*(\S+)/.exec(section)[1];
const base = 'https://localhost:7120';
const login = await (await fetch(base + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password }) })).json();
const call = async (m, p, b) => { const r = await fetch(base + p, { method: m, headers: { authorization: 'Bearer ' + login.accessToken, 'content-type': 'application/json' }, body: b && JSON.stringify(b) }); const x = await r.text(); let j = null; try { j = JSON.parse(x); } catch {} return { s: r.status, j, x }; };
const wanted = [['Food', 'food'], ['Local Guide', 'local-guide'], ['New Places', 'new-places'], ['Festivals & Events', 'festivals-events'], ['Culture & Heritage', 'culture-heritage'], ['Adventure & Outdoors', 'adventure-outdoors']];
for (const [name, slug] of wanted) {
  const list = await call('GET', `/api/v1/admin/service-categories?search=${encodeURIComponent(name)}&pageSize=50`);
  let cat = (list.j?.items ?? []).find((c) => c.slug === slug);
  if (!cat) { const c = await call('POST', '/api/v1/admin/service-categories', { name, slug }); console.log('create', slug, c.s, c.s >= 400 ? c.x.slice(0, 160) : ''); cat = c.j; }
  if (cat && !cat.isActive) { const a = await call('PATCH', `/api/v1/admin/service-categories/${cat.categoryId}/status`, { isActive: true, expectedVersion: cat.version }); console.log('activate', slug, a.s, a.s >= 400 ? a.x.slice(0, 160) : ''); }
  else if (cat) console.log('exists+active', slug);
}
