/* VisionAid API. Runs on Cloudflare Workers; static files are served without touching this code.
   Rules: no patient data, ever. The server decides who has paid; the browser only asks. */
import { createClerkClient } from '@clerk/backend';
import { verifyWebhook } from '@clerk/backend/webhooks';
import PRO from './pro.txt';

const FEATURE = 'org:clinic';               // Clerk feature slug "clinic" on the organization plan
const COOKIE = '__Host-va_room', DAY = 864e5, ROOM_LIMIT = 40, STALE = 10 * 6e4, OFFLINE_GRACE = 7 * DAY;
const KINDS = new Set(['view', 'story', 'futures', 'options', 'plan', 'loop', 'lock', 'embed']);
const PUBLIC = 'public';                    // visitors without an account: totals only, no identifier of any kind
const CONDS = new Set(['cataract', 'glaucoma', 'amd', 'dr', 'dryeye', 'presbyopia', 'myopia', 'astigmatism', 'hyperopia', 'pvd', 'amblyopia', 'cvd', 'keratoconus', 'rp', 'xlrs', 'rx']);

const json = (b, s = 200, h = {}) => new Response(JSON.stringify(b), { status: s, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...h } });
class Stop extends Error { constructor(status, code) { super(code); this.status = status; this.code = code; } }
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
const sha = async s => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
const rand = n => hex(crypto.getRandomValues(new Uint8Array(n)));
const LET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';  // no look-alikes
const code8 = () => { let o = ''; while (o.length < 8) for (const b of crypto.getRandomValues(new Uint8Array(16))) if (b < 248 && o.length < 8) o += LET[b % 31]; return o; };
const clean = (s, n) => String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, n);
const today = () => new Date().toISOString().slice(0, 10);

let ready;
const schema = db => ready || (ready = db.batch([
  `CREATE TABLE IF NOT EXISTS practice (org_id TEXT PRIMARY KEY, name TEXT NOT NULL DEFAULT '', phone TEXT NOT NULL DEFAULT '', url TEXT NOT NULL DEFAULT '', pro INTEGER NOT NULL DEFAULT 0, checked INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS poster (org_id TEXT PRIMARY KEY, focus TEXT NOT NULL, title TEXT NOT NULL, line TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS room (id TEXT PRIMARY KEY, org_id TEXT NOT NULL, label TEXT NOT NULL, hash TEXT NOT NULL UNIQUE, created INTEGER NOT NULL, seen INTEGER NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS room_org ON room (org_id)`,
  `CREATE TABLE IF NOT EXISTS pair (hash TEXT PRIMARY KEY, org_id TEXT NOT NULL, label TEXT NOT NULL, expires INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS activity (org_id TEXT NOT NULL, day TEXT NOT NULL, kind TEXT NOT NULL, cond TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (org_id, day, kind, cond))`
].map(q => db.prepare(q))).catch(e => { ready = null; throw e; }));

const clerk = env => createClerkClient({ secretKey: env.CLERK_SECRET_KEY, publishableKey: env.CLERK_PUBLISHABLE_KEY, ...(env.CLERK_API_URL ? { apiUrl: env.CLERK_API_URL } : {}) });

