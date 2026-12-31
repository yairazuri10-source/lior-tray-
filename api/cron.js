// Vercel Serverless Function — Save as api/cron.js in your lior-tray- GitHub repo
// Triggered every 10-15 minutes for free by cron-job.org
// Features:
//  1. Warm "Good Morning" start-of-day push at wake-up time
//  2. Exact-time + 1st missed push notifications for Supplements AND Meals (synced from Supabase)
//  3. Consolidated follow-up reminder every 2 hours (10:00-21:00) for anything still missed today
//  4. Smart Afternoon Water Reminder (16:00) if under half daily water goal
//  5. Low Bottle Inventory Alert (11:00) when any supplement has <= 7 pills left
//  6. Warm Encouraging Evening Summary (21:30)
//  7. Quiet hours guard (no notifications 22:45-06:40 Israel time) & ?test=1 live test

const { applyCors, hasAppAccess, hasCronAccess, denied, parseJsonBody, supabaseConfig } = require('./_lib/security');

const DEFAULT_SUPPS = [
  { id: 'supp_iron', shortName: 'ברזל ביסגליצינאט', dueTimeStr: '07:00', shortRule: 'על קיבה ריקה עם מים ולימון (שעתיים הפרדה מקפה/חלב)' },
  { id: 'supp_b12', shortName: 'B12 + פולאט', dueTimeStr: '08:30', shortRule: 'עם ארוחת בוקר ללא חלב' },
  { id: 'supp_probiotic', shortName: 'פרוביוטיקה בולארדי', dueTimeStr: '12:30', shortRule: 'עם מים בטמפרטורת החדר בלבד' },
  { id: 'supp_d3', shortName: 'ויטמין D3 & K2', dueTimeStr: '14:00', shortRule: 'עם ארוחה שומנית (שמן זית, אבוקדו או טחינה)' },
  { id: 'supp_zinc', shortName: 'אבץ פיקולינאט', dueTimeStr: '20:00', shortRule: 'עם ארוחת ערב קלה' },
  { id: 'supp_magnesium', shortName: 'מגנזיום גליצינאט', dueTimeStr: '22:00', shortRule: 'שעה לפני השינה לשינה עמוקה' }
];

const DEFAULT_MEALS = [
  { slotKey: 'st_breakfast', name: 'ארוחת בוקר', defaultTime: '08:30', tip: 'פחמימה מורכבת וביצה/טוסט לשמירה על סוכר יציב' },
  { slotKey: 'st_snack', name: 'ארוחת ביניים', defaultTime: '12:30', tip: 'פרי + שקדים למניעת נפילת סוכר' },
  { slotKey: 'st_lunch', name: 'ארוחת צהריים', defaultTime: '14:00', tip: 'ארוחה מאוזנת עם שומן בריא לספיגת D3' },
  { slotKey: 'st_dinner', name: 'ארוחת ערב', defaultTime: '20:00', tip: 'ארוחה קלה לפני האבץ למניעת בחילה' }
];

function getIsraelNow() {
  const now = new Date();
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jerusalem',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  }).formatToParts(now);

  const map = {};
  for (const p of parts) map[p.type] = p.value;

  const weekdayMap = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  const hour = parseInt(map.hour, 10) % 24;
  const minute = parseInt(map.minute, 10);

  return {
    dateKey: `${map.year}-${map.month}-${map.day}`,
    dayIndex: weekdayMap[map.weekday] !== undefined ? weekdayMap[map.weekday] : now.getDay(),
    hour,
    minute,
    totalMinutes: hour * 60 + minute,
    timeStr: `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`
  };
}

function parseMinutes(tStr) {
  const [h, m] = String(tStr || '08:00').split(':').map(n => parseInt(n, 10));
  return (isNaN(h) ? 8 : h) * 60 + (isNaN(m) ? 0 : m);
}

