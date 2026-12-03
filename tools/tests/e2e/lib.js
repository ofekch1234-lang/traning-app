// End-to-end harness: the real index.html in a phone-sized Chromium, as the native app (iOS or Android),
// with a fake Supabase / RevenueCat / Capacitor that answer like the real ones. Nothing inside the app is stubbed:
// enterApp, the tour, the sheets and the lock all run for real, so what a new user meets is what the test meets.
const { chromium, devices } = require('playwright');
const path = require('path');
const ROOT = path.resolve(__dirname, '../../..');
const http = require('http'), fs = require('fs');
/* the app is served from a real local origin: over file:// Chromium sometimes drops localStorage on reload, which looked like the app forgetting the user */
const MIME = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', json: 'application/json', css: 'text/css', svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp', ico: 'image/x-icon', woff2: 'font/woff2' };
function serve() { return new Promise(res => { const srv = http.createServer((q, r) => { let f = path.normalize(decodeURIComponent(q.url.split('?')[0])); if (f === '/' || f === path.sep) f = '/index.html';
      const full = path.join(ROOT, f); if (!full.startsWith(ROOT)) { r.writeHead(403); return r.end(); }
      fs.readFile(full, (e, b) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': MIME[path.extname(full).slice(1)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); r.end(b); }); });
    srv.listen(0, '127.0.0.1', () => res(srv)); }); }

/* runs inside the page, before the app's scripts */
function initScript(cfg) {
  const calls = (window.__calls = { rpc: [], ev: [], funnel: [], ins: [], plug: [] });
  window.__cfg = cfg;
  window.__rcFail = !!cfg.rcFail;
  // "tomorrow" / "in 3 days": the clock runs ahead by what the test stored (survives a relaunch)
  { const skew = +(localStorage.getItem('__e2e_skew') || 0); if (skew) { const D = Date, now = () => D.now() + skew;
      const F = function (...a) { return new.target ? (a.length ? new D(...a) : new D(now())) : D(); }; F.prototype = D.prototype; F.now = now; F.parse = D.parse; F.UTC = D.UTC; window.Date = F; } }
  const user = { id: '00000000-0000-4000-8000-000000000001', email: 'new@user.test', created_at: new Date().toISOString(), user_metadata: cfg.name ? { full_name: cfg.name } : {}, app_metadata: { provider: cfg.os === 'ios' ? 'apple' : 'google' } };
  // the session and the database survive a relaunch (page reload), like the real phone
  const saved = k => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (_) { return null; } };
  if (saved('__e2e_user')) Object.assign(user, saved('__e2e_user'));
  let session = cfg.signedIn || saved('__e2e_sess') ? { user, access_token: 't' } : null, authCb = null;
  const keep = () => { try { localStorage.setItem('__e2e_sess', JSON.stringify(!!session)); localStorage.setItem('__e2e_user', JSON.stringify(user)); localStorage.setItem('__e2e_db', JSON.stringify(window.__db || {})); if (window.__plan) localStorage.setItem('__e2e_plan', JSON.stringify(window.__plan)); } catch (_) {} };
  if (saved('__e2e_plan')) window.__plan = saved('__e2e_plan');
  const ok = d => Promise.resolve({ data: d === undefined ? null : d, error: null });
  const plan = () => window.__plan || cfg.plan;
  const RPC = { signup_flow: () => (cfg.payFirst === 'none' ? null : { pay_first: !!cfg.payFirst, order: 'test', ...(cfg.skip === undefined ? {} : { skip: !!cfg.skip }) }), my_plan: () => plan(), mark_entered: () => ({ ok: true }), is_admin: () => false, grace_finish: () => ({ ok: false }), trial_recap: () => null };
  const DB = (window.__db = saved('__e2e_db') || JSON.parse(JSON.stringify(cfg.db || {}))); // a small in-memory database: what the app saves, it reads back (one user, so filters are not needed)
  function q(table) { // chainable query: every method returns the builder; awaiting it gives rows
    const st = { table, single: false, op: 'select' };
    const run = () => { const T = DB[table] || (DB[table] = []);
      if (st.op !== 'select') calls.ins.push({ table, op: st.op, row: st.row });
      if (table === 'app_events' && st.row) [].concat(st.row).forEach(r => calls.ev.push({ kind: r.kind, meta: r.meta }));
      if (st.op === 'insert') T.push(...[].concat(st.row));
      if (st.op === 'upsert') [].concat(st.row).forEach(r => { const i = T.findIndex(x => (r.id != null && x.id === r.id) || (r.id == null && r.user_id != null && x.user_id === r.user_id)); if (i >= 0) T[i] = { ...T[i], ...r }; else T.push(r); });
      if (st.op === 'delete' && st.eq) DB[table] = T.filter(x => !st.eq.every(([k, v]) => x[k] === v));
      if (st.op === 'update' && st.eq) T.forEach(x => { if (st.eq.every(([k, v]) => x[k] === v)) Object.assign(x, st.row); });
      if (st.op !== 'select') keep();
      const rows = st.op === 'select' || st.ret ? (st.op === 'select' ? T : [].concat(st.row)) : null;
      return { data: st.single ? (rows && rows[0]) || null : rows, error: null }; };
    const b = new Proxy(function () {}, {
      get(_, k) {
        if (k === 'then') return (res, rej) => Promise.resolve(run()).then(res, rej);
        if (k === 'maybeSingle' || k === 'single') return () => { st.single = true; return b; };
        if (k === 'insert' || k === 'upsert' || k === 'update' || k === 'delete') return row => { st.op = k; st.row = row; return b; };
        if (k === 'select') return () => { if (st.op !== 'select') st.ret = true; return b; };
        if (k === 'eq') return (c, v) => { (st.eq = st.eq || []).push([c, v]); return b; };
        return () => b;
      }, apply() { return b; },
    });
    return b;
  }
  const chan = new Proxy(function () {}, { get: (_, k) => (k === 'then' ? undefined : () => chan), apply: () => chan });
  const sb = {
    auth: {
      getSession: () => ok({ session }), getUser: () => ok({ user: session?.user || null }),
      onAuthStateChange: cb => { authCb = cb; return { data: { subscription: { unsubscribe() {} } } }; },
      signInWithIdToken: () => { session = { user, access_token: 't' }; keep(); setTimeout(() => authCb && authCb('SIGNED_IN', session), 0); return ok({ user, session }); },
      signInWithOAuth: () => ok({ url: 'https://accounts.google.test/o/oauth2' }), exchangeCodeForSession: () => { session = { user, access_token: 't' }; keep(); setTimeout(() => authCb && authCb('SIGNED_IN', session), 0); return ok({ session }); },
      updateUser: a => { Object.assign(user.user_metadata, a?.data || {}); keep(); return ok({ user }); },
      signOut: () => ok(null), signInWithOtp: () => ok(null), verifyOtp: () => ok(null), signUp: () => ok(null), signInWithPassword: () => ok(null), resetPasswordForEmail: () => ok(null),
    },
    rpc: (n, a) => { calls.rpc.push({ n, a }); if (n === 'log_event' || n === 'log_ev') calls.ev.push({ kind: a?.p_kind || a?.kind, meta: a?.p_meta || a?.meta }); if (n === 'log_funnel') calls.funnel.push({ kind: a?.p_kind, meta: a?.p_meta });
      return ok(RPC[n] ? RPC[n](a) : null); },
    from: q, functions: { invoke: (n, o) => { calls.rpc.push({ n: 'fn:' + n, a: o?.body }); return ok(null); } },
    channel: () => chan, removeChannel: () => {}, getChannels: () => [],
    storage: { from: () => ({ upload: () => ok(null), download: () => ok(null), list: () => ok([]), remove: () => ok(null), createSignedUrl: () => ok({ signedUrl: '' }), createSignedUrls: () => ok([]), getPublicUrl: () => ({ data: { publicUrl: '' } }) }) },
  };
  Object.defineProperty(window, 'supabase', { get: () => ({ createClient: () => sb }), set() {} });

  /* RevenueCat: monthly + yearly, each with the store's 7-day free trial */
  const tr = { price: 0, priceString: '₪0.00', periodUnit: 'WEEK', periodNumberOfUnits: 1, cycles: 1 };
  const pk = (id, type, pid, price) => ({ identifier: id, packageType: type, product: { identifier: pid, price, priceString: '₪' + price.toFixed(2), currencyCode: 'ILS', introPrice: tr, defaultOption: { freePhase: { billingPeriod: { unit: 'DAY', value: 7 } } } } });
  const pkgs = [pk('$rc_monthly', 'MONTHLY', 'premium_monthly', 39.9), pk('$rc_annual', 'ANNUAL', 'premium_yearly', 249.9)];
  const Purchases = {
    configure: async () => ({}), logIn: async () => ({}), syncPurchases: async () => { calls.plug.push({ p: 'Purchases.syncPurchases' }); calls.rpc.push({ n: 'plug:syncPurchases' }); return {}; }, getOfferings: async () => { if (window.__rcFail) throw new Error('offerings failed'); return { current: { availablePackages: pkgs }, all: {} }; },
    checkTrialOrIntroductoryPriceEligibility: async () => Object.fromEntries(pkgs.map(p => [p.product.identifier, { status: 2 }])),
    getCustomerInfo: async () => ({ customerInfo: { entitlements: { active: {} } } }), restorePurchases: async () => ({ customerInfo: { entitlements: { active: {} } } }),
    purchasePackage: async a => { calls.plug.push({ p: 'Purchases.purchasePackage', pkg: a?.aPackage?.identifier });
      if (window.__buy === 'cancel') { const e = new Error('cancelled'); e.userCancelled = true; throw e; }
      window.__plan = Object.assign({}, plan(), { status: 'approved', premium: true, lock: false, store_until: new Date(Date.now() + 7 * 864e5).toISOString(), until: new Date(Date.now() + 7 * 864e5).toISOString(), days_left: 7, store_renews: true, store_period: 'trial', store: 'app_store', paid: true });
      keep(); return { customerInfo: { entitlements: { active: { premium: { isActive: true, periodType: 'TRIAL' } } } } }; },
  };
  const SignInWithApple = { authorize: async () => ({ response: { identityToken: 'tok', givenName: cfg.appleName || '', familyName: '' } }) };
  const SocialLogin = { initialize: async () => ({}), login: async a => { calls.plug.push({ p: 'SocialLogin.login', o: a?.options });
    const m = cfg.google || 'ok'; // ok | reauth | cancel
    if (m === 'ok' || (m === 'bottom-fails' && a?.options?.style !== 'bottom')) return { result: { idToken: 'tok' } };
    throw new Error(m === 'cancel' ? 'Google Sign-In cancelled by user' : 'Google Sign-In failed: [16] Account reauth failed. The plugin cleared Credential'); } };
  const Browser = { open: async o => { calls.plug.push({ p: 'Browser.open', url: o?.url }); return {}; }, close: async () => ({}), addListener: async () => ({ remove() {} }) };
  const PushNotifications = { checkPermissions: async () => ({ receive: 'prompt' }), requestPermissions: async () => { calls.plug.push({ p: 'Push.request' }); return { receive: cfg.push || 'denied' }; }, register: async () => ({}), addListener: async () => ({ remove() {} }), removeAllListeners: async () => ({}) };
  const known = { Purchases, SignInWithApple, SocialLogin, Browser, PushNotifications };
  const generic = n => new Proxy({}, { get: (_, k) => (k === 'then' ? undefined : async (...a) => { calls.plug.push({ p: n + '.' + String(k) }); return {}; }) });
  const Plugins = new Proxy({}, { get: (_, n) => known[n] || (known[n] = generic(String(n))) });
  window.Capacitor = { isNativePlatform: () => true, getPlatform: () => cfg.os, Plugins, registerPlugin: n => Plugins[n], convertFileSrc: x => x };
}

async function launch(cfg = {}) {
  cfg = Object.assign({ os: 'ios', signedIn: false, plan: { status: 'expired', hard: true, premium: false, lock: true, free_tier: false, billing: true } }, cfg);
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ ...devices[cfg.os === 'ios' ? 'iPhone 13' : 'Pixel 7'], locale: 'he-IL' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e.message).slice(0, 300)));
  page.on('dialog', d => d.dismiss().catch(() => {}));
  const srv = await serve(), base = 'http://127.0.0.1:' + srv.address().port;
  // nothing leaves the machine: every request except the app's own files gets an empty answer
  await page.route(u => /^https?:/.test(u.href) && !u.href.startsWith(base), r => r.fulfill({ body: '', contentType: r.request().resourceType() === 'script' ? 'text/javascript' : 'text/plain' }));
  await page.addInitScript(initScript, cfg);
  await page.goto(base + '/index.html');
  await page.waitForFunction(() => typeof S !== 'undefined' && S.mode && S.mode !== 'boot', null, { timeout: 15000 });
  const t = {
    browser, page, errors, cfg,
    ev: (f, a) => page.evaluate(f, a), wait: ms => page.waitForTimeout(ms),
    calls: () => page.evaluate(() => window.__calls),
    events: async () => (await page.evaluate(() => window.__calls.ev)).map(e => e.kind),
    shot: n => page.screenshot({ path: path.join(cfg.out || '/tmp', n + '.png') }),
    // what is covering the app right now (anything a user would have to deal with before using the screen)
    overlays: () => page.evaluate(() => { const vis = e => e && !e.hidden && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden'; // not offsetParent: it is null for position:fixed layers
      const o = []; const push = (id, sel) => { const e = document.querySelector(sel); if (vis(e)) o.push({ id, acts: [...e.querySelectorAll('[data-act]')].filter(vis).map(b => b.dataset.act), text: (e.innerText || '').trim().slice(0, 70).replace(/\s+/g, ' ') }); };
      push('tour', '#tour'); push('sheet', '#sheet'); push('onbpost', '#onbpost'); push('instgate', '#instgate'); push('np', '#np'); push('wrap', '#wrap');
      return o; }),
    state: () => page.evaluate(() => ({ mode: S.mode, tab: S.tab, locked: !!S.locked, preview: typeof isPreview === 'function' && isPreview(), onb: typeof ONB !== 'undefined' && ONB ? ONB_STEPS[ONB.s] + (ONB.post ? '/' + ONB.post : '') : null, user: !!S.user })),
    tap: async sel => { const l = page.locator(sel).first(); await l.scrollIntoViewIfNeeded().catch(() => {}); await l.click({ timeout: 4000 }); await page.waitForTimeout(350); },
    close: async () => { await browser.close(); srv.close(); },
    // close the app and open it again, optionally some days later
    relaunch: async (days = 0) => { if (days) await page.evaluate(ms => localStorage.setItem('__e2e_skew', String(+(localStorage.getItem('__e2e_skew') || 0) + ms)), days * 864e5);
      await page.reload(); await page.waitForFunction(() => typeof S !== 'undefined' && S.mode && S.mode !== 'boot', null, { timeout: 15000 }); await page.waitForTimeout(1500); },
  };
  // the questionnaire, answered the way a user would: type a name, pick an option, press "next"; stops at the sign-in screen
  t.walkOnboarding = async () => { let last = '', k = 0;
    for (let i = 0; i < 120; i++) { const st = await t.state(); if (['trial', 'pay', 'save'].includes(st.onb) || st.user) return st; /* the questions end where the reminder / paywall / sign-in begins */ const key = st.mode + st.onb; k = key === last ? k + 1 : 0; last = key;
      if (k > 25) throw new Error('onboarding stuck at ' + st.onb);
      await page.evaluate(() => { document.querySelectorAll('input[type=text],input:not([type])').forEach(i => { if (i.offsetParent !== null && !i.value) { i.value = 'דני'; i.dispatchEvent(new Event('input', { bubbles: true })); } }); });
      await page.waitForTimeout(100);
      const did = await page.evaluate(k => { const B = [...document.querySelectorAll('[data-act]')].filter(b => b.offsetParent !== null && !b.disabled);
        const fwd = B.find(b => /^(onb-next|onb-hqnext)/.test(b.dataset.act)); if (fwd) { fwd.click(); return 1; }
        const P = B.filter(b => /^onb-/.test(b.dataset.act) && !/back|skip|lang|login|have/.test(b.dataset.act)); const pick = P[k % Math.max(1, P.length)]; if (pick) { pick.click(); return 1; } return 0; }, k);
      await page.waitForTimeout(did ? 300 : 1200); }
    throw new Error('onboarding did not reach sign-in'); };
  // deal with whatever the app opens on its own, the way a user would (next / skip / later / close), and report what it was.
  // An overlay that cannot be dismissed, or whose buttons open the plans, is a failure the caller sees in `stuck`.
  t.clearOverlays = async (maxMs = 14000) => { const seen = [], stuck = []; const t0 = Date.now(); let quiet = 0;
    while (Date.now() - t0 < maxMs && quiet < 5) { const o = (await t.overlays())[0];
      if (!o) { quiet++; await page.waitForTimeout(700); continue; } quiet = 0;
      const sig = o.id + ':' + o.text; seen.push({ id: o.id, text: o.text, acts: o.acts });
      const pref = [/^tour-next$/, /^tour-skip$/, /later|skip|close|no$|dismiss|-x$/, /./];
      const act = pref.map(r => o.acts.find(a => r.test(a))).find(Boolean);
      if (!act) { stuck.push({ ...o, why: 'no button' }); break; }
      await page.evaluate(({ id, act }) => { const e = document.querySelector('#' + id); const b = [...e.querySelectorAll('[data-act]')].find(b => b.dataset.act === act && b.getClientRects().length); b && b.click(); }, { id: o.id, act });
      await page.waitForTimeout(600);
      const o2 = (await t.overlays())[0];
      if (o2 && o2.id + ':' + o2.text === sig) { stuck.push({ ...o, why: 'pressing "' + act + '" changed nothing' }); break; }
      if (o.id !== 'sheet' && o2 && o2.id === 'sheet' && /plan|pay|rc-/.test(o2.acts.join(' ')) && !/pay|plan/.test(act)) { stuck.push({ ...o, why: 'pressing "' + act + '" opened the plans' }); break; }
      if (seen.length > 40) { stuck.push({ ...o, why: 'overlays never end' }); break; } }
    return { seen, stuck }; };
  return t;
}

/* tiny assertion collector: a run reports every failure, not only the first */
function checker(name) { const fails = []; let n = 0;
  return { ok(c, msg) { n++; if (!c) { fails.push(msg); console.log('  ✗ ' + msg); } else console.log('  ✓ ' + msg); return !!c; },
    count: () => n,
    done() { console.log(`${fails.length ? 'FAIL' : 'PASS'} ${name}: ${n - fails.length}/${n}`); return fails; } }; }

module.exports = { launch, checker, ROOT };
