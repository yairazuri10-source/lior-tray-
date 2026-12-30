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

async function openPage(browser, base, opts) {
  opts = opts || {};
  const device = opts.desktop ? { viewport: { width: 1280, height: 850 } } : devices[opts.device || 'iPhone 13'];
  const ctx = await browser.newContext(Object.assign({}, device, { colorScheme: opts.theme || 'light', serviceWorkers: opts.sw ? 'allow' : 'block' }));
  await ctx.route(/^https?:\/\/(?!localhost)/, (r) => r.abort());
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('dialog', (d) => (opts.onDialog ? opts.onDialog(d) : d.dismiss()));
  if (opts.onboarded !== false) await page.addInitScript(() => { try { localStorage.setItem('lior_tray_onboarded', '1'); } catch (e) {} });
  if (opts.seed) {
    await page.addInitScript((a) => {
      if (sessionStorage.getItem('seeded')) return;
      sessionStorage.setItem('seeded', '1');
      localStorage.setItem(a.key, JSON.stringify(a.seed));
    }, { key: KEY, seed: typeof opts.seed === 'function' ? opts.seed() : opts.seed });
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
    await page.evaluate(() => document.querySelector('[data-pill-toggle="supp_d3"]').click());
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
    const old = new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 10);
    const { ctx, page } = await openPage(browser, base, {
      seed: () => {
        const days = {};
        for (let i = 0; i < 7; i++) days[i] = { checkedSupplements: {}, checkedMeals: {}, waterCount: 0 };
        days[new Date().getDay()] = { dateKey: new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 10), checkedSupplements: { supp_iron: true }, checkedMeals: {}, waterCount: 3 };
        return { days };
      },
    });
    await page.goto(base + '/');
    await page.waitForTimeout(1200);
    const st = await readState(page);
    const today = new Date().getDay();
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
    const ctx = await browser.newContext(Object.assign({}, devices[dev], { serviceWorkers: 'block' }));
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
    const marked = st.days[new Date().getDay()].checkedSupplements.supp_zinc === true;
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
      'exportBackupBtn', 'remindersEditSchedBtn', 'sendDailySummaryWaBtn', 'downloadIcsBtn', 'aiChatSendBtn', 'quickJumpShoppingBtn',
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
          const d = new Date(Date.now() - i * 864e5);
          const k = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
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
    let n = 0;
    await ctx.route('**/api/sync', async (route) => {
      const req = route.request();
      if (req.method() === 'GET') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, payload: null, updatedAt: null }) });
      n++;
      const body = JSON.parse(req.postData() || '{}');
      posts.push(body);
      if (n === 1) {
        const local = JSON.parse(body.payload.mainStateRaw);
        const remote = JSON.parse(JSON.stringify(local));
        const day = remote.days[new Date().getDay()];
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
    const day = st.days[new Date().getDay()];
    const last = posts[posts.length - 1];
    const lastDay = JSON.parse(last.payload.mainStateRaw).days[new Date().getDay()];
    check('sync conflict keeps both devices\' changes', posts.length >= 2 && day.checkedSupplements.supp_iron && day.checkedSupplements.supp_b12 && lastDay.checkedSupplements.supp_iron && lastDay.checkedSupplements.supp_b12 && !errors.length, { posts: posts.length, day: day.checkedSupplements, lastDay: lastDay.checkedSupplements, errors });
    await ctx.close();
  });

  // 19. The home board: pills and stock, B12 halves, water, mood
  jobs.push(async () => {
    const { ctx, page, errors } = await openPage(browser, base, { seed: { pillInventory: { supp_iron: 45, supp_b12: 52 } } });
    await page.goto(base + '/');
    await page.waitForTimeout(700);
    const day = async () => { const st = await readState(page); return { d: st.days[new Date().getDay()], inv: st.pillInventory }; };
    const tap = async (sel) => { await page.click(sel); await page.waitForTimeout(150); return day(); };
    const on = await tap('[data-pill="supp_iron"]');
    const off = await tap('[data-pill="supp_iron"]');
    check('board pill updates stock and can be undone', on.d.checkedSupplements.supp_iron && on.inv.supp_iron === 44 && !off.d.checkedSupplements.supp_iron && off.inv.supp_iron === 45, { on: on.inv, off: off.inv });
    const h1 = await tap('[data-half="morning"]');
    const h2 = await tap('[data-half="noon"]');
    const h3 = await tap('[data-half="noon"]');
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
          t.querySelectorAll('h3, b, small, th, .bd-note, .bd-cell-name, .bd-cell-meta').forEach((e) => {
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

  const next = async () => { while (jobs.length) await jobs.shift()(); };
  await Promise.all([next(), next(), next(), next()]);

  await browser.close();
  server.close();
  console.log(failures ? '\n' + failures + ' check(s) FAILED' : '\nAll checks passed');
  process.exit(failures ? 1 : 0);
}

main().catch((e) => { console.error(e); process.exit(1); });