/* A signed-in member. Only the Authorization header counts, so another site can't act through someone's cookies. */
async function member(req, env) {
  if (!/^Bearer \S+/.test(req.headers.get('authorization') || '')) return null; if (!env.CLERK_SECRET_KEY || !env.CLERK_PUBLISHABLE_KEY) return null;
  const st = await clerk(env).authenticateRequest(new Request(req.url, { headers: { authorization: req.headers.get('authorization'), host: new URL(req.url).host } }), { authorizedParties: String(env.APP_ORIGIN || new URL(req.url).origin).split(',').map(s => s.trim()), ...(env.CLERK_JWT_KEY ? { jwtKey: env.CLERK_JWT_KEY } : {}) });
  if (!st.isAuthenticated) return null; const a = st.toAuth(); return { user: a.userId, org: a.orgId || null, admin: a.orgRole === 'org:admin', pro: !!a.orgId && a.has({ feature: FEATURE }) };
}
/* An exam-room tablet: can show clinic tools, can never reach accounts, team or billing. */
async function room(req, env) {
  const t = (req.headers.get('cookie') || '').split(/;\s*/).find(c => c.startsWith(COOKIE + '=')); if (!t) return null; const v = t.slice(COOKIE.length + 1); if (!/^[0-9a-f]{64}$/.test(v)) return null;
  await schema(env.DB); const r = await env.DB.prepare('SELECT room.id, room.org_id AS org, room.label, room.seen, practice.name, practice.phone, practice.url, practice.pro, practice.checked FROM room JOIN practice ON practice.org_id = room.org_id WHERE room.hash = ?').bind(await sha(v)).first(); if (!r) return null;
  const now = Date.now(); if (now - r.seen > 36e5) await env.DB.prepare('UPDATE room SET seen = ? WHERE id = ?').bind(now, r.id).run(); if (now - r.checked > STALE) { const p = await subscribed(env, r.org); if (p == null) r.pro = r.pro && now - r.checked < OFFLINE_GRACE ? 1 : 0; else r.pro = p ? 1 : 0; } return r;
}
/* Ask Clerk whether the practice has a live plan with the clinic feature. null = couldn't ask. */
async function subscribed(env, org) {
  try { const s = await clerk(env).billing.getOrganizationBillingSubscription(org); const now = Date.now(); const ok = s.subscriptionItems.some(i => (i.status === 'active' || i.status === 'past_due' || (i.status === 'canceled' && i.periodEnd && i.periodEnd > now)) && i.plan && (i.plan.features || []).some(f => f.slug === 'clinic')); await setPro(env, org, ok); return ok; }
  catch (e) { console.error('billing check failed', e && e.status); return null; }
}
const setPro = (env, org, ok) => env.DB.prepare('INSERT INTO practice (org_id, pro, checked, created) VALUES (?1, ?2, ?3, ?3) ON CONFLICT (org_id) DO UPDATE SET pro = ?2, checked = ?3').bind(org, ok ? 1 : 0, Date.now()).run();
const needAdmin = m => { if (!m) throw new Stop(401, 'sign_in'); if (!m.org) throw new Stop(409, 'no_practice'); if (!m.admin) throw new Stop(403, 'admin_only'); return m; };
const body = async req => { if (+(req.headers.get('content-length') || 0) > 8192) throw new Stop(413, 'too_large'); try { const b = await req.json(); if (b && typeof b === 'object') return b; } catch (e) {} throw new Stop(400, 'bad_request'); };
const sameSite = req => { const o = req.headers.get('origin'); if (o && o !== new URL(req.url).origin) throw new Stop(403, 'wrong_site'); };
const roomCookie = (v, age) => `${COOKIE}=${v}; Path=/; Max-Age=${age}; HttpOnly; Secure; SameSite=Lax`;

