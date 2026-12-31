process.env.TZ = 'Asia/Jerusalem';
/* End-to-end checks for LIOR TRAY. Run with `npm test`.
   Starts a static server, drives the app in Chromium (phone + desktop, light + dark),
   and exits with code 1 if any check fails. External hosts are blocked so runs are deterministic. */
const { chromium, devices } = require('playwright');
const { createServer } = require('./serve');

const KEY = 'lior_tray_v9_clean_full';
const TABS = ['today', 'protocol', 'recipes', 'settings', 'config', 'matrix', 'reminders', 'assistant'];
let failures = 0;
function check(name, ok, extra) {
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  -> ' + JSON.stringify(extra)));
  if (!ok) failures++;
}

// AT=2026-12-31T01:30:00+02:00 runs the whole suite as if it were that moment (used for the hours around midnight).
// Only this file sees the shifted clock; Playwright keeps the real one.
const RealDate = global.Date;
const shift = process.env.AT ? RealDate.parse(process.env.AT) - RealDate.now() : 0;
const Date = class extends RealDate { constructor(...a) { if (a.length) super(...a); else super(RealDate.now() + shift); } static now() { return RealDate.now() + shift; } };

// Everything runs on Israel time, like the app. The app's day starts at 05:00, so before that it is still "yesterday".
const appNow = () => { const d = new Date(); return new Date(d.getTime() - (d.getHours() < 5 ? 864e5 : 0)); };
const dateKey = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const daysAgo = (n) => dateKey(new Date(appNow().getTime() - n * 864e5));

async function openPage(browser, base, opts) {
  opts = opts || {};
  const device = opts.desktop ? { viewport: { width: 1280, height: 850 } } : devices[opts.device || 'iPhone 13'];
  const ctx = await browser.newContext(Object.assign({}, device, { timezoneId: 'Asia/Jerusalem', colorScheme: opts.theme || 'light', serviceWorkers: opts.sw ? 'allow' : 'block' }));
  await ctx.route(/^https?:\/\/(?!localhost)/, (r) => r.abort());
  const page = await ctx.newPage();
  page.setDefaultTimeout(8000);
  if (process.env.AT && !opts.ownClock) await page.clock.install({ time: Date.now() });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('dialog', (d) => (opts.onDialog ? opts.onDialog(d) : /לסמן בכל זאת/.test(d.message()) ? d.accept() : d.dismiss()));
  if (opts.onboarded !== false) await page.addInitScript(() => { try { localStorage.setItem('lior_tray_onboarded', '1'); } catch (e) {} });
  if (opts.seed) {
    await page.addInitScript((a) => {
      if (sessionStorage.getItem('seeded')) return;
      sessionStorage.setItem('seeded', '1');
      localStorage.setItem(a.key, JSON.stringify(Object.assign(a.oldVersion ? {} : { trackingResetAt: 8e12 }, a.seed)));
    }, { key: KEY, oldVersion: !!opts.oldVersion, seed: typeof opts.seed === 'function' ? opts.seed() : opts.seed });
  }
  return { ctx, page, errors };
}
const readState = (page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) || '{}'), KEY);

