// New-user journeys, end to end. Run: node tools/tests/e2e/signup.test.js [outDir]
const { launch, checker } = require('./lib.js');
const OUT = process.argv[2] || '/tmp';
const TABS = ['home', 'train', 'food', 'track', 'social'];
const all = [];

async function toPaywall(t, c, how) {
  const st = await t.walkOnboarding(); c.ok(st.onb === 'save', 'questionnaire ends at the sign-in screen');
  await t.tap(`[data-act="${how}"]`); await t.wait(1800);
  let s = await t.state(); c.ok(s.user, 'signed in'); return s;
}

// after sign-in: the trial-reminder / notifications screens, pressed through until the paywall
async function toPay(t) { for (let i = 0; i < 6; i++) { const st = await t.state(); if (/\/pay$/.test(st.onb || '')) return st;
    await t.ev(() => { const e = document.querySelector('#onbpost'); const B = [...(e?.querySelectorAll('[data-act]') || [])].filter(b => b.getClientRects().length > 0 && !b.disabled); (B.find(b => /next|cont|notif|ok|go/.test(b.dataset.act)) || B[0])?.click(); }); await t.wait(1200); }
  return t.state(); }
async function toPreview(t, c, how = 'nat-apple') { await toPaywall(t, c, how); const s = await toPay(t); c.ok(/\/pay$/.test(s.onb || ''), 'reaches the paywall'); await t.tap('.pay-later'); await t.wait(2500); }

async function previewChecks(t, c, tag) {
  let s = await t.state();
  c.ok(s.mode === 'app' && s.preview, `in the app, in preview (mode=${s.mode} preview=${s.preview})`);
  const o = await t.clearOverlays(); await t.shot(tag + '-preview-home');
  console.log('    overlays met:', o.seen.map(x => x.id + '[' + x.text.slice(0, 30) + ']').join(' → ') || 'none');
  c.ok(!o.stuck.length, 'everything the app opened by itself could be dismissed' + (o.stuck.length ? ' — STUCK: ' + JSON.stringify(o.stuck[0]) : ''));
  if (tag !== 'return') c.ok(!o.seen.some(x => /איך קוראים לך/.test(x.text)), 'the name is not asked again (the questionnaire already has it)');
  c.ok(await t.ev(() => !!String(S.user?.user_metadata?.full_name || '').trim()), 'the name from the questionnaire is saved on the account');
  c.ok(!(await t.overlays()).length, 'nothing covers the app afterwards');
  const tabs = await t.ev(() => [...document.querySelectorAll('[data-act="tab"],[data-tab]')].filter(b => b.getClientRects().length > 0).map(b => b.dataset.tab || b.dataset.v));
  for (const tab of [...new Set(tabs)].filter(Boolean)) {
    await t.ev(tab => { const b = [...document.querySelectorAll('[data-act="tab"],[data-tab]')].find(b => (b.dataset.tab || b.dataset.v) === tab && b.getClientRects().length > 0); b.click(); }, tab); await t.wait(700);
    const r = await t.ev(() => ({ tab: S.tab, len: (document.querySelector('#view')?.innerText || '').trim().length, bar: !!document.querySelector('.lockbar.pv'), sheet: !document.querySelector('#sheet').hidden }));
    c.ok(r.tab === tab && r.len > 40 && !r.sheet, `tab "${tab}" opens and shows content (${r.len} chars)${r.sheet ? ' — a sheet opened instead' : ''}`);
    if (r.sheet) await t.ev(() => closeSheet());
    const ot = await t.clearOverlays(5000); if (ot.seen.length) console.log(`    on "${tab}":`, ot.seen.map(x => x.id + '[' + x.text.slice(0, 30) + ']').join(' → '));
    c.ok(!ot.stuck.length, `what opens on "${tab}" can be dismissed` + (ot.stuck.length ? ' — STUCK: ' + JSON.stringify(ot.stuck[0]) : ''));
    await t.shot(tag + '-preview-' + tab);
  }
  // any real action → the plans, with a way to buy and a way back
  await t.ev(() => { S.tab = 'home'; render(); }); await t.wait(400);
  const act = await t.ev(() => { const b = [...document.querySelectorAll('#view [data-act]')].find(x => x.getClientRects().length && !LOCK_OK.test(x.dataset.act) && x.dataset.act !== 'tab'); b?.click(); return b?.dataset.act; });
  await t.wait(600); const sh = (await t.overlays()).find(x => x.id === 'sheet');
  c.ok(!!sh, `an action ("${act}") opens the plans`); await t.shot(tag + '-preview-plans');
  const info = await t.ev(() => { const e = document.querySelector('#sheet'); return { txt: e.innerText.replace(/\s+/g, ' ').slice(0, 400), buy: [...e.querySelectorAll('[data-act]')].map(b => b.dataset.act) }; });
  console.log('    plans sheet:', info.txt.slice(0, 160), '| acts:', [...new Set(info.buy)].join(','));
  const blocked = await t.ev(() => [...new Set([...document.querySelectorAll('#sheet [data-act]')].map(b => b.dataset.act))].filter(a => !LOCK_OK.test(a)));
  c.ok(!blocked.length, 'every button inside the plans sheet works in preview' + (blocked.length ? ' — blocked: ' + blocked.join(', ') : ''));
  c.ok(/39\.90/.test(info.txt) && /249\.90/.test(info.txt), 'both prices are shown');
  c.ok(/7 ימים חינם|7 ימי/.test(info.txt), 'the 7 free days are stated');
  return info;
}

async function buyFromSheet(t, c) {
  const before = (await t.calls()).plug.filter(x => x.p === 'Purchases.purchasePackage').length;
  const cta = await t.ev(() => { const e = document.querySelector('#sheet'); const b = [...e.querySelectorAll('[data-act]')].find(b => /^(rc-buy|pay-go|nc-buy|store-buy|rc-)/.test(b.dataset.act) && b.getClientRects().length > 0 && !/restore|manage/.test(b.dataset.act)); b?.click(); return b ? b.dataset.act + ':' + b.innerText.trim().slice(0, 40) : null; });
  await t.wait(2500);
  const after = (await t.calls()).plug.filter(x => x.p === 'Purchases.purchasePackage');
  c.ok(!!cta, 'the plans sheet has a button that starts the trial (' + cta + ')');
  c.ok(after.length === before + 1, 'pressing it opens the store purchase');
  const s = await t.state(); c.ok(!s.locked && s.mode === 'app', `after the purchase the app is open and unlocked (mode=${s.mode} locked=${s.locked})`);
  const o = await t.clearOverlays(9000); c.ok(!o.stuck.length, 'after the purchase nothing is stuck' + (o.stuck.length ? ' — ' + JSON.stringify(o.stuck[0]) : ''));
}