const ROUTES = {
  'GET /api/config': async (q, env) => json({ pk: env.CLERK_PUBLISHABLE_KEY || '', support: env.SUPPORT_EMAIL || '', terms: env.TERMS_URL || '', privacy: env.PRIVACY_URL || '' }),

  'GET /api/me': async (q, env) => {
    const m = await member(q, env); if (m) { if (!m.org) return json({ kind: 'member', pro: false, practice: null }); await schema(env.DB); const p = await env.DB.prepare('SELECT name, phone, url FROM practice WHERE org_id = ?').bind(m.org).first(), w = await env.DB.prepare('SELECT focus AS f, title AS t, line AS s FROM poster WHERE org_id = ?').bind(m.org).first(); return json({ kind: 'member', pro: m.pro, admin: m.admin, practice: { ...(p || { name: '', phone: '', url: '' }), ...(w ? { poster: w } : {}) } }); }
    const r = await room(q, env); if (r) return json({ kind: 'room', pro: !!r.pro, label: r.label, practice: { name: r.name, phone: r.phone, url: r.url } }); return json({ kind: 'guest', pro: false });
  },

  'GET /api/pro': async (q, env) => { const m = await member(q, env), ok = m ? m.pro : !!((await room(q, env)) || {}).pro; if (!ok) throw new Stop(402, 'plan_needed'); return new Response(PRO, { headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff', 'x-good-until': String(Date.now() + OFFLINE_GRACE) } }); },

  'PUT /api/poster': async (q, env) => { const m = needAdmin(await member(q, env)), b = await body(q), f = /^[a-z]{1,12}$/.test(b.f) ? b.f : 'all', t = clean(b.t, 90), s = clean(b.s, 90); await schema(env.DB); await env.DB.prepare('INSERT INTO poster (org_id, focus, title, line) VALUES (?1, ?2, ?3, ?4) ON CONFLICT (org_id) DO UPDATE SET focus = ?2, title = ?3, line = ?4').bind(m.org, f, t, s).run(); return json({ f, t, s }); },
  'PUT /api/practice': async (q, env) => {
    const m = needAdmin(await member(q, env)), b = await body(q); const name = clean(b.name, 60), phone = clean(b.phone, 24).replace(/[^\d+() .x-]/g, ''); let url = clean(b.url, 200); if (url) { if (!/^[a-z]+:/i.test(url)) url = 'https://' + url; try { const u = new URL(url); if (u.protocol !== 'https:' || u.username || !u.hostname.includes('.')) throw 0; url = u.href; } catch (e) { throw new Stop(422, 'bad_url'); } }
    await schema(env.DB); await env.DB.prepare('INSERT INTO practice (org_id, name, phone, url, pro, checked, created) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?6) ON CONFLICT (org_id) DO UPDATE SET name = ?2, phone = ?3, url = ?4').bind(m.org, name, phone, url, m.pro ? 1 : 0, Date.now()).run(); return json({ name, phone, url });
  },

  'GET /api/rooms': async (q, env) => { const m = needAdmin(await member(q, env)); await schema(env.DB); const r = await env.DB.prepare('SELECT id, label, created, seen FROM room WHERE org_id = ? ORDER BY label').bind(m.org).all(); return json({ rooms: r.results }); },
  'POST /api/rooms': async (q, env) => {
    const m = needAdmin(await member(q, env)); if (!m.pro) throw new Stop(402, 'plan_needed'); const b = await body(q), label = clean(b.label, 40) || 'Exam room'; await schema(env.DB); const now = Date.now(); const n = await env.DB.prepare('SELECT COUNT(*) AS n FROM room WHERE org_id = ?').bind(m.org).first(); if (n.n >= ROOM_LIMIT) throw new Stop(409, 'too_many_rooms'); const code = code8();
    await env.DB.batch([env.DB.prepare('DELETE FROM pair WHERE expires < ? OR org_id = ?').bind(now, m.org), env.DB.prepare('INSERT INTO practice (org_id, pro, checked, created) VALUES (?1, 1, ?2, ?2) ON CONFLICT (org_id) DO UPDATE SET pro = 1, checked = ?2').bind(m.org, now), env.DB.prepare('INSERT INTO pair (hash, org_id, label, expires) VALUES (?, ?, ?, ?)').bind(await sha('pair:' + code), m.org, label, now + 6e5)]); return json({ code: code.slice(0, 4) + '-' + code.slice(4), minutes: 10 });
  },
  'DELETE /api/rooms': async (q, env) => { const m = needAdmin(await member(q, env)), id = new URL(q.url).searchParams.get('id') || ''; await schema(env.DB); await env.DB.prepare('DELETE FROM room WHERE id = ? AND org_id = ?').bind(id, m.org).run(); return json({ ok: true }); },

  'POST /api/pair': async (q, env) => {
    sameSite(q); const c = clean((await body(q)).code, 20).toUpperCase().replace(/[^A-Z0-9]/g, ''); if (c.length !== 8) throw new Stop(422, 'bad_code'); await schema(env.DB);
    const p = await env.DB.prepare('DELETE FROM pair WHERE hash = ? RETURNING org_id, label, expires').bind(await sha('pair:' + c)).first(); if (!p || p.expires < Date.now()) throw new Stop(404, 'bad_code'); const t = rand(32), now = Date.now(); await env.DB.prepare('INSERT INTO room (id, org_id, label, hash, created, seen) VALUES (?, ?, ?, ?, ?, ?)').bind(rand(8), p.org_id, p.label, await sha(t), now, now).run(); return json({ ok: true, label: p.label }, 200, { 'set-cookie': roomCookie(t, 34e6) });
  },
  'DELETE /api/pair': async (q, env) => { sameSite(q); const r = await room(q, env); if (r) await env.DB.prepare('DELETE FROM room WHERE id = ?').bind(r.id).run(); return json({ ok: true }, 200, { 'set-cookie': roomCookie('', 0) }); },

  'POST /api/activity': async (q, env) => {
    sameSite(q); const m = await member(q, env), r = m ? null : await room(q, env), org = (m ? m.org : r && r.org) || PUBLIC, most = org === PUBLIC ? 5 : 50; const b = await body(q), it = (Array.isArray(b.items) ? b.items : []).slice(0, 40).filter(x => x && KINDS.has(x.k) && CONDS.has(x.c)); if (!it.length) return json({ ok: true }); await schema(env.DB); const day = today();
    await env.DB.batch(it.map(x => env.DB.prepare('INSERT INTO activity (org_id, day, kind, cond, n) VALUES (?, ?, ?, ?, ?) ON CONFLICT DO UPDATE SET n = n + excluded.n').bind(org, day, x.k, x.c, Math.max(1, Math.min(most, x.n | 0))))); return json({ ok: true });
  },
  'GET /api/activity': async (q, env) => { const m = await member(q, env); if (!m) throw new Stop(401, 'sign_in'); if (!m.org) throw new Stop(409, 'no_practice'); await schema(env.DB); const from = new Date(Date.now() - 29 * DAY).toISOString().slice(0, 10); const r = await env.DB.prepare('SELECT kind, cond, SUM(n) AS n FROM activity WHERE org_id = ? AND day >= ? GROUP BY kind, cond').bind(m.org, from).all(); return json({ days: 30, rows: r.results }); },

  /* Clerk tells us when a plan changes or a practice is deleted. Safe to receive twice, or out of order: we re-ask Clerk. */
  'POST /api/webhooks/clerk': async (q, env) => {
    let e; try { e = await verifyWebhook(q, { signingSecret: env.CLERK_WEBHOOK_SIGNING_SECRET }); } catch (x) { throw new Stop(400, 'bad_signature'); } await schema(env.DB); const d = e.data || {};
    if (e.type === 'organization.deleted' && d.id) await env.DB.batch(['practice', 'poster', 'room', 'pair', 'activity'].map(t => env.DB.prepare(`DELETE FROM ${t} WHERE org_id = ?`).bind(d.id)));
    else if (/^subscription(Item)?\./.test(e.type)) { const org = (d.payer && d.payer.organization_id) || (/^org_/.test(d.payer_id || '') ? d.payer_id : null); if (org && (await subscribed(env, org)) == null) throw new Stop(503, 'try_again'); } return json({ ok: true });
  }
};

export default {
  async fetch(req, env) {
    const u = new URL(req.url); if (!u.pathname.startsWith('/api/')) return env.ASSETS.fetch(req); const f = ROUTES[`${req.method} ${u.pathname}`]; if (!f) return json({ error: 'not_found' }, 404);
    try { return await f(req, env); } catch (e) { if (e instanceof Stop) return json({ error: e.code }, e.status); console.error(u.pathname, e && e.message); return json({ error: 'server' }, 500); }
  }
};