function formatMinutes(mins) {
  const m = ((mins % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

const APP_URL = 'https://lior-tray.vercel.app';

// Tapping a supplement notification opens the app on that pill; the "לקחתי ✓"
// button (Android/desktop Chrome) marks it straight away.
function pillLinks(suppId, half) {
  const id = encodeURIComponent(half ? `${suppId}:${half}` : suppId);
  return {
    url: `${APP_URL}/?focus=${id}#today`,
    buttons: [{ id: 'take', text: 'לקחתי ✓', url: `${APP_URL}/?take=${id}#today` }]
  };
}

async function sendOneSignalPush({ appId, restKey, title, body, url, buttons }) {
  const res = await fetch('https://api.onesignal.com/notifications', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Key ${restKey}`
    },
    body: JSON.stringify({
      app_id: appId,
      included_segments: ['Total Subscriptions'],
      headings: { he: title, en: title },
      contents: { he: body, en: body },
      url: url || APP_URL,
      ...(Array.isArray(buttons) && buttons.length ? { web_buttons: buttons } : {})
    })
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}

module.exports = async function handler(req, res) {
  if (applyCors(req, res, 'GET, POST, OPTIONS')) return;

  const supa = supabaseConfig();
  const supabaseUrl = supa.url;
  const supabaseKey = supa.key;
  const headers = supa.headers;
  const appId = (process.env.ONESIGNAL_APP_ID || '193f21fd-5c25-4ab8-935a-a984ecc03539').trim();
  const restKey = (process.env.ONESIGNAL_REST_API_KEY || '').trim();

  if (!restKey) {
    return res.status(503).json({ ok: false, error: 'Push is not configured on the server.' });
  }

  // Instant custom message push from Yair: POST /api/cron { title, body } — app access code required
  if (req.method === 'POST') {
    if (!hasAppAccess(req)) return denied(res);
    try {
      const payload = parseJsonBody(req, 8 * 1024);
      const msgBody = String(payload.body || '').trim().slice(0, 500);
      const msgTitle = String(payload.title || 'הודעה מיאיר ❤️').trim().slice(0, 80);
      if (!msgBody) {
        return res.status(400).json({ ok: false, error: 'Missing message body' });
      }
      const sendRes = await sendOneSignalPush({ appId, restKey, title: msgTitle, body: msgBody });
      return res.status(sendRes.ok ? 200 : 502).json({ ok: sendRes.ok, sent: sendRes.ok });
    } catch (err) {
      return res.status(err && err.status ? err.status : 500).json({ ok: false, error: 'Push error' });
    }
  }

  if (req.method !== 'GET') {
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  }

  // Instant test mode: /api/cron?test=1 — app access code required
  if (req.query && req.query.test === '1') {
    if (!hasAppAccess(req)) return denied(res);
    const testRes = await sendOneSignalPush({
      appId,
      restKey,
      title: 'LIOR TRAY — בדיקת התראה ✓',
      body: 'התראות הפוש מחוברות ועובדות בזמן אמת!'
    });
    return res.status(testRes.ok ? 200 : 502).json({ ok: testRes.ok, test: true });
  }

  // Status for the app's settings screen: /api/cron?status=1 — app access code required
  if (req.query && req.query.status === '1') {
    if (!hasAppAccess(req)) return denied(res);
    if (!supabaseUrl || !supabaseKey) return res.status(503).json({ ok: false, error: 'Missing Supabase credentials.' });
    try {
      const r = await fetch(`${supabaseUrl}/rest/v1/lior_tray_state?id=in.(lior_cron_heartbeat,lior_push_log)&select=id,payload`, { method: 'GET', headers });
      const rows = await r.json().catch(() => []);
      if (!r.ok) return res.status(502).json({ ok: false, error: 'Cloud read failed' });
      const hb = (rows.find(x => x.id === 'lior_cron_heartbeat') || {}).payload || {};
      const lg = (rows.find(x => x.id === 'lior_push_log') || {}).payload || {};
      const il = getIsraelNow();
      const sent = lg.dateKey === il.dateKey ? Object.keys(lg.sent || {}).length : 0;
      return res.status(200).json({ ok: true, lastRunAt: hb.at || null, sentToday: sent });
    } catch (e) {
      return res.status(500).json({ ok: false, error: 'Status error' });
    }
  }

  // Scheduled run (cron-job.org / Vercel cron) — CRON_SECRET required once configured
  if (!hasCronAccess(req)) return denied(res);

  if (!supabaseUrl || !supabaseKey) {
    return res.status(503).json({ ok: false, error: 'Missing Supabase credentials.' });
  }

  try {
    const r = await fetch(
      `${supabaseUrl}/rest/v1/lior_tray_state?id=in.(lior_main,lior_push_log)&select=id,payload`,
      { method: 'GET', headers }
    );
    const rows = await r.json().catch(() => []);
    if (!r.ok) {
      return res.status(502).json({ ok: false, error: 'Cloud read failed' });
    }

    const mainRow = (rows || []).find(x => x.id === 'lior_main');
    const logRow = (rows || []).find(x => x.id === 'lior_push_log');

    let state = {};
    let supps = DEFAULT_SUPPS;
    if (mainRow && mainRow.payload) {
      try {
        if (mainRow.payload.mainStateRaw) state = JSON.parse(mainRow.payload.mainStateRaw);
      } catch (e) {}
      try {
        if (mainRow.payload.customSuppsRaw) {
          const parsedSupps = JSON.parse(mainRow.payload.customSuppsRaw);
          if (Array.isArray(parsedSupps) && parsedSupps.length > 0) supps = parsedSupps;
        }
      } catch (e) {}
    }

    const il = getIsraelNow();
    // Heartbeat: lets the app show whether the scheduler is alive.
    try {
      await fetch(`${supabaseUrl}/rest/v1/lior_tray_state?on_conflict=id`, {
        method: 'POST',
        headers: { ...headers, Prefer: 'resolution=merge-duplicates' },
        body: JSON.stringify([{ id: 'lior_cron_heartbeat', payload: { at: new Date().toISOString(), israelTime: il.timeStr }, updated_at: new Date().toISOString() }])
      });
    } catch (e) { console.warn('heartbeat failed', e && e.message); }
    // Weekly server-side backup: on Sundays keep a dated copy of the main state, and keep only the latest 8.
    if (il.dayIndex === 0 && mainRow && mainRow.payload) {
      try {
        const bid = `lior_backup_${il.dateKey}`;
        const chk = await fetch(`${supabaseUrl}/rest/v1/lior_tray_state?id=eq.${bid}&select=id`, { method: 'GET', headers });
        const have = await chk.json().catch(() => []);
        if (chk.ok && Array.isArray(have) && have.length === 0) {
          await fetch(`${supabaseUrl}/rest/v1/lior_tray_state?on_conflict=id`, {
            method: 'POST',
            headers: { ...headers, Prefer: 'resolution=merge-duplicates' },
            body: JSON.stringify([{ id: bid, payload: mainRow.payload, updated_at: new Date().toISOString() }])
          });
          const listRes = await fetch(`${supabaseUrl}/rest/v1/lior_tray_state?id=like.lior_backup_*&select=id&order=id.desc`, { method: 'GET', headers });
          const all = await listRes.json().catch(() => []);
          if (listRes.ok && Array.isArray(all) && all.length > 8) {
            for (const old of all.slice(8)) {
              await fetch(`${supabaseUrl}/rest/v1/lior_tray_state?id=eq.${encodeURIComponent(old.id)}`, { method: 'DELETE', headers });
            }
          }
        }
      } catch (e) { console.warn('backup failed', e && e.message); }
    }
    // Quiet hours guard: 22:45 to 06:40 Israel time
    if (il.totalMinutes < 6 * 60 + 40 || il.totalMinutes > 22 * 60 + 45) {
      return res.status(200).json({ ok: true, israelTime: il.timeStr, quietHours: true, sentCount: 0 });
    }

    let sentLog = (logRow && logRow.payload && logRow.payload.dateKey === il.dateKey)
      ? logRow.payload
      : { dateKey: il.dateKey, sent: {}, lastSummaryMin: -999 };

    if (!sentLog.sent) sentLog.sent = {};
    if (typeof sentLog.lastSummaryMin !== 'number') sentLog.lastSummaryMin = -999;

    // A weekday slot only counts when it belongs to today's date (older slots are last week's data).
    const rawDay = (state.days && state.days[il.dayIndex]) ? state.days[il.dayIndex] : {};
    const dayObj = (!rawDay.dateKey || rawDay.dateKey === il.dateKey) ? rawDay : {};
    const checkedSupps = dayObj.checkedSupplements || {};
    const checkedMeals = dayObj.checkedMeals || {};
    const customSched = state.customSchedule || {};
    const inventory = state.pillInventory || {};
    const waterCount = parseInt(dayObj.waterCount, 10) || 0;
    const waterGoal = parseInt(state.waterGoal, 10) || 10;
    const shiftMinutes = dayObj.irregularMode === 'late' ? 120 : 0;
    const graceMinutes = Math.max(20, parseInt(state.missedGraceMinutes, 10) || 25);

    const sentNow = [];

    // -----------------------------------------------------------------------
    // 1. GOOD MORNING MESSAGE (once per day around wake-up time)
    // -----------------------------------------------------------------------
    const wakeMins = parseMinutes(customSched.st_iron || '07:00') + shiftMinutes;
    const morningDiff = il.totalMinutes - wakeMins;
    if (morningDiff >= -15 && morningDiff <= 45 && !sentLog.sent.good_morning) {
      const gmRes = await sendOneSignalPush({
        appId,
        restKey,
        title: 'בוקר טוב ליאורי ☀️ יום מקסים ובריא!',
        body: 'מתחילים יום חדש ומאוזן. שיהיה לך יום מעולה — כל הפרוטוקול מחכה לך באפליקציה.'
      });
      if (gmRes.ok) {
        sentLog.sent.good_morning = il.timeStr;
        sentNow.push({ type: 'morning', time: il.timeStr });
      }
    }

    // -----------------------------------------------------------------------
    // 2. SUPPLEMENTS: EXACT-TIME & 1ST MISSED REMINDERS
    // -----------------------------------------------------------------------
    const overduePendingItems = [];

    // The B12 is split: each half has its own time and is checked on its own.
    const halves = dayObj.b12Halves || {};
    const pillsDue = [];
    for (const s of supps) {
      if (s.id !== 'supp_b12') { pillsDue.push(s); continue; }
      if (!halves.morning) pillsDue.push({ ...s, half: 'morning', shortName: '½ B12 בוקר' });
      if (!halves.noon) pillsDue.push({ ...s, half: 'noon', key: 'supp_b12_noon', shortName: '½ B12 צהריים', shortRule: 'עם ארוחת הצהריים', dueTimeStr: customSched.st_lunch || '14:00' });
    }

    for (const s of pillsDue) {
      if (checkedSupps[s.id]) continue;

      const targetMins = parseMinutes(s.dueTimeStr) + shiftMinutes;
      const targetStr = formatMinutes(targetMins);
      const diff = il.totalMinutes - targetMins;
      const dueKey = `due_${s.key || s.id}`;
      const missedKey = `missed_${s.key || s.id}`;

      // The second B12 half rides on the D3 reminder of the same meal instead of a push of its own.
      const withHalf = s.id === 'supp_d3' && !checkedSupps.supp_b12 && !halves.noon ? ' + ½ B12' : '';
      if (diff >= -2 && diff <= 19 && s.half !== 'noon' && !sentLog.sent[dueKey]) {
        const pushRes = await sendOneSignalPush({
          appId,
          restKey,
          title: `השעה ${targetStr} — זמן ל${s.shortName}${withHalf}`,
          body: `היי ליאורי, הגיע הזמן לקחת ${s.shortName}${s.shortRule ? ' • ' + s.shortRule : ''}`,
          ...pillLinks(s.id, s.half)
        });
        if (pushRes.ok) {
          sentLog.sent[dueKey] = il.timeStr;
          sentNow.push({ type: 'supp_due', id: s.id, time: targetStr });
        }
      } else if (diff >= graceMinutes && diff <= graceMinutes + 30 && !sentLog.sent[missedKey]) {
        const pushRes = await sendOneSignalPush({
          appId,
          restKey,
          title: `תזכורת עדינה: ${s.shortName} (${targetStr})`,
          body: `היי ליאורי, נראה שעדיין לא סומן ${s.shortName} של ${targetStr} — כדאי לקחת ולסמן עכשיו.`,
          ...pillLinks(s.id, s.half)
        });
        if (pushRes.ok) {
          sentLog.sent[missedKey] = il.timeStr;
          sentNow.push({ type: 'supp_missed', id: s.id, time: targetStr });
        }
      }

      if (diff >= 55) {
        overduePendingItems.push(`${s.shortName} (${targetStr})`);
      }
    }

    // -----------------------------------------------------------------------
    // 3. MEALS: EXACT-TIME & 1ST MISSED REMINDERS
    // -----------------------------------------------------------------------
    for (const m of DEFAULT_MEALS) {
      if (checkedMeals[m.slotKey]) continue;

      const baseTime = customSched[m.slotKey] || m.defaultTime;
      const targetMins = parseMinutes(baseTime) + shiftMinutes;
      const targetStr = formatMinutes(targetMins);
      const diff = il.totalMinutes - targetMins;
      const dueKey = `meal_due_${m.slotKey}`;
      const missedKey = `meal_missed_${m.slotKey}`;

      if (diff >= -2 && diff <= 19 && !sentLog.sent[dueKey]) {
        const pushRes = await sendOneSignalPush({
          appId,
          restKey,
          title: `השעה ${targetStr} — זמן ל${m.name}`,
          body: `היי ליאורי, הגיע זמן ${m.name} • ${m.tip}.`
        });
        if (pushRes.ok) {
          sentLog.sent[dueKey] = il.timeStr;
          sentNow.push({ type: 'meal_due', id: m.slotKey, time: targetStr });
        }
      } else if (diff >= graceMinutes + 5 && diff <= graceMinutes + 35 && !sentLog.sent[missedKey]) {
        const pushRes = await sendOneSignalPush({
          appId,
          restKey,
          title: `לא לשכוח לאכול: ${m.name} (${targetStr})`,
          body: `היי ליאורי, עדיין לא סומנה ${m.name} — חשוב לא לדלג כדי לשמור על הסוכר והאנרגיה יציבים.`
        });
        if (pushRes.ok) {
          sentLog.sent[missedKey] = il.timeStr;
          sentNow.push({ type: 'meal_missed', id: m.slotKey, time: targetStr });
        }
      }

      if (diff >= 65) {
        overduePendingItems.push(`${m.name} (${targetStr})`);
      }
    }

    // -----------------------------------------------------------------------
    // 4. LOW BOTTLE INVENTORY ALERT (11:00 - 11:45, once per day if <= 7 pills)
    // -----------------------------------------------------------------------
    if (il.totalMinutes >= 11 * 60 && il.totalMinutes <= 11 * 60 + 45 && !sentLog.sent.low_inventory) {
      const lowBottles = supps
        .filter(s => typeof inventory[s.id] === 'number' && inventory[s.id] <= 7)
        .map(s => `${s.shortName} (${inventory[s.id]})`);

      if (lowBottles.length > 0) {
        const invRes = await sendOneSignalPush({
          appId,
          restKey,
          title: 'מלאי תוספים נמוך — כדאי להזמין מראש',
          body: `נשארו מעט כדורים ב: ${lowBottles.join(' • ')} — שווה להזמין חדש לפני שנגמר.`,
          url: `${APP_URL}/?inventory=1#settings`,
          buttons: [{ id: 'shop', text: 'הוסף לסל הקניות', url: `${APP_URL}/?lowstock=1#recipes` }]
        });
        if (invRes.ok) {
          sentLog.sent.low_inventory = il.timeStr;
          sentNow.push({ type: 'low_inventory', items: lowBottles });
        }
      }
    }

    // -----------------------------------------------------------------------
    // 5. SMART AFTERNOON WATER REMINDER (16:00 - 16:45, if < half goal)
    // -----------------------------------------------------------------------
    const halfWater = Math.ceil(waterGoal / 2);
    if (il.totalMinutes >= 16 * 60 && il.totalMinutes <= 16 * 60 + 45 && waterCount < halfWater && !sentLog.sent.water_afternoon) {
      const wRes = await sendOneSignalPush({
        appId,
        restKey,
        title: `תזכורת שתייה 💧 (${waterCount}/${waterGoal} כוסות)`,
        body: 'היי ליאורי, שתי עכשיו כוס מים — שתייה טובה משפרת ספיגת ברזל ומונעת עייפות ומיגרנות.'
      });
      if (wRes.ok) {
        sentLog.sent.water_afternoon = il.timeStr;
        sentNow.push({ type: 'water', waterCount, waterGoal });
      }
    }

    // -----------------------------------------------------------------------
    // 6. CONSOLIDATED FOLLOW-UP REMINDER EVERY 2 HOURS (10:00 - 21:00)
    // -----------------------------------------------------------------------
    const inSummaryWindow = il.totalMinutes >= 10 * 60 && il.totalMinutes <= 21 * 60;
    const hoursSinceLastSummary = (il.totalMinutes - sentLog.lastSummaryMin) >= 60;

    if (overduePendingItems.length > 0 && inSummaryWindow && hoursSinceLastSummary && sentNow.length === 0) {
      const listPreview = overduePendingItems.slice(0, 4).join(' • ');
      const extraCount = overduePendingItems.length > 4 ? ` (+${overduePendingItems.length - 4} נוספים)` : '';
      const sumRes = await sendOneSignalPush({
        appId,
        restKey,
        title: `תזכורת מסודרת להיום (${overduePendingItems.length} ממתינים)`,
        body: `היי ליאורי, עדיין מחכים להשלמה: ${listPreview}${extraCount}. כנסי לסמן ברגע שלוקחת.`
      });
      if (sumRes.ok) {
        sentLog.lastSummaryMin = il.totalMinutes;
        sentNow.push({ type: 'summary', count: overduePendingItems.length, time: il.timeStr });
      }
    }

    // -----------------------------------------------------------------------
    // 7. WARM ENCOURAGING EVENING SUMMARY (21:30 - 22:00, once per day)
    // -----------------------------------------------------------------------
    if (il.totalMinutes >= 21 * 60 + 30 && il.totalMinutes <= 22 * 60 && !sentLog.sent.evening_summary) {
      const pillsDone = supps.filter(s => !!checkedSupps[s.id]).length;
      const remainingTonight = supps.filter(s => !checkedSupps[s.id]).map(s => s.shortName);
      const eveningBody = remainingTonight.length === 0
        ? `כל הכבוד ליאורי! סגרת היום 100% מהתוספים (${pillsDone}/${supps.length}) ו-${waterCount} כוסות מים. לילה טוב ורגוע 🌙`
        : `סגרת היום ${pillsDone}/${supps.length} כדורים ו-${waterCount} כוסות מים. נשאר לסגור לפני השינה: ${remainingTonight.slice(0, 3).join(', ')}.`;

      const evRes = await sendOneSignalPush({
        appId,
        restKey,
        title: `סיכום ערב • ${pillsDone}/${supps.length} כדורים היום ✨`,
        body: eveningBody
      });
      if (evRes.ok) {
        sentLog.sent.evening_summary = il.timeStr;
        sentNow.push({ type: 'evening_summary', pillsDone, totalPills: supps.length });
      }
    }

    // Persist deduplication log back to Supabase
    if (sentNow.length > 0) {
      await fetch(`${supabaseUrl}/rest/v1/lior_tray_state?on_conflict=id`, {
        method: 'POST',
        headers: { ...headers, Prefer: 'resolution=merge-duplicates' },
        body: JSON.stringify([{
          id: 'lior_push_log',
          payload: sentLog,
          updated_at: new Date().toISOString()
        }])
      });
    }

    return res.status(200).json({
      ok: true,
      israelTime: il.timeStr,
      dayIndex: il.dayIndex,
      overdueCount: overduePendingItems.length,
      sentCount: sentNow.length,
      sentNow
    });
  } catch (err) {
    return res.status(500).json({ ok: false, error: 'Cron error' });
  }
};