async function scenario(name, cfg, fn) {
  if (process.env.ONLY && !new RegExp(process.env.ONLY).test(name)) return;
  console.log('\n■ ' + name); const c = checker(name); let t;
  // the order comes from the server; a scenario that does not say otherwise tests sign-in first
  try { t = await launch({ out: OUT, payFirst: false, ...cfg }); await t.wait(1200); await fn(t, c);
    c.ok(c.count() > 0, 'the scenario ran its checks');
    c.ok(!t.errors.length, 'no JavaScript errors' + (t.errors.length ? ': ' + t.errors.slice(0, 3).join(' | ') : '')); }
  catch (e) { c.ok(false, 'crashed: ' + String(e.message).slice(0, 300)); try { await t?.shot('crash-' + name.replace(/\W+/g, '_')); console.log('    state', JSON.stringify(await t.state()), JSON.stringify(await t.overlays()).slice(0, 400)); } catch (_) {} }
  finally { await t?.close().catch(() => {}); }
  all.push([name, c.done()]);
}

(async () => {
  await scenario('iPhone · Apple sign-in · not now → preview → buys from the plans', { os: 'ios' }, async (t, c) => {
    await toPaywall(t, c, 'nat-apple');
    let s = await t.state(), o = await t.overlays(); await t.shot('ios-1-after-signin');
    c.ok(o.some(x => x.id === 'onbpost'), `a post-sign-in screen is shown (${s.onb}; ${o.map(x => x.id + ':' + x.text.slice(0, 40)).join(' / ')})`);
    // walk the post-sign-in screens (trial reminder / notifications) until the paywall
    for (let i = 0; i < 6; i++) { const st = await t.state(); if (/\/pay$/.test(st.onb || '')) break;
      const a = await t.ev(() => { const e = document.querySelector('#onbpost'); const B = [...(e?.querySelectorAll('[data-act]') || [])].filter(b => b.getClientRects().length > 0 && !b.disabled); const b = B.find(b => /next|cont|notif|ok|go/.test(b.dataset.act)) || B[0]; b?.click(); return b?.dataset.act; });
      console.log('    post screen', st.onb, '→ pressed', a); await t.wait(1200); }
    s = await t.state(); await t.shot('ios-2-paywall');
    c.ok(/\/pay$/.test(s.onb || ''), 'the paywall is shown after the reminder screen (' + s.onb + ')');
    const pw = await t.ev(() => { const e = document.querySelector('#onbpost'); return { cards: e.querySelectorAll('.nc-pl').length, later: !!e.querySelector('.pay-later'), txt: e.innerText.replace(/\s+/g, ' ').slice(0, 500), acts: [...new Set([...e.querySelectorAll('[data-act]')].map(b => b.dataset.act))] }; });
    console.log('    paywall:', pw.txt.slice(0, 220), '| acts:', pw.acts.join(','));
    c.ok(pw.cards === 2, 'two plan cards'); c.ok(pw.later, '"not now" is there'); c.ok(/להתחיל 7 ימים חינם/.test(pw.txt), 'the button says "start 7 days free"');
    await t.tap('.pay-later'); await t.wait(2500);
    await previewChecks(t, c, 'ios'); await buyFromSheet(t, c);
    const ev = await t.events(); console.log('    events:', ev.join(' > '));
    c.ok(ev.includes('pay_later') && ev.includes('store_buy_ok'), 'the funnel events were logged (pay_later, store_buy_ok)');
  });

  await scenario('iPhone · buys at the signup paywall', { os: 'ios', appleName: 'דני' }, async (t, c) => {
    await toPaywall(t, c, 'nat-apple');
    for (let i = 0; i < 6; i++) { const st = await t.state(); if (/\/pay$/.test(st.onb || '')) break; await t.ev(() => { const e = document.querySelector('#onbpost'); const B = [...(e?.querySelectorAll('[data-act]') || [])].filter(b => b.getClientRects().length > 0 && !b.disabled); (B.find(b => /next|cont|notif|ok|go/.test(b.dataset.act)) || B[0])?.click(); }); await t.wait(1200); }
    const cta = await t.ev(() => { const e = document.querySelector('#onbpost'); const b = [...e.querySelectorAll('[data-act]')].find(b => /להתחיל 7 ימים חינם/.test(b.innerText) && b.getClientRects().length > 0); b?.click(); return b?.dataset.act; });
    await t.wait(3000); c.ok(!!cta, 'the trial button exists (' + cta + ')');
    c.ok((await t.calls()).plug.some(x => x.p === 'Purchases.purchasePackage'), 'it opens the store purchase');
    const s = await t.state(); c.ok(s.mode === 'app' && !s.locked, `enters the app unlocked (mode=${s.mode} locked=${s.locked} onb=${s.onb})`);
    const o = await t.clearOverlays(); console.log('    overlays met:', o.seen.map(x => x.id + '[' + x.text.slice(0, 30) + ']').join(' → ') || 'none');
    c.ok(!o.stuck.length, 'tour and prompts can all be dismissed' + (o.stuck.length ? ' — ' + JSON.stringify(o.stuck[0]) : '')); await t.shot('ios-paid-home');
    c.ok(!(await t.ev(() => !!document.querySelector('.lockbar'))), 'no lock bar for a subscriber');
  });

  await scenario('iPhone · cancels the store sheet at the paywall, then not now', { os: 'ios' }, async (t, c) => {
    await toPaywall(t, c, 'nat-apple'); await t.ev(() => { window.__buy = 'cancel'; });
    for (let i = 0; i < 6; i++) { const st = await t.state(); if (/\/pay$/.test(st.onb || '')) break; await t.ev(() => { const e = document.querySelector('#onbpost'); const B = [...(e?.querySelectorAll('[data-act]') || [])].filter(b => b.getClientRects().length > 0 && !b.disabled); (B.find(b => /next|cont|notif|ok|go/.test(b.dataset.act)) || B[0])?.click(); }); await t.wait(1200); }
    await t.ev(() => { const e = document.querySelector('#onbpost'); [...e.querySelectorAll('[data-act]')].find(b => /להתחיל 7 ימים חינם/.test(b.innerText))?.click(); }); await t.wait(2000);
    let s = await t.state(); c.ok(/\/pay$/.test(s.onb || ''), 'after cancelling the store sheet the paywall is still there (' + s.onb + ')');
    c.ok(await t.ev(() => { const b = document.querySelector('#onbpost .pay-later'); return !!b && b.getClientRects().length > 0; }), '"not now" still works after a cancel');
    await t.tap('.pay-later'); await t.wait(2500); s = await t.state(); c.ok(s.preview && s.mode === 'app', 'preview opens');
    const o = await t.clearOverlays(); c.ok(!o.stuck.length, 'nothing stuck' + (o.stuck.length ? ' — ' + JSON.stringify(o.stuck[0]) : ''));
  });

  for (const [g, label, expect] of [['ok', 'Google sheet works', 'native'], ['bottom-fails', 'bottom sheet fails, full sheet works', 'native'], ['reauth', 'both Google sheets fail [16]', 'browser'], ['cancel', 'Google answers "cancelled"', 'browser']])
    await scenario('Android · ' + label, { os: 'android', google: g }, async (t, c) => {
      const st = await t.walkOnboarding(); c.ok(st.onb === 'save', 'questionnaire ends at the sign-in screen');
      const acts = await t.ev(() => [...document.querySelectorAll('[data-act]')].filter(b => b.getClientRects().length > 0).map(b => b.dataset.act)); console.log('    sign-in buttons:', acts.join(','));
      await t.tap('[data-act="nat-google"]'); await t.wait(2000);
      const calls = await t.calls(), s = await t.state(); const opened = calls.plug.some(x => x.p === 'Browser.open');
      console.log('    plugin calls:', calls.plug.filter(x => /SocialLogin|Browser/.test(x.p)).map(x => x.p + (x.o ? JSON.stringify(x.o) : '')).join(' → '));
      if (expect === 'native') { c.ok(s.user, 'signed in through Google\'s own sheet'); c.ok(!opened, 'the browser did not open'); }
      else { c.ok(opened, 'the browser sign-in opened (the button never does nothing)'); c.ok(calls.funnel.some(e => e.kind === 'login_fail'), 'the failure was logged');
        // the user comes back from the browser with a code
        await t.ev(() => natAuthUrl(NAT_CB + '?code=abc')); await t.wait(2000); c.ok((await t.state()).user, 'coming back from the browser signs the user in'); }
      if ((await t.state()).user) { for (let i = 0; i < 6; i++) { const x = await t.state(); if (/\/pay$/.test(x.onb || '')) break; await t.ev(() => { const e = document.querySelector('#onbpost'); const B = [...(e?.querySelectorAll('[data-act]') || [])].filter(b => b.getClientRects().length > 0 && !b.disabled); (B.find(b => /next|cont|notif|ok|go/.test(b.dataset.act)) || B[0])?.click(); }); await t.wait(1200); }
        const x = await t.state(); c.ok(/\/pay$/.test(x.onb || ''), 'reaches the paywall (' + x.onb + ')'); await t.shot('android-' + g + '-paywall');
        if (g === 'ok') { await t.tap('.pay-later'); await t.wait(2500); await previewChecks(t, c, 'android'); await buyFromSheet(t, c); } }
    });

  await scenario('Preview user closes the app and comes back: next day, then 3 days later', { os: 'ios' }, async (t, c) => {
    await toPreview(t, c); let o = await t.clearOverlays(); c.ok(!o.stuck.length, 'first visit: nothing stuck');
    for (const d of [1, 3]) { await t.relaunch(d); let s = await t.state(); await t.shot('back-day' + d);
      const acts = await t.ev(() => [...new Set([...document.querySelectorAll('[data-act]')].filter(b => b.getClientRects().length > 0).map(b => b.dataset.act))]);
      c.ok(s.mode === 'paywall' || s.preview, `+${d}d: lands on the plans or in the preview (mode=${s.mode})`);
      if (s.mode === 'paywall') { c.ok(acts.includes('rc-buy'), `+${d}d: the plans screen can start the trial`); const way = acts.includes('onb-paylater') ? 'onb-paylater' : 'lock-view'; c.ok(acts.includes(way), `+${d}d: and there is a way to look around (${way})`);
        await t.tap(`[data-act="${way}"]`); await t.wait(2500); }
      s = await t.state(); c.ok(s.mode === 'app' && s.preview, `+${d}d: the preview opens (mode=${s.mode} preview=${s.preview} onb=${s.onb})`);
      o = await t.clearOverlays(); console.log(`    +${d}d overlays:`, o.seen.map(x => x.id + '[' + x.text.slice(0, 28) + ']').join(' → ') || 'none');
      c.ok(!o.stuck.length, `+${d}d: whatever opened could be dismissed` + (o.stuck.length ? ' — STUCK: ' + JSON.stringify(o.stuck[0]) : ''));
      const r = await t.ev(() => ({ tpl: S.templates.length, home: (document.querySelector('#view')?.innerText || '').length })); c.ok(r.tpl > 0 && r.home > 100, `+${d}d: the plan is there (${r.tpl} workouts)`); }
  });

  await scenario('Signed in on a fresh install with no plan (questionnaire inside the preview)', { os: 'ios', signedIn: true }, async (t, c) => {
    await t.wait(2000); let s = await t.state(); c.ok(s.mode === 'paywall', 'lands on the plans (mode=' + s.mode + ')');
    await t.tap('[data-act="onb-paylater"]'); await t.wait(2500);
    let o = await t.overlays(); console.log('    after "not now":', JSON.stringify(await t.state()), o.map(x => x.id + '[' + x.text.slice(0, 40) + ']').join(' / '));
    c.ok(o.some(x => x.id === 'onbpost') && !o.some(x => x.id === 'sheet'), 'the questionnaire opens, with no second "what is your name" window on top of it');
    // answer the questionnaire the app insists on
    let last = '', k = 0;
    for (let i = 0; i < 140; i++) { const st = await t.state(); const ov = await t.overlays(); if (!ov.some(x => x.id === 'onbpost')) break; const key = st.onb + ov[0].text.slice(0, 20); k = key === last ? k + 1 : 0; last = key; if (k > 25) break;
      await t.ev(() => { document.querySelectorAll('#onbpost input[type=text],#onbpost input:not([type]),#sheet input[type=text]').forEach(i => { if (i.getClientRects().length && !i.value) { i.value = 'דני'; i.dispatchEvent(new Event('input', { bubbles: true })); } }); });
      const did = await t.ev(k => { const L = document.querySelector('#sheet:not([hidden])') && document.querySelector('#sheet').getClientRects().length ? document.querySelector('#sheet') : document.querySelector('#onbpost');
        const B = [...L.querySelectorAll('[data-act]')].filter(b => b.getClientRects().length > 0 && !b.disabled);
        const fwd = B.find(b => /^(onb-next|onb-hqnext|onb-go|onb-close|onb-trialok|g-name-next|save-name|sheet-close)/.test(b.dataset.act)); if (fwd) { fwd.click(); return fwd.dataset.act; }
        const P = B.filter(b => !/back|skip|lang|login|have|logout/.test(b.dataset.act)); const pick = P[k % Math.max(1, P.length)]; if (pick) { pick.click(); return pick.dataset.act; } return 0; }, k);
      await t.wait(did ? 300 : 1200); }
    s = await t.state(); o = await t.overlays(); await t.shot('forced-end');
    const r = await t.ev(() => ({ tpl: S.templates.length, kcal: S.settings.kcalT }));
    c.ok(k <= 25, 'the questionnaire can be answered to the end inside the preview' + (k > 25 ? ` — stuck at ${s.onb}: ${JSON.stringify(o).slice(0, 300)}` : ''));
    c.ok(r.tpl > 0, `it built the plan (${r.tpl} workouts, ${r.kcal} kcal)`);
    o = await t.clearOverlays(); c.ok(!o.stuck.length, 'and afterwards nothing is stuck' + (o.stuck.length ? ' — ' + JSON.stringify(o.stuck[0]) : ''));
    s = await t.state(); c.ok(s.mode === 'app' && s.preview, `still in the preview (mode=${s.mode} preview=${s.preview})`);
  });

  await scenario('Every prompt the app raises by itself works in the preview', { os: 'ios' }, async (t, c) => {
    await toPreview(t, c); await t.clearOverlays();
    const openers = ['openSetupOnboard', 'openNotifOnboard', 'openStartSheet', 'openGenderSheet', 'askName', 'notifAsk', 'openLookSheet'];
    for (const f of openers) { const acts = await t.ev(f => { closeSheet(); let fn; try { fn = eval(f); } catch (_) { return null; } if (typeof fn !== 'function') return null; fn(true);
        const e = document.querySelector('#sheet'); return e.hidden ? [] : [...new Set([...e.querySelectorAll('[data-act]')].map(b => b.dataset.act))]; }, f);
      if (!acts) { console.log('    (no such prompt: ' + f + ')'); continue; } if (!acts.length) { console.log('    (' + f + ' did not open here)'); continue; }
      for (const a of acts) { if (a === 'start-own') continue; /* starts a free workout: a real action, so the plans open — covered by the last check */ const res = await t.ev(({ f, a }) => { closeSheet(); eval(f)(true); const e = document.querySelector('#sheet'); const b = [...e.querySelectorAll('[data-act]')].find(b => b.dataset.act === a); const n0 = window.__calls.ev.filter(x => x.kind === 'preview_tap').length; b.click();
            return new Promise(r => setTimeout(() => r({ blocked: window.__calls.ev.filter(x => x.kind === 'preview_tap').length > n0 }), 250)); }, { f, a });
        c.ok(!res.blocked, `${f}: "${a}" works`); await t.ev(() => { closeSheet(); document.querySelector('#tour')?.remove(); TOUR.on = false; }); await t.wait(150);
        if ((await t.state()).mode !== 'app') { await t.ev(() => { S.mode = 'app'; render(); }); } } }
    const s = await t.state(); c.ok(s.preview, 'still locked afterwards (the preview did not open the app up)');
    const act = await t.ev(() => { closeSheet(); S.tab = 'home'; render(); const b = [...document.querySelectorAll('#view [data-act]')].find(x => x.getClientRects().length && !LOCK_OK.test(x.dataset.act)); b?.click(); return b?.dataset.act; });
    await t.wait(400); c.ok((await t.overlays()).some(x => x.id === 'sheet' && x.acts.includes('rc-buy')), `a real action ("${act}") still opens the plans`);
  });

  const T0 = Date.now() - 40 * 864e5;
  const seeded = { templates: [{ id: 't1', name: 'A — דחיפה', ord: 0, ex: [{ n: 'לחיצת חזה במוט', m: 'chest', s: 3, reps: '8-12' }] }],
    workouts: [0, 3, 7, 10].map(d => ({ id: 'w' + d, name: 'A — דחיפה', start_ts: T0 + d * 864e5, end_ts: T0 + d * 864e5 + 36e5, ex: [{ n: 'לחיצת חזה במוט', m: 'chest', t: 's', sets: [{ w: 60, r: 8 }, { w: 60, r: 8 }] }] })),
    settings: [{ user_id: '00000000-0000-4000-8000-000000000001', rest: 90, active: null, prefs: { g: 'm', kcalT: 2400, protT: 150, tourDone: 1, toursSeen: { home: 1, train: 1, food: 1, track: 1 }, lang: 'he' } }] };
  await scenario('Former subscriber whose plan ended: view-only stays view-only', { os: 'ios', signedIn: true, name: 'דני', db: seeded, plan: { status: 'expired', hard: false, premium: false, lock: true, free_tier: false, billing: true, paid: true, store_until: new Date(Date.now() - 5 * 864e5).toISOString() } }, async (t, c) => {
    await t.wait(2000); let s = await t.state(); c.ok(s.mode === 'paywall', 'lands on the plans (mode=' + s.mode + ')');
    const acts = await t.ev(() => [...new Set([...document.querySelectorAll('[data-act]')].filter(b => b.getClientRects().length > 0).map(b => b.dataset.act))]); console.log('    acts:', acts.join(','));
    c.ok(acts.includes('rc-buy'), 'can renew'); c.ok(acts.includes('lock-view'), '"view my data" is offered');
    await t.tap('[data-act="lock-view"]'); await t.wait(2500); s = await t.state();
    c.ok(s.mode === 'app' && s.locked && !s.preview, `view-only, not preview (locked=${s.locked} preview=${s.preview})`);
    const o = await t.clearOverlays(8000); c.ok(!o.stuck.length, 'nothing stuck' + (o.stuck.length ? ' — ' + JSON.stringify(o.stuck[0]) : ''));
    await t.shot('former-view');
    const r = await t.ev(() => ['go', 'pb-open', 'add-meal', 'tour-next-fake', 'start-own'].map(a => { const b = document.createElement('button'); b.dataset.act = a; document.querySelector('#view').appendChild(b); handleAct(b, null); b.remove(); return { a, sheet: !document.querySelector('#sheet').hidden, active: !!S.active, mode: S.mode }; }));
    c.ok(r.every(x => !x.sheet && !x.active && x.mode === 'app'), 'real actions are refused with a short notice, nothing opens (' + r.map(x => x.a).join(', ') + ')');
    c.ok(await t.ev(() => /צפייה בלבד/.test(document.body.innerText)), 'the notice says "view only"');
    c.ok(await t.ev(() => S.workouts.length === 4), 'their history is there to look at');
  });

  await scenario('Subscriber in a workout: add a set, remove it', { os: 'ios', appleName: 'דני' }, async (t, c) => {
    await toPaywall(t, c, 'nat-apple'); await toPay(t);
    await t.ev(() => { [...document.querySelectorAll('#onbpost [data-act]')].find(b => /להתחיל 7 ימים חינם/.test(b.innerText))?.click(); }); await t.wait(3000);
    await t.clearOverlays(); let s = await t.state(); c.ok(s.mode === 'app' && !s.locked, 'in the app, unlocked');
    const started = await t.ev(() => { const tp = S.templates[0]; if (!tp) return null; startWorkout(tp.name, tp.id); return tp.name; }); await t.wait(1500); await t.clearOverlays(6000);
    c.ok(!!started && await t.ev(() => !!S.active), 'a workout started (' + started + ')'); await t.ev(() => { S.tab = 'train'; render(); }); await t.wait(500); await t.shot('workout-1');
    const ei = await t.ev(() => S.active.ex.findIndex(e => e.t === 's')); const n0 = await t.ev(ei => S.active.ex[ei].sets.length, ei);
    c.ok(await t.ev(ei => !!document.querySelector(`[data-act="add-set"][data-ei="${ei}"]`), ei), 'the "+ set" button is on the open exercise');
    c.ok(n0 < 2 || await t.ev(ei => !!document.querySelector(`[data-act="rm-set"][data-ei="${ei}"]`), ei), `"− set" is offered when there are ${n0} sets`);
    await t.ev(ei => document.querySelector(`[data-act="add-set"][data-ei="${ei}"]`).click(), ei); await t.wait(300);
    c.ok(await t.ev(ei => S.active.ex[ei].sets.length, ei) === n0 + 1, '"+ set" adds one'); await t.shot('workout-2-added');
    await t.ev(ei => document.querySelector(`[data-act="rm-set"][data-ei="${ei}"]`).click(), ei); await t.wait(300);
    c.ok(await t.ev(ei => S.active.ex[ei].sets.length, ei) === n0, '"− set" removes it');
    // never the last set, never a set that was done
    await t.ev(ei => { const e = S.active.ex[ei]; e.sets.length = 1; render(); }, ei); await t.wait(200);
    c.ok(!(await t.ev(ei => !!document.querySelector(`[data-act="rm-set"][data-ei="${ei}"]`), ei)), 'no "− set" when one set is left');
    await t.ev(ei => { const e = S.active.ex[ei]; e.sets.push({ w: 50, r: 8, done: true }); render(); }, ei); await t.wait(200);
    c.ok(!(await t.ev(ei => !!document.querySelector(`[data-act="rm-set"][data-ei="${ei}"]`), ei)), 'no "− set" when the last set is already done');
    const kept = await t.ev(ei => { const b = document.createElement('button'); b.dataset.act = 'rm-set'; b.dataset.ei = ei; handleAct(b, null); return S.active.ex[ei].sets.length; }, ei);
    c.ok(kept === 2, 'even a forged tap cannot remove a set that was done');
  });

  await scenario('Coach: the light week waits a week after a light week of training', { os: 'ios', appleName: 'דני' }, async (t, c) => {
    await toPaywall(t, c, 'nat-apple'); await toPay(t);
    await t.ev(() => { [...document.querySelectorAll('#onbpost [data-act]')].find(b => /להתחיל 7 ימים חינם/.test(b.innerText))?.click(); }); await t.wait(3000); await t.clearOverlays();
    const run = (perWeek, lastWeek) => t.ev(({ perWeek, lastWeek }) => { const DAY = 864e5, now = Date.now(), c = coachCfg(); const start = new Date(now - (5 * 7 + 2) * DAY).setHours(0, 0, 0, 0); // week 6 of 6, day 3
        Object.assign(c, { start, n: 1, weeks: 6, dlPush: null, dlP: null, dlE: null, pz: null, ret: null, skipDl: null, back: null });
        const W = []; const add = ts => W.push({ id: 'w' + ts, name: 'A', start: ts, end: ts + 36e5, ex: [{ n: 'לחיצת חזה במוט', m: 'chest', t: 's', sets: [{ w: 60, r: 8 }] }] });
        for (let w = 0; w < 4; w++) for (let i = 0; i < perWeek; i++) add(start + w * 7 * DAY + i * 2 * DAY + 10 * 36e5);
        for (let i = 0; i < lastWeek; i++) add(start + 4 * 7 * DAY + (3 + i) * DAY + 10 * 36e5); // Wed.. of last week: less than 7 days ago, so the block is not paused
        S.workouts = W; const before = blockInfo(), ctx = coachCtx(), after = blockInfo(); return { before: before.wk, deloadBefore: before.deload, deload: ctx.deload, wk: after.wk, line: coachWeekLine(after), again: coachCtx().deload, dlP: coachCfg().dlP }; }, { perWeek, lastWeek });
    let r = await run(3, 1); console.log('    3/week then 1:', JSON.stringify(r));
    c.ok(r.deloadBefore && !r.deload && r.wk === 5, 'trained 3 a week, last week only 1 → the light week moves back a week');
    c.ok(/דחינו את השבוע הקל/.test(r.line) && /אימון אחד/.test(r.line) && /3/.test(r.line), 'and the coach says why, with the real numbers, in correct Hebrew');
    r = await run(3, 3); console.log('    3/week then 3:', JSON.stringify(r)); c.ok(r.deload && r.wk === 6, 'a full last week → light week as planned');
    r = await run(3, 2); console.log('    3/week then 2:', JSON.stringify(r)); c.ok(r.deload, 'one missed workout (2 of 3) → light week as planned');
    r = await run(1, 0); console.log('    1/week then 0:', JSON.stringify(r)); c.ok(r.deload || r.wk !== 6, 'someone who always trains once a week is not pushed forever');
    // only once per block: a week later it is the light week even if that week was light too
    const twice = await t.ev(() => { const DAY = 864e5, c = coachCfg(); const s0 = c.start; c.dlPush = c.n; c.start = Date.now() - (5 * 7 + 2) * DAY; S.workouts = S.workouts.slice(0, 12); const x = coachCtx().deload; c.start = s0; return x; });
    c.ok(twice, 'pushed once per block only');
  });


  // ───────── paywall before sign-in (the server's order) ─────────
  async function payFirstToPaywall(t, c, later = true) {
    let st = await t.walkOnboarding(); c.ok(st.onb === 'trial' && !st.user, `after the questions comes the trial reminder, before any sign-in (${st.onb})`);
    await t.shot('pf-1-trial'); await t.tap('[data-act="onb-next"]'); await t.wait(1500); st = await t.state();
    c.ok(st.onb === 'pay' && !st.user, `then the paywall, still without an account (${st.onb})`); await t.shot('pf-2-paywall');
    const pw = await t.ev(() => { const e = document.querySelector('#onb'); return { cards: e.querySelectorAll('.nc-pl').length, later: !!e.querySelector('.pay-later'), txt: e.innerText.replace(/\s+/g, ' ') }; });
    if (later) c.ok(pw.cards === 2 && pw.later && /להתחיל 7 ימים חינם/.test(pw.txt) && /39\.90/.test(pw.txt) && /249\.90/.test(pw.txt), 'two plans, both prices, "start 7 days free" and "not now"');
    else c.ok(pw.cards === 2 && !pw.later && /להתחיל 7 ימים חינם/.test(pw.txt) && /39\.90/.test(pw.txt) && /249\.90/.test(pw.txt), 'two plans, both prices, "start 7 days free" — and no "not now"');
    return pw;
  }

  for (const os of ['ios', 'android'])
    await scenario(`Paywall first · ${os} · not now → sign in → preview → buys from the plans`, { os, payFirst: true }, async (t, c) => {
      await payFirstToPaywall(t, c);
      await t.tap('.pay-later'); await t.wait(800); let s = await t.state();
      c.ok(s.onb === 'save' && !s.user, '"not now" leads to the sign-in screen (' + s.onb + ')'); await t.shot('pf-3-signin');
      await t.tap(os === 'ios' ? '[data-act="nat-apple"]' : '[data-act="nat-google"]'); await t.wait(4000); s = await t.state();
      c.ok(s.user, 'signed in'); const ov = await t.overlays();
      c.ok(s.mode === 'app' && s.preview, `straight into the preview (mode=${s.mode} preview=${s.preview} onb=${s.onb})`);
      c.ok(!ov.some(x => x.id === 'onbpost' && x.acts.includes('rc-buy')), 'no second paywall after signing in');
      await previewChecks(t, c, 'pf-' + os); await buyFromSheet(t, c);
      const ev = await t.events(), fu = (await t.calls()).funnel; console.log('    events:', ev.join(' > '));
      c.ok(ev.includes('store_buy_ok'), 'the purchase was logged');
      c.ok(fu.some(e => e.kind === 'flow' && e.meta?.pf === 1), 'the device\'s order (paywall first) was logged for comparison');
      c.ok(fu.some(e => e.kind === 'pay_later'), '"not now" before sign-in is counted in the device log');
    });

  await scenario('Paywall first · buys before signing in → signs in → app open', { os: 'ios', payFirst: true }, async (t, c) => {
    await payFirstToPaywall(t, c);
    await t.ev(() => { [...document.querySelectorAll('#onb [data-act="rc-buy"]')].find(b => b.getClientRects().length)?.click(); }); await t.wait(2500);
    let s = await t.state(); c.ok((await t.calls()).plug.some(x => x.p === 'Purchases.purchasePackage'), 'the store purchase opened');
    c.ok(s.onb === 'save' && !s.user, 'after paying comes the sign-in screen (' + s.onb + ')'); await t.shot('pf-paid-signin');
    c.ok(await t.ev(() => /המנוי פעיל/.test(document.querySelector('#onb').innerText)), 'which says the subscription is active');
    await t.tap('[data-act="nat-apple"]'); await t.wait(4000); s = await t.state();
    c.ok(s.user && s.mode === 'app' && !s.locked, `signed in and the app is open (mode=${s.mode} locked=${s.locked})`);
    const order = (await t.calls()).rpc.map(x => x.n).filter(n => n === 'plug:syncPurchases' || n === 'fn:revenuecat');
    c.ok(order[0] === 'plug:syncPurchases' && order.includes('fn:revenuecat'), 'the purchase is attached to the account: the store receipt is synced under the signed-in user, then the server reads it (' + order.join(' → ') + ')');
    const o = await t.clearOverlays(); console.log('    overlays met:', o.seen.map(x => x.id + '[' + x.text.slice(0, 30) + ']').join(' → ') || 'none');
    c.ok(!o.stuck.length, 'nothing stuck' + (o.stuck.length ? ' — ' + JSON.stringify(o.stuck[0]) : ''));
    c.ok(!o.seen.some(x => x.acts.includes('rc-buy')), 'no paywall for someone who already paid');
    c.ok(!(await t.ev(() => !!document.querySelector('.lockbar'))), 'no lock bar'); c.ok(await t.ev(() => S.templates.length > 0), 'the plan was saved');
  });

  await scenario('Paywall first · cancels the store sheet, closes the app, comes back', { os: 'ios', payFirst: true }, async (t, c) => {
    await payFirstToPaywall(t, c); await t.ev(() => { window.__buy = 'cancel'; });
    await t.ev(() => { [...document.querySelectorAll('#onb [data-act="rc-buy"]')].find(b => b.getClientRects().length)?.click(); }); await t.wait(2000);
    let s = await t.state(); c.ok(s.onb === 'pay' && !s.user, 'after cancelling, still on the paywall');
    await t.relaunch(1); s = await t.state(); await t.shot('pf-back');
    c.ok(s.onb === 'pay' && !s.user, `next day the app opens on the paywall again, answers kept (${s.onb})`);
    c.ok(await t.ev(() => !!document.querySelector('#onb .pay-later') && !!document.querySelector('#onb [data-act="rc-buy"]')), 'with both ways forward');
    await t.tap('.pay-later'); await t.wait(800); await t.tap('[data-act="nat-apple"]'); await t.wait(4000); s = await t.state();
    c.ok(s.user && s.preview, 'not now → sign in → preview');
    const o = await t.clearOverlays(); c.ok(!o.stuck.length, 'nothing stuck');
  });

  await scenario('Paywall first · not now, then back from the sign-in screen', { os: 'ios', payFirst: true }, async (t, c) => {
    await payFirstToPaywall(t, c); await t.tap('.pay-later'); await t.wait(800);
    await t.tap('[data-act="onb-back"]'); await t.wait(800); let s = await t.state();
    c.ok(s.onb === 'pay', 'back from sign-in returns to the paywall (' + s.onb + ')');
    await t.ev(() => { [...document.querySelectorAll('#onb [data-act="rc-buy"]')].find(b => b.getClientRects().length)?.click(); }); await t.wait(2500); s = await t.state();
    c.ok(s.onb === 'save', 'and buying there works'); await t.tap('[data-act="nat-apple"]'); await t.wait(4000); s = await t.state();
    c.ok(s.user && !s.locked && s.mode === 'app', `ends in the open app, not the preview (locked=${s.locked})`);
  });

  /* 2026-12-03: the server can hide the paywall's "not now" (signup_flow.skip) */
  for (const os of ['ios', 'android'])
    await scenario(`No skip · ${os} · the paywall has no "not now"; buy → sign in → app open`, { os, payFirst: true, skip: false }, async (t, c) => {
      const pw = await payFirstToPaywall(t, c, false); await t.shot('ns-' + os + '-paywall');
      c.ok(/כבר יש לי חשבון/.test(pw.txt) && /שחזור רכישות/.test(pw.txt), 'still has "I already have an account" and "restore purchases"');
      const fu = (await t.calls()).funnel; c.ok(fu.some(e => e.kind === 'flow' && e.meta?.sk === 0), 'the device\'s skip setting (off) was logged for comparison');
      await t.ev(() => { [...document.querySelectorAll('#onb [data-act="rc-buy"]')].find(b => b.getClientRects().length)?.click(); }); await t.wait(2500);
      let s = await t.state(); c.ok(s.onb === 'save' && !s.user, 'after paying comes the sign-in screen (' + s.onb + ')');
      await t.tap(os === 'ios' ? '[data-act="nat-apple"]' : '[data-act="nat-google"]'); await t.wait(4000); s = await t.state();
      c.ok(s.user && s.mode === 'app' && !s.locked, `signed in and the app is open (mode=${s.mode} locked=${s.locked})`);
      const o = await t.clearOverlays(); c.ok(!o.stuck.length, 'nothing stuck' + (o.stuck.length ? ' — ' + JSON.stringify(o.stuck[0]) : ''));
      c.ok(!o.seen.some(x => x.acts.includes('rc-buy')), 'no second paywall');
    });

  await scenario('No skip · cancels the store sheet, closes the app, comes back next day', { os: 'ios', payFirst: true, skip: false }, async (t, c) => {
    await payFirstToPaywall(t, c, false); await t.ev(() => { window.__buy = 'cancel'; });
    await t.ev(() => { [...document.querySelectorAll('#onb [data-act="rc-buy"]')].find(b => b.getClientRects().length)?.click(); }); await t.wait(2000);
    let s = await t.state(); c.ok(s.onb === 'pay' && !s.user, 'after cancelling, still on the paywall');
    c.ok(await t.ev(() => !document.querySelector('#onb .pay-later') && !!document.querySelector('#onb [data-act="rc-buy"]:not([disabled])')), 'still no "not now", and the buy button works again');
    await t.relaunch(1); s = await t.state();
    c.ok(s.onb === 'pay' && !s.user, `next day the app opens on the paywall again (${s.onb})`);
    c.ok(await t.ev(() => !document.querySelector('#onb .pay-later')), 'still without "not now" (the setting is kept for this signup)');
    await t.ev(() => { window.__buy = null; [...document.querySelectorAll('#onb [data-act="rc-buy"]')].find(b => b.getClientRects().length)?.click(); }); await t.wait(2500);
    await t.tap('[data-act="nat-apple"]'); await t.wait(4000); s = await t.state();
    c.ok(s.user && s.mode === 'app' && !s.locked, 'buying then works: signed in, app open');
  });

  await scenario('No skip · "I already have an account" from the paywall', { os: 'ios', payFirst: true, skip: false }, async (t, c) => {
    await payFirstToPaywall(t, c, false); await t.tap('[data-act="onb-login"]'); await t.wait(1200);
    const s = await t.state(); const has = await t.ev(() => !!document.querySelector('[data-act="nat-apple"]'));
    c.ok(has, `it opens the sign-in buttons (onb=${s.onb})`);
  });

  await scenario('No skip · plans fail to load → "not now" shows, nobody is trapped', { os: 'android', payFirst: true, skip: false, rcFail: true }, async (t, c) => {
    let st = await t.walkOnboarding(); if (st.onb === 'trial') { await t.tap('[data-act="onb-next"]'); await t.wait(2500); } st = await t.state(); /* no plans → no trial step */
    c.ok(st.onb === 'pay', 'on the paywall (' + st.onb + ')'); await t.shot('ns-rcfail');
    c.ok(await t.ev(() => !!document.querySelector('#onb .pay-later')), '"not now" is there when the plans could not load');
    await t.tap('.pay-later'); await t.wait(800); await t.tap('[data-act="nat-google"]'); await t.wait(4000); st = await t.state();
    c.ok(st.user && st.preview, 'not now → sign in → preview');
  });

  await scenario('Skip on (server says so) → "not now" shows', { os: 'ios', payFirst: true, skip: true }, async (t, c) => {
    await payFirstToPaywall(t, c, true);
    c.ok(await t.ev(() => localStorage.getItem('nr-sk')) === '1', 'the answer is stored on the device');
  });

  await scenario('Skip off is remembered on the device', { os: 'ios', payFirst: true, skip: false }, async (t, c) => {
    await t.wait(800); c.ok(await t.ev(() => localStorage.getItem('nr-sk')) === '0', 'the answer (no skip) was stored');
  });

  /* the app closed half-way through signup, then opened again (2026-12-03 sweep) */
  await scenario('Resume · paid at the paywall, app closed before sign-in, reopened', { os: 'ios', payFirst: true, skip: false }, async (t, c) => {
    await payFirstToPaywall(t, c, false);
    await t.ev(() => { [...document.querySelectorAll('#onb [data-act="rc-buy"]')].find(b => b.getClientRects().length)?.click(); }); await t.wait(2500);
    await t.relaunch(0); let s = await t.state(); await t.shot('rs-paid');
    c.ok(s.onb === 'save' && !s.user, `reopens on the sign-in screen, not the paywall again (${s.onb})`);
    c.ok(await t.ev(() => /המנוי פעיל/.test(document.querySelector('#onb')?.innerText || '')), 'which still says the subscription is active');
    const buys = (await t.calls()).plug.filter(x => x.p === 'Purchases.purchasePackage').length;
    await t.tap('[data-act="nat-apple"]'); await t.wait(4000); s = await t.state();
    c.ok(s.user && s.mode === 'app' && !s.locked, `signs in into the open app (mode=${s.mode} locked=${s.locked})`);
    c.ok((await t.calls()).plug.filter(x => x.p === 'Purchases.purchasePackage').length === buys, 'without paying a second time');
    c.ok((await t.calls()).rpc.some(x => x.n === 'plug:syncPurchases'), 'the earlier purchase is attached to the account (sync)');
    const o = await t.clearOverlays(); c.ok(!o.stuck.length && !o.seen.some(x => x.acts.includes('rc-buy')), 'nothing stuck, no paywall');
  });

  await scenario('Resume · "not now", app closed on the sign-in screen, reopened next day', { os: 'android', payFirst: true }, async (t, c) => {
    await payFirstToPaywall(t, c); await t.tap('.pay-later'); await t.wait(800);
    await t.relaunch(1); let s = await t.state(); await t.shot('rs-later');
    c.ok(s.onb === 'save' || s.onb === 'pay', `reopens on sign-in or the paywall (${s.onb})`);
    if (s.onb === 'pay') { c.ok(await t.ev(() => !document.querySelector('#onb [data-act="rc-buy"]')?.disabled), 'the buy button works'); await t.tap('.pay-later'); await t.wait(800); }
    await t.tap('[data-act="nat-google"]'); await t.wait(4000); s = await t.state();
    c.ok(s.user && s.preview, 'signs in into the preview');
    const o = await t.clearOverlays(); c.ok(!o.stuck.length, 'nothing stuck');
  });

  await scenario('Resume · closed on the trial-reminder step, reopened: plans load, buying works', { os: 'android', payFirst: true, skip: false }, async (t, c) => {
    const st = await t.walkOnboarding(); c.ok(st.onb === 'trial', 'on the reminder step (' + st.onb + ')');
    await t.relaunch(0); await t.wait(1500); let s = await t.state();
    if (s.onb === 'trial') { await t.tap('[data-act="onb-next"]'); await t.wait(1500); s = await t.state(); }
    c.ok(s.onb === 'pay', 'reaches the paywall (' + s.onb + ')');
    c.ok(await t.ev(() => (RC.pkgs || []).length === 2 && !document.querySelector('#onb [data-act="rc-buy"]').disabled), 'the plans loaded and "start" is enabled');
    await t.ev(() => { [...document.querySelectorAll('#onb [data-act="rc-buy"]')].find(b => b.getClientRects().length)?.click(); }); await t.wait(2500);
    await t.tap('[data-act="nat-google"]'); await t.wait(4000); s = await t.state();
    c.ok(s.user && s.mode === 'app' && !s.locked, 'bought, signed in, app open');
  });

  await scenario('No skip · back from the paywall and forward again: still no "not now"', { os: 'ios', payFirst: true, skip: false }, async (t, c) => {
    await payFirstToPaywall(t, c, false); await t.tap('[data-act="onb-back"]'); await t.wait(800);
    let s = await t.state(); c.ok(s.onb !== 'pay', 'back left the paywall (' + s.onb + ')');
    await t.tap('[data-act="onb-next"]'); await t.wait(1200); s = await t.state();
    c.ok(s.onb === 'pay' && await t.ev(() => !document.querySelector('#onb .pay-later')), 'forward again: paywall, still without "not now"');
  });

  await scenario('Server gives no answer (offline) → the built-in order: paywall first', { os: 'ios', payFirst: 'none' }, async (t, c) => {
    const st = await t.walkOnboarding(); c.ok(st.onb === 'trial' && !st.user, 'paywall-first order is used (' + st.onb + ')');
  });

  await scenario('The server\'s answer is remembered on the device', { os: 'ios', payFirst: false }, async (t, c) => {
    await t.wait(800); c.ok(await t.ev(() => localStorage.getItem('nr-pf')) === '0', 'the answer (sign-in first) was stored');
    const st = await t.walkOnboarding(); c.ok(st.onb === 'save', 'and used: the questions end at sign-in (' + st.onb + ')');
    c.ok(await t.ev(() => ONB.pf === false), 'and frozen for this signup');
  });


  await scenario('Subscriber: no "premium is ending" countdown while the subscription renews', { os: 'ios', appleName: 'דני' }, async (t, c) => {
    await toPaywall(t, c, 'nat-apple'); await toPay(t);
    await t.ev(() => { [...document.querySelectorAll('#onbpost [data-act]')].find(b => /להתחיל 7 ימים חינם/.test(b.innerText))?.click(); }); await t.wait(3000); await t.clearOverlays();
    const look = async (patch) => t.ev(patch => { const u = new Date(Date.now() + patch.h * 36e5).toISOString(); Object.assign(S.plan, { status: 'approved', premium: true, billing: true, paid: true, gift: false, store_until: u, until: u, days_left: Math.max(0, Math.ceil(patch.h / 24)), store_renews: patch.renews, store_period: patch.period }); S.tab = 'home'; render();
        const banner = document.querySelector('.planbanner')?.innerText.replace(/\s+/g, ' ') || null; openSheet(vPaywall()); const line = [...document.querySelectorAll('#sheet .small')].map(e => e.innerText).find(x => /⭐/.test(x)) || ''; closeSheet(); return { banner, line: line.replace(/\s+/g, ' ').slice(0, 120) }; }, patch);
    let r = await look({ h: 20, renews: true, period: 'trial' }); console.log('    trial, renews, 20h left:', JSON.stringify(r));
    c.ok(!r.banner, 'trial that will renew, last day: no countdown banner'); c.ok(/תקופת הניסיון שלך פעילה\. החיוב הראשון ב-/.test(r.line), 'the plan sheet says the trial is active and when the first charge is');
    r = await look({ h: 20, renews: true, period: 'normal' }); console.log('    paid, renews, 20h left:', JSON.stringify(r));
    c.ok(!r.banner, 'paying subscriber the day before renewal: no countdown banner'); c.ok(/פעיל ומתחדש ב-/.test(r.line), 'the plan sheet says it renews');
    r = await look({ h: 20, renews: false, period: 'normal' }); console.log('    paid, cancelled, 20h left:', JSON.stringify(r));
    c.ok(/היום האחרון לפרימיום/.test(r.banner || ''), 'cancelled subscription, last day: the countdown shows');
    r = await look({ h: 20, renews: false, period: 'trial' }); console.log('    trial, cancelled, 20h left:', JSON.stringify(r));
    c.ok(/היום האחרון לפרימיום/.test(r.banner || '') && /ולא יהיה חיוב/.test(r.line), 'cancelled trial, last day: countdown shows, and the sheet says there will be no charge');
  });


  console.log('\n══ summary'); let bad = 0; for (const [n, f] of all) { console.log((f.length ? '✗ ' : '✓ ') + n + (f.length ? '\n    - ' + f.join('\n    - ') : '')); bad += f.length; }
  process.exit(bad ? 1 : 0);
})();
