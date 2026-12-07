// Vercel Serverless Function — Save as api/cron.js in your lior-tray- GitHub repo
// Triggered every 10 minutes for free by cron-job.org
// Supports ?test=1 to send an immediate test push notification to all subscribed devices.

const DEFAULT_SUPPS = [
  { id: 'supp_iron', shortName: 'ברזל ביסגליצינאט', dueTimeStr: '07:00', shortRule: 'על קיבה ריקה עם מים ולימון' },
  { id: 'supp_b12', shortName: 'B12 + פולאט', dueTimeStr: '08:30', shortRule: 'עם ארוחת בוקר ללא חלב' },
  { id: 'supp_probiotic', shortName: 'פרוביוטיקה בולארדי', dueTimeStr: '12:30', shortRule: 'עם מים בטמפ׳ החדר בלבד' },
  { id: 'supp_d3', shortName: 'ויטמין D3 & K2', dueTimeStr: '14:00', shortRule: 'עם ארוחה שומנית (שמן זית/אבוקדו)' },
  { id: 'supp_zinc', shortName: 'אבץ פיקולינאט', dueTimeStr: '20:00', shortRule: 'עם ארוחת ערב קלה' },
  { id: 'supp_magnesium', shortName: 'מגנזיום גליצינאט', dueTimeStr: '22:00', shortRule: 'שעה לפני השינה' }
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

async function sendOneSignalPush({ appId, restKey, title, body }) {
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
      url: 'https://lior-tray.vercel.app'
    })
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}

module.exports = async function handler(req, res) {
  const rawSupaUrl = (process.env.SUPABASE_URL || '').trim();
  let supabaseUrl = rawSupaUrl.replace(/\/+$/, '');
  try { supabaseUrl = new URL(rawSupaUrl).origin; } catch (e) {}

  const supabaseKey = (process.env.SUPABASE_ANON_KEY || '').trim();
  const appId = (process.env.ONESIGNAL_APP_ID || '193f21fd-5c25-4ab8-935a-a984ecc03539').trim();
  const restKey = (process.env.ONESIGNAL_REST_API_KEY || '').trim();

  if (!restKey) {
    return res.status(503).json({
      ok: false,
      error: 'Missing ONESIGNAL_REST_API_KEY in Vercel Environment Variables.'
    });
  }

  // Instant test mode: /api/cron?test=1
  if (req.query && req.query.test === '1') {
    const testRes = await sendOneSignalPush({
      appId,
      restKey,
      title: 'LIOR TRAY — בדיקת התראה ✓',
      body: 'התראות הפוש מחוברות ועובדות בזמן אמת!'
    });
    return res.status(testRes.ok ? 200 : testRes.status).json({ ok: testRes.ok, test: true, onesignal: testRes.data });
  }

  if (!supabaseUrl || !supabaseKey) {
    return res.status(503).json({ ok: false, error: 'Missing Supabase credentials.' });
  }

  const headers = {
    apikey: supabaseKey,
    Authorization: `Bearer ${supabaseKey}`,
    'Content-Type': 'application/json'
  };

  try {
    // 1. Fetch main app state + push deduplication log from Supabase
    const r = await fetch(
      `${supabaseUrl}/rest/v1/lior_tray_state?id=in.(lior_main,lior_push_log)&select=id,payload`,
      { method: 'GET', headers }
    );
    const rows = await r.json().catch(() => []);
    if (!r.ok) {
      return res.status(r.status).json({ ok: false, error: rows });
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
    let sentLog = (logRow && logRow.payload && logRow.payload.dateKey === il.dateKey)
      ? logRow.payload
      : { dateKey: il.dateKey, sent: {} };

    const dayObj = (state.days && state.days[il.dayIndex]) ? state.days[il.dayIndex] : {};
    const checkedSupps = dayObj.checkedSupplements || {};
    const shiftMinutes = dayObj.irregularMode === 'late' ? 120 : 0;
    const graceMinutes = Math.max(15, parseInt(state.missedGraceMinutes, 10) || 20);

    const sentNow = [];

    for (const s of supps) {
      if (checkedSupps[s.id]) continue; // Already taken today — never nag!

      const targetMins = parseMinutes(s.dueTimeStr) + shiftMinutes;
      const targetStr = formatMinutes(targetMins);
      const diff = il.totalMinutes - targetMins;

      const dueKey = `due_${s.id}`;
      const missedKey = `missed_${s.id}`;

      // Window A: Due now (0 to 14 minutes after target time)
      if (diff >= 0 && diff <= 14 && !sentLog.sent[dueKey]) {
        const pushRes = await sendOneSignalPush({
          appId,
          restKey,
          title: `השעה ${targetStr} — זמן ל${s.shortName}`,
          body: `היי ליאורי, הגיע הזמן לקחת ${s.shortName}${s.shortRule ? ' • ' + s.shortRule : ''}`
        });
        if (pushRes.ok) {
          sentLog.sent[dueKey] = il.timeStr;
          sentNow.push({ type: 'due', id: s.id, time: targetStr });
        }
      }

      // Window B: Missed reminder (grace to grace + 30 minutes after target time)
      if (diff >= graceMinutes && diff <= graceMinutes + 30 && !sentLog.sent[missedKey]) {
        const pushRes = await sendOneSignalPush({
          appId,
          restKey,
          title: `תזכורת פספוס: ${s.shortName}`,
          body: `היי ליאורי, עדיין לא סומן ${s.shortName} של השעה ${targetStr} — כדאי להשלים עכשיו.`
        });
        if (pushRes.ok) {
          sentLog.sent[missedKey] = il.timeStr;
          sentNow.push({ type: 'missed', id: s.id, time: targetStr });
        }
      }
    }

    // Save deduplication log back to Supabase if we sent anything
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
      sentCount: sentNow.length,
      sentNow
    });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err && err.message ? err.message : 'Cron error' });
  }
};