async function main() {
  const server = createServer();
  await new Promise((r) => server.listen(0, r));
  const base = 'http://localhost:' + server.address().port;
  const browser = await chromium.launch();

  // Every check has its own browser context, so a few run side by side.
  const jobs = [];

  // 1. Every tab renders without errors (phone + desktop, light + dark)
  [['light', false], ['light', true], ['dark', false], ['dark', true]].forEach(([theme, desktop]) => jobs.push(async () => {
    const allErrors = [];
    for (const tab of TABS) {
      const { ctx, page, errors } = await openPage(browser, base, { theme, desktop });
      await page.goto(base + '/#' + tab);
      await page.waitForTimeout(500);
      const visible = await page.evaluate((t) => !document.getElementById('tab-' + t).classList.contains('hidden'), tab);
      if (!visible) allErrors.push('tab not visible: ' + tab);
      allErrors.push.apply(allErrors, errors);
      await ctx.close();
    }
    check('all tabs render (' + theme + ', ' + (desktop ? 'desktop' : 'phone') + ')', allErrors.length === 0, allErrors);
  }));

  // 2. Marking a pill updates inventory, un-marking restores it
  jobs.push(async () => {
    const { ctx, page, errors } = await openPage(browser, base, { seed: { pillInventory: { supp_d3: 55 } } });
    await page.goto(base + '/');
    await page.waitForTimeout(600);
    const inv = () => readState(page).then((s) => s.pillInventory.supp_d3);
    const before = await inv();
    await page.evaluate(() => document.querySelector('[data-pill-toggle="supp_d3"]').click());
    await page.waitForTimeout(200);
    const after = await inv();
    await page.evaluate(() => document.querySelector('.toast-undo-btn').click());
    await page.waitForTimeout(200);
    const restored = await inv();
    check('pill check consumes and restores inventory', after === before - 1 && restored === before && !errors.length, { before, after, restored, errors });
    await ctx.close();
  });

  // 3. Dangerous text in the shopping list never runs
  jobs.push(async () => {
    const { ctx, page } = await openPage(browser, base, {
      seed: { activeTab: 'recipes', recipesSubTab: 'shopping', shoppingList: [{ id: 'x', name: '<img src=x onerror="window.pwned()">חלב', cat: 'אחר', qty: 1, checked: false }] },
    });
    let fired = false;
    await page.exposeFunction('pwned', () => { fired = true; });
    await page.goto(base + '/');
    await page.waitForTimeout(700);
    const st = await readState(page);
    check('XSS in shopping list is neutralised', !fired && !/[<>]/.test(st.shoppingList[0].name), { fired, name: st.shoppingList[0].name });
    await ctx.close();
  });

  // 4. A stale day is archived to history and today starts empty
  jobs.push(async () => {
    const old = daysAgo(7);
    const { ctx, page } = await openPage(browser, base, {
      seed: () => {
        const days = {};
        for (let i = 0; i < 7; i++) days[i] = { checkedSupplements: {}, checkedMeals: {}, waterCount: 0 };
        days[appNow().getDay()] = { dateKey: daysAgo(7), checkedSupplements: { supp_iron: true }, checkedMeals: {}, waterCount: 3 };
        return { days };
      },
    });
    await page.goto(base + '/');
    await page.waitForTimeout(1200);
    const st = await readState(page);
    const today = appNow().getDay();
    check('day rollover archives to history', st.history && st.history[old] && st.history[old].pills === 1 && Object.keys(st.days[today].checkedSupplements).length === 0, { history: st.history, today: st.days[today] });
    await ctx.close();
  });

  // 5. A saved recipe search can no longer hide recipes; search, reset and random all behave
  jobs.push(async () => {
    const { ctx, page, errors } = await openPage(browser, base, { seed: { activeTab: 'recipes', recipesSubTab: 'recipes', recipeSearch: 'פילה סלמון צרוב, בטטה ואבוקדו' } });
    await page.goto(base + '/#recipes');
    await page.waitForTimeout(800);
    const n = () => page.evaluate(() => document.querySelectorAll('[data-recipe-card]').length);
    const total = await n();
    await page.fill('#recipeSearchInput', 'סלמון');
    await page.waitForTimeout(200);
    const filtered = await n();
    const resetVisible = await page.isVisible('#recipeResetFiltersBtn');
    await page.click('#recipeResetFiltersBtn');
    await page.waitForTimeout(200);
    const afterReset = await n();
    await page.click('#randomRecipeBtn');
    await page.waitForTimeout(300);
    const afterRandom = await n();
    check('recipes: all shown, filter visible and resettable', total === 14 && filtered >= 1 && filtered < 14 && resetVisible && afterReset === 14 && afterRandom === 14 && !errors.length, { total, filtered, resetVisible, afterReset, afterRandom, errors });
    await ctx.close();
  });

  // 5b. A recipe card opens the full recipe, and the heart inside it is remembered
  jobs.push(async () => {
    const { ctx, page, errors } = await openPage(browser, base);
    await page.goto(base + '/#recipes');
    await page.waitForTimeout(500);
    await page.click('[data-open-cook="rec_11"]');
    const r = await page.evaluate(() => ({ title: document.getElementById('cookModalTitle').textContent, why: document.getElementById('cookModalWhy').textContent.length, ing: document.getElementById('cookModalIngredients').children.length, steps: document.querySelectorAll('[data-cook-step]').length }));
    await page.click('#cookModalFav button');
    await page.click('#cookAddShopBtn');
    await page.click('#closeCookingModalBtn');
    const st = await readState(page);
    const heart = await page.getAttribute('[data-fav-rec="rec_11"]', 'aria-pressed');
    check('recipe card opens the full recipe', r.title.indexOf('דג לבן') !== -1 && r.why > 10 && r.ing > 2 && r.steps > 1 && heart === 'true' && st.favoriteRecipes.indexOf('rec_11') !== -1 && st.shoppingList.some((x) => /דג/.test(x.name)) && !errors.length, { r, heart, errors });
    await ctx.close();
  });

  // 5c. Icons replace emoji on every tab; the shared WhatsApp text keeps them
  jobs.push(async () => {
    const { ctx, page, errors } = await openPage(browser, base);
    await page.goto(base + '/');
    const left = {};
    for (const tab of TABS) {
      await page.evaluate((t) => document.querySelector('[data-tab="' + t + '"]').click(), tab);
      await page.waitForTimeout(120);
      const f = await page.evaluate((t) => ([...document.getElementById('tab-' + t).children].map((e) => [...e.querySelectorAll('[data-keep-emoji]')].reduce((x, k) => x.replace(k.innerText, ''), e.innerText)).join('').match(/[\u{1F300}-\u{1FAFF}\u2600-\u2712\u2714-\u27BF\u23E9-\u23FA\u2B50\u26D4]/gu) || []).join(''), tab);
      if (f) left[tab] = f;
    }
    check('no emoji left on screen, icons instead', Object.keys(left).length === 0 && !errors.length, { left, errors });
    await ctx.close();
  });

  // 5d. Rows that are fully marked fold into one line that opens again, and nothing folds under the finger
  jobs.push(async () => {
    const { ctx, page, errors } = await openPage(browser, base);
    await page.goto(base + '/');
    await page.waitForTimeout(400);
    const row = await page.evaluate(() => { const r = [...document.querySelectorAll('.bd-row')].findIndex((x) => !x.classList.contains('is-now')); document.querySelectorAll('.bd-row')[r].querySelectorAll('.bd-key').forEach((b) => b.click()); return r; });
    const hidden = () => page.evaluate((i) => document.querySelectorAll('.bd-row')[i].hidden, row);
    const stays = !(await hidden());
    await page.reload();
    await page.waitForTimeout(400);
    const folded = await hidden();
    await page.click('[data-fold]');
    const opened = !(await hidden());
    const closed = await page.evaluate(() => [...document.querySelectorAll('.home-subpanel')].every((p) => !p.offsetParent));
    await page.click('[data-home-sub=meals]');
    const list = await page.isVisible('#homeSubpanelMeals');
    await page.click('[data-home-sub=meals]');
    const again = !(await page.isVisible('#homeSubpanelMeals'));
    check('today: marked rows fold, detailed lists open on demand', stays && folded && opened && closed && list && again && !errors.length, { stays, folded, opened, closed, list, again, errors });
    await ctx.close();
  });

  // 5e. Tracking started over once: trial marks are gone everywhere, later marks and all settings stay
  jobs.push(async () => {
    const day = (key, on) => ({ dateKey: key, checkedSupplements: on ? { supp_iron: true, supp_zinc: true } : {}, checkedMeals: on ? { st_iron: true } : {}, b12Halves: { morning: false, noon: false }, waterCount: on ? 6 : 0, mood: on ? 'great' : null });
    const old = () => { const days = {}; const t = appNow().getDay(); for (let i = 0; i < 7; i++) days[i] = day(daysAgo(t - i), i === t); return { days, waterGoal: 12, bestStreak: 5, favoriteRecipes: ['rec_1'], completedDates: { [daysAgo(0)]: 6 }, history: { '2026-12-10': { pills: 1, checked: ['supp_iron'] } }, pillInventory: { supp_iron: 40, supp_zinc: 47 } }; };
    const { ctx, page, errors } = await openPage(browser, base, { seed: old, oldVersion: true });
    await page.goto(base + '/');
    await page.waitForTimeout(500);
    const a = await readState(page), t = appNow().getDay();
    const clean = !Object.keys(a.days[t].checkedSupplements).length && !a.days[t].waterCount && !a.days[t].mood && !a.bestStreak && !a.favoriteRecipes.length && !Object.keys(a.completedDates).length && !Object.keys(a.history).length;
    const kept = a.waterGoal === 12 && a.pillInventory.supp_iron === 42 && a.pillInventory.supp_zinc === 48;
    await page.click('[data-item=supp_iron]');
    const small = await page.textContent('[data-item=supp_iron] small');
    await page.reload();
    await page.waitForTimeout(500);
    const after = (await readState(page)).days[t].checkedSupplements.supp_iron === true;
    // A phone that still holds the old marks, plus one made after the restart.
    const merged = await page.evaluate(([o, i]) => { const k = o.days[i].dateKey, cur = JSON.parse(localStorage.getItem('lior_tray_v9_clean_full')); o.editStamps = { [JSON.stringify(['day', k, 'checkedSupplements', 'supp_zinc'])]: cur.trackingResetAt + 1000 }; return window.__mergeStates(o, cur); }, [old(), t]);
    const m = merged.days[t];
    check('tracking restarts clean on every device, settings stay', clean && kept && /\d\d:\d\d/.test(small) && after && m.checkedSupplements.supp_iron && m.checkedSupplements.supp_zinc && !m.checkedMeals.st_iron && !m.waterCount && !merged.bestStreak && !errors.length, { clean, kept, small, after, m, errors });
    await ctx.close();
  });

  // 5f. An hour that is still far ahead is marked only after a yes
  jobs.push(async () => {
    const asked = [];
    const { ctx, page, errors } = await openPage(browser, base, { ownClock: true, onDialog: (d) => { asked.push(d.message()); return asked.length === 1 ? d.dismiss() : d.accept(); } });
    await page.clock.install({ time: new Date('2027-01-05T09:00:00+02:00') });
    await page.goto(base + '/');
    await page.waitForTimeout(400);
    const pills = async () => { const s = await readState(page); return Object.keys(s.days[s.selectedDayIndex].checkedSupplements).filter((k) => s.days[s.selectedDayIndex].checkedSupplements[k]).join(); };
    await page.click('[data-item=supp_iron]');
    const a = await pills();
    await page.click('[data-item=supp_magnesium]');
    const b = await pills();
    await page.click('[data-item=supp_magnesium]');
    const c = await pills();
    check('a far-ahead hour asks before marking', a === 'supp_iron' && b === a && /supp_magnesium/.test(c) && asked.length === 2 && !errors.length, { a, b, c, asked, errors });
    await ctx.close();
  });

  // 6. No access-code prompt ever; the server accepts the app's own same-origin calls only
  jobs.push(async () => {
    let prompts = 0, apiCalls = 0, keyHeaders = 0;
    const { ctx, page } = await openPage(browser, base, { onDialog: (d) => { prompts++; d.dismiss(); } });
    await ctx.route('**/api/**', (r) => { apiCalls++; if (r.request().headers()['x-lior-key']) keyHeaders++; return r.fulfill({ status: 401, contentType: 'application/json', body: '{"ok":false}' }); });
    await page.goto(base + '/');
    await page.waitForTimeout(1500);
    for (let i = 0; i < 3; i++) await page.evaluate(() => fetch('/api/sync'));
    await page.waitForTimeout(300);
    process.env.APP_ACCESS_CODE = 'lior-test';
    delete require.cache[require.resolve('../api/_lib/security')];
    const sec = require('../api/_lib/security');
    const ok = (h) => sec.hasAppAccess({ headers: h });
    const server = ok({ 'sec-fetch-site': 'same-origin', origin: 'https://lior-tray.vercel.app' }) && ok({ 'sec-fetch-site': 'same-origin', referer: 'https://lior-tray.vercel.app/#today' }) &&
      !ok({ 'sec-fetch-site': 'cross-site', origin: 'https://evil.example' }) && !ok({ 'sec-fetch-site': 'same-origin', origin: 'https://evil.example' }) && !ok({}) && ok({ 'x-lior-key': 'Lior-Test' });
    check('no access-code prompt; server trusts only the app itself or the code', prompts === 0 && apiCalls > 0 && keyHeaders === 0 && server, { prompts, apiCalls, keyHeaders, server });
    await ctx.close();
  });

  // 6b. Header on phones shows all five actions inside the screen
  for (const dev of ['iPhone SE', 'iPhone 13']) jobs.push(async () => {
    const ctx = await browser.newContext(Object.assign({}, devices[dev], { timezoneId: 'Asia/Jerusalem', serviceWorkers: 'block' }));
    await ctx.route(/^https?:\/\/(?!localhost)/, (r) => r.abort());
    const page = await ctx.newPage();
    await page.addInitScript(() => localStorage.setItem('lior_tray_onboarded', '1'));
    await page.goto(base + '/');
    await page.waitForTimeout(800);
    const r = await page.evaluate(() => {
      const ids = ['themeToggleBtn', 'soundToggleBtn', 'notifBellBtn', 'headerPctPill', 'headerStreakBtn'];
      const boxes = ids.map((id) => { const e = document.getElementById(id); const b = e.getBoundingClientRect(); return { id, l: b.left, r: b.right, w: b.width, vis: getComputedStyle(e).display !== 'none' }; });
      const overlap = boxes.some((a, i) => boxes.some((b, j) => i !== j && a.l < b.r - 1 && b.l < a.r - 1));
      return { allVisible: boxes.every((b) => b.vis && b.w >= 36 && b.l >= 0 && b.r <= innerWidth), overlap, hscroll: document.documentElement.scrollWidth > innerWidth };
    });
    check('header shows all 5 actions on ' + dev, r.allVisible && !r.overlap && !r.hscroll, r);
    await ctx.close();
  });

  // 7. First-run onboarding saves wake/sleep once
  jobs.push(async () => {
    const { ctx, page, errors } = await openPage(browser, base, { onboarded: false });
    await page.goto(base + '/');
    await page.waitForTimeout(1200);
    const shown = await page.isVisible('#onboardOverlay');
    await page.fill('#onbWake', '06:30');
    await page.fill('#onbSleep', '22:30');
    for (let i = 0; i < 3; i++) { await page.click('#onbNextBtn'); await page.waitForTimeout(150); }
    const st = await readState(page);
    await page.reload();
    await page.waitForTimeout(1000);
    const again = await page.isVisible('#onboardOverlay');
    check('onboarding: shown once, saves wake/sleep', shown && st.customSchedule && st.customSchedule.wakeTime === '06:30' && !again && !errors.length, { shown, schedule: st.customSchedule, again, errors });
    await ctx.close();
  });

  // 8. Doctor report builds and is what prints
  jobs.push(async () => {
    const { ctx, page, errors } = await openPage(browser, base, {});
    await page.goto(base + '/#protocol');
    await page.waitForTimeout(700);
    await page.evaluate(() => { window.print = function () {}; });
    await page.click('#doctorReportBtn');
    await page.emulateMedia({ media: 'print' });
    const r = await page.evaluate(() => {
      const el = document.getElementById('doctorReport');
      const visibleOthers = [...document.body.children].filter((e) => e !== el && getComputedStyle(e).display !== 'none' && e.tagName !== 'SCRIPT').length;
      return { display: getComputedStyle(el).display, text: el.innerText, visibleOthers };
    });
    check('doctor report prints alone', r.display === 'block' && r.text.indexOf('סיכום פרוטוקול') !== -1 && r.visibleOthers === 0 && !errors.length, { r: { display: r.display, visibleOthers: r.visibleOthers }, errors });
    await ctx.close();
  });

  // 9. Notification deep links
  jobs.push(async () => {
    const { ctx, page, errors } = await openPage(browser, base, {});
    await page.goto(base + '/?take=supp_zinc#today');
    await page.waitForTimeout(1000);
    const st = await readState(page);
    const marked = st.days[appNow().getDay()].checkedSupplements.supp_zinc === true;
    const cleaned = await page.evaluate(() => location.search === '');
    check('deep link ?take marks the pill and cleans the URL', marked && cleaned && !errors.length, { marked, cleaned, errors });
    await ctx.close();
  });

  // 10. Bottom nav, Back button and drawer
  jobs.push(async () => {
    const { ctx, page, errors } = await openPage(browser, base, {});
    await page.goto(base + '/');
    await page.waitForTimeout(700);
    await page.click('#bottomNav [data-tab="recipes"]');
    await page.waitForTimeout(250);
    await page.click('#bottomNav [data-tab="assistant"]');
    await page.waitForTimeout(250);
    await page.goBack();
    await page.waitForTimeout(350);
    const r = await page.evaluate(() => ({ hash: location.hash, recipes: !document.getElementById('tab-recipes').classList.contains('hidden'), current: (document.querySelector('#bottomNav [aria-current=page]') || {}).dataset && document.querySelector('#bottomNav [aria-current=page]').dataset.tab }));
    await page.click('#bnavMoreBtn');
    await page.waitForTimeout(350);
    const drawer = await page.evaluate(() => document.getElementById('sideNavDrawer').classList.contains('open'));
    check('navigation: Back works and drawer opens', r.hash === '#recipes' && r.recipes && r.current === 'recipes' && drawer && !errors.length, { r, drawer, errors });
    await ctx.close();
  });

  // 11. Works offline after first load (service worker)
  jobs.push(async () => {
    const { ctx, page } = await openPage(browser, base, { sw: true });
    await page.goto(base + '/');
    await page.waitForTimeout(600);
    await page.evaluate(async () => { await navigator.serviceWorker.register('/OneSignalSDKWorker.js', { scope: '/' }); await navigator.serviceWorker.ready; });
    await page.reload();
    await page.waitForTimeout(800);
    await ctx.setOffline(true);
    await page.reload();
    await page.waitForTimeout(1000);
    const ok = await page.evaluate(() => !!document.getElementById('bottomNav') && document.title.indexOf('LIOR TRAY') !== -1);
    check('app loads offline', ok, {});
    await ctx.close();
  });

  // 12. Every button and link has an accessible name (all tabs, phone)
  jobs.push(async () => {
    const missing = [];
    for (const tab of TABS) {
      const { ctx, page } = await openPage(browser, base, {});
      await page.goto(base + '/#' + tab);
      await page.waitForTimeout(600);
      const bad = await page.evaluate(() => [...document.querySelectorAll('button, a[href], [role=button], input:not([type=hidden]), select, textarea')]
        .filter((el) => el.offsetParent !== null || getComputedStyle(el).position === 'fixed')
        .filter((el) => !((el.getAttribute('aria-label') || '').trim() || (el.textContent || '').trim() || (el.getAttribute('title') || '').trim() || (el.getAttribute('placeholder') || '').trim() || (el.id && document.querySelector('label[for="' + el.id + '"]')) || el.closest('label')))
        .map((el) => (el.id ? '#' + el.id : el.tagName + '.' + String(el.className).slice(0, 40))));
      bad.forEach((b) => missing.push(tab + ': ' + b));
      await ctx.close();
    }
    check('controls have accessible names', missing.length === 0, missing.slice(0, 12));
  });

  // 12b. Primary action buttons use SVG icons, not emoji
  jobs.push(async () => {
    const { ctx, page } = await openPage(browser, base, {});
    await page.goto(base + '/');
    await page.waitForTimeout(700);
    const ids = ['heroQuickRecipeBtn', 'heroQuickScheduleBtn', 'heroQuickIcsBtn', 'sugarGapSnackBtn', 'homeScheduleFixBtn', 'missedAskAiBtn',
      'copyProtocolWaBtn', 'printProtocolBtn', 'doctorReportBtn', 'protoEditScheduleBtn', 'randomRecipeBtn', 'supermarketModeToggleBtn',
      'copyShoppingWaBtn', 'clearCheckedShopBtn', 'addAllLowStockBtn', 'cookAddShopBtn', 'schedAutoBuildBtn', 'sendYairPushBtn',
      'exportBackupBtn', 'remindersEditSchedBtn', 'sendDailySummaryWaBtn', 'downloadIcsBtn', 'aiChatSendBtn',
      'closeSideNavBtn', 'moodTipCloseBtn', 'clearRecipeSearchBtn', 'clearMatrixSearchBtn', 'closeCookingModalBtn',
      'notifMarkReadBtn', 'recipeResetFiltersBtn', 'saveLabValBtn', 'ltRunPasteScanBtn', 'schedSaveApplyBtn', 'hideSecretPushCardBtn', 'smConfirmAddBtn', 'smApproveAndSaveBtn', 'cookDoneCloseBtn', 'doctorReportShareBtn'];
    const bad = await page.evaluate((ids) => ids.map((id) => {
      const el = document.getElementById(id);
      if (!el) return id + ': missing';
      if (/\p{Extended_Pictographic}|✕/u.test(el.textContent)) return id + ': emoji "' + el.textContent.trim() + '"';
      if (!el.querySelector('svg.btn-ico')) return id + ': no icon';
      return null;
    }).filter(Boolean), ids);
    check('action buttons use SVG icons, no emoji', bad.length === 0, bad.slice(0, 10));
    await ctx.close();
  });

  // 12c. No control is cut off by the screen edge on a phone
  jobs.push(async () => {
    const { ctx, page } = await openPage(browser, base, {});
    const off = [];
    for (const tab of TABS) {
      await page.goto(base + '/#' + tab);
      await page.reload();
      await page.waitForTimeout(500);
      const bad = await page.evaluate(() => [...document.querySelectorAll('main button, main input, main a')]
        .filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.left < -1 || r.right > innerWidth + 1); })
        .filter((e) => { for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) if (/auto|scroll/.test(getComputedStyle(p).overflowX) && p.scrollWidth > p.clientWidth) return false; return true; })
        .map((e) => e.id || e.textContent.trim().slice(0, 30)));
      bad.forEach((b) => off.push(tab + ': ' + b));
    }
    check('no control is cut off on a phone', off.length === 0, off.slice(0, 10));
    await ctx.close();
  });

  // 13. Overlays keep focus inside and give it back on close
  jobs.push(async () => {
    const { ctx, page, errors } = await openPage(browser, base, {});
    await page.goto(base + '/');
    await page.waitForTimeout(700);
    await page.focus('#bnavMoreBtn');
    await page.click('#bnavMoreBtn');
    await page.waitForTimeout(400);
    const inside = () => page.evaluate(() => document.getElementById('sideNavDrawer').contains(document.activeElement));
    let allInside = await inside();
    for (let i = 0; i < 25; i++) { await page.keyboard.press('Tab'); allInside = allInside && (await inside()); }
    await page.keyboard.press('Escape');
    await page.waitForTimeout(400);
    const back = await page.evaluate(() => document.activeElement && document.activeElement.id);
    check('drawer traps focus and restores it on close', allInside && back === 'bnavMoreBtn' && !errors.length, { allInside, back, errors });
    await ctx.close();
  });

  // 14. Weekly summary reflects history
  jobs.push(async () => {
    const ids = ['supp_iron', 'supp_b12'];
    const { ctx, page, errors } = await openPage(browser, base, {
      seed: () => {
        const history = {};
        for (let i = 1; i <= 6; i++) {
          const k = daysAgo(i);
          history[k] = { pills: 2, meals: 0, water: 0, mood: null, symptoms: [], checked: ['supp_iron', 'supp_b12'] };
        }
        return { history };
      },
    });
    await page.goto(base + '/#protocol');
    await page.waitForTimeout(800);
    await page.click('[data-seg-target="protoChartPanel"]');
    await page.waitForTimeout(300);
    const txt = await page.evaluate(() => document.getElementById('weeklySummaryCard').innerText);
    check('weekly summary shows percent and most-forgotten supplement', /%/.test(txt) && txt.indexOf('הכי נשכח') !== -1 && txt.indexOf('undefined') === -1 && !errors.length, { txt, errors });
    await ctx.close();
  });

  // 15. Doctor report can be shared as WhatsApp-friendly text
  jobs.push(async () => {
    const { ctx, page, errors } = await openPage(browser, base, {});
    await page.addInitScript(() => { window.__shared = null; navigator.share = (d) => { window.__shared = d; return Promise.resolve(); }; });
    await page.goto(base + '/#protocol');
    await page.waitForTimeout(700);
    await page.click('#doctorReportShareBtn');
    await page.waitForTimeout(300);
    const shared = await page.evaluate(() => window.__shared);
    check('doctor report share sends readable text', shared && shared.text.indexOf('סיכום פרוטוקול') !== -1 && shared.text.indexOf('<') === -1 && shared.text.split('\n').length > 8 && !errors.length, { shared, errors });
    await ctx.close();
  });

  // 16. Lab values are saved with dates and drawn as a history chart
  jobs.push(async () => {
    const { ctx, page, errors } = await openPage(browser, base, { seed: { selectedLabMetric: 'ferritin', labHistory: { ferritin: [{ d: '2026-10-01', v: 15 }] } } });
    await page.goto(base + '/#settings');
    await page.waitForTimeout(800);
    await page.fill('#updateLabValInput', '28');
    await page.click('#saveLabValBtn');
    await page.waitForTimeout(400);
    const st = await readState(page);
    const hasSvg = await page.evaluate(() => !!document.querySelector('#labHistoryBox svg'));
    const text = await page.evaluate(() => document.getElementById('labHistoryBox').innerText);
    check('lab history records dated points and draws a chart', st.labHistory.ferritin.length === 2 && st.labHistory.ferritin[1].v === 28 && hasSvg && /עלייה/.test(text) && !errors.length, { h: st.labHistory, hasSvg, text, errors });
    await ctx.close();
  });

  // 17. Text from outside cannot turn into markup via entities or quotes
  jobs.push(async () => {
    const { ctx, page, errors } = await openPage(browser, base, {
      seed: { activeTab: 'recipes', recipesSubTab: 'shopping', shoppingList: [{ id: 'y', name: "&lt;img src=x onerror=window.pwned2()&gt;' onfocus='x", cat: 'אחר', qty: 1, checked: false }] },
    });
    let fired = false;
    await page.exposeFunction('pwned2', () => { fired = true; });
    await page.goto(base + '/#recipes');
    await page.waitForTimeout(800);
    const imgs = await page.evaluate(() => document.querySelectorAll('#tab-recipes img[src="x"]').length);
    check('entities and quotes stay plain text', !fired && imgs === 0 && !errors.length, { fired, imgs, errors });
    await ctx.close();
  });

  // 18. A sync conflict merges both devices' changes instead of dropping the local ones
  jobs.push(async () => {
    const { ctx, page, errors } = await openPage(browser, base, { seed: { pillInventory: { supp_d3: 55 } } });
    const posts = [];
    let n = 0, sent = false;
    await ctx.route('**/api/sync*', async (route) => {
      const req = route.request();
      if (req.method() === 'GET') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, payload: null, updatedAt: null }) });
      n++;
      const body = JSON.parse(req.postData() || '{}');
      posts.push(body);
      if (!sent && todayOf(JSON.parse(body.payload.mainStateRaw)).checkedSupplements.supp_iron) {
        sent = true;
        const local = JSON.parse(body.payload.mainStateRaw);
        const remote = JSON.parse(JSON.stringify(local));
        const day = remote.days[appNow().getDay()];
        day.checkedSupplements = { supp_b12: true };
        day.waterCount = 2;
        return route.fulfill({ status: 409, contentType: 'application/json', body: JSON.stringify({ ok: false, conflict: true, payload: { mainStateRaw: JSON.stringify(remote) }, updatedAt: '2030-01-01T00:00:00.000Z' }) });
      }
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, updatedAt: '2030-01-02T00:00:00.000Z' }) });
    });
    await page.goto(base + '/');
    await page.waitForTimeout(800);
    await page.evaluate(() => document.querySelector('[data-pill-toggle="supp_iron"]').click());
    await page.waitForTimeout(2500);
    const st = await readState(page);
    const day = st.days[appNow().getDay()];
    const last = posts[posts.length - 1];
    const lastDay = JSON.parse(last.payload.mainStateRaw).days[appNow().getDay()];
    check('sync conflict keeps both devices\' changes', posts.length >= 2 && day.checkedSupplements.supp_iron && day.checkedSupplements.supp_b12 && lastDay.checkedSupplements.supp_iron && lastDay.checkedSupplements.supp_b12 && !errors.length, { posts: posts.length, day: day.checkedSupplements, lastDay: lastDay.checkedSupplements, errors });
    await ctx.close();
  });

  // 19. The home board: pills and stock, B12 halves, water, mood
  jobs.push(async () => {
    const { ctx, page, errors } = await openPage(browser, base, { seed: { pillInventory: { supp_iron: 45, supp_b12: 52 } } });
    await page.goto(base + '/');
    await page.waitForTimeout(700);
    const day = async () => { const st = await readState(page); return { d: st.days[appNow().getDay()], inv: st.pillInventory }; };
    const tap = async (sel) => { await page.click(sel); await page.waitForTimeout(150); return day(); };
    const on = await tap('[data-item="supp_iron"]');
    const again = await tap('[data-item="supp_iron"]'); // an accidental double tap keeps the mark
    await page.waitForTimeout(950);
    const still = await tap('[data-item="supp_iron"]'); // a later tap only offers to undo
    const off = await tap('.toast-undo-btn');
    check('a marked item is never removed by a tap alone', again.d.checkedSupplements.supp_iron && still.d.checkedSupplements.supp_iron && still.inv.supp_iron === 44, { again: again.inv, still: still.inv });
    check('board pill updates stock and can be undone', on.d.checkedSupplements.supp_iron && on.inv.supp_iron === 44 && !off.d.checkedSupplements.supp_iron && off.inv.supp_iron === 45, { on: on.inv, off: off.inv });
    const h1 = await tap('[data-item="morning"]');
    const h2 = await tap('[data-item="noon"]');
    const h3 = await tap('.toast-undo-btn');
    check('B12 counts as taken and uses stock only after both halves', !h1.d.checkedSupplements.supp_b12 && h1.inv.supp_b12 === 52 && h2.d.checkedSupplements.supp_b12 && h2.inv.supp_b12 === 51 && !h3.d.checkedSupplements.supp_b12 && h3.inv.supp_b12 === 52, { h1: h1.inv, h2: h2.inv, h3: h3.inv });
    const w1 = await tap('#boardWaterBtn');
    const w0 = await tap('#boardWaterMinus');
    check('water tile adds exactly one glass and removes it', w1.d.waterCount === 1 && w0.d.waterCount === 0, [w1.d.waterCount, w0.d.waterCount]);
    await tap('[data-board-mood="tired"]');
    const pressed = await page.getAttribute('[data-board-mood="tired"]', 'aria-pressed');
    check('board mood is saved and shown', (await day()).d.mood === 'tired' && pressed === 'true' && !errors.length, { pressed, errors });
    await ctx.close();
  });

  // 20. Nothing on the board is cut off or hard to read, on small and regular phones, day and night
  jobs.push(async () => {
    const bad = [];
    await Promise.all([['iPhone SE', 'light'], ['iPhone SE', 'dark'], ['iPhone 13', 'light'], ['iPhone 13', 'dark']].map(async ([name, theme]) => {
      const { ctx, page } = await openPage(browser, base, { theme, device: name });
      await page.goto(base + '/');
      await page.waitForTimeout(800);
      const r = await page.evaluate(() => {
        const out = [];
        const nums = (c) => (c.match(/[\d.]+/g) || []).map(Number);
        const lum = (c) => { const f = c.slice(0, 3).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * f[0] + 0.7152 * f[1] + 0.0722 * f[2]; };
        const tiles = document.querySelectorAll('#homeBoard .bd-tile');
        if (tiles.length < 7) out.push('tiles: ' + tiles.length);
        if (document.documentElement.scrollWidth > innerWidth) out.push('page scrolls sideways');
        tiles.forEach((t) => {
          const box = t.getBoundingClientRect();
          // solid stops of the tile fill (translucent glows are skipped)
          const stops = (getComputedStyle(t).backgroundImage.match(/rgb\([^)]+\)/g) || []).map(nums);
          if (box.left < 0 || box.right > innerWidth + 0.5) out.push(t.className + ' off screen');
          t.querySelectorAll('.bd-key').forEach((k) => { const x = k.getBoundingClientRect(), y = k.querySelector('b').getBoundingClientRect(); const g = document.createRange(); g.selectNodeContents(k.querySelector('b')); const w = g.getBoundingClientRect(); if (w.left < x.left - .5 || w.right > x.right + .5 || y.height > 44) bad.push('key text ' + k.innerText); });
          t.querySelectorAll('h3, b, small, th, .bd-note, time, .bd-when span').forEach((e) => {
            if (!e.textContent.trim() || !e.getClientRects().length) return;
            const range = document.createRange(); range.selectNodeContents(e);
            const q = range.getBoundingClientRect();
            if (q.left < box.left - 0.5 || q.right > box.right + 0.5 || q.bottom > box.bottom + 0.5) out.push('cut: ' + e.textContent.trim());
            const ink = lum(nums(getComputedStyle(e).color));
            stops.forEach((s) => { const b = lum(s); const c = (Math.max(ink, b) + 0.05) / (Math.min(ink, b) + 0.05); if (c < 4.5) out.push('contrast ' + c.toFixed(1) + ': ' + e.textContent.trim()); });
          });
        });
        return out;
      });
      r.forEach((x) => bad.push(name + ' ' + theme + ' ' + x));
      await ctx.close();
    }));
    check('board tiles fit and are readable on phones, day and night', bad.length === 0, bad.slice(0, 12));
  });

  // 21. Numbers roll up to the true value, on every tab, and stay plain text
  jobs.push(async () => {
    const { ctx, page, errors } = await openPage(browser, base, { seed: { pillInventory: { supp_iron: 45 } } });
    await page.goto(base + '/#settings');
    await page.waitForTimeout(250);
    const mid = await page.evaluate(() => !!document.querySelector('#donutCenterPct lt-num'));
    await page.waitForTimeout(1900);
    const end = await page.evaluate(() => { const n = document.querySelector('#donutCenterPct lt-num'); return { text: document.getElementById('donutCenterPct').innerText, rolling: n.shadowRoot.querySelectorAll('.d').length, hidden: n.hasAttribute('wait') }; });
    check('numbers roll up and settle as plain text', mid && end.text === '21%' && end.rolling === 0 && !end.hidden && !errors.length, { mid, end, errors });
    await ctx.close();
  });

  // 22. Every 3D picture used on any tab exists, and offline ones are cached by the worker
  jobs.push(async () => {
    const { ctx, page } = await openPage(browser, base, {});
    const lost = [];
    page.on('response', (r) => { if (r.status() >= 400 && /img\/3d/.test(r.url())) lost.push(r.url()); });
    await page.goto(base + '/');
    for (const t of TABS) { await page.evaluate((x) => { location.hash = x; }, t); await page.reload(); await page.waitForTimeout(350); }
    const sw = require('fs').readFileSync(require('path').join(__dirname, '..', 'OneSignalSDKWorker.js'), 'utf8');
    for (const m of sw.match(/\/img\/3d\/\w+\.webp/g) || []) { const r = await page.request.get(base + m); if (!r.ok()) lost.push(m); }
    check('all 3D pictures load', lost.length === 0, lost);
    await ctx.close();
  });


  // 23. Cloud sync never takes a mark away. A tiny fake cloud with adjustable delays, shared by the devices.
  const fakeCloud = (first) => {
    const c = { row: first ? { payload: { mainStateRaw: JSON.stringify(first) }, updatedAt: '2026-01-01T00:00:00.000Z' } : null, n: 0, getDelay: 0, postDelay: 0, down: false, posts: 0 };
    c.main = () => JSON.parse(c.row.payload.mainStateRaw);
    c.attach = (ctx) => ctx.route('**/api/sync*', async (route) => {
      if (c.down) return route.abort();
      const post = route.request().method() === 'POST', reply = (status, json) => route.fulfill({ status, json }).catch(() => {});
      const seen = c.row; // the answer reflects the moment of the request, however late it arrives
      if (!post) { await new Promise((r) => setTimeout(r, c.getDelay)); return reply(200, { ok: true, payload: seen && seen.payload, updatedAt: seen && seen.updatedAt }); }
      c.posts++;
      const body = JSON.parse(route.request().postData());
      if (c.row && body.baseUpdatedAt && c.row.updatedAt > body.baseUpdatedAt) return reply(409, { ok: false, conflict: true, payload: c.row.payload, updatedAt: c.row.updatedAt });
      c.row = { payload: body.payload, updatedAt: '2026-06-01T00:00:' + String(++c.n).padStart(2, '0') + '.000Z' };
      const at = c.row.updatedAt;
      await new Promise((r) => setTimeout(r, c.postDelay));
      return reply(200, { ok: true, updatedAt: at });
    });
    return c;
  };
  const device = async (cloud) => { const d = await openPage(browser, base, {}); await cloud.attach(d.ctx); await d.page.goto(base + '/'); return d; };
  const press = (page, item) => page.evaluate((i) => document.querySelector('[data-item="' + i + '"]').click(), item);
  const undo = (page) => page.evaluate(() => document.querySelector('.toast-undo-btn').click());
  const todayOf = (st) => st.days[appNow().getDay()];
  const shown = (page, item) => page.evaluate((i) => document.querySelector('[data-item="' + i + '"]').getAttribute('aria-pressed') === 'true', item);

  jobs.push(async () => {
    const cloud = fakeCloud({ waterGoal: 9 });
    cloud.getDelay = 1500;
    const { ctx, page, errors } = await device(cloud);
    await page.waitForTimeout(500);
    await press(page, 'supp_iron'); // while the first pull is still on its way
    await page.waitForTimeout(3200);
    const st = await readState(page);
    check('a mark made while loading from the cloud stays', (await shown(page, 'supp_iron')) && todayOf(st).checkedSupplements.supp_iron && todayOf(cloud.main()).checkedSupplements.supp_iron && st.waterGoal === 9 && !errors.length, { day: todayOf(st), errors });
    cloud.postDelay = 1200;
    await press(page, 'st_iron');
    await page.waitForTimeout(1000);
    await press(page, 'supp_probiotic'); // while the previous save is still on its way
    await page.waitForTimeout(4200);
    const c = todayOf(cloud.main());
    check('a mark made during a save is saved too', c.checkedMeals.st_iron && c.checkedSupplements.supp_probiotic && (await shown(page, 'supp_probiotic')), c);
    await ctx.close();
  });

  jobs.push(async () => {
    const cloud = fakeCloud(null);
    const a = await device(cloud);
    await a.page.waitForTimeout(900);
    cloud.down = true;
    await press(a.page, 'supp_iron');
    await a.page.waitForTimeout(900);
    cloud.down = false;
    const b = await device(cloud); // another phone saves something meanwhile
    await b.page.waitForTimeout(700);
    await press(b.page, 'supp_zinc');
    await b.page.waitForTimeout(1200);
    await a.page.reload();
    await a.page.waitForTimeout(2000);
    const c = todayOf(cloud.main());
    check('an offline mark survives closing the app and reaches the cloud', c.checkedSupplements.supp_iron && c.checkedSupplements.supp_zinc && (await shown(a.page, 'supp_iron')) && (await shown(a.page, 'supp_zinc')), c);
    // Undo on one phone wins over the older mark on the other, and does not come back.
    await b.page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await b.page.waitForTimeout(800);
    await press(b.page, 'supp_iron');
    await undo(b.page);
    await b.page.waitForTimeout(100);
    await press(a.page, 'supp_magnesium');
    await a.page.waitForTimeout(2200);
    await b.page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await b.page.waitForTimeout(900);
    const u = todayOf(cloud.main());
    check('two phones: the latest action wins for each item', !u.checkedSupplements.supp_iron && u.checkedSupplements.supp_magnesium && u.checkedSupplements.supp_zinc && !(await shown(b.page, 'supp_iron')) && (await shown(b.page, 'supp_magnesium')) && !a.errors.length && !b.errors.length, u);
    await a.ctx.close(); await b.ctx.close();
  });

  jobs.push(async () => {
    const cloud = fakeCloud({ waterGoal: 9, shoppingList: [{ id: 'x1', name: 'אורז', cat: 'other', qty: 1 }] });
    cloud.getDelay = 700;
    const { ctx, page } = await openPage(browser, base, {});
    await cloud.attach(ctx);
    await page.goto(base + '/');
    await page.waitForTimeout(300);
    await press(page, 'supp_iron');
    await page.waitForTimeout(2600);
    const c = cloud.main();
    check('a new phone never replaces the data in the cloud', c.waterGoal === 9 && c.shoppingList.length === 1 && todayOf(c).checkedSupplements.supp_iron, { goal: c.waterGoal, shop: c.shoppingList });
    await ctx.close();
  });

  // 24. The right day: open since last night, and after midnight
  jobs.push(async () => {
    const { ctx, page, errors } = await openPage(browser, base, { ownClock: true });
    await page.clock.install({ time: new Date('2026-12-29T21:00:00+02:00') });
    await page.goto(base + '/');
    await page.clock.runFor(1000);
    await press(page, 'supp_iron');
    await page.clock.setSystemTime(new Date('2026-12-30T00:30:00+02:00'));
    await page.clock.runFor(21000);
    await press(page, 'supp_magnesium');
    await page.clock.runFor(1000);
    const night = await readState(page);
    check('a pill taken at 00:30 belongs to the evening before', night.days[2].checkedSupplements.supp_magnesium && night.days[2].checkedSupplements.supp_iron && !night.days[3].checkedSupplements.supp_magnesium, night.days[2]);
    await page.clock.setSystemTime(new Date('2026-12-30T07:05:00+02:00'));
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    const fresh = await shown(page, 'supp_iron');
    await press(page, 'supp_iron');
    await page.clock.runFor(1000);
    const st = await readState(page);
    check('left open overnight: the morning mark goes to today and yesterday is kept', !fresh && st.days[3].checkedSupplements.supp_iron && st.days[2].checkedSupplements.supp_iron && st.selectedDayIndex === 3 && !errors.length, { d2: st.days[2].checkedSupplements, d3: st.days[3].checkedSupplements, errors });
    await ctx.close();
  });

  // 25. Pill and food side by side: each key marks exactly itself; the "now" button marks its whole row
  jobs.push(async () => {
    const { ctx, page, errors } = await openPage(browser, base, { ownClock: true });
    await page.clock.install({ time: new Date('2026-12-30T08:40:00+02:00') });
    await page.goto(base + '/');
    await page.clock.runFor(1000);
    const flat = async () => { const d = (await readState(page)).days[3]; return [].concat(Object.keys(d.checkedSupplements).filter((k) => d.checkedSupplements[k]), Object.keys(d.checkedMeals).filter((k) => d.checkedMeals[k]), Object.keys(d.b12Halves).filter((k) => d.b12Halves[k])).sort().join(); };
    await page.click('#heroMarkCurrentMealBtn');
    const hero = await flat();
    check('"now" marks only its own row (half a B12 in the morning)', hero === 'morning,st_breakfast', hero);
    await undo(page);
    const none = await flat();
    const items = await page.$$eval('.bd-key', (l) => l.map((b) => b.getAttribute('data-item')));
    const wrong = [], so = [];
    for (const it of items) {
      await press(page, it); so.push(it);
      const want = so.concat(so.includes('morning') && so.includes('noon') ? ['supp_b12'] : []).sort().join();
      if ((await flat()) !== want) wrong.push([it, await flat()]);
    }
    const odd = await page.$$eval('.bd-pair', (l) => l.map((p) => [...p.children].map((c) => { const r = c.getBoundingClientRect(); return [Math.round(r.top), Math.round(r.height)]; })).filter((k) => k.length < 2 || k.some((r) => Math.abs(r[0] - k[0][0]) > 5 || r[1] < 56)));
    check('each pill and food key marks exactly itself, side by side', none === '' && items.length === 13 && !wrong.length && !odd.length && !errors.length, { none, items, wrong, odd, errors });
    await ctx.close();
  });

  // 26. Every visible button on every tab does something, throws nothing, and is big enough for a finger
  ['today', 'protocol', 'recipes', 'settings', 'matrix', 'reminders', 'assistant', 'config'].forEach((tab) => jobs.push(async () => {
    const { ctx, page, errors } = await openPage(browser, base, { ownClock: true });
    await page.goto(base + '/#' + tab);
    await page.waitForTimeout(500);
    const r = await page.evaluate(async (tab) => {
      const wait = (ms) => new Promise((f) => setTimeout(f, ms));
      let acted = 0;
      window.print = () => { acted++; };
      window.open = () => { acted++; return null; };
      HTMLInputElement.prototype.click = function () { acted++; };
      Element.prototype.scrollIntoView = () => { acted++; };
      const back = () => document.querySelector('[data-tab="' + tab + '"]').click();
      const keyOf = (e) => e.id || [...e.attributes].filter((a) => a.name.startsWith('data-')).map((a) => a.name + a.value).join() || e.className.slice(0, 40) + e.innerText;
      const seen = new Set(), dead = [], small = [];
      const root = document.getElementById('tab-' + tab);
      const segs = [...root.querySelectorAll('[data-seg-target]')], opened = new Set();
      for (let i = 0; i < 400; i++) {
        const open = [...root.querySelectorAll('button')].filter((e) => e.offsetParent && !seen.has(keyOf(e)) && !(segs.includes(e) && !opened.has(e)));
        const el = open.find((e) => !e.disabled);
        if (!el && open.length && i < 380) { await wait(120); if (!open.some((e) => !e.disabled) && open.every((e) => e.id === 'boardWaterMinus')) open.forEach((e) => seen.add(keyOf(e))); continue; }
        if (!el) { const seg = segs.find((e) => !opened.has(e)); if (!seg) break; opened.add(seg); seg.click(); await wait(40); continue; }
        const k = keyOf(el), box = el.getBoundingClientRect(), on = el.matches('.active, .is-active, [aria-selected="true"], [aria-pressed="true"]');
        seen.add(k);
        if (box.height < 40) small.push(k.slice(0, 30) + ':' + Math.round(box.height));
        let changes = 0;
        const mo = new MutationObserver((l) => { changes += l.length; });
        mo.observe(document.documentElement, { subtree: true, childList: true, attributes: true, characterData: true });
        const before = acted + location.hash + (document.activeElement && document.activeElement.id);
        el.click();
        await wait(40);
        mo.disconnect();
        if (!changes && !on && before === acted + location.hash + (document.activeElement && document.activeElement.id)) dead.push(k.slice(0, 40));
        document.querySelectorAll('[role="dialog"]').forEach((d) => { if (d.offsetParent) document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); });
        if (location.hash !== '#' + tab) { back(); await wait(30); }
      }
      return { count: seen.size, dead, small };
    }, tab);
    check('every button works: ' + tab, r.count > 3 && !r.dead.length && !r.small.length && !errors.length, Object.assign(r, { errors }));
    await ctx.close();
  }));

  // 27. Everything Lior enters is still there after a refresh, and a backup restores it
  jobs.push(async () => {
    const { ctx, page, errors } = await openPage(browser, base, { onDialog: (d) => d.accept() });
    const go = async (tab, seg) => { await page.evaluate(([t, g]) => { document.querySelector('[data-tab="' + t + '"]').click(); if (g) document.querySelector('[data-seg-target="' + g + '"]').click(); }, [tab, seg]); await page.waitForTimeout(80); };
    const click = (sel) => page.evaluate((x) => document.querySelector(x).click(), sel);
    await page.goto(base + '/');
    await page.waitForTimeout(600);
    await press(page, 'supp_iron'); await press(page, 'st_iron');
    await click('#boardWaterBtn'); await click('#boardWaterBtn');
    await click('[data-board-mood="great"]');
    await go('settings', 'metricsInventoryPanel');
    await click('[data-inv-inc="supp_zinc"]');
    await go('settings', 'metricsChartsPanel');
    await page.evaluate(() => { document.getElementById('updateLabValInput').value = '33'; });
    await click('#saveLabValBtn');
    await go('recipes');
    await page.evaluate(() => { document.getElementById('newShopItemInput').value = 'פריט בדיקה'; });
    await click('#addShopItemBtn');
    await go('config', 'configSchedulePanel');
    await click('#schedWakePlusBtn');
    await click('#schedSaveApplyBtn');
    await page.waitForTimeout(300);
    const pick = (st) => { const d = todayOf(st); return JSON.stringify([d.checkedSupplements.supp_iron, d.checkedMeals.st_iron, d.waterCount, d.mood, st.pillInventory, st.labCurrentValues.ferritin, st.shoppingList.map((x) => x.name), st.customSchedule]); };
    const before = await readState(page);
    await page.reload();
    await page.waitForTimeout(700);
    const after = await readState(page);
    const d = todayOf(after);
    const all = d.checkedSupplements.supp_iron && d.checkedMeals.st_iron && d.waterCount === 2 && d.mood === 'great' && after.pillInventory.supp_zinc === 51 && after.labCurrentValues.ferritin === 33 && after.shoppingList.some((x) => x.name === 'פריט בדיקה') && after.customSchedule.wakeTime !== '07:00';
    check('everything entered survives a refresh', all && pick(before) === pick(after) && !errors.length, { after: pick(after), errors });
    await page.evaluate(() => { localStorage.removeItem('lior_tray_v9_clean_full'); });
    await page.reload();
    await page.waitForTimeout(500);
    await page.setInputFiles('#importBackupInput', { name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(after)) });
    await page.waitForTimeout(500);
    check('a backup file restores everything', pick(await readState(page)) === pick(after), pick(await readState(page)));
    await ctx.close();
  });

  // 28. Reminders: a taken B12 half is not nagged about, and the open one is. No real push is sent.
  jobs.push(async () => {
    const vm = require('vm'), path = require('path'), file = path.join(__dirname, '..', 'api', 'cron.js');
    const run = async (iso, day) => {
      const sent = [], at = new Date(iso);
      class FakeDate extends Date { constructor(...a) { if (a.length) super(...a); else super(at); } static now() { return +at; } }
      const state = { days: { 3: Object.assign({ dateKey: '2026-12-30', checkedSupplements: {}, checkedMeals: { st_breakfast: true, st_snack: true, st_lunch: true, st_dinner: true } }, day) } };
      const fakeFetch = async (url, o) => {
        if (/onesignal/.test(url)) { sent.push(JSON.parse(o.body)); return { ok: true, status: 200, json: async () => ({}) }; }
        return { ok: true, status: 200, json: async () => (/lior_main/.test(url) ? [{ id: 'lior_main', payload: { mainStateRaw: JSON.stringify(state) } }] : []) };
      };
      const mod = { exports: {} };
      const env = { ONESIGNAL_REST_API_KEY: 'x', SUPABASE_URL: 'http://db.test', SUPABASE_ANON_KEY: 'x', SUPABASE_KEY: 'x' };
      const req = (m) => (/security/.test(m) ? { applyCors: () => false, hasAppAccess: () => true, hasCronAccess: () => true, supabaseConfig: () => ({ url: 'http://db.test', key: 'x', headers: {} }) } : require(m));
      vm.runInNewContext(require('fs').readFileSync(file, 'utf8'), { module: mod, require: req, process: { env }, fetch: fakeFetch, Date: FakeDate, Intl, console, URL, encodeURIComponent });
      let out = null;
      const res = { status() { return this; }, json(j) { out = j; return this; }, setHeader() {}, end() {} };
      await mod.exports({ method: 'GET', query: {}, headers: {} }, res);
      return { titles: sent.map((x) => x.headings.he).join(' | '), urls: sent.map((x) => x.url).join(' '), out };
    };
    const taken = { supp_iron: true, supp_probiotic: true, supp_d3: true };
    const a = await run('2026-12-30T08:32:00+02:00', { checkedSupplements: { supp_iron: true }, b12Halves: { morning: false, noon: false } });
    const b = await run('2026-12-30T08:32:00+02:00', { checkedSupplements: { supp_iron: true }, b12Halves: { morning: true, noon: false } });
    const c = await run('2026-12-30T14:30:00+02:00', { checkedSupplements: taken, b12Halves: { morning: true, noon: false } });
    check('reminders know the two halves of the B12', /½ B12 בוקר/.test(a.titles) && /supp_b12%3Amorning/.test(a.urls) && !/B12/.test(b.titles) && /½ B12 צהריים/.test(c.titles) && !/בוקר/.test(c.titles), { a, b, c });
  });

  // ONLY=text runs just the checks whose code mentions it. One crashed check never hides the others.
  const todo = process.env.ONLY ? jobs.filter((j) => j.toString().includes(process.env.ONLY)) : jobs;
  const next = async () => { while (todo.length) { const j = todo.shift(); try { await j(); } catch (e) { check('crashed: ' + ((j.toString().match(/check\('([^']+)/) || [])[1]), false, e.message.slice(0, 300)); } } };
  await Promise.all(Array.from({ length: Math.max(4, Math.min(8, require('os').cpus().length)) }, next));

  await browser.close();
  server.close();
  console.log(failures ? '\n' + failures + ' check(s) FAILED' : '\nAll checks passed');
  process.exit(failures ? 1 : 0);
}

main().catch((e) => { console.error(e); process.exit(1); });
