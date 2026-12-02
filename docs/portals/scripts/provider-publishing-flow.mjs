// End-to-end publishing flow against the real local backend:
// provider submits profile -> admin approves -> provider creates and submits a listing ->
// admin publishes -> traveler sees it in Local Lens. Also checks the guard rails.
// Needs: provider.local@example.test whose profile is Draft (see README note in the report),
// the Local Lens categories, an admin and a traveler from solomate-backend/.env.local-test-accounts.
import fs from 'node:fs';
process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
const t = fs.readFileSync('C:/Users/RAVI/Desktop/backend solomate/solomate-backend/.env.local-test-accounts', 'utf8').split('\r').join('');
const adminSec = t.split('ADMIN (')[1];
const adminPw = /password\s*:\s*(\S+)/.exec(adminSec)[1];
const adminEmail = /email\s*:\s*(\S+)/.exec(adminSec)[1];
const travelerPw = /password\s*:\s*(\S+)/.exec(t.split('TRAVELER\n')[1])[1];
const base = 'https://localhost:7120';
const results = [];
const check = (name, ok, extra = '') => { results.push(ok); console.log(ok ? 'PASS' : 'FAIL', name, extra); };
const login = async (email, password) => (await fetch(base + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password }) })).json();
const as = (u) => async (m, p, b) => { const r = await fetch(base + p, { method: m, headers: { authorization: 'Bearer ' + u.accessToken, 'content-type': 'application/json' }, body: b && JSON.stringify(b) }); const x = await r.text(); let j = null; try { j = JSON.parse(x); } catch {} return { s: r.status, j, x: x.slice(0, 200) }; };
const A = as(await login(adminEmail, adminPw));
const P = as(await login('provider.local@example.test', adminPw));
const T = as(await login('demo.liam@example.test', travelerPw));

const adminBytes = (v) => v; // byte[] travels as a base64 string

// ---- profile ----
let me = (await P('GET', '/api/v1/provider/me')).j;
const prof = me.data ?? me;
check('profile is Draft or ChangesRequested to start', ['Draft', 'ChangesRequested'].includes(prof.status), prof.status);
const noDesc = await P('POST', '/api/v1/provider/me/submit', { expectedVersion: prof.version });
check('submit profile works', noDesc.s === 200 || noDesc.s === 201, `${noDesc.s} ${noDesc.x}`);
const afterSubmit = (await P('GET', '/api/v1/provider/me')).j;
check('profile is PendingReview', (afterSubmit.data ?? afterSubmit).status === 'PendingReview');
const again = await P('POST', '/api/v1/provider/me/submit', { expectedVersion: (afterSubmit.data ?? afterSubmit).version });
check('cannot submit twice', again.s === 409, String(again.s));
const listBefore = await P('POST', '/api/v1/provider/listings', { categoryId: '00000000-0000-4000-8000-000000000001', listingType: 'x', title: 'x' });
check('no listing before approval', listBefore.s >= 400, String(listBefore.s));

// ---- admin approves profile ----
const queue = (await A('GET', '/api/v1/admin/provider-profiles?status=PendingReview&pageSize=50')).j;
const item = queue.items.find((i) => i.providerId === (afterSubmit.data ?? afterSubmit).providerId);
check('admin sees the pending profile', !!item);
const noReason = await A('POST', `/api/v1/admin/provider-profiles/${item.providerId}/review`, { decision: 'Approved', reason: '', expectedVersion: adminBytes(item.version) });
check('review needs a reason', noReason.s === 400, String(noReason.s));
const approve = await A('POST', `/api/v1/admin/provider-profiles/${item.providerId}/review`, { decision: 'Approved', reason: 'Business details verified', expectedVersion: adminBytes(item.version) });
check('admin approves profile', approve.s === 200 && approve.j?.status === 'Approved', `${approve.s} ${approve.x}`);

// ---- listing ----
const cats = (await P('GET', '/api/v1/service-categories')).j.data;
const festivals = cats.find((c) => c.slug === 'festivals-events');
const title = 'Galle Fort lantern night ' + Date.now().toString().slice(-5);
const created = await P('POST', '/api/v1/provider/listings', { categoryId: festivals.categoryId, listingType: 'Festival', title, description: 'An evening walk through the fort with lantern makers.', locationLabel: 'Galle', priceMin: 2500, priceMax: 4000, currencyCode: 'LKR' });
check('provider creates a draft listing', created.s === 201, String(created.s));
const listing = created.j.data ?? created.j;
const bare = await P('POST', '/api/v1/provider/listings', { categoryId: festivals.categoryId, listingType: 'Festival', title: title + ' bare' });
const bareListing = bare.j?.data ?? bare.j;
const bareSubmit = await P('POST', `/api/v1/provider/listings/${bareListing.listingId}/submit`, { expectedVersion: bareListing.version });
check('listing without description/location cannot be submitted', bareSubmit.s === 400, `${bareSubmit.s} ${bareSubmit.x}`);
check('draft is not visible to travelers', !((await T('GET', '/api/v1/local-lens/listings?search=' + encodeURIComponent(title))).j.items.length));
const submit = await P('POST', `/api/v1/provider/listings/${listing.listingId}/submit`, { expectedVersion: listing.version });
check('provider submits listing', submit.s === 200 || submit.s === 201, `${submit.s} ${submit.x}`);
check('pending listing is not visible to travelers', !((await T('GET', '/api/v1/local-lens/listings?search=' + encodeURIComponent(title))).j.items.length));

// ---- admin publishes ----
const pending = (await A('GET', '/api/v1/admin/listings?status=PendingReview&pageSize=50')).j;
const pl = pending.items.find((i) => i.listingId === listing.listingId);
check('admin sees the pending listing', !!pl);
const pub = await A('POST', `/api/v1/admin/listings/${pl.listingId}/review`, { decision: 'Approved', reason: 'Meets listing guidelines', expectedVersion: adminBytes(pl.version) });
check('admin publishes the listing', pub.s === 200 && pub.j?.status === 'Published', `${pub.s} ${pub.x}`);
const stale = await A('POST', `/api/v1/admin/listings/${pl.listingId}/review`, { decision: 'Rejected', reason: 'again', expectedVersion: adminBytes(pl.version) });
check('a decided listing cannot be decided again', stale.s === 409, String(stale.s));
const asProviderAdmin = await P('GET', '/api/v1/admin/listings');
check('provider cannot use admin listing review', asProviderAdmin.s === 403, String(asProviderAdmin.s));
const seen = (await T('GET', '/api/v1/local-lens/listings?search=' + encodeURIComponent(title))).j;
check('traveler now sees it in Local Lens', seen.items.length === 1 && seen.items[0].categorySlug === 'festivals-events', JSON.stringify(seen.items.map((i) => i.title)));
console.log(`\n${results.filter(Boolean).length}/${results.length} passed`);
