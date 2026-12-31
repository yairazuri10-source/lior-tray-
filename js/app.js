/* LIOR TRAY — main application script (UI, state, sync, assistant). Personal data: js/profile.js */
(function () {
  'use strict';

  /* ======================================================================
     1. LIOR'S EXACT PROTOCOL DATA (VERIFIED DOSES, BRANDS & RULES)
     ====================================================================== */
  var STORAGE_KEY = 'lior_tray_v9_clean_full';

  /* Shared action-button icons: same stroke family as the nav icons (24px grid, 1.85 stroke). */
  var LT_ICON_PATHS = {"clock": "<circle cx=\"12\" cy=\"12\" r=\"9\"/><path d=\"M12 7v5l3 2\"/>", "calendar": "<rect x=\"3\" y=\"5\" width=\"18\" height=\"16\" rx=\"2\"/><path d=\"M3 10h18M8 3v4M16 3v4\"/>", "pot": "<path d=\"M4 11h16a8 8 0 0 1-16 0z\"/><path d=\"M8 7c0-1.5 1-2.5 1-4M12 7c0-1.5 1-2.5 1-4M16 7c0-1.5 1-2.5 1-4\"/>", "apple": "<path d=\"M12 8c-3-2-8-1-8 4 0 5 4 9.5 8 8.5 4 1 8-3.5 8-8.5 0-5-5-6-8-4z\"/><path d=\"M12 8c0-2 1-3.5 3-4.5\"/>", "copy": "<rect x=\"9\" y=\"9\" width=\"11\" height=\"11\" rx=\"2\"/><path d=\"M5 15V5a2 2 0 0 1 2-2h8\"/>", "print": "<path d=\"M6 9V3h12v6\"/><rect x=\"3\" y=\"9\" width=\"18\" height=\"8\" rx=\"2\"/><path d=\"M7 14h10v7H7z\"/>", "steth": "<path d=\"M4.5 3v6a4.5 4.5 0 0 0 9 0V3\"/><path d=\"M9 13.5V16a5 5 0 0 0 10 0v-2\"/><circle cx=\"19\" cy=\"11.5\" r=\"2\"/>", "dice": "<rect x=\"3\" y=\"3\" width=\"18\" height=\"18\" rx=\"4\"/><circle cx=\"8.5\" cy=\"8.5\" r=\"1\"/><circle cx=\"15.5\" cy=\"15.5\" r=\"1\"/><circle cx=\"12\" cy=\"12\" r=\"1\"/>", "cart": "<circle cx=\"9\" cy=\"20\" r=\"1.5\"/><circle cx=\"18\" cy=\"20\" r=\"1.5\"/><path d=\"M2 3h3l2.6 12.2a1 1 0 0 0 1 .8h9.8a1 1 0 0 0 1-.8L21 7H6\"/>", "trash": "<path d=\"M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13\"/>", "sparkle": "<path d=\"M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z\"/><path d=\"M19 17v4M17 19h4\"/>", "bell": "<path d=\"M6 16v-5a6 6 0 0 1 12 0v5l2 2H4z\"/><path d=\"M10 21h4\"/>", "download": "<path d=\"M12 4v11M7 10l5 5 5-5M5 20h14\"/>", "chart": "<path d=\"M3 20h18M6 20v-6M11 20V8M16 20v-9M21 20V4\"/>", "close": "<path d=\"M6 6l12 12M18 6L6 18\"/>", "send": "<path d=\"M21 3L10 14\"/><path d=\"M21 3l-7 18-4-7-7-4z\"/>", "heart": "<path d=\"M12 20S3.5 15 3.5 8.8A4.8 4.8 0 0 1 12 6a4.8 4.8 0 0 1 8.5 2.8C20.5 15 12 20 12 20z\"/>", "check": "<path d=\"M5 12.5l4.5 4.5L19 7\"/>"};
  /* Rendered 3D objects (tools/render3d.py). Decorative: the text next to them carries the meaning. */
  var ART_BY_ID = { supp_iron: 'iron', supp_b12: 'b12', supp_probiotic: 'probiotic', supp_d3: 'd3', supp_zinc: 'zinc', supp_magnesium: 'magnesium',
    st_iron: 'iron', st_breakfast: 'b12a', st_snack: 'probiotic', st_lunch: 'd3', st_dinner: 'zinc', st_night: 'magnesium' };
  /* A glossy 3D tube that fills to pct (js/motion.js animates it, css/board.css draws it). */
  function ring3d(pct, color) { return window.LTBoard ? window.LTBoard.ring(pct, color) : ''; }
  function art3d(key, cls) {
    return window.LTBoard.art(ART_BY_ID[key] || (/^supp_|^st_/.test(key) ? 'b12' : key), 'o3 ' + (cls || ''));
  }
  function ltIcon(name) {
    var d = LT_ICON_PATHS[name];
    if (!d) return '';
    return '<svg class="btn-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>';
  }
  window.ltIcon = ltIcon;

  var supplementsData = window.LT_PROFILE.supplements;

  var CUSTOM_SUPPS_STORAGE_KEY = 'lior_tray_custom_supps_v1';
  var DEFAULT_SUPPLEMENTS_SNAPSHOT = JSON.parse(JSON.stringify(supplementsData));

  function parseTimeToMinutesSafe(tStr) {
    return parseTimeToMinutes(String(tStr || ''), 480);
  }

  /* Text that the user types (or that arrives through cloud sync) is rendered with innerHTML
     in many places. Neutralise markup characters once, at the data boundary. */
  /* Failures that are safe to ignore (storage blocked, optional browser API missing) are still visible in the console. */
  function ltWarn(e) { try { console.debug('[lior-tray]', e && e.message ? e.message : e); } catch (_) { /* console unavailable */ } }

  function cleanUserText(v) {
    // No tags, no quotes that could close an attribute, and no HTML entities (&lt; etc.) that decode back into markup.
    return String(v == null ? '' : v).replace(/[<>]/g, '').replace(/"/g, '״').replace(/[`']/g, '’').replace(/&(#?\w+;)/g, '＆$1');
  }
  function sanitizeDeep(v, depth) {
    depth = depth || 0;
    if (depth > 6 || v == null) return v;
    if (typeof v === 'string') return cleanUserText(v);
    if (Array.isArray(v)) { for (var i = 0; i < v.length; i++) v[i] = sanitizeDeep(v[i], depth + 1); return v; }
    if (typeof v === 'object') { Object.keys(v).forEach(function (k) { v[k] = sanitizeDeep(v[k], depth + 1); }); return v; }
    return v;
  }
  window.__ltSanitizeDeep = sanitizeDeep;

  function loadCustomSupplementsIntoProtocol() {
    try {
      var raw = window.__ltStorage ? window.__ltStorage.get(CUSTOM_SUPPS_STORAGE_KEY) : null;
      if (!raw) return;
      var parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        supplementsData.length = 0;
        parsed.forEach(function (item) {
          sanitizeDeep(item);
          item.dueMinutes = parseTimeToMinutesSafe(item.dueTimeStr);
          supplementsData.push(item);
        });
      }
    } catch (e) { ltWarn(e); }
  }

  function persistCustomSupplements() {
    try {
      if (window.__ltStorage) {
        window.__ltStorage.set(CUSTOM_SUPPS_STORAGE_KEY, JSON.stringify(supplementsData));
        if (typeof window.__scheduleCloudPush === 'function') window.__scheduleCloudPush();
      }
    } catch (e) { ltWarn(e); }
  }

  loadCustomSupplementsIntoProtocol();

  var stationsTemplate = window.LT_PROFILE.stations;

  var recipesCatalog = window.LT_PROFILE.recipes;

  var defaultShoppingItems = window.LT_PROFILE.shoppingDefaults;

  var defaultLabMetrics = window.LT_PROFILE.labMetrics;

  var matrixFoods = window.LT_PROFILE.foodMatrix;

  var weekDayShortNames = ['א׳', 'ב׳', 'ג׳', 'ד׳', 'ה׳', 'ו׳', 'ש׳'];
  var weekDayFullNames = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];

  /* ======================================================================
     1B. CUSTOM SCHEDULE ENGINE + METABOLIC & INTERACTION VALIDATOR
     ====================================================================== */
  var DEFAULT_CUSTOM_SCHEDULE = {
    wakeTime: '07:00',
    sleepTime: '23:00',
    st_iron: '07:00',
    st_breakfast: '08:30',
    st_snack: '12:30',
    st_lunch: '14:00',
    st_dinner: '20:00',
    st_night: '22:00'
  };

  function parseTimeToMinutes(timeStr, fallbackMin) {
    if (typeof timeStr !== 'string' || !/^\d{1,2}:\d{2}$/.test(timeStr.trim())) {
      return typeof fallbackMin === 'number' ? fallbackMin : 420;
    }
    var parts = timeStr.trim().split(':');
    var h = Math.min(23, Math.max(0, parseInt(parts[0], 10) || 0));
    var m = Math.min(59, Math.max(0, parseInt(parts[1], 10) || 0));
    return h * 60 + m;
  }

  function minutesToTimeStr(totalMins) {
    var norm = ((Math.round(totalMins) % 1440) + 1440) % 1440;
    var h = Math.floor(norm / 60);
    var m = norm % 60;
    return String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0');
  }

  // Converts a clock time into "minutes since wake-up" (supports late-night sleep like 00:30 or 01:00)
  function toAwakeTimelineMinutes(timeStr, wakeMins) {
    var m = parseTimeToMinutes(timeStr, wakeMins);
    if (m < dayStartMinutes(wakeMins)) m += 1440;
    return m;
  }

  /* A day runs until two hours before wake-up (05:00 at the latest), not until midnight:
     magnesium taken at 00:30 belongs to the evening before. */
  function dayStartMinutes(wakeMins) {
    return Math.max(0, Math.min(300, wakeMins - 120));
  }

  function formatDurationHe(mins) {
    var absM = Math.abs(Math.round(mins));
    var h = Math.floor(absM / 60);
    var m = absM % 60;
    if (h === 0) return m + ' דק׳';
    if (m === 0) return h + ' שעות';
    return h + 'ש׳ ו-' + m + ' דק׳';
  }

  function computeAutoMetabolicSchedule(wakeStr, sleepStr) {
    var wakeM = parseTimeToMinutes(wakeStr, 7 * 60);
    var sleepRawM = parseTimeToMinutes(sleepStr, 23 * 60);
    var sleepM = sleepRawM <= wakeM ? sleepRawM + 1440 : sleepRawM;
    var awakeSpan = sleepM - wakeM;
    if (awakeSpan < 10 * 60) {
      sleepM = wakeM + 15 * 60;
      awakeSpan = 15 * 60;
    }

    var ironM = wakeM;
    var breakfastM = wakeM + 90; // 1.5h after iron (dairy-free)
    var nightM = sleepM - 45;    // 45m before sleep
    var dinnerM = nightM - 135;  // 2h 15m before magnesium (safe 2h+ zinc->mag gap)

    // Ensure dinner is well separated from breakfast
    if (dinnerM < breakfastM + 7 * 60) {
      dinnerM = Math.min(nightM - 120, breakfastM + 7 * 60);
    }

    // Place snack & lunch evenly so no meal gap exceeds ~4.5h (anti-hypoglycemia for Lior)
    var dayMidSpan = dinnerM - breakfastM;
    var snackM = breakfastM + Math.round(dayMidSpan * 0.34);
    var lunchM = breakfastM + Math.round(dayMidSpan * 0.56);

    // Enforce at least 3.5h between morning ½ B12 and lunch ½ B12, and at least 75m between snack & lunch
    if (lunchM - breakfastM < 210) lunchM = breakfastM + 210;
    if (lunchM - snackM < 75) snackM = Math.max(breakfastM + 150, lunchM - 90);
    if (dinnerM - lunchM < 180) lunchM = Math.max(breakfastM + 180, dinnerM - 210);

    // Round nicely to 15-minute increments
    var round15 = function (v) { return Math.round(v / 15) * 15; };
    var rIron = round15(ironM);
    var rBreak = Math.max(rIron + 90, round15(breakfastM));
    var rNight = round15(nightM);
    var rDinner = Math.min(rNight - 120, round15(dinnerM));
    var rLunch = Math.min(rDinner - 180, Math.max(rBreak + 210, round15(lunchM)));
    var rSnack = Math.min(rLunch - 75, Math.max(rBreak + 150, round15(snackM)));

    return {
      wakeTime: minutesToTimeStr(wakeM),
      sleepTime: minutesToTimeStr(sleepM),
      st_iron: minutesToTimeStr(rIron),
      st_breakfast: minutesToTimeStr(rBreak),
      st_snack: minutesToTimeStr(rSnack),
      st_lunch: minutesToTimeStr(rLunch),
      st_dinner: minutesToTimeStr(rDinner),
      st_night: minutesToTimeStr(rNight)
    };
  }

  function validateCustomSchedule(sched) {
    var s = Object.assign({}, DEFAULT_CUSTOM_SCHEDULE, sched || {});
    var wakeM = parseTimeToMinutes(s.wakeTime, 420);
    var sleepM = toAwakeTimelineMinutes(s.sleepTime, wakeM);
    if (sleepM <= wakeM) sleepM += 1440;

    var tIron = toAwakeTimelineMinutes(s.st_iron, wakeM);
    var tBreak = toAwakeTimelineMinutes(s.st_breakfast, wakeM);
    var tSnack = toAwakeTimelineMinutes(s.st_snack, wakeM);
    var tLunch = toAwakeTimelineMinutes(s.st_lunch, wakeM);
    var tDinner = toAwakeTimelineMinutes(s.st_dinner, wakeM);
    var tNight = toAwakeTimelineMinutes(s.st_night, wakeM);

    var issues = [];
    var slotStatus = {
      st_iron: 'ok',
      st_breakfast: 'ok',
      st_snack: 'ok',
      st_lunch: 'ok',
      st_dinner: 'ok',
      st_night: 'ok'
    };

    function markSlotLevel(slotKey, lvl) {
      if (!slotStatus[slotKey]) return;
      if (lvl === 'danger') slotStatus[slotKey] = 'danger';
      else if (lvl === 'warn' && slotStatus[slotKey] !== 'danger') slotStatus[slotKey] = 'warn';
    }

    function pushIssue(level, title, desc, affectedSlots) {
      issues.push({ level: level, title: title, desc: desc, slots: affectedSlots || [] });
      (affectedSlots || []).forEach(function (sk) { markSlotLevel(sk, level); });
    }

    // 1. CRITICAL: Iron <-> Zinc spacing (DMT1 absorption block)
    var ironZincGap = Math.abs(tDinner - tIron);
    if (ironZincGap < 120) {
      pushIssue(
        'danger',
        '⛔ התנגשות ספיגה חמורה: ברזל (' + s.st_iron + ') ↔ אבץ (' + s.st_dinner + ')',
        'הפרש של ' + formatDurationHe(ironZincGap) + ' בלבד! ברזל ואבץ חוסמים אחד את השני באותה תעלת ספיגה במעי (DMT1). חובה להפריד לפחות שעתיים (מומלץ 4+ שעות).',
        ['st_iron', 'st_dinner']
      );
    } else if (ironZincGap < 240) {
      pushIssue(
        'warn',
        '⚠️ הפרש קצר בין ברזל (' + s.st_iron + ') לאבץ (' + s.st_dinner + ')',
        'ההפרש כרגע הוא ' + formatDurationHe(ironZincGap) + '. מבחינה מטבולית עדיף להרחיק את הברזל והאבץ לפחות 4 שעות זה מזה (בוקר מול ערב).',
        ['st_iron', 'st_dinner']
      );
    }

    // 2. CRITICAL: Iron vs Breakfast (Empty stomach & Hepcidin)
    var ironToBreak = tBreak - tIron;
    if (ironToBreak < 30) {
      pushIssue(
        'danger',
        '⛔ ברזל (' + s.st_iron + ') צמוד מדי לארוחת בוקר (' + s.st_breakfast + ')',
        'ברזל Thorne נספג בצורה מיטבית על קיבה ריקה. יש לקחת אותו לפחות 60–90 דקות לפני ארוחת הבוקר (ולהפריד שעתיים מקפה, תה, חלב או סויה).',
        ['st_iron', 'st_breakfast']
      );
    } else if (ironToBreak < 60) {
      pushIssue(
        'warn',
        '⚠️ חלון קצר בין ברזל לבוקר (' + formatDurationHe(ironToBreak) + ')',
        'עדיף להשאיר לפחות 60–90 דקות בין הברזל לארוחת הבוקר (והפרדה של שעתיים מלאות עד קפה או מוצרי חלב).',
        ['st_iron', 'st_breakfast']
      );
    }

    // 3. METABOLIC: Iron too late in the day (Circadian Hepcidin spike)
    if (tIron - wakeM > 120) {
      pushIssue(
        'warn',
        '⚠️ שעת ברזל מאוחרת משעת הקימה (' + s.st_iron + ' מול קימה ב-' + s.wakeTime + ')',
        'מטבולית, הורמון ההפסידין (שחוסם ספיגת ברזל) נמצא בשפל מיד אחרי הקימה ועולה בהמשך היום. עדיף לקחת את הברזל סמוך לקימה.',
        ['st_iron']
      );
    }

    // 4. CRITICAL: Zinc 22mg <-> Magnesium 200mg spacing
    var zincToMag = tNight - tDinner;
    if (zincToMag < 0) {
      pushIssue(
        'danger',
        '⛔ סדר הפוך: מגנזיום (' + s.st_night + ') הוגדר לפני אבץ (' + s.st_dinner + ')',
        'המגנזיום מיועד לשינה ואמור להילקח לפחות שעתיים אחרי אבץ ארוחת הערב.',
        ['st_dinner', 'st_night']
      );
    } else if (zincToMag < 120) {
      pushIssue(
        'danger',
        '⛔ התנגשות מינרלים: אבץ (' + s.st_dinner + ') ↔ מגנזיום (' + s.st_night + ')',
        'ההפרש הוא ' + formatDurationHe(zincToMag) + ' בלבד. חובה לשמור מרווח של לפחות שעתיים בין אבץ הערב למגנזיום הלילה.',
        ['st_dinner', 'st_night']
      );
    }

    // 5. METABOLIC: Split B12 spacing & late-evening stimulation (B12 / D3)
    var b12Gap = tLunch - tBreak;
    if (b12Gap < 180) {
      pushIssue(
        'warn',
        '⚠️ פיצול B12 צפוף מדי (' + s.st_breakfast + ' ← ' + s.st_lunch + ')',
        'יש רק ' + formatDurationHe(b12Gap) + ' בין שני חצאי ה-B12. קולטני הספיגה במעי צריכים כ-3–4 שעות להתרענן כדי לנצל את הפיצול.',
        ['st_breakfast', 'st_lunch']
      );
    }
    var lunchHoursBeforeSleep = sleepM - tLunch;
    if (lunchHoursBeforeSleep < 180) {
      pushIssue(
        'warn',
        '⚠️ ויטמין D3 ו-B12 קרובים מדי לשינה (' + s.st_lunch + ' מול שינה ' + s.sleepTime + ')',
        'ויטמין D3 ומתיל-B12 עלולים לעורר ולדכא מלטונין אם נלקחים פחות מ-3 שעות לפני השינה. עדיף להקדים את ארוחת הצהריים.',
        ['st_lunch']
      );
    }

    // 6. METABOLIC: Blood-sugar stability (No long fasting gaps for Lior!)
    var mealChain = [
      { key: 'st_breakfast', label: 'ארוחת בוקר (' + s.st_breakfast + ')', min: tBreak },
      { key: 'st_snack', label: 'ביניים ופרוביוטיקה (' + s.st_snack + ')', min: tSnack },
      { key: 'st_lunch', label: 'צהריים (' + s.st_lunch + ')', min: tLunch },
      { key: 'st_dinner', label: 'ערב ואבץ (' + s.st_dinner + ')', min: tDinner }
    ];
    for (var i = 0; i < mealChain.length - 1; i++) {
      var gap = mealChain[i + 1].min - mealChain[i].min;
      if (gap < 0) {
        pushIssue(
          'danger',
          '⛔ סדר תחנות לא כרונולוגי: ' + mealChain[i + 1].label + ' לפני ' + mealChain[i].label,
          'סדר הארוחות השתבש — ודאו שהשעות מתקדמות בצורה רציפה מהקימה ועד השינה.',
          [mealChain[i].key, mealChain[i + 1].key]
        );
      } else if (gap > 360) {
        pushIssue(
          'warn',
          '📉 אזהרה מטבולית (ירידת סוכר): פער של ' + formatDurationHe(gap) + ' ללא אוכל',
          'בין ' + mealChain[i].label + ' ל-' + mealChain[i + 1].label + ' יש פער ארוך מדי לליאור, שעלול לגרום לחולשה, סחרחורת או בחילה. כדאי לצמצם את הפער או לשלב נשנוש קטן באמצע.',
          [mealChain[i].key, mealChain[i + 1].key]
        );
      }
    }

    // 7. METABOLIC: Magnesium timing vs Sleep time
    var magBeforeSleep = sleepM - tNight;
    if (magBeforeSleep < 0) {
      pushIssue(
        'warn',
        '⚠️ מגנזיום (' + s.st_night + ') מוגדר אחרי שעת השינה (' + s.sleepTime + ')',
        'מומלץ לקחת מגנזיום גליצינאט כ-30 עד 90 דקות לפני הכניסה למיטה.',
        ['st_night']
      );
    } else if (magBeforeSleep > 180) {
      pushIssue(
        'warn',
        '⚠️ מגנזיום מוקדם מדי לפני השינה (' + formatDurationHe(magBeforeSleep) + ' לפני ' + s.sleepTime + ')',
        'השפעת ההרפיה של המגנזיום על השינה מיטבית כשהוא נלקח כחצי שעה עד שעה וחצי לפני השינה.',
        ['st_night']
      );
    }

    var dangerCount = issues.filter(function (x) { return x.level === 'danger'; }).length;
    var warnCount = issues.filter(function (x) { return x.level === 'warn'; }).length;

    return {
      status: dangerCount > 0 ? 'danger' : (warnCount > 0 ? 'warn' : 'ok'),
      dangerCount: dangerCount,
      warnCount: warnCount,
      issues: issues,
      slotStatus: slotStatus,
      ironZincGapHours: Math.round((ironZincGap / 60) * 10) / 10,
      zincMagGapHours: Math.round((Math.max(0, zincToMag) / 60) * 10) / 10,
      coffeeSafeTime: minutesToTimeStr(tIron + 120)
    };
  }

  function applyCustomScheduleToProtocol() {
    var sched = Object.assign({}, DEFAULT_CUSTOM_SCHEDULE, (state && state.customSchedule) ? state.customSchedule : {});
    var check = validateCustomSchedule(sched);
    var coffeeSafe = check.coffeeSafeTime;
    var izGapTxt = check.ironZincGapHours + 'ש׳';

    var slotToTime = {
      st_iron: sched.st_iron,
      st_breakfast: sched.st_breakfast,
      st_snack: sched.st_snack,
      st_lunch: sched.st_lunch,
      st_dinner: sched.st_dinner,
      st_night: sched.st_night
    };

    var suppToTime = {
      supp_iron: sched.st_iron,
      supp_b12: sched.st_breakfast,
      supp_probiotic: sched.st_snack,
      supp_d3: sched.st_lunch,
      supp_zinc: sched.st_dinner,
      supp_magnesium: sched.st_night
    };

    // Update stationsTemplate live
    stationsTemplate.forEach(function (st) {
      var t = slotToTime[st.slotKey] || st.time;
      st.time = t;
      st.minutes = parseTimeToMinutes(t, st.minutes);
      if (st.slotKey === 'st_iron') {
        st.title = t + ' • ברזל Thorne על קיבה ריקה';
        st.quickFood = 'כוס מים + חצי לימון סחוט (או קיווי/תותים). ⛔ ללא קפה, תה, חלב או סויה עד ' + coffeeSafe + '.';
      } else if (st.slotKey === 'st_breakfast') {
        st.title = t + ' • ארוחת בוקר (עם פחמימה מורכבת) + ½ B12';
      } else if (st.slotKey === 'st_snack') {
        st.title = t + ' • ייצוב סוכר + פרוביוטיקה S. Boulardii';
      } else if (st.slotKey === 'st_lunch') {
        st.title = t + ' • ארוחה שומנית + D3 & K2 + ½ B12 שני';
      } else if (st.slotKey === 'st_dinner') {
        st.title = t + ' • ארוחת ערב קלה + אבץ פיקולינט 22mg';
      } else if (st.slotKey === 'st_night') {
        st.title = t + ' • הרפיה ושינה + מגנזיום גליצינאט';
      }
    });

    // Update supplementsData live
    supplementsData.forEach(function (s) {
      var t = suppToTime[s.id] || s.dueTimeStr;
      s.dueTimeStr = t;
      s.dueMinutes = parseTimeToMinutes(t, s.dueMinutes);
      if (s.id === 'supp_iron') {
        s.shortRule = 'ב-' + t + ' על קיבה ריקה עם מים ולימון. הפרדה של שעתיים (עד ' + coffeeSafe + ') מקפה, תה, חלב, סויה ואבץ.';
      } else if (s.id === 'supp_b12') {
        s.keyTags = ['📦 מקום קריר ויבש', '½ ב-' + sched.st_breakfast + ' + ½ ב-' + sched.st_lunch, 'ללא חלב'];
        s.shortRule = 'שמירה במקום קריר ויבש (לא במקרר). פיצול לחצי ב-' + sched.st_breakfast + ' וחצי ב-' + sched.st_lunch + ' עם ארוחה ללא מוצרי חלב.';
      } else if (s.id === 'supp_zinc') {
        s.keyTags = ['ארוחת ערב קלה', '⛔ בלי חלב/עודף סיבים', izGapTxt + ' מברזל'];
        s.shortRule = 'ב-' + t + ' עם ארוחה קלה (ביצה/עוף+אורז) למניעת בחילה וצניחת סוכר. ללא חלב ועודף סיבים.';
      } else if (s.id === 'supp_magnesium') {
        s.shortRule = 'ב-' + t + ' לפני השינה, מופרד ' + check.zincMagGapHours + 'ש׳ מהאבץ. עדין מאוד על הבטן.';
      }
    });

    return check;
  }

  /* ======================================================================
     2. ISRAEL TIMEZONE & REAL CALENDAR STREAK HELPERS
     ====================================================================== */
  function getIsraelTimeInfo(at) {
    try {
      var now = at || new Date();
      var ilStr = now.toLocaleString('en-US', { timeZone: 'Asia/Jerusalem' });
      var d = new Date(ilStr);
      var hours = d.getHours();
      var mins = d.getMinutes();
      var secs = d.getSeconds();
      var wake = parseTimeToMinutes(state && state.customSchedule && state.customSchedule.wakeTime, 420);
      var beforeDayStart = hours * 60 + mins < dayStartMinutes(wake);
      if (beforeDayStart) d.setDate(d.getDate() - 1);
      var greeting = beforeDayStart ? 'לילה רגוע ליאורי 🌙' : hours < 12 ? 'בוקר טוב ליאורי ☀️' : (hours < 17 ? 'צהריים טובים ליאורי 🌿' : (hours < 21 ? 'ערב נעים ליאורי 🌆' : 'לילה רגוע ליאורי 🌙'));
      var y = d.getFullYear();
      var mo = String(d.getMonth() + 1).padStart(2, '0');
      var da = String(d.getDate()).padStart(2, '0');
      return {
        dateObj: d,
        dateKey: y + '-' + mo + '-' + da,
        dayIndex: d.getDay(),
        hours: hours,
        minutes: mins,
        seconds: secs,
        totalMinutes: hours * 60 + mins,
        greeting: greeting,
        timeStr: String(hours).padStart(2, '0') + ':' + String(mins).padStart(2, '0'),
        dateLabel: d.toLocaleDateString('he-IL', { weekday: 'long', day: 'numeric', month: 'long' })
      };
    } catch (e) {
      var f = new Date();
      var fy = f.getFullYear();
      var fm = String(f.getMonth() + 1).padStart(2, '0');
      var fd = String(f.getDate()).padStart(2, '0');
      return {
        dateObj: f,
        dateKey: fy + '-' + fm + '-' + fd,
        dayIndex: f.getDay(),
        hours: f.getHours(),
        minutes: f.getMinutes(),
        seconds: f.getSeconds(),
        totalMinutes: f.getHours() * 60 + f.getMinutes(),
        greeting: 'היי ליאורי 🌿',
        timeStr: String(f.getHours()).padStart(2, '0') + ':' + String(f.getMinutes()).padStart(2, '0'),
        dateLabel: 'ישראל'
      };
    }
  }

  function getIsraelDateKeyOffset(offsetDays) {
    var il = getIsraelTimeInfo();
    var d = new Date(il.dateObj.getTime());
    d.setDate(d.getDate() + offsetDays);
    return d.getFullYear() + '-' +
      String(d.getMonth() + 1).padStart(2, '0') + '-' +
      String(d.getDate()).padStart(2, '0');
  }

  function getDateKeyForWeekDayIndex(dayIdx) {
    var il = getIsraelTimeInfo();
    var diff = dayIdx - il.dayIndex;
    return getIsraelDateKeyOffset(diff);
  }

  function getActiveStationByTime(totalMinutes) {
    var sched = (state && state.customSchedule) ? state.customSchedule : DEFAULT_CUSTOM_SCHEDULE;
    var wakeM = parseTimeToMinutes(sched.wakeTime || '07:00', 420);
    var nowRel = totalMinutes < dayStartMinutes(wakeM) ? totalMinutes + 1440 : totalMinutes;

    var currentIndex = 0;
    for (var i = 0; i < stationsTemplate.length; i++) {
      var stRel = toAwakeTimelineMinutes(stationsTemplate[i].time, wakeM);
      if (nowRel >= stRel) {
        currentIndex = i;
      }
    }
    var nextIndex = (currentIndex + 1) % stationsTemplate.length;
    var nextSt = stationsTemplate[nextIndex];
    var nextRel = toAwakeTimelineMinutes(nextSt.time, wakeM);
    var diffMin = nextRel - nowRel;
    if (diffMin <= 0) diffMin += 1440;
    var h = Math.floor(diffMin / 60);
    var m = diffMin % 60;
    var countdownTxt = h > 0 ? ('עוד ' + h + 'ש׳ ' + m + 'ד׳') : ('עוד ' + m + ' דק׳');
    return {
      currentIndex: currentIndex,
      currentStation: stationsTemplate[currentIndex],
      nextStation: nextSt,
      countdownTxt: countdownTxt
    };
  }

  /* ======================================================================
     3. STATE MANAGEMENT (PERSISTENT LOCALSTORAGE)
     ====================================================================== */
  function createEmptyDay(dateKey) {
    return {
      dateKey: dateKey || null,
      checkedSupplements: {},
      checkedMeals: {},
      b12Halves: { morning: false, noon: false },
      ironTakenAtMs: null,
      lastMealCheckedAtMs: null,
      irregularMode: null,
      waterCount: 0,
      mood: null
    };
  }

  /* Tracking started over at this moment: everything marked before it was a trial run, not a real record.
     Settings, hours, blood tests, chat and the shopping list are kept. The settings screen can start over again later. */
  var TRACKING_START = Date.parse('2026-12-31T15:53:00Z');
  function restartTracking(st, at) {
    if ((st.trackingResetAt || 0) >= at) return false;
    var stamps = st.editStamps || {}, inv = st.pillInventory || {}, day0 = getIsraelTimeInfo(new Date(at)).dateKey;
    function kept(path) { return (stamps[JSON.stringify(path)] || 0) > at; }
    function returnPill(id) { if (typeof inv[id] === 'number') inv[id]++; }
    Object.keys(st.days || {}).forEach(function (i) {
      var d = st.days[i];
      if (!d) return;
      var k = d.dateKey, fresh = createEmptyDay(k);
      ['checkedSupplements', 'checkedMeals', 'b12Halves'].forEach(function (f) {
        Object.keys(d[f] || {}).forEach(function (x) {
          if (kept(['day', k, f, x])) fresh[f][x] = d[f][x];
          else if (f === 'checkedSupplements' && d[f][x]) returnPill(x);
        });
      });
      ['ironTakenAtMs', 'lastMealCheckedAtMs', 'irregularMode', 'waterCount', 'mood', 'symptomTags'].forEach(function (f) { if (kept(['day', k, f])) fresh[f] = d[f]; });
      st.days[i] = fresh;
    });
    Object.keys(st.history || {}).forEach(function (k) {
      if (k >= day0) return;
      (st.history[k].checked || []).forEach(returnPill);
      delete st.history[k];
    });
    Object.keys(st.completedDates || {}).forEach(function (k) { if (!kept(['map', 'completedDates', k])) delete st.completedDates[k]; });
    if (!kept(['top', 'bestStreak'])) st.bestStreak = 0;
    if (!kept(['top', 'favoriteRecipes'])) st.favoriteRecipes = [];
    Object.keys(stamps).forEach(function (p) {
      var a = JSON.parse(p);
      if (stamps[p] <= at && (a[0] === 'day' || a[1] === 'history' || a[1] === 'completedDates' || a[1] === 'pillInventory' || a[1] === 'bestStreak' || a[1] === 'favoriteRecipes')) delete stamps[p];
    });
    st.trackingResetAt = at;
    return true;
  }

  function buildDefaultState() {
    var il = getIsraelTimeInfo();
    var days = {};
    for (var i = 0; i < 7; i++) days[i] = createEmptyDay(getDateKeyForWeekDayIndex(i));

    return {
      activeTab: 'today',
      selectedDayIndex: il.dayIndex,
      darkTheme: false,
      soundEnabled: true,
      missedGraceMinutes: 15,
      completedDates: {}, // REAL calendar dates YYYY-MM-DD => pill count (starts at 0!)
      bestStreak: 0,
      waterGoal: 10,
      customSchedule: Object.assign({}, DEFAULT_CUSTOM_SCHEDULE),
      days: days,
      shoppingList: JSON.parse(JSON.stringify(defaultShoppingItems)),
      shoppingCatFilter: 'all',
      supermarketMode: false,
      recipesSubTab: 'recipes',
      favoriteRecipes: [],
      trackingResetAt: TRACKING_START,
      expandedRecipeIds: [],
      recipeFilter: 'all',
      recipeSearch: '',
      selectedLabMetric: 'ferritin',
      labCurrentValues: { ferritin: 15, b12: 256, folate: 10.4, magnesium: 1.6, tsh: 3.12, iron: 46 },
      pillInventory: {
        supp_iron: 45,
        supp_b12: 52,
        supp_probiotic: 38,
        supp_d3: 55,
        supp_zinc: 50,
        supp_magnesium: 42
      },
      matrixPillId: 'supp_iron',
      matrixFoodKey: 'coffee',
      chatHistory: [
        {
          role: 'bot',
          text: 'שלום, אני **ד״ר Gemini**, הרופא המלווה האישי של ליאור 🩺\nהתיק שלה פתוח מולי בזמן אמת — בדיקות הדם, הנטייה לירידות סוכר ורגישות הקיבה, וכל 6 התוספים והמינונים שלה.\n\nשאל אותי כל דבר בצורה חופשית — תסמין שמופיע, כדור שפוספס, אוכל או תרופה ליד התוספים — ואחשוב איתך בצורה מסודרת ומדויקת. במה מתייעצים עכשיו?'
        }
      ]
    };
  }

  var state = buildDefaultState();

  function loadState() {
    try {
      var raw = window.__ltStorage.get(STORAGE_KEY);
      if (!raw) { resetEditTracking(); return; }
      var parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        var def = buildDefaultState();
        state = Object.assign(def, parsed);
        state.trackingResetAt = parsed.trackingResetAt || 0; // never the default: a missing value means "not restarted yet"
        if (!state.days) state.days = def.days;
        for (var i = 0; i < 7; i++) {
          if (!state.days[i]) state.days[i] = createEmptyDay();
          if (!state.days[i].checkedSupplements) state.days[i].checkedSupplements = {};
          if (!state.days[i].checkedMeals) state.days[i].checkedMeals = {};
          if (!state.days[i].b12Halves) state.days[i].b12Halves = { morning: false, noon: false };
        }
        if (!state.completedDates || typeof state.completedDates !== 'object') state.completedDates = {};
        if (typeof state.bestStreak !== 'number') state.bestStreak = 0;
        if (!state.customSchedule || typeof state.customSchedule !== 'object') {
          state.customSchedule = Object.assign({}, DEFAULT_CUSTOM_SCHEDULE);
        } else {
          state.customSchedule = Object.assign({}, DEFAULT_CUSTOM_SCHEDULE, state.customSchedule);
        }
        if (!Array.isArray(state.shoppingList)) state.shoppingList = def.shoppingList;
        sanitizeDeep(state.shoppingList);
        if (state.yairDailyNote) state.yairDailyNote = cleanUserText(state.yairDailyNote);
        if (state.history) sanitizeDeep(state.history);
        if (!state.shoppingCatFilter) state.shoppingCatFilter = 'all';
        // Search/filter are per-visit view settings. Restoring them hid recipes with no visible reason.
        state.recipeSearch = '';
        state.recipeFilter = 'all';
        if (!Array.isArray(state.favoriteRecipes)) state.favoriteRecipes = def.favoriteRecipes;
        if (!Array.isArray(state.expandedRecipeIds)) state.expandedRecipeIds = [];
        if (!state.labCurrentValues) state.labCurrentValues = def.labCurrentValues;
        if (!state.pillInventory) state.pillInventory = def.pillInventory;
        if (!Array.isArray(state.chatHistory) || state.chatHistory.length === 0) state.chatHistory = def.chatHistory;
      }
    } catch (e) {
      state = buildDefaultState();
    }
    if (restartTracking(state, TRACKING_START)) { saveLocalUiOnly(); window.__trackingRestarted = true; }
    resetEditTracking();
    if (rolloverWeekDays()) { resetEditTracking(); saveLocalUiOnly(); }
  }

  /* Single source of truth for marking a supplement taken / not taken.
     Keeps the iron timer, B12 halves and the bottle inventory consistent. */
  function setSupplementChecked(dObj, id, value) {
    if (!dObj || !id) return false;
    if (!dObj.checkedSupplements) dObj.checkedSupplements = {};
    if (id === 'supp_b12') dObj.b12Halves = { morning: !!value, noon: !!value };
    var was = !!dObj.checkedSupplements[id];
    if (was === !!value) return false;
    dObj.checkedSupplements[id] = !!value;
    if (id === 'supp_iron') dObj.ironTakenAtMs = value ? Date.now() : null;
    if (!state.pillInventory) state.pillInventory = {};
    if (value) {
      if ((state.pillInventory[id] || 0) > 0) state.pillInventory[id]--;
    } else if (typeof state.pillInventory[id] === 'number') {
      state.pillInventory[id]++;
    }
    return true;
  }

  // One half of the split B12. The whole pill counts (and leaves the bottle) once both halves are taken.
  function setB12Half(dObj, half, value) {
    var halves = Object.assign({ morning: false, noon: false }, dObj.b12Halves);
    halves[half] = !!value;
    setSupplementChecked(dObj, 'supp_b12', halves.morning && halves.noon);
    dObj.b12Halves = halves;
  }

  function setMealChecked(dObj, slotKey, value) {
    if (!dObj.checkedMeals) dObj.checkedMeals = {};
    dObj.checkedMeals[slotKey] = !!value;
    if (value && slotKey !== 'st_iron') dObj.lastMealCheckedAtMs = Date.now();
  }

  /* What a station holds: its pill (or its half of the B12) and its food. */
  function stationPills(st) {
    var has = function (id) { return supplementsData.some(function (s) { return s.id === id; }); };
    var out = [];
    if (st.suppId === 'supp_b12') { if (has('supp_b12')) out.push({ kind: 'half', id: 'morning' }); }
    else if (has(st.suppId)) out.push({ kind: 'pill', id: st.suppId });
    if (st.slotKey === 'st_lunch' && has('supp_b12')) out.push({ kind: 'half', id: 'noon' });
    return out;
  }

  function isMarked(dObj, it) {
    if (it.kind === 'half') return !!(dObj.checkedSupplements && dObj.checkedSupplements.supp_b12) || !!(dObj.b12Halves && dObj.b12Halves[it.id]);
    return !!((it.kind === 'meal' ? dObj.checkedMeals : dObj.checkedSupplements) || {})[it.id];
  }
  function setMarked(dObj, it, value) {
    if (it.kind === 'half') setB12Half(dObj, it.id, value);
    else if (it.kind === 'meal') setMealChecked(dObj, it.id, value);
    else setSupplementChecked(dObj, it.id, value);
  }
  var FOOD_NAMES = { st_iron: 'מים ולימון', st_breakfast: 'ארוחת בוקר', st_snack: 'ביניים', st_lunch: 'צהריים', st_dinner: 'ערב קל', st_night: 'תה לילה' };
  function itemName(it) {
    if (it.kind === 'half') return it.id === 'morning' ? '½ B12 בוקר' : '½ B12 צהריים';
    if (it.kind === 'meal') return FOOD_NAMES[it.id] || it.id;
    var s = supplementsData.find(function (x) { return x.id === it.id; });
    return s ? s.shortName.split(' (')[0] : it.id;
  }
  // "ברזל" rather than "ברזל ביסגליצינאט": for the board keys and for messages.
  function itemShort(it) { return itemName(it).replace(/^ויטמין | (ביסגליצינאט|בולארדי|גליצינאט|פיקולינט).*$/g, ''); }

  /* The app can stay open overnight. Whenever it is looked at or touched, make sure "today" is really today. */
  var shownToday = null;
  function ensureToday() {
    var il = getIsraelTimeInfo();
    if (shownToday === il.dateKey) return false;
    var first = shownToday === null;
    shownToday = il.dateKey;
    if (rolloverWeekDays()) { resetEditTracking(); saveLocalUiOnly(); }
    state.selectedDayIndex = il.dayIndex;
    if (!first) renderAll();
    return !first;
  }

  /* Every tap that marks something goes through here. A tap marks; it never silently removes a mark:
     tapping a marked item offers to undo it, and an accidental double tap does nothing. */
  var lastMark = { key: '', at: 0 };
  function commitMarks(dayIdx) {
    syncDayCompletionToRealCalendar(dayIdx);
    saveState();
    renderAll();
  }
  function setMarks(dateKey, items, value) {
    for (var i = 0; i < 7; i++) {
      var d = state.days[i];
      if (!d || d.dateKey !== dateKey) continue;
      items.forEach(function (it) { if (isMarked(d, it) !== value) setMarked(d, it, value); });
      commitMarks(i);
      return;
    }
  }
  // Marks are a record of what really happened, so an hour that is still far ahead asks first.
  function okToMarkEarly(it, d) {
    var il = getIsraelTimeInfo(), time = '';
    if (d.dateKey > il.dateKey) return window.confirm('היום הזה עוד לא הגיע. לסמן בכל זאת?');
    // After midnight the open day is still yesterday, so all its hours have passed.
    if (d.dateKey < il.dateKey || il.totalMinutes < dayStartMinutes(parseTimeToMinutes(state.customSchedule && state.customSchedule.wakeTime, 420))) return true;
    boardRows(d, il).forEach(function (r) { r.items.forEach(function (x) { if (x.kind === it.kind && x.id === it.id) time = r.time; }); });
    return !time || parseTimeToMinutes(time, 0) - il.totalMinutes <= 60 || window.confirm('השעה ' + time + ' עוד לא הגיעה. לסמן בכל זאת?');
  }

  function tapItem(it) {
    ensureToday();
    var idx = state.selectedDayIndex, d = state.days[idx], key = d.dateKey, name = itemShort(it), id = it.kind + it.id;
    if (isMarked(d, it)) {
      if (lastMark.key === id && Date.now() - lastMark.at < 900) return;
      showToast(name + ' כבר סומן ✓', function () { setMarks(key, [it], false); }, 'לבטל סימון');
      return;
    }
    if (!okToMarkEarly(it, d)) return;
    lastMark = { key: id, at: Date.now() };
    markItems(idx, [it], it.id === 'supp_iron' ? 'ברזל ✓ שעתיים בלי קפה' : 'סומן: ' + name + ' ✓');
  }
  function markItems(idx, items, msg) {
    var d = state.days[idx], key = d.dateKey, prev = countPillsDone(d);
    var fresh = items.filter(function (it) { return !isMarked(d, it); });
    if (!fresh.length) return false;
    fresh.forEach(function (it) { setMarked(d, it, true); });
    commitMarks(idx);
    var next = countPillsDone(state.days[idx]);
    checkCelebrationTrigger(prev, next);
    if (next === prev) playChime('tap');
    if (!(next === supplementsData.length && next > prev)) showToast(msg, function () { setMarks(key, fresh, false); });
    return true;
  }
  // A pill id from a notification or from the assistant. For the split B12: the next half that is still open.
  function pillItem(dObj, ref) {
    var m = String(ref).split(':');
    if (m[0] !== 'supp_b12') return { kind: 'pill', id: m[0] };
    var h = m[1] || (dObj.b12Halves && dObj.b12Halves.morning ? 'noon' : 'morning');
    return { kind: 'half', id: h === 'noon' ? 'noon' : 'morning' };
  }

  /* ---- Edit tracking for cloud sync ----
     The state is viewed as a flat list of small facts (one pill on one date, one shopping item, one setting).
     Each save stamps the facts that changed, so two devices can be merged fact by fact: the latest action wins. */
  var DEVICE_ONLY = ['activeTab', 'selectedDayIndex', 'recipeSearch', 'recipeFilter', 'recipesSubTab', 'shoppingCatFilter', 'supermarketMode', 'expandedRecipeIds', 'selectedLabMetric', 'matrixPillId', 'matrixFoodKey', 'editStamps'];
  var lastFacts = {};
  function facts(st) {
    var out = {};
    function put(path, v) { if (v !== undefined) out[JSON.stringify(path)] = JSON.stringify(v); }
    Object.keys(st).forEach(function (k) {
      var v = st[k];
      if (DEVICE_ONLY.indexOf(k) !== -1 || v === undefined) return;
      if (k === 'days') {
        Object.keys(v || {}).forEach(function (i) {
          var d = v[i];
          if (!d || !d.dateKey) return;
          Object.keys(d).forEach(function (f) {
            if (f === 'dateKey') return;
            if (f === 'checkedSupplements' || f === 'checkedMeals' || f === 'b12Halves') Object.keys(d[f] || {}).forEach(function (x) { put(['day', d.dateKey, f, x], d[f][x]); });
            else put(['day', d.dateKey, f], d[f]);
          });
        });
      } else if (k === 'shoppingList' && Array.isArray(v)) {
        v.forEach(function (it) { if (it && it.id) put(['shop', it.id], it); });
      } else if (k === 'pillInventory' || k === 'completedDates' || k === 'history' || k === 'labCurrentValues') {
        Object.keys(v || {}).forEach(function (x) { put(['map', k, x], v[x]); });
      } else put(['top', k], v);
    });
    return out;
  }
  function resetEditTracking() { lastFacts = facts(state); }
  function stampEdits() {
    var now = Date.now(), cur = facts(state), st = state.editStamps || (state.editStamps = {}), n = 0;
    Object.keys(Object.assign({}, lastFacts, cur)).forEach(function (p) { if (lastFacts[p] !== cur[p]) { st[p] = now; n++; } });
    lastFacts = cur;
    // Days that already moved to the history no longer need stamps.
    var oldest = getDateKeyForWeekDayIndex(0);
    Object.keys(st).forEach(function (p) {
      var a = JSON.parse(p);
      if ((a[0] === 'day' && a[1] < oldest) || (a[0] === 'shop' && !cur[p] && now - st[p] > 30 * 864e5)) delete st[p];
    });
    return n;
  }
  function mergeStates(local, remote, stampedOnly) {
    // If one side started tracking over, the other side drops what it recorded before that moment.
    var since = Math.max(local.trackingResetAt || 0, remote.trackingResetAt || 0);
    local = JSON.parse(JSON.stringify(local)); remote = JSON.parse(JSON.stringify(remote));
    restartTracking(local, since); restartTracking(remote, since);
    var out = JSON.parse(JSON.stringify(remote));
    var L = facts(local), R = facts(remote), lt = local.editStamps || {}, rt = remote.editStamps || {};
    out.days = out.days || {};
    // A slot that belongs to a newer week replaces the older one before its facts are compared.
    Object.keys(local.days || {}).forEach(function (i) {
      var l = local.days[i], x = out.days[i];
      if (l && (!x || (l.dateKey || '') > (x.dateKey || ''))) out.days[i] = JSON.parse(JSON.stringify(l));
    });
    var slot = {};
    Object.keys(out.days).forEach(function (i) { if (out.days[i] && out.days[i].dateKey) slot[out.days[i].dateKey] = out.days[i]; });
    function localWins(p, a) {
      var tl = lt[p] || 0, tr = rt[p] || 0;
      if (tl !== tr) return tl > tr;
      if (stampedOnly) return false;
      if (L[p] === undefined) return false;
      if (R[p] === undefined) return true;
      var lv = JSON.parse(L[p]), rv = JSON.parse(R[p]);
      if (a[0] === 'day') return a.length === 4 ? !!lv && !rv : a[2] === 'waterCount' ? (lv || 0) > (rv || 0) : rv === null && lv !== null;
      if (a[1] === 'history') return ((lv && lv.pills) || 0) > ((rv && rv.pills) || 0);
      if (a[1] === 'bestStreak') return (lv || 0) > (rv || 0);
      return false;
    }
    Object.keys(Object.assign({}, L, R)).forEach(function (p) {
      if (L[p] === R[p]) return;
      var a = JSON.parse(p);
      if (!localWins(p, a)) return;
      var v = L[p] === undefined ? undefined : JSON.parse(L[p]), box, key;
      if (a[0] === 'day') {
        box = slot[a[1]];
        if (!box) return;
        if (a.length === 4) { box = box[a[2]] || (box[a[2]] = {}); key = a[3]; } else key = a[2];
      } else if (a[0] === 'shop') {
        out.shoppingList = (out.shoppingList || []);
        var at = out.shoppingList.findIndex(function (x) { return x && x.id === a[1]; });
        if (v === undefined) { if (at !== -1) out.shoppingList.splice(at, 1); }
        else if (at === -1) out.shoppingList.push(v);
        else out.shoppingList[at] = v;
        return;
      } else if (a[0] === 'map') { box = out[a[1]] || (out[a[1]] = {}); key = a[2]; } else { box = out; key = a[1]; }
      if (v === undefined) delete box[key]; else box[key] = v;
    });
    out.editStamps = Object.assign({}, rt);
    Object.keys(lt).forEach(function (p) { if (lt[p] > (rt[p] || 0)) out.editStamps[p] = lt[p]; });
    Object.keys(slot).forEach(function (k) {
      var d = slot[k], h = d.b12Halves || {};
      // The whole B12 follows its halves whenever the halves were used.
      if (d.checkedSupplements && (h.morning || h.noon || d.checkedSupplements.supp_b12)) {
        if (h.morning && h.noon) d.checkedSupplements.supp_b12 = true;
        else if (h.morning || h.noon) d.checkedSupplements.supp_b12 = false;
      }
    });
    DEVICE_ONLY.forEach(function (k) { if (k !== 'editStamps' && local[k] !== undefined) out[k] = local[k]; });
    return out;
  }
  window.__mergeStates = mergeStates;

  /* Weekly rollover: state.days[0..6] holds the CURRENT week (Sunday..Saturday).
     Each slot is stamped with its real date. When a slot belongs to an older date,
     a compact summary goes into state.history and the slot starts clean. */
  function rolloverWeekDays() {
    if (!state || !state.days) return false;
    if (!state.history || typeof state.history !== 'object') state.history = {};
    var il = getIsraelTimeInfo();
    var changed = false;
    for (var i = 0; i < 7; i++) {
      var expected = getDateKeyForWeekDayIndex(i);
      var slot = state.days[i] || createEmptyDay();
      if (!slot.dateKey) {
        // Legacy slot without a date: keep days up to today, clear future days (last week's leftovers).
        if (i > il.dayIndex) slot = createEmptyDay(expected);
        else slot.dateKey = expected;
        state.days[i] = slot;
        changed = true;
        continue;
      }
      if (slot.dateKey !== expected) {
        var pills = Object.keys(slot.checkedSupplements || {}).filter(function (k) { return slot.checkedSupplements[k]; }).length;
        var meals = Object.keys(slot.checkedMeals || {}).filter(function (k) { return slot.checkedMeals[k]; }).length;
        if (slot.dateKey < expected && (pills || meals || slot.waterCount || slot.mood || (slot.symptomTags && slot.symptomTags.length))) {
          state.history[slot.dateKey] = {
            pills: pills,
            meals: meals,
            water: slot.waterCount || 0,
            mood: slot.mood || null,
            symptoms: (slot.symptomTags || []).slice(0, 12),
            checked: Object.keys(slot.checkedSupplements || {}).filter(function (k) { return slot.checkedSupplements[k]; })
          };
        }
        state.days[i] = createEmptyDay(expected);
        changed = true;
      }
    }
    // Keep history bounded (about a year).
    var keys = Object.keys(state.history).sort();
    if (keys.length > 400) keys.slice(0, keys.length - 400).forEach(function (k) { delete state.history[k]; });
    return changed;
  }

  function saveLocalUiOnly() {
    try {
      window.__ltStorage.set(STORAGE_KEY, JSON.stringify(state));
    } catch (e) { ltWarn(e); }
  }

  function saveState() {
    try {
      stampEdits();
      window.__ltStorage.set(STORAGE_KEY, JSON.stringify(state));
      if (typeof window.__scheduleCloudPush === 'function') window.__scheduleCloudPush();
    } catch (e) {
      // Ignore storage quota errors
    }
  }

  function calculateStreak() {
    if (!state.completedDates) state.completedDates = {};
    var todayKey = getIsraelDateKeyOffset(0);
    var yesterdayKey = getIsraelDateKeyOffset(-1);

    var startOffset = null;
    if (state.completedDates[todayKey]) {
      startOffset = 0;
    } else if (state.completedDates[yesterdayKey]) {
      startOffset = -1;
    } else {
      return 0;
    }

    var streak = 0;
    var cursor = startOffset;
    while (streak < 3650) {
      var k = getIsraelDateKeyOffset(cursor);
      if (state.completedDates[k]) {
        streak++;
        cursor--;
      } else {
        break;
      }
    }
    return streak;
  }

  function syncDayCompletionToRealCalendar(dayIdx) {
    if (!state.completedDates) state.completedDates = {};
    var d = state.days[dayIdx];
    if (!d) return;
    var key = getDateKeyForWeekDayIndex(dayIdx);
    var pillsDone = supplementsData.filter(function (s) { return !!d.checkedSupplements[s.id]; }).length;
    if (pillsDone >= 4) {
      state.completedDates[key] = pillsDone;
    } else {
      delete state.completedDates[key];
    }
    var currentStreak = calculateStreak();
    if (currentStreak > (state.bestStreak || 0)) {
      state.bestStreak = currentStreak;
    }
  }

  function getMissedItemsForSelectedDay() {
    var il = getIsraelTimeInfo();
    var isToday = state.selectedDayIndex === il.dayIndex;
    var dObj = state.days[state.selectedDayIndex] || createEmptyDay();
    var grace = typeof state.missedGraceMinutes === 'number' ? state.missedGraceMinutes : 15;
    var missedSupps = [];
    var missedMeals = [];

    if (!isToday) {
      return { isToday: false, missedSupps: missedSupps, missedMeals: missedMeals };
    }

    var lateOffset = (dObj.irregularMode === 'late') ? 120 : 0;
    var isSickDay = (dObj.irregularMode === 'sick');

    var wakeM = parseTimeToMinutes((state.customSchedule && state.customSchedule.wakeTime) || '07:00', 420);
    var nowRel = il.totalMinutes < dayStartMinutes(wakeM) ? il.totalMinutes + 1440 : il.totalMinutes;
    supplementsData.forEach(function (s) {
      if (isSickDay && s.id === 'supp_iron') return; // Clinical rule: pause iron during fever/acute illness
      var parts = s.id === 'supp_b12' ? [
        Object.assign({}, s, { half: 'morning', shortName: '½ B12 בוקר' }),
        Object.assign({}, s, { half: 'noon', shortName: '½ B12 צהריים', dueTimeStr: (state.customSchedule && state.customSchedule.st_lunch) || '14:00' })
      ] : [s];
      parts.forEach(function (x) {
        var it = x.half ? { kind: 'half', id: x.half } : { kind: 'pill', id: x.id };
        if (!isMarked(dObj, it) && nowRel >= toAwakeTimelineMinutes(x.dueTimeStr, wakeM) + lateOffset + grace) missedSupps.push(x);
      });
    });

    missedSupps.sort(function (a, b) { return toAwakeTimelineMinutes(a.dueTimeStr, wakeM) - toAwakeTimelineMinutes(b.dueTimeStr, wakeM); });

    stationsTemplate.forEach(function (st) {
      if (isSickDay && st.slotKey === 'st_iron') return;
      var stRel = toAwakeTimelineMinutes(st.time, wakeM) + lateOffset;
      if (!dObj.checkedMeals[st.slotKey] && nowRel >= (stRel + grace)) {
        missedMeals.push(st);
      }
    });

    return { isToday: true, missedSupps: missedSupps, missedMeals: missedMeals };
  }

  /* ======================================================================
     4. AUDIO CHIME FEEDBACK & TOAST NOTIFICATIONS
     ====================================================================== */
  function playChime(type) {
    if (!state.soundEnabled) return;
    try {
      var AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      var ctx = new AudioCtx();
      var now = ctx.currentTime;
      var notes = type === 'celebrate' ? [523.25, 659.25, 783.99, 1046.5] : [620, 820];
      notes.forEach(function (freq, idx) {
        var osc = ctx.createOscillator();
        var gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + idx * 0.08);
        gain.gain.setValueAtTime(0.05, now + idx * 0.08);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.08 + 0.22);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.08);
        osc.stop(now + idx * 0.08 + 0.24);
      });
    } catch (e) {
      // Audio blocked by browser policy
    }
  }

  var toastTimer = null;
  window.showToast = showToast;
  // showToast(msg) — short feedback. showToast(msg, undoFn) adds a "בטל" button for ~6 seconds.
  function showToast(msg, undoFn, actionLabel) {
    var box = document.getElementById('toastContainer');
    var inner = document.getElementById('toastInner');
    if (!box || !inner) return;
    inner.textContent = msg;
    var hasUndo = typeof undoFn === 'function';
    box.classList.toggle('pointer-events-none', !hasUndo);
    if (hasUndo) {
      var undoBtn = document.createElement('button');
      undoBtn.type = 'button';
      undoBtn.className = 'toast-undo-btn';
      undoBtn.textContent = actionLabel || 'בטל';
      undoBtn.onclick = function () {
        undoBtn.disabled = true;
        try { undoFn(); } finally {
          box.classList.add('pointer-events-none');
          box.classList.remove('opacity-100', 'translate-y-0');
          box.classList.add('opacity-0', '-translate-y-2');
        }
      };
      inner.appendChild(document.createTextNode(' '));
      inner.appendChild(undoBtn);
    }
    box.classList.remove('opacity-0', '-translate-y-2');
    box.classList.add('opacity-100', 'translate-y-0');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      box.classList.add('pointer-events-none');
      box.classList.remove('opacity-100', 'translate-y-0');
      box.classList.add('opacity-0', '-translate-y-2');
    }, hasUndo ? 4500 : 2600);
  }

  function copyTextToClipboard(text, successMsg) {
    function fallback() {
      try {
        var ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.focus();
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
        showToast(successMsg || 'הועתק ללוח ✓');
      } catch (e) {
        showToast('לא ניתן להעתיק אוטומטית');
      }
    }
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard.writeText(text).then(function () {
        showToast(successMsg || 'הועתק ללוח ✓');
      }).catch(fallback);
    } else {
      fallback();
    }
  }

  function fireConfetti() {
    var canvas = document.getElementById('confettiCanvas');
    if (!canvas) return;
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    var ctx = canvas.getContext('2d');
    var colors = ['#5B21B6', '#7C3AED', '#A78BFA', '#DDD6FE', '#C084FC'];
    var parts = [];
    for (var i = 0; i < 85; i++) {
      parts.push({
        x: Math.random() * canvas.width,
        y: -20 - Math.random() * 140,
        vx: (Math.random() - 0.5) * 4,
        vy: 3 + Math.random() * 4,
        size: 5 + Math.random() * 6,
        color: colors[i % colors.length],
        rot: Math.random() * Math.PI * 2,
        vr: (Math.random() - 0.5) * 0.2
      });
    }
    var frame = 0;
    function draw() {
      frame++;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      parts.forEach(function (p) {
        p.x += p.vx;
        p.y += p.vy;
        p.rot += p.vr;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.6);
        ctx.restore();
      });
      if (frame < 110) requestAnimationFrame(draw);
      else ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
    requestAnimationFrame(draw);
  }

  function checkCelebrationTrigger(prevCount, nextCount) {
    if (prevCount < 6 && nextCount === 6) {
      playChime('celebrate');
      fireConfetti();
      showToast('🎉 וואו ליאורי! 6/6 כדורים הושלמו היום! אלופה!');
    } else if (nextCount > prevCount) {
      playChime('tap');
    }
  }

  /* ======================================================================
     5. RENDER HEADER & HOME HERO (TAB 1)
     ====================================================================== */
  function renderHeaderAndHomeHero() {
    var il = getIsraelTimeInfo();
    var liveInfo = getActiveStationByTime(il.totalMinutes);
    var dObj = state.days[state.selectedDayIndex] || createEmptyDay();

    var pillsDone = supplementsData.filter(function (s) { return !!dObj.checkedSupplements[s.id]; }).length;
    var mealsDone = stationsTemplate.filter(function (st) { return !!dObj.checkedMeals[st.slotKey]; }).length;
    var totalDone12 = pillsDone + mealsDone;
    var totalPct = Math.round((totalDone12 / 12) * 100);
    var streak = calculateStreak();

    var dateSub = document.getElementById('headerDateSub');
    var streakEl = document.getElementById('headerStreakCount');
    var pctEl = document.getElementById('headerPctBadge');
    if (dateSub) dateSub.textContent = il.dateLabel;
    if (streakEl) streakEl.textContent = String(streak);
    if (pctEl) pctEl.textContent = totalPct + '%';

    var clockEl = document.getElementById('heroLiveClock');
    var greetEl = document.getElementById('heroGreetingLabel');
    var nextEl = document.getElementById('heroNextCountdownBadge');
    if (clockEl) clockEl.textContent = il.timeStr;
    if (greetEl) greetEl.textContent = il.greeting;
    if (nextEl) nextEl.textContent = 'הבא: ' + liveInfo.nextStation.time + ' (' + liveInfo.countdownTxt + ')';

    var curSt = liveInfo.currentStation;
    var badgeEl = document.getElementById('heroCurrentMealBadge');
    var titleEl = document.getElementById('heroCurrentMealTitle');
    var foodEl = document.getElementById('heroCurrentMealQuickFood');
    if (badgeEl) badgeEl.textContent = 'התחנה עכשיו • ' + curSt.time;
    var heroArt = document.getElementById('heroArt');
    if (heroArt && heroArt.getAttribute('data-st') !== curSt.slotKey) { heroArt.setAttribute('data-st', curSt.slotKey); heroArt.innerHTML = art3d(curSt.slotKey, 'o3-hero'); }
    if (titleEl) titleEl.textContent = curSt.title.replace(/^\d\d:\d\d\s*•\s*/, '');
    if (foodEl) foodEl.textContent = curSt.quickFood;

    // Segmented 12-Step Progress Bar + Live Dual-Ring Infographic
    var dayTitleEl = document.getElementById('heroSelectedDayTitle');
    var ratioEl = document.getElementById('heroProgressRatioText');
    var segBar = document.getElementById('heroSegmentedBar');
    if (dayTitleEl) {
      var isTodaySel = state.selectedDayIndex === il.dayIndex;
      dayTitleEl.textContent = isTodaySel ? 'התקדמות היום' : ('יום ' + weekDayFullNames[state.selectedDayIndex]);
    }
    if (ratioEl) ratioEl.textContent = totalDone12 + ' / 12 הושלמו (' + totalPct + '%)';
    if (segBar) {
      var segHtml = [];
      supplementsData.forEach(function (s) {
        var ok = !!dObj.checkedSupplements[s.id];
        segHtml.push('<div title="' + s.shortName + '" class="h-full rounded-full transition-all duration-300 ' + (ok ? 'bg-[var(--ring-primary)]' : 'progress-track') + '"></div>');
      });
      stationsTemplate.forEach(function (st) {
        var ok = !!dObj.checkedMeals[st.slotKey];
        segHtml.push('<div title="' + st.shortLabel + '" class="h-full rounded-full transition-all duration-300 ' + (ok ? 'bg-[var(--ring-secondary)]' : 'progress-track') + '"></div>');
      });
      segBar.innerHTML = segHtml.join('');
    }

    // Update Live Dual-Ring SVG Infographic
    var ringPills = document.getElementById('heroRingPillsCircle');
    var ringMeals = document.getElementById('heroRingMealsCircle');
    var ringPctLbl = document.getElementById('heroRingPctLabel');
    if (ringPills) {
      var cOuter = 2 * Math.PI * 50;
      var dOuter = (pillsDone / 6) * cOuter;
      ringPills.setAttribute('stroke-dasharray', dOuter.toFixed(1) + ' ' + cOuter.toFixed(1));
    }
    if (ringMeals) {
      var cInner = 2 * Math.PI * 37;
      var dInner = (mealsDone / 6) * cInner;
      ringMeals.setAttribute('stroke-dasharray', dInner.toFixed(1) + ' ' + cInner.toFixed(1));
    }
    if (ringPctLbl) ringPctLbl.textContent = totalPct + '%';

    // Live Metabolic Schedule Conflict Banner on Home Tab (if saved schedule has issues)
    var homeSchedBar = document.getElementById('homeScheduleAlertBar');
    var homeSchedIcon = document.getElementById('homeScheduleAlertIcon');
    var homeSchedText = document.getElementById('homeScheduleAlertText');
    if (homeSchedBar && homeSchedText) {
      var schedCheck = validateCustomSchedule(state.customSchedule);
      if (schedCheck.status === 'danger' || schedCheck.status === 'warn') {
        homeSchedBar.classList.remove('hidden');
        homeSchedBar.className = (schedCheck.status === 'danger' ? 'status-danger-box' : 'status-warn-box') +
          ' px-4 py-3 rounded-xl flex flex-wrap items-center justify-between gap-2.5';
        if (homeSchedIcon) homeSchedIcon.textContent = schedCheck.status === 'danger' ? '⛔' : '⚠️';
        var firstIssue = schedCheck.issues[0];
        var extraCnt = schedCheck.issues.length > 1 ? (' (+' + (schedCheck.issues.length - 1) + ' הערות נוספות)') : '';
        homeSchedText.textContent = firstIssue.title + extraCnt;
      } else {
        homeSchedBar.classList.add('hidden');
      }
    }

    // Hero Primary Action Button
    var markBtn = document.getElementById('heroMarkCurrentMealBtn');
    var curItems = stationPills(curSt).concat([{ kind: 'meal', id: curSt.slotKey }]);
    var todayObj = state.days[il.dayIndex] || createEmptyDay();
    var isCurDone = curItems.every(function (it) { return isMarked(todayObj, it); });
    if (markBtn) {
      markBtn.textContent = isCurDone ? ('תחנת ' + curSt.time + ' הושלמה ✓') : ('סמני ' + curSt.shortLabel + ' ✓');
      markBtn.onclick = function () {
        if (ensureToday()) return;
        var now = getIsraelTimeInfo().dayIndex;
        state.selectedDayIndex = now;
        if (!markItems(now, curItems, 'סומן: ' + curSt.shortLabel + ' ✓')) showToast('תחנת ' + curSt.time + ' כבר סומנה ✓');
      };
    }

    var qRecBtn = document.getElementById('heroQuickRecipeBtn');
    if (qRecBtn) {
      qRecBtn.onclick = function () {
        state.recipesSubTab = 'recipes';
        state.recipeFilter = curSt.recipeCat || 'all';
        switchTab('recipes');
      };
    }

    // Visual 6-Station Interactive Day Ribbon
    var ribbon = document.getElementById('heroVisualDayRibbon');
    if (ribbon) {
      var lateShift = dObj.irregularMode === 'late' ? 120 : 0;
      var isSick = dObj.irregularMode === 'sick';
      ribbon.innerHTML = stationsTemplate.map(function (st, idx) {
        var pillDone = stationPills(st).every(function (it) { return isMarked(dObj, it); });
        var mealDone = !!dObj.checkedMeals[st.slotKey];
        var bothDone = pillDone && mealDone;
        var isNow = (state.selectedDayIndex === il.dayIndex) && (idx === liveInfo.currentIndex);
        var pausedSick = isSick && st.suppId === 'supp_iron';
        var dispTime = lateShift > 0 ? minutesToTimeStr(parseTimeToMinutes(st.time, 420) + lateShift) : st.time;
        var cls = 'day-ribbon-node tray-elevated px-2.5 py-2 rounded-xl text-center space-y-0.5 ' +
          (pausedSick ? 'opacity-45 line-through' : (bothDone ? 'is-done' : (isNow ? 'is-now' : '')));
        return '<button type="button" data-ribbon-jump="' + st.slotKey + '" class="' + cls + '">' +
          '<div class="flex items-center justify-center gap-1">' +
            '<span class="text-xs leading-none">' + (bothDone ? '✓' : art3d(st.slotKey, 'o3-xs')) + '</span>' +
            '<span class="text-[11px] font-black tabular-nums ' + (bothDone || isNow ? 'brand-text' : 'text-[var(--text-muted)]') + '">' + dispTime + '</span>' +
          '</div>' +
          '<div class="text-[10px] font-bold truncate text-[var(--text-muted)]">' + st.shortLabel.split(' +')[0] + '</div>' +
        '</button>';
      }).join('');

      ribbon.querySelectorAll('[data-ribbon-jump]').forEach(function (btn) {
        btn.onclick = function () {
          var sk = btn.getAttribute('data-ribbon-jump');
          window.setHomeSubpanel('meals');
          var target = document.querySelector('[data-station-card="' + sk + '"]');
          if (target) target.scrollIntoView({ behavior: 'smooth', block: 'center' });
        };
      });
    }

    // Irregular Day Buttons State
    var lateBtn = document.getElementById('irregularLateBtn');
    var sickBtn = document.getElementById('irregularSickBtn');
    var resetIrregBtn = document.getElementById('irregularResetBtn');
    var irregHint = document.getElementById('irregularStatusHint');
    if (lateBtn && sickBtn && resetIrregBtn && irregHint) {
      var mode = dObj.irregularMode || null;
      lateBtn.className = 'irregular-pill tray-elevated px-3 py-1.5 rounded-full text-[11px] font-bold' + (mode === 'late' ? ' active-late' : '');
      sickBtn.className = 'irregular-pill tray-elevated px-3 py-1.5 rounded-full text-[11px] font-bold' + (mode === 'sick' ? ' active-sick' : '');
      resetIrregBtn.classList.toggle('hidden', !mode);
      if (mode === 'late') {
        irregHint.classList.remove('hidden');
        irregHint.className = 'text-[11px] font-extrabold text-[var(--warn-text)]';
        irregHint.textContent = 'היום מוזז זמנית ב-+2 שעות (ללא שינוי שעות הקבע)';
      } else if (mode === 'sick') {
        irregHint.classList.remove('hidden');
        irregHint.className = 'text-[11px] font-extrabold text-[var(--danger-text)]';
        irregHint.textContent = 'יום מחלה: ברזל מושהה להיום, דגש על מים ומנוחה';
      } else {
        irregHint.classList.add('hidden');
      }
    }

    // Smart Blood-Sugar Gap Indicator (>4h since last checked meal during waking hours)
    var sugarBar = document.getElementById('sugarGapReminderBar');
    var sugarTxt = document.getElementById('sugarGapText');
    if (sugarBar && sugarTxt) {
      var isTodayView = state.selectedDayIndex === il.dayIndex;
      var isDaytime = il.hours >= 10 && il.hours <= 21;
      var showSugarGap = false;
      if (isTodayView && isDaytime && dObj.lastMealCheckedAtMs) {
        var minsSinceMeal = Math.floor((Date.now() - dObj.lastMealCheckedAtMs) / 60000);
        if (minsSinceMeal >= 240 && minsSinceMeal < 720) {
          showSugarGap = true;
          sugarTxt.textContent = 'עברו ' + formatDurationHe(minsSinceMeal) + ' מהארוחה האחרונה שסימנת — כדאי משהו קטן לייצוב סוכר לפני שתתחיל חולשה או מיגרנה.';
        }
      }
      sugarBar.classList.toggle('hidden', !showSugarGap);
    }
  }

  /* ======================================================================
     6. RENDER AUTOMATIC MISSED ALERT BANNER
     ====================================================================== */
  var missedBannerOpen = false;
  function renderMissedAlertBanner() {
    var banner = document.getElementById('missedAlertBanner');
    var listBox = document.getElementById('missedQuickList');
    var navDot = document.getElementById('todayMissedNavDot');
    if (!banner || !listBox) return;

    var info = getMissedItemsForSelectedDay();
    var totalMissed = info.missedSupps.length + info.missedMeals.length;

    var bnavDot = document.getElementById('bnavTodayDot');
    if (bnavDot) bnavDot.classList.toggle('hidden', !(totalMissed > 0));
    if (navDot) {
      if (totalMissed > 0) navDot.classList.remove('hidden');
      else navDot.classList.add('hidden');
    }

    if (!info.isToday || totalMissed === 0) {
      banner.classList.add('hidden');
      return;
    }

    banner.classList.remove('hidden');
    var titleEl = document.getElementById('missedAlertTitle');
    if (titleEl) {
      var ns = info.missedSupps.length, nm = info.missedMeals.length;
      var bits = [];
      if (ns) bits.push(ns === 1 ? 'כדור אחד' : ns + ' כדורים');
      if (nm) bits.push(nm === 1 ? 'ארוחה אחת' : nm + ' ארוחות');
      titleEl.textContent = 'פוספסו היום: ' + bits.join(' ו');
    }
    var toggleBtn = document.getElementById('missedToggleBtn');
    var bodyEl = document.getElementById('missedV2Body');
    var subEl = document.getElementById('missedAlertSub');
    if (toggleBtn && bodyEl) {
      bodyEl.hidden = !missedBannerOpen;
      toggleBtn.setAttribute('aria-expanded', missedBannerOpen ? 'true' : 'false');
      banner.classList.toggle('is-open', missedBannerOpen);
      if (subEl) subEl.textContent = missedBannerOpen ? 'לחצי על פריט כדי לסמן שהושלם' : 'לחצי כדי לראות ולהשלים';
      toggleBtn.onclick = function () { missedBannerOpen = !missedBannerOpen; renderMissedAlertBanner(); };
    }

    listBox.innerHTML = '';

    info.missedSupps.forEach(function (supp) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'missed-v2-item is-pill';
      btn.innerHTML = art3d(supp.id, 'o3-md') + '<span class="mi-time">' + supp.dueTimeStr + '</span><span class="mi-name">' + supp.shortName.split(' (')[0] + '</span><span class="mi-act">לקחתי ✓</span>';
      btn.onclick = function () { tapItem(supp.half ? { kind: 'half', id: supp.half } : { kind: 'pill', id: supp.id }); };
      listBox.appendChild(btn);
    });

    info.missedMeals.forEach(function (st) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'missed-v2-item is-meal';
      btn.innerHTML = art3d(window.LTBoard.FOOD[st.slotKey], 'o3-md') + '<span class="mi-time">' + st.time + '</span><span class="mi-name">' + FOOD_NAMES[st.slotKey] + '</span><span class="mi-act">אכלתי ✓</span>';
      btn.onclick = function () { tapItem({ kind: 'meal', id: st.slotKey }); };
      listBox.appendChild(btn);
    });
  }

  /* ======================================================================
     7. RENDER WEEKDAY PICKER, WATER & MOOD
     ====================================================================== */
  function renderDayAndWaterRow() {
    var il = getIsraelTimeInfo();
    var row = document.getElementById('weekdayButtonsRow');
    if (row) {
      row.innerHTML = '';
      for (var i = 0; i < 7; i++) {
        (function (idx) {
          var d = state.days[idx] || createEmptyDay();
          var pDone = supplementsData.filter(function (s) { return !!d.checkedSupplements[s.id]; }).length;
          var isSel = state.selectedDayIndex === idx;
          var isToday = il.dayIndex === idx;
          var btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'py-2 rounded-xl text-center transition border ' +
            (isSel
              ? 'bg-[#5B21B6] text-white border-[#5B21B6] font-black shadow-sm'
              : (isToday ? 'tray-elevated border-[#7C3AED] font-extrabold brand-text' : 'tray-elevated border-transparent font-bold opacity-85 hover:opacity-100'));
          btn.innerHTML =
            '<div class="text-xs leading-none">' + weekDayShortNames[idx] + '</div>' +
            '<div class="text-[10px] mt-1 tabular-nums ' + (isSel ? 'text-violet-200' : 'text-[var(--text-muted)]') + '">' + pDone + '/6</div>';
          btn.onclick = function () {
            state.selectedDayIndex = idx;
            saveState();
            renderAll();
          };
          row.appendChild(btn);
        })(i);
      }
    }

    // Water droplets
    var dObj = state.days[state.selectedDayIndex] || createEmptyDay();
    var goal = state.waterGoal || 10;
    var wCount = dObj.waterCount || 0;
    var lbl = document.getElementById('waterCounterLabel');
    if (lbl) lbl.textContent = wCount + ' / ' + goal;

    var drops = document.getElementById('waterDropletsRow');
    if (drops) {
      drops.innerHTML = '';
      for (var w = 1; w <= goal; w++) {
        (function (n) {
          var b = document.createElement('button');
          b.type = 'button';
          var filled = n <= wCount;
          b.className = 'water-dot' + (filled ? ' on' : '');
          b.innerHTML = '<i></i>';
          b.setAttribute('aria-label', n + ' כוסות');
          b.setAttribute('aria-pressed', filled ? 'true' : 'false');
          b.onclick = function () {
            dObj.waterCount = (dObj.waterCount === n) ? n - 1 : n;
            playChime('tap');
            saveState();
            renderAll();
          };
          drops.appendChild(b);
        })(w);
      }
    }

    // Mood buttons & smart tip
    document.querySelectorAll('.mood-btn').forEach(function (btn) {
      var m = btn.getAttribute('data-mood');
      var active = dObj.mood === m;
      btn.className = 'mood-btn px-2.5 py-1.5 rounded-xl text-xs font-bold transition border ' +
        (active ? 'bg-[#5B21B6] text-white border-[#5B21B6] font-black shadow-sm' : 'tray-elevated hover:border-[#7C3AED]');
      btn.onclick = function () {
        dObj.mood = (dObj.mood === m) ? null : m;
        playChime('tap');
        saveState();
        renderDayAndWaterRow();
      };
    });
    renderBoard();

    var tipBox = document.getElementById('moodSmartTipBox');
    var tipText = document.getElementById('moodSmartTipText');
    if (tipBox && tipText) {
      if (dObj.mood === 'lowSugar') {
        tipBox.classList.remove('hidden');
        tipText.textContent = '📉 ירידת סוכר? אל תחכי! אכלי עכשיו פרי + 8 שקדים או פרוסת כוסמין עם טחינה ושתי כוס מים — אצל ליאור לא משאירים בטן ריקה שעות ארוכות.';
      } else if (dObj.mood === 'nausea') {
        tipBox.classList.remove('hidden');
        tipText.textContent = '🤢 בחילה קלה? ודאי שאת לא לוקחת את האבץ (22mg) על בטן ריקה — רק עם ארוחה עדינה (אורז לבן+עוף או ביצה+צנים), ולגימות קטנות של מים/קמומיל.';
      } else if (dObj.mood === 'tired') {
        tipBox.classList.remove('hidden');
        tipText.textContent = '😴 עייפות? בדקי שסומנו היום ברזל הבוקר ו-B12, אכלת פחמימה מורכבת בבוקר, ושאת שומרת על שתייה מספקת ומגנזיום ב-22:00.';
      } else {
        tipBox.classList.add('hidden');
      }
    }
  }

  /* ======================================================================
     8. RENDER 6 PILL CARDS & 6 STATIONS TIMELINE (CLEAN INFOGRAPHIC STYLE)
     ====================================================================== */
  var activePillQuickFilter = 'all';

  var PILL_VISUAL_META = {
    supp_iron: {
      brandTag: 'Thorne',
      goalTag: 'אנרגיה ופריטין',
      tone: 'vt-iron',
      svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m10.5 20.5 10-10a4.95 4.95 0 1 0-7-7l-10 10a4.95 4.95 0 1 0 7 7Z"/><path d="m8.5 8.5 7 7"/></svg>'
    },
    supp_b12: {
      brandTag: 'Jarrow',
      goalTag: 'דם ועצבים',
      tone: 'vt-b12',
      svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>'
    },
    supp_probiotic: {
      brandTag: 'Jarrow',
      goalTag: 'בטן ועיכול',
      tone: 'vt-prob',
      svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>'
    },
    supp_d3: {
      brandTag: 'NOW Foods',
      goalTag: 'ספיגה וחיסון',
      tone: 'vt-d3',
      svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32l1.41 1.41M2 12h2m16 0h2M4.93 19.07l1.41-1.41m11.32-11.32l1.41-1.41"/></svg>'
    },
    supp_zinc: {
      brandTag: 'Swanson',
      goalTag: 'חיסון ועור',
      tone: 'vt-zinc',
      svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/></svg>'
    },
    supp_magnesium: {
      brandTag: "Doctor's Best",
      goalTag: 'שינה ומיגרנות',
      tone: 'vt-mag',
      svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>'
    }
  };

  function countPillsDone(dObj) {
    return supplementsData.filter(function (x) { return !!dObj.checkedSupplements[x.id]; }).length;
  }

  /* Home board (js/board.js): collects today's real data and wires taps to the same actions the lists use. */
  function ironWindow(dObj) {
    var taken = dObj.checkedSupplements['supp_iron'] && dObj.ironTakenAtMs;
    if (!taken) return { state: 'idle', progress: 0 };
    var total = 120 * 60000, elapsed = Date.now() - dObj.ironTakenAtMs, end = new Date(dObj.ironTakenAtMs + total);
    var unlock = String(end.getHours()).padStart(2, '0') + ':' + String(end.getMinutes()).padStart(2, '0');
    if (elapsed >= total) return { state: 'ok', progress: 1, unlock: unlock };
    return { state: 'wait', progress: elapsed / total, remMin: Math.ceil((total - elapsed) / 60000), unlock: unlock };
  }

  /* One row per station: the pill and the food that go with it, side by side.
     Supplements that belong to no station (added in the vitamin editor) get a row of their own. */
  // The real time of the tap, on the day itself. A mark added on a later day shows no time.
  function markedAt(dObj, it) {
    var f = it.kind === 'half' ? 'b12Halves' : it.kind === 'meal' ? 'checkedMeals' : 'checkedSupplements';
    var t = (state.editStamps || {})[JSON.stringify(['day', dObj.dateKey, f, it.id])];
    if (!t || !isMarked(dObj, it)) return '';
    var when = getIsraelTimeInfo(new Date(t));
    return when.dateKey === dObj.dateKey ? when.timeStr : '';
  }

  function boardRows(dObj, il) {
    var info = getMissedItemsForSelectedDay(), isToday = state.selectedDayIndex === il.dayIndex;
    var live = getActiveStationByTime(il.totalMinutes).currentStation.slotKey, covered = {};
    var shift = dObj.irregularMode === 'late' ? 120 : 0;
    function item(it) {
      if (it.kind !== 'meal') covered[it.kind === 'half' ? 'supp_b12' : it.id] = true;
      var missed = it.kind === 'meal' ? info.missedMeals.some(function (m) { return m.slotKey === it.id; })
        : info.missedSupps.some(function (m) { return it.kind === 'half' ? m.half === it.id : m.id === it.id; });
      return { kind: it.kind, id: it.id, at: markedAt(dObj, it), name: itemShort(it).replace(/^(½ B12).*/, '$1'), full: itemName(it), done: isMarked(dObj, it), missed: missed };
    }
    var rows = stationsTemplate.map(function (st) {
      return { time: minutesToTimeStr(parseTimeToMinutes(st.time, 420) + shift), now: isToday && st.slotKey === live, items: stationPills(st).map(function (it) { return item(it); }).concat([item({ kind: 'meal', id: st.slotKey })]) };
    });
    supplementsData.forEach(function (s) { if (!covered[s.id]) rows.push({ time: s.dueTimeStr, now: false, items: [item({ kind: 'pill', id: s.id })] }); });
    return rows;
  }

  // The big check of a pill row. For the split B12 it marks the next open half.
  function tapPill(id) {
    ensureToday();
    var d = state.days[state.selectedDayIndex];
    tapItem(id === 'supp_b12' && !isMarked(d, { kind: 'pill', id: id }) ? pillItem(d, id) : { kind: 'pill', id: id });
  }

  function renderBoard() {
    var root = document.getElementById('homeBoard');
    if (!root || !window.LTBoard) return;
    var il = getIsraelTimeInfo();
    var dObj = state.days[state.selectedDayIndex] || createEmptyDay();
    var today = state.days[il.dayIndex] || createEmptyDay();
    var sched = state.customSchedule || DEFAULT_CUSTOM_SCHEDULE;
    var shortName = function (s) { return s.shortName.split(' (')[0].replace(/^ויטמין /, '').split(' ').slice(0, s.id === 'supp_d3' ? 3 : 1).join(' '); };
    var streak = calculateStreak();
    var data = {
      isToday: state.selectedDayIndex === il.dayIndex,
      dayLabel: 'יום ' + weekDayFullNames[state.selectedDayIndex],
      rows: boardRows(dObj, il),
      done: countPillsDone(dObj) + stationsTemplate.filter(function (st) { return !!dObj.checkedMeals[st.slotKey]; }).length,
      total: supplementsData.length + stationsTemplate.length,
      water: dObj.waterCount || 0,
      waterGoal: state.waterGoal || 10,
      nowMin: il.totalMinutes,
      wake: parseTimeToMinutes(sched.wakeTime, 420),
      sleep: parseTimeToMinutes(sched.sleepTime, 1380),
      next: getActiveStationByTime(il.totalMinutes).nextStation.time,
      stations: stationsTemplate.map(function (st) { return { min: parseTimeToMinutes(st.time, 420), done: stationPills(st).every(function (it) { return isMarked(today, it); }) }; }),
      iron: ironWindow(today),
      week: {
        days: weekDayShortNames.map(function (n, i) { return { letter: n.charAt(0), today: i === il.dayIndex, future: i > il.dayIndex }; }),
        rows: supplementsData.map(function (s) {
          return { name: shortName(s), cells: weekDayShortNames.map(function (n, i) { return !!(state.days[i] && state.days[i].checkedSupplements[s.id]); }) };
        })
      },
      // TSH has a healthy range, not a "higher is better" target, so it is not drawn as progress here.
      labs: getEnrichedLabMetrics().filter(function (m) { return m.key !== 'tsh'; }).map(function (m) {
        return { name: m.short, val: m.current, pct: Math.min(100, Math.round((m.current / m.optimal) * 100)) };
      }),
      mood: dObj.mood,
      streak: streak,
      best: Math.max(state.bestStreak || 0, streak)
    };
    window.LTBoard.render(root, data, {
      item: function (kind, id) { tapItem({ kind: kind, id: id }); },
      water: function (n) {
        dObj.waterCount = Math.max(0, Math.min(20, (dObj.waterCount || 0) + n));
        playChime('tap');
        saveState();
        renderAll();
      },
      schedule: function () { document.getElementById('heroQuickScheduleBtn').click(); },
      labs: function () { switchTab('settings'); },
      mood: function (m) {
        dObj.mood = dObj.mood === m ? null : m;
        playChime('tap');
        saveState();
        renderAll();
      }
    });
  }

  function renderPillTray() {
    renderBoard();
    var container = document.getElementById('pillTrayGrid');
    if (!container) return;
    var dObj = state.days[state.selectedDayIndex] || createEmptyDay();
    var missedInfo = getMissedItemsForSelectedDay();
    var missedIds = missedInfo.missedSupps.map(function (s) { return s.id; });
    var doneCount = supplementsData.filter(function (s) { return !!dObj.checkedSupplements[s.id]; }).length;

    var badge = document.getElementById('pillTraySummaryBadge');
    if (badge) badge.textContent = doneCount + '/' + supplementsData.length + ' הושלמו';

    container.innerHTML = '';
    var visibleList = supplementsData.filter(function (s) {
      var isD = !!dObj.checkedSupplements[s.id];
      var mins = typeof parseTimeToMinutesSafe === 'function' ? parseTimeToMinutesSafe(s.dueTimeStr) : (s.dueMinutes || 480);
      if (activePillQuickFilter === 'pending') return !isD;
      if (activePillQuickFilter === 'morning') return mins < 11 * 60;
      if (activePillQuickFilter === 'noon') return mins >= 11 * 60 && mins < 17 * 60;
      if (activePillQuickFilter === 'evening') return mins >= 17 * 60;
      return true;
    });
    if (visibleList.length === 0) {
      container.innerHTML = '<div class="col-span-full tray-card p-5 text-center text-xs font-bold text-[var(--text-muted)]">אין תוספים בקטגוריה הזו כרגע ✓</div>';
      return;
    }
    visibleList.forEach(function (s) {
      var isDone = !!dObj.checkedSupplements[s.id];
      var isMissed = missedIds.indexOf(s.id) !== -1;
      var stock = state.pillInventory[s.id] !== undefined ? state.pillInventory[s.id] : 30;
      var mDone = !!(dObj.b12Halves && dObj.b12Halves.morning);
      var nDone = !!(dObj.b12Halves && dObj.b12Halves.noon);
      var partialB12 = s.id === 'supp_b12' && !isDone && (mDone || nDone);

      var card = document.createElement('div');
      var stateCls = isDone ? ' is-done' : (partialB12 ? ' is-partial' : (isMissed ? ' is-missed' : ''));
      card.className = 'pill-row' + stateCls;
      var pillAccent = ((state.darkTheme ? s.darkAccentHex : s.accentHex) || '#8B5CF6');
      card.style.setProperty('--pill-accent', pillAccent);
      var pillName = s.shortName.split(' (')[0];

      var statusChip = '';
      if (isDone) statusChip = '<span class="pr-chip pr-chip-done">נלקח</span>';
      else if (partialB12) statusChip = '<span class="pr-chip pr-chip-partial">½ נלקח</span>';
      else if (isMissed) statusChip = '<span class="pr-chip pr-chip-missed">פוספס</span>';
      var stockChip = stock <= 10 ? '<span class="pr-chip pr-chip-stock">נותרו ' + stock + '</span>' : '';

      var b12Extra = '';
      if (s.id === 'supp_b12') {
        var b12MornTime = (state.customSchedule && state.customSchedule.st_breakfast) || '08:30';
        var b12NoonTime = (state.customSchedule && state.customSchedule.st_lunch) || '14:00';
        b12Extra =
          '<div class="pr-halves">' +
            '<button type="button" data-b12-half="morning" aria-pressed="' + mDone + '" class="pr-half' + (mDone ? ' on' : '') + '">' + (mDone ? '✓ ' : '') + '½ בוקר ' + b12MornTime + '</button>' +
            '<button type="button" data-b12-half="noon" aria-pressed="' + nDone + '" class="pr-half' + (nDone ? ' on' : '') + '">' + (nDone ? '✓ ' : '') + '½ צהריים ' + b12NoonTime + '</button>' +
          '</div>';
      }

      var checkSvg = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>';
      card.innerHTML =
        '<button type="button" data-pill-toggle="' + s.id + '" aria-label="' + (isDone ? 'בטלי סימון: ' : 'סמני שנלקח: ') + pillName + '" aria-pressed="' + (isDone ? 'true' : 'false') + '" class="pr-check">' + checkSvg + '</button>' +
        '<div class="pr-main">' +
          '<div class="pr-top"><span class="pr-time">' + s.dueTimeStr + '</span>' + statusChip + stockChip + '</div>' +
          '<h4 class="pr-name">' + pillName + '</h4>' +
          '<p class="pill-dose-line pr-dose">' + s.dose + '</p>' +
          '<p class="pr-brand" dir="ltr">' + s.brand + '</p>' +
          '<p class="pr-rule">' + s.shortRule + '</p>' +
          b12Extra +
        '</div>' +
        art3d(s.id, 'o3-xl pr-art');

      container.appendChild(card);
    });

    container.querySelectorAll('[data-pill-toggle]').forEach(function (btn) {
      btn.onclick = function () { tapPill(btn.getAttribute('data-pill-toggle')); };
    });
    container.querySelectorAll('[data-b12-half]').forEach(function (btn) {
      btn.onclick = function () { tapItem({ kind: 'half', id: btn.getAttribute('data-b12-half') }); };
    });
  }

  function renderStations() {
    var grid = document.getElementById('stationsTimelineGrid');
    if (!grid) return;
    var il = getIsraelTimeInfo();
    var liveInfo = getActiveStationByTime(il.totalMinutes);
    var dObj = state.days[state.selectedDayIndex] || createEmptyDay();
    var missedInfo = getMissedItemsForSelectedDay();
    var missedSlots = missedInfo.missedMeals.map(function (m) { return m.slotKey; });

    var mealsDone = stationsTemplate.filter(function (st) { return !!dObj.checkedMeals[st.slotKey]; }).length;
    var badge = document.getElementById('mealsSummaryBadge');
    if (badge) badge.textContent = mealsDone + '/6 הושלמו';

    grid.innerHTML = '';
    stationsTemplate.forEach(function (st, idx) {
      var isDone = !!dObj.checkedMeals[st.slotKey];
      var isLiveNow = (state.selectedDayIndex === il.dayIndex) && (idx === liveInfo.currentIndex);
      var isMissed = missedSlots.indexOf(st.slotKey) !== -1;

      var card = document.createElement('div');
      card.setAttribute('data-station-card', st.slotKey);
      card.className = 'tray-card p-4 flex items-start gap-3.5 transition-all ' +
        (isDone
          ? 'bg-[var(--brand-soft)] border-[var(--brand-soft-border)]'
          : (isLiveNow ? 'border-[#5B21B6] shadow-sm' : (isMissed ? 'border-[var(--warn-border)]' : 'hover:border-[var(--border-strong)]')));

      card.innerHTML =
        '<div class="flex flex-col items-center gap-1.5 shrink-0 pt-0.5">' +
          art3d(st.slotKey, 'o3-lg') +
          '<span class="text-[11px] font-black tabular-nums ' + (isLiveNow ? 'brand-text' : 'text-[var(--text-muted)]') + '">' + st.time + '</span>' +
        '</div>' +
        '<div class="flex-1 min-w-0 space-y-2">' +
          '<div class="flex items-start justify-between gap-2">' +
            '<div class="min-w-0">' +
              '<div class="flex items-center gap-1.5 flex-wrap">' +
                '<h4 class="text-sm font-black wrap-text">' + st.shortLabel + '</h4>' +
                (isLiveNow ? '<span class="text-[9px] font-black px-2 py-0.5 rounded-full bg-[#5B21B6] text-white">עכשיו</span>' : '') +
                (isMissed && !isDone ? '<span class="text-[9px] font-black px-2 py-0.5 rounded-full status-warn-box">⚠️ פוספס</span>' : '') +
              '</div>' +
            '</div>' +
            '<button type="button" data-meal-toggle="' + st.slotKey + '" class="px-3 py-1.5 rounded-xl text-[11px] font-black transition border shrink-0 ' +
              (isDone ? 'bg-[#5B21B6] text-white border-[#5B21B6]' : 'tray-elevated border-[var(--border-strong)] hover:border-[#5B21B6]') + '">' +
              (isDone ? 'בוצע ✓' : 'סמני') +
            '</button>' +
          '</div>' +
          '<p class="text-xs text-[var(--text-muted)] font-medium leading-relaxed">' + st.quickFood + '</p>' +
          '<div class="flex items-center justify-end">' +
            '<button type="button" data-station-recipe="' + st.recipeCat + '" class="text-[11px] font-extrabold brand-text hover:underline">' + ltIcon('pot') + '<span>רעיונות למנה מתאימה</span></button>' +
          '</div>' +
        '</div>';

      grid.appendChild(card);
    });

    grid.querySelectorAll('[data-meal-toggle]').forEach(function (btn) {
      btn.onclick = function () {
        tapItem({ kind: 'meal', id: btn.getAttribute('data-meal-toggle') });
      };
    });

    grid.querySelectorAll('[data-station-recipe]').forEach(function (btn) {
      btn.onclick = function () {
        state.recipesSubTab = 'recipes';
        state.recipeFilter = btn.getAttribute('data-station-recipe') || 'all';
        switchTab('recipes');
      };
    });
  }

  /* ======================================================================
     9. RENDER TAB 2: FULL PROTOCOL & WEEKLY CHART
     ====================================================================== */
  function renderProtocolTab() {
    var sched = Object.assign({}, DEFAULT_CUSTOM_SCHEDULE, state.customSchedule || {});
    var schedCheck = validateCustomSchedule(sched);

    // Update dynamic golden rules & 24h infographic map
    var b12Gold = document.getElementById('protoGoldenB12Times');
    var zincGold = document.getElementById('protoGoldenZincRule');
    var gapIZ = document.getElementById('protoGapIronZincBadge');
    var gapZM = document.getElementById('protoGapZincMagBadge');
    if (b12Gold) b12Gold.textContent = '½ ב-' + sched.st_breakfast + ' + ½ ב-' + sched.st_lunch;
    if (zincGold) zincGold.textContent = 'בלי חלב ועודף סיבים, ומופרד ' + schedCheck.ironZincGapHours + 'ש׳ מברזל הבוקר.';
    if (gapIZ) gapIZ.textContent = schedCheck.ironZincGapHours + 'ש׳ ברזל ↔ אבץ';
    if (gapZM) gapZM.textContent = schedCheck.zincMagGapHours + 'ש׳ אבץ ↔ מגנזיום';

    var mapBox = document.getElementById('protoDynamicScheduleMap');
    if (mapBox) {
      var mapItems = [
        { icon: 'st_iron', time: sched.st_iron, title: 'ברזל 25mg', sub: 'קפה/חלב מ-' + schedCheck.coffeeSafeTime },
        { icon: 'st_breakfast', time: sched.st_breakfast, title: '½ B12 + בוקר', sub: 'ארוחה ללא חלב' },
        { icon: 'st_snack', time: sched.st_snack, title: 'פרוביוטיקה', sub: 'מים בטמפ׳ החדר' },
        { icon: 'st_lunch', time: sched.st_lunch, title: 'D3+K2 & ½ B12', sub: 'עם שומן בריא' },
        { icon: 'st_dinner', time: sched.st_dinner, title: 'אבץ 22mg', sub: 'ערב קל ללא חלב' },
        { icon: 'st_night', time: sched.st_night, title: 'מגנזיום 200', sub: schedCheck.zincMagGapHours + 'ש׳ אחרי אבץ' }
      ];
      mapBox.innerHTML = mapItems.map(function (it) {
        return '<div class="tray-card p-3.5 text-center space-y-1.5">' +
          art3d(it.icon, 'o3-xl') +
          '<div class="text-xs font-black brand-text tabular-nums">' + it.time + '</div>' +
          '<div class="text-xs font-black">' + it.title + '</div>' +
          '<div class="text-[10px] text-[var(--text-muted)] font-medium">' + it.sub + '</div>' +
        '</div>';
      }).join('');
    }

    var protoAlert = document.getElementById('protoMetabolicAlertStrip');
    if (protoAlert) {
      if (schedCheck.issues.length > 0) {
        protoAlert.classList.remove('hidden');
        protoAlert.className = (schedCheck.status === 'danger' ? 'status-danger-box' : 'status-warn-box') + ' rounded-xl p-3 text-xs font-bold space-y-1.5';
        protoAlert.innerHTML = schedCheck.issues.map(function (iss) {
          return '<div>' + iss.title + ' — <span class="font-medium opacity-90">' + iss.desc + '</span></div>';
        }).join('');
      } else {
        protoAlert.classList.add('hidden');
      }
    }

    var cards = document.getElementById('fullProtocolCards');
    var dObj = state.days[state.selectedDayIndex] || createEmptyDay();
    if (cards) {
      cards.innerHTML = '';
      supplementsData.forEach(function (s) {
        var taken = !!dObj.checkedSupplements[s.id];
        var stock = state.pillInventory[s.id] !== undefined ? state.pillInventory[s.id] : 30;
        var el = document.createElement('div');
        el.className = 'tray-elevated p-4 sm:p-5 space-y-3 border ' + (taken ? 'border-[var(--border-accent)]' : 'border-[var(--border-subtle)]');
        el.style.borderRightWidth = '4px';
        el.style.borderRightColor = ((state.darkTheme ? s.darkAccentHex : s.accentHex) || '#8B5CF6');
        el.innerHTML =
          '<div class="flex items-center justify-between gap-2">' +
            '<div class="flex items-center gap-3 min-w-0">' +
              art3d(s.id, 'o3-xl') +
              '<div class="min-w-0">' +
                '<div class="text-sm font-black wrap-text">' + s.shortName + '</div>' +
                '<div class="text-[12px] font-bold wrap-text brand-text">' + s.dose + '</div>' +
                '<div class="text-[11px] font-semibold wrap-text text-[var(--text-muted)]" dir="ltr" style="text-align:right">' + s.brand + '</div>' +
              '</div>' +
            '</div>' +
            '<div class="flex flex-col items-end gap-1 shrink-0">' +
              '<span class="text-xs font-black px-2.5 py-0.5 rounded-full tray-card brand-text tabular-nums">' + s.dueTimeStr + '</span>' +
              '<span class="num text-[10px] font-black ' + (taken ? 'brand-text' : 'text-[var(--text-muted)]') + '">' +
                (taken ? '✓ נלקח היום' : 'מלאי: ' + stock + ' יח׳') +
              '</span>' +
            '</div>' +
          '</div>' +
          '<div class="tray-card p-3 rounded-xl space-y-1.5">' +
            '<div class="text-xs font-bold leading-relaxed">📌 ' + s.shortRule + '</div>' +
            '<div class="text-[11px] text-[var(--text-muted)] font-medium leading-relaxed">🎯 ' + s.why + '</div>' +
          '</div>';
        cards.appendChild(el);
      });
    }

    // Weekly adherence bar chart
    var chart = document.getElementById('weeklyBarChart');
    if (chart) {
      chart.innerHTML = '';
      var totalPctSum = 0;
      var totalPillsWeek = 0;
      var il = getIsraelTimeInfo();
      for (var i = 0; i < 7; i++) {
        var d = state.days[i] || createEmptyDay();
        var p = supplementsData.filter(function (s) { return !!d.checkedSupplements[s.id]; }).length;
        var m = stationsTemplate.filter(function (st) { return !!d.checkedMeals[st.slotKey]; }).length;
        totalPillsWeek += p;
        var pct = Math.round(((p + m) / 12) * 100);
        totalPctSum += pct;
        var barH = Math.max(8, pct);
        var isToday = i === il.dayIndex;

        var col = document.createElement('div');
        col.className = 'flex flex-col items-center gap-1.5 h-full justify-end';
        col.title = 'יום ' + weekDayFullNames[i] + ': ' + p + '/6 כדורים, ' + m + '/6 ארוחות';
        col.innerHTML =
          '<span class="text-[10px] font-black tabular-nums ' + (pct >= 75 ? 'brand-text' : 'text-[var(--text-muted)]') + '">' + pct + '%</span>' +
          '<div class="bar3d flex-1">' +
            '<div class="' + (pct >= 75 ? 'is-full' : '') + '" style="height:' + barH + '%"></div>' +
          '</div>' +
          '<span class="text-xs font-black ' + (isToday ? 'brand-text' : 'text-[var(--text-muted)]') + '">' + weekDayShortNames[i] + '</span>';
        chart.appendChild(col);
      }
      var pillsTotalEl = document.getElementById('weeklyPillsTotalBadge');
      var avgEl = document.getElementById('weeklyAvgBadge');
      if (pillsTotalEl) pillsTotalEl.textContent = totalPillsWeek + '/42 כדורים השבוע';
      if (avgEl) avgEl.textContent = 'ממוצע שבועי: ' + Math.round(totalPctSum / 7) + '%';
    }
  }

  /* ======================================================================
     10. RENDER TAB 3: RECIPES & 5-CATEGORY SHOPPING LIST
     ====================================================================== */
  function guessShoppingCategory(name) {
    var n = (name || '').toLowerCase();
    if (/(לימון|אבוקדו|עגבנ|מלפפון|תפוח|בננה|בטטה|תפוח אדמה|זוקיני|קישוא|חסה|פטרוזיליה|שמיר|שום|קיווי|תמר)/.test(n)) return 'ירקות ופירות';
    if (/(סלמון|עוף|דג|ביצ|טונה|הודו|בשר|אמנון|דניס)/.test(n)) return 'חלבונים (ללא חלב)';
    if (/(טחינה|שמן זית|שקד|אגוז)/.test(n)) return 'שומנים בריאים ואגוזים';
    if (/(אורז|לחם|כוסמין|קינואה|שיבולת|קוואקר|מחמצת|קינמון|מלח)/.test(n)) return 'מזווה ודגנים';
    return 'תוספים ושונות';
  }

  function addShoppingItemByName(name, explicitCat) {
    var clean = cleanUserText(name || '').trim().slice(0, 80);
    if (!clean) return;
    var chosenCat = (explicitCat && explicitCat !== 'auto') ? explicitCat : guessShoppingCategory(clean);
    var existing = state.shoppingList.find(function (x) { return x.name === clean; });
    if (existing) {
      existing.qty = (existing.qty || 1) + 1;
      existing.checked = false;
    } else {
      state.shoppingList.push({
        id: 'sh_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
        name: clean,
        cat: chosenCat,
        qty: 1,
        checked: false
      });
    }
    playChime('tap');
    saveState();
    renderShoppingList();
    renderAiLiveSyncBar();
    showToast('נוסף לסל: ' + clean + ' 🛒');
  }

  function favButton(id, on) {
    return '<button type="button" data-fav-rec="' + id + '" class="fav-btn' + (on ? ' is-fav' : '') + '" aria-pressed="' + (on ? 'true' : 'false') + '" aria-label="מועדפים">' + ltIcon('heart') + '</button>';
  }
  function toggleFavorite(id) {
    var idx = state.favoriteRecipes.indexOf(id);
    if (idx === -1) state.favoriteRecipes.push(id);
    else state.favoriteRecipes.splice(idx, 1);
    saveState();
    renderRecipesTab();
  }
  function shareRecipe(rec) {
    copyTextToClipboard(rec.emoji + ' *' + rec.title + '* (' + rec.catLabel + ')\n' +
      '⏱️ ' + rec.time + '\n' +
      '✨ ' + rec.whyLior + '\n' +
      '🛒 מצרכים: ' + rec.ingredients.join(', ') +
      (rec.prepSteps ? ('\n👨‍🍳 הכנה:\n' + rec.prepSteps.map(function (s, i) { return (i + 1) + '. ' + s; }).join('\n')) : ''), 'המתכון הועתק לוואטסאפ');
  }

  function renderRecipesTab() {
    var subTab = state.recipesSubTab || 'recipes';
    var recPanel = document.getElementById('recipesViewPanel');
    var shopPanel = document.getElementById('shoppingViewPanel');
    if (recPanel) recPanel.classList.toggle('hidden', subTab !== 'recipes');
    if (shopPanel) shopPanel.classList.toggle('hidden', subTab !== 'shopping');

    document.querySelectorAll('.recipes-view-btn').forEach(function (b) {
      var v = b.getAttribute('data-recipes-view');
      var active = subTab === v;
      b.className = 'recipes-view-btn px-4 sm:px-6 py-2 rounded-xl text-xs sm:text-sm flex items-center justify-center gap-2 transition ' +
        (active ? 'accent-btn font-black' : 'font-extrabold text-[var(--text-muted)] hover:text-[var(--text-main)]');
    });

    document.querySelectorAll('.rec-filter-btn').forEach(function (b) {
      var f = b.getAttribute('data-rec-filter');
      var active = state.recipeFilter === f;
      b.className = 'rec-filter-btn px-3 py-1.5 rounded-xl text-xs transition ' +
        (active ? 'accent-btn' : 'tray-elevated font-bold');
    });

    var q = (state.recipeSearch || '').trim().toLowerCase();
    var clearBtn = document.getElementById('clearRecipeSearchBtn');
    if (clearBtn) {
      if (q) clearBtn.classList.remove('hidden');
      else clearBtn.classList.add('hidden');
    }

    var filtered = recipesCatalog.filter(function (r) {
      if (state.recipeFilter === 'favorites' && state.favoriteRecipes.indexOf(r.id) === -1) return false;
      if (state.recipeFilter !== 'all' && state.recipeFilter !== 'favorites' && r.cat !== state.recipeFilter) return false;
      if (q) {
        var hay = (r.title + ' ' + r.whyLior + ' ' + r.ingredients.join(' ') + ' ' + r.tags.join(' ')).toLowerCase();
        return hay.indexOf(q) !== -1;
      }
      return true;
    });

    var searchInp = document.getElementById('recipeSearchInput');
    if (searchInp && searchInp.value !== (state.recipeSearch || '')) searchInp.value = state.recipeSearch || '';
    var isFiltering = !!q || state.recipeFilter !== 'all';
    var countBadge = document.getElementById('recipesCountBadge');
    if (countBadge) countBadge.classList.toggle('hidden', !isFiltering);
    if (countBadge) countBadge.textContent = isFiltering ? (filtered.length + ' מתוך ' + recipesCatalog.length) : (recipesCatalog.length + ' מתכונים');
    var resetBtn = document.getElementById('recipeResetFiltersBtn');
    if (resetBtn) resetBtn.classList.toggle('hidden', !isFiltering);

    var grid = document.getElementById('recipesGrid');
    if (!grid) return;
    grid.innerHTML = '';

    if (filtered.length === 0) {
      grid.innerHTML = '<div class="md:col-span-2 lg:col-span-3 tray-card p-6 text-center text-xs text-[var(--text-muted)] font-bold">לא נמצאו מתכונים לסינון הזה. לחצי על "הצגת כל המתכונים" כדי לראות את כולם.</div>';
      return;
    }

    grid.innerHTML = filtered.map(function (r) {
      var isFav = state.favoriteRecipes.indexOf(r.id) !== -1;
      return '<article class="rec-card" data-recipe-card="' + r.id + '">' +
        '<button type="button" class="rec-open" data-open-cook="' + r.id + '">' + art3d(r.art || 'bowl', '') +
          '<span class="rec-txt"><b>' + r.title + '</b><small><bdi>' + r.time + '</bdi> · <bdi>' + r.catLabel.split(' (')[0] + '</bdi></small></span></button>' +
        favButton(r.id, isFav) +
      '</article>';
    }).join('');

    grid.querySelectorAll('[data-fav-rec]').forEach(function (b) {
      b.onclick = function () {
        toggleFavorite(b.getAttribute('data-fav-rec'));
      };
    });

    grid.querySelectorAll('[data-open-cook]').forEach(function (b) {
      b.onclick = function () {
        openCookingMode(b.getAttribute('data-open-cook'));
      };
    });
  }

  function renderShoppingList() {
    var box = document.getElementById('shoppingCategoriesContainer');
    if (!box) return;

    document.querySelectorAll('.shop-cat-filter-btn').forEach(function (b) {
      var cf = b.getAttribute('data-shop-cat-filter');
      var active = (state.shoppingCatFilter || 'all') === cf;
      b.className = 'shop-cat-filter-btn px-2.5 py-1 rounded-lg text-[11px] whitespace-nowrap transition ' +
        (active ? 'accent-btn' : 'tray-elevated font-bold');
    });

    var total = state.shoppingList.length;
    var checked = state.shoppingList.filter(function (x) { return !!x.checked; }).length;
    var openCount = total - checked;
    var pct = total > 0 ? Math.round((checked / total) * 100) : 0;

    var sub = document.getElementById('shoppingStatsSub');
    var bar = document.getElementById('shoppingProgressBar');
    var tabBadge = document.getElementById('recipesSubTabShopBadge');
    if (sub) sub.textContent = checked + ' מתוך ' + total + ' נקנו (' + pct + '%)';
    if (bar) bar.style.width = pct + '%';
    if (tabBadge) tabBadge.textContent = String(openCount);

    // Update direct WhatsApp href
    var waLink = document.getElementById('sendShoppingWaDirectLink');
    if (waLink) {
      var pendingItems = state.shoppingList.filter(function (x) { return !x.checked; });
      var waText = '🛒 *רשימת הקניות של ליאור:*\n' + (pendingItems.length > 0
        ? pendingItems.map(function (x) { return '• ' + x.name + ' ×' + (x.qty || 1); }).join('\n')
        : 'הכל נקנה ✓');
      waLink.href = 'https://wa.me/?text=' + encodeURIComponent(waText);
    }

    var superBtn = document.getElementById('supermarketModeToggleBtn');
    if (superBtn) {
      superBtn.className = state.supermarketMode
        ? 'accent-btn px-3.5 py-2 rounded-xl text-xs font-black'
        : 'tray-elevated tray-elevated-interactive px-3.5 py-2 rounded-xl text-xs font-extrabold brand-text';
      superBtn.innerHTML = state.supermarketMode ? (ltIcon('check') + '<span>מצב סופר פעיל</span>') : (ltIcon('cart') + '<span>מצב סופר (יד אחת)</span>');
    }

    box.innerHTML = '';
    if (total === 0) {
      box.innerHTML = '<div class="md:col-span-2 lg:col-span-3 tray-card p-6 text-center text-xs text-[var(--text-muted)] font-bold">הסל ריק! הוסיפי מצרכים ממתכון או מהוספה מהירה למעלה.</div>';
      return;
    }

    if (state.supermarketMode) {
      box.className = 'max-w-2xl mx-auto space-y-2.5';
      var sorted = state.shoppingList.slice().sort(function (a, b) { return (a.checked ? 1 : 0) - (b.checked ? 1 : 0); });
      var activeCatF = state.shoppingCatFilter || 'all';
      sorted = sorted.filter(function (x) { return activeCatF === 'all' || (x.cat || 'תוספים ושונות') === activeCatF; });
      if (sorted.length === 0) {
        box.innerHTML = '<div class="tray-card p-5 text-center text-xs text-[var(--text-muted)] font-bold">אין פריטים במחלקה זו כרגע.</div>';
      } else {
        sorted.forEach(function (item) {
          var row = document.createElement('div');
          row.className = 'tray-card supermarket-row px-4 py-3 flex items-center justify-between gap-3 ' + (item.checked ? 'opacity-45' : '');
          row.innerHTML =
            '<button type="button" data-shop-toggle="' + item.id + '" class="flex items-center gap-3 text-right flex-1 min-w-0">' +
              '<span class="w-7 h-7 rounded-xl border-2 flex items-center justify-center text-sm font-black shrink-0 ' +
                (item.checked ? 'bg-[var(--brand)] text-white border-[var(--brand)] check-pop' : 'tray-elevated border-[var(--border-strong)]') + '">' +
                (item.checked ? '✓' : '') +
              '</span>' +
              '<div class="min-w-0">' +
                '<div class="text-base font-black leading-snug ' + (item.checked ? 'line-through' : '') + '">' + item.name + '</div>' +
                '<div class="text-[11px] text-[var(--text-muted)] font-semibold">' + (item.cat || 'כללי') + ' • כמות: ' + (item.qty || 1) + '</div>' +
              '</div>' +
            '</button>' +
            '<div class="flex items-center gap-1.5 shrink-0">' +
              '<button type="button" data-shop-dec="' + item.id + '" class="w-9 h-9 rounded-xl tray-elevated text-sm font-black">−</button>' +
              '<button type="button" data-shop-inc="' + item.id + '" class="w-9 h-9 rounded-xl tray-elevated text-sm font-black">+</button>' +
            '</div>';
          box.appendChild(row);
        });
      }
      box.querySelectorAll('[data-shop-toggle]').forEach(function (b) {
        b.onclick = function () {
          var it = state.shoppingList.find(function (x) { return x.id === b.getAttribute('data-shop-toggle'); });
          if (it) it.checked = !it.checked;
          playChime('tap');
          saveState();
          renderShoppingList();
        };
      });
      box.querySelectorAll('[data-shop-inc]').forEach(function (b) {
        b.onclick = function () {
          var it = state.shoppingList.find(function (x) { return x.id === b.getAttribute('data-shop-inc'); });
          if (it) it.qty = (it.qty || 1) + 1;
          saveState();
          renderShoppingList();
        };
      });
      box.querySelectorAll('[data-shop-dec]').forEach(function (b) {
        b.onclick = function () {
          var it = state.shoppingList.find(function (x) { return x.id === b.getAttribute('data-shop-dec'); });
          if (it && (it.qty || 1) > 1) it.qty--;
          saveState();
          renderShoppingList();
        };
      });
      return;
    }
    box.className = 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 items-start';
    var catOrder = ['ירקות ופירות', 'חלבונים (ללא חלב)', 'שומנים בריאים ואגוזים', 'מזווה ודגנים', 'תוספים ושונות'];
    var catIcons = {
      'ירקות ופירות': '🥬',
      'חלבונים (ללא חלב)': '🐟',
      'שומנים בריאים ואגוזים': '🥑',
      'מזווה ודגנים': '🌾',
      'תוספים ושונות': '💊'
    };
    var activeCatFilter = state.shoppingCatFilter || 'all';
    var renderedAny = false;

    catOrder.forEach(function (cat) {
      if (activeCatFilter !== 'all' && activeCatFilter !== cat) return;
      var items = state.shoppingList.filter(function (x) { return (x.cat || 'תוספים ושונות') === cat; });
      if (items.length === 0) return;
      renderedAny = true;

      var sec = document.createElement('div');
      sec.className = 'tray-card p-4 space-y-2.5';
      sec.innerHTML =
        '<div class="flex items-center justify-between pb-2 border-b border-[var(--border-subtle)]">' +
          '<span class="text-xs font-black brand-text">' + (catIcons[cat] || '🛒') + ' ' + cat + '</span>' +
          '<span class="text-[10px] font-bold px-2 py-0.5 rounded-full tray-elevated text-[var(--text-muted)]">' + items.length + ' פריטים</span>' +
        '</div>';

      items.forEach(function (item) {
        var row = document.createElement('div');
        row.className = 'shop-row' + (item.checked ? ' is-checked' : '');
        var nm = item.name;
        row.innerHTML =
          '<button type="button" data-shop-toggle="' + item.id + '" class="shop-main" aria-pressed="' + (item.checked ? 'true' : 'false') + '" aria-label="' + (item.checked ? 'בטלי סימון: ' : 'סמני כנקנה: ') + nm + '">' +
            '<span class="shop-check" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg></span>' +
            '<span class="shop-name">' + nm + '</span>' +
          '</button>' +
          '<div class="shop-stepper" role="group" aria-label="כמות: ' + nm + '">' +
            '<button type="button" data-shop-dec="' + item.id + '" aria-label="הפחתת כמות: ' + nm + '"' + ((item.qty || 1) <= 1 ? ' disabled' : '') + '>−</button>' +
            '<span class="shop-qty tabular-nums">' + (item.qty || 1) + '</span>' +
            '<button type="button" data-shop-inc="' + item.id + '" aria-label="הוספת כמות: ' + nm + '">+</button>' +
          '</div>' +
          '<button type="button" data-shop-del="' + item.id + '" class="shop-del" aria-label="הסרת מהרשימה: ' + nm + '">' +
            '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18M8 6V4h8v2m-9 0 1 14h8l1-14"/></svg>' +
          '</button>';
        sec.appendChild(row);
      });

      box.appendChild(sec);
    });

    if (!renderedAny) {
      box.innerHTML = '<div class="md:col-span-2 lg:col-span-3 tray-card p-5 text-center text-xs text-[var(--text-muted)] font-bold">אין פריטים במחלקה זו כרגע.</div>';
    }

    box.querySelectorAll('[data-shop-toggle]').forEach(function (b) {
      b.onclick = function () {
        var id = b.getAttribute('data-shop-toggle');
        var it = state.shoppingList.find(function (x) { return x.id === id; });
        if (it) it.checked = !it.checked;
        playChime('tap');
        saveState();
        renderShoppingList();
      };
    });
    box.querySelectorAll('[data-shop-inc]').forEach(function (b) {
      b.onclick = function () {
        var it = state.shoppingList.find(function (x) { return x.id === b.getAttribute('data-shop-inc'); });
        if (it) it.qty = (it.qty || 1) + 1;
        saveState();
        renderShoppingList();
      };
    });
    box.querySelectorAll('[data-shop-dec]').forEach(function (b) {
      b.onclick = function () {
        var it = state.shoppingList.find(function (x) { return x.id === b.getAttribute('data-shop-dec'); });
        if (it && (it.qty || 1) > 1) it.qty--;
        saveState();
        renderShoppingList();
      };
    });
    box.querySelectorAll('[data-shop-del]').forEach(function (b) {
      b.onclick = function () {
        var id = b.getAttribute('data-shop-del');
        var idx = state.shoppingList.findIndex(function (x) { return x.id === id; });
        if (idx === -1) return;
        var removed = state.shoppingList[idx];
        state.shoppingList.splice(idx, 1);
        saveState();
        renderShoppingList();
        showToast('הוסר: ' + removed.name, function () {
          state.shoppingList.splice(Math.min(idx, state.shoppingList.length), 0, removed);
          saveState();
          renderShoppingList();
        });
      };
    });
  }

  /* ======================================================================
     11. RENDER TAB 4: SCHEDULE EDITOR, DONUT CHART, TRAJECTORY, INVENTORY & SETTINGS
     ====================================================================== */
  var scheduleDraft = null;
  var autoShiftOnWakeChange = true;

  function getActiveScheduleDraft() {
    if (!scheduleDraft) {
      scheduleDraft = Object.assign({}, DEFAULT_CUSTOM_SCHEDULE, state.customSchedule || {});
    }
    return scheduleDraft;
  }

  function nudgeTimeStr(timeStr, deltaMins) {
    var cur = parseTimeToMinutes(timeStr, 420);
    return minutesToTimeStr(cur + deltaMins);
  }

  function renderScheduleEditor() {
    var draft = getActiveScheduleDraft();
    var check = validateCustomSchedule(draft);
    var saved = Object.assign({}, DEFAULT_CUSTOM_SCHEDULE, state.customSchedule || {});
    var isDirty = JSON.stringify(draft) !== JSON.stringify(saved);

    // Highlight active routine preset if matching wake/sleep
    document.querySelectorAll('.sched-preset-btn').forEach(function (b) {
      var pair = (b.getAttribute('data-sched-preset') || '').split('|');
      var isMatch = pair[0] === draft.wakeTime && pair[1] === draft.sleepTime;
      b.className = 'sched-preset-btn p-3 rounded-2xl text-right space-y-0.5 transition border ' +
        (isMatch
          ? 'brand-soft-box border-[var(--border-accent)] shadow-sm'
          : 'tray-elevated tray-elevated-interactive border-transparent');
    });

    var wakeInp = document.getElementById('schedWakeInput');
    var sleepInp = document.getElementById('schedSleepInput');
    var autoChk = document.getElementById('schedAutoSyncChk');
    if (wakeInp && wakeInp.value !== draft.wakeTime) wakeInp.value = draft.wakeTime;
    if (sleepInp && sleepInp.value !== draft.sleepTime) sleepInp.value = draft.sleepTime;
    if (autoChk) autoChk.checked = !!autoShiftOnWakeChange;

    var coffeeHint = document.getElementById('schedCoffeeAllowedHint');
    if (coffeeHint) coffeeHint.textContent = '☕ קפה/חלב בטוח מ-' + check.coffeeSafeTime + '  •  ברזל ↔ אבץ: ' + check.ironZincGapHours + 'ש׳';

    var statusPill = document.getElementById('scheduleMetabolicStatusPill');
    if (statusPill) {
      if (check.status === 'danger') {
        statusPill.className = 'text-xs font-black px-3.5 py-1.5 rounded-full status-danger-box shrink-0';
        statusPill.textContent = '⛔ נמצאו ' + check.dangerCount + ' התנגשויות חמורות';
      } else if (check.status === 'warn') {
        statusPill.className = 'text-xs font-black px-3.5 py-1.5 rounded-full status-warn-box shrink-0';
        statusPill.textContent = '⚠️ ' + check.warnCount + ' הערות מטבוליות';
      } else {
        statusPill.className = 'text-xs font-black px-3.5 py-1.5 rounded-full status-ok-box shrink-0';
        statusPill.textContent = '✅ לו״ז מטבולי מאוזן ותקין';
      }
    }

    var defs = [
      { key: 'st_iron', icon: '🩸', short: 'ברזל', label: 'ברזל Thorne', sub: 'על קיבה ריקה' },
      { key: 'st_breakfast', icon: '🍳', short: 'בוקר + ½ B12', label: 'ארוחת בוקר + ½ B12', sub: 'ללא מוצרי חלב' },
      { key: 'st_snack', icon: '🦠', short: 'פרוביוטיקה', label: 'ביניים + פרוביוטיקה', sub: 'מים בטמפ׳ החדר' },
      { key: 'st_lunch', icon: '☀️', short: 'צהריים + D3', label: 'צהריים + D3 & ½ B12', sub: 'חובה שומן בריא' },
      { key: 'st_dinner', icon: '🛡️', short: 'ערב + אבץ', label: 'ערב קל + אבץ 22mg', sub: 'ללא חלב/עודף סיבים' },
      { key: 'st_night', icon: '🌙', short: 'מגנזיום', label: 'לילה + מגנזיום 200', sub: 'כשעה לפני שינה' }
    ];

    // Visual Day Overview Strip
    var visualLine = document.getElementById('schedVisualTimeline');
    if (visualLine) {
      visualLine.innerHTML = defs.map(function (d) {
        var stLvl = (check.slotStatus && check.slotStatus[d.key]) || 'ok';
        var dotCls = stLvl === 'danger'
          ? 'bg-rose-500'
          : (stLvl === 'warn' ? 'bg-amber-400' : 'bg-[var(--ring-primary)]');
        var cardBorder = stLvl === 'danger'
          ? 'border-[var(--danger-border)]'
          : (stLvl === 'warn' ? 'border-[var(--warn-border)]' : 'border-[var(--border-subtle)]');
        return '<div class="tray-card p-2.5 rounded-xl text-center space-y-1 border ' + cardBorder + '">' +
          '<div class="flex items-center justify-center gap-1">' +
            '<span class="w-1.5 h-1.5 rounded-full ' + dotCls + '"></span>' +
            '<span class="text-xs font-black brand-text tabular-nums">' + (draft[d.key] || '07:00') + '</span>' +
          '</div>' +
          art3d(d.key, 'o3-md') + '<div class="text-[11px] font-extrabold truncate">' + d.short + '</div>' +
        '</div>';
      }).join('');
    }

    // Tactile 6-Station Fine-Tuning Cards (-15m / time / +15m + per-station validity badge)
    var grid = document.getElementById('customScheduleInputsGrid');
    if (grid) {
      grid.innerHTML = defs.map(function (d) {
        var stLvl = (check.slotStatus && check.slotStatus[d.key]) || 'ok';
        var badgeHtml = stLvl === 'danger'
          ? '<span class="text-[10px] font-black px-2 py-0.5 rounded-full status-danger-box">⛔ התנגשות</span>'
          : (stLvl === 'warn'
            ? '<span class="text-[10px] font-black px-2 py-0.5 rounded-full status-warn-box">⚠️ שים לב</span>'
            : '<span class="text-[10px] font-black px-2 py-0.5 rounded-full status-ok-box">✓ תקין</span>');
        var wrapBorder = stLvl === 'danger'
          ? 'border-[var(--danger-border)]'
          : (stLvl === 'warn' ? 'border-[var(--warn-border)]' : 'border-[var(--border-subtle)]');

        return '<div class="tray-elevated p-3.5 rounded-2xl space-y-2.5 border transition ' + wrapBorder + '">' +
          '<div class="flex items-start justify-between gap-2">' +
            '<div class="flex items-center gap-2 min-w-0">' +
              art3d(d.key, 'o3-lg') +
              '<div class="min-w-0">' +
                '<div class="text-xs font-black wrap-text">' + d.label + '</div>' +
                '<div class="text-[10px] font-semibold text-[var(--text-muted)] wrap-text">' + d.sub + '</div>' +
              '</div>' +
            '</div>' +
            badgeHtml +
          '</div>' +
          '<div class="flex items-center gap-1.5">' +
            '<button type="button" data-sched-nudge="' + d.key + '|-15" class="tray-card tray-elevated-interactive px-2.5 py-1.5 rounded-xl text-[11px] font-black shrink-0" title="הקדם ב-15 דקות">−15׳</button>' +
            '<input type="time" data-sched-slot="' + d.key + '" value="' + (draft[d.key] || '07:00') + '" class="flex-1 min-w-0 tray-card px-2 py-1.5 text-sm font-black text-center tabular-nums focus:outline-none focus:border-[var(--border-accent)]" />' +
            '<button type="button" data-sched-nudge="' + d.key + '|15" class="tray-card tray-elevated-interactive px-2.5 py-1.5 rounded-xl text-[11px] font-black shrink-0" title="אחר ב-15 דקות">+15׳</button>' +
          '</div>' +
        '</div>';
      }).join('');

      grid.querySelectorAll('[data-sched-slot]').forEach(function (inp) {
        inp.onchange = function () {
          var k = inp.getAttribute('data-sched-slot');
          draft[k] = inp.value || DEFAULT_CUSTOM_SCHEDULE[k];
          renderScheduleEditor();
        };
      });

      grid.querySelectorAll('[data-sched-nudge]').forEach(function (btn) {
        btn.onclick = function () {
          var parts = (btn.getAttribute('data-sched-nudge') || '').split('|');
          var k = parts[0];
          var delta = parseInt(parts[1], 10) || 0;
          if (!k) return;
          draft[k] = nudgeTimeStr(draft[k] || DEFAULT_CUSTOM_SCHEDULE[k], delta);
          playChime('tap');
          renderScheduleEditor();
        };
      });
    }

    // Validation Report Box + 1-Tap Auto-Fix when conflicts exist
    var valPanel = document.getElementById('scheduleValidationPanel');
    if (valPanel) {
      if (check.issues.length === 0) {
        valPanel.innerHTML =
          '<div class="status-ok-box p-4 rounded-2xl flex items-start gap-3">' +
            '<span class="text-lg leading-none mt-0.5">✅</span>' +
            '<div class="space-y-0.5">' +
              '<div class="text-xs sm:text-sm font-black">השעות מצוינות מבחינה מטבולית וללא התנגשויות!</div>' +
              '<p class="text-[11px] sm:text-xs font-medium opacity-90 leading-relaxed">הפרדה תקינה של ' + check.ironZincGapHours + ' שעות בין ברזל לאבץ, ' + check.zincMagGapHours + ' שעות בין אבץ למגנזיום, חלון קפה/חלב בטוח מ-' + check.coffeeSafeTime + ' וללא פערי צום ארוכים שמפילים סוכר.</p>' +
            '</div>' +
          '</div>';
      } else {
        var issuesHtml = check.issues.map(function (iss) {
          var cls = iss.level === 'danger' ? 'status-danger-box' : 'status-warn-box';
          return '<div class="' + cls + ' p-3.5 rounded-2xl space-y-1">' +
            '<div class="text-xs sm:text-sm font-black">' + iss.title + '</div>' +
            '<p class="text-[11px] sm:text-xs font-medium leading-relaxed opacity-95">' + iss.desc + '</p>' +
          '</div>';
        }).join('');

        valPanel.innerHTML = issuesHtml +
          '<div class="flex justify-end pt-1">' +
            '<button id="schedAutoFixConflictsBtn" type="button" class="tray-elevated tray-elevated-interactive px-4 py-2 rounded-xl text-xs font-black brand-text border border-[var(--border-accent)]">' +
              ltIcon('sparkle') + '<span>תקני התנגשויות לפי הקימה (' + draft.wakeTime + ')</span>' +
            '</button>' +
          '</div>';

        var autoFixBtn = document.getElementById('schedAutoFixConflictsBtn');
        if (autoFixBtn) {
          autoFixBtn.onclick = function () {
            scheduleDraft = computeAutoMetabolicSchedule(draft.wakeTime, draft.sleepTime);
            playChime('tap');
            renderScheduleEditor();
            showToast('כל ההתנגשויות תוקנו אוטומטית ✨ לחצי "שמור שעות" להחלה');
          };
        }
      }
    }

    var saveBarBox = document.getElementById('schedSaveBarBox');
    var dirtyHint = document.getElementById('schedDirtyHint');
    var saveBtn = document.getElementById('schedSaveApplyBtn');
    if (saveBarBox) {
      saveBarBox.className = 'p-3.5 rounded-2xl flex flex-wrap items-center justify-between gap-3 transition-all border ' +
        (isDirty ? 'brand-soft-box border-[var(--border-accent)]' : 'tray-elevated border-[var(--border-subtle)]');
    }
    if (dirtyHint) {
      dirtyHint.textContent = isDirty
        ? 'יש שינויים בשעות שטרם נשמרו — לחצי על "שמרי שעות קבועות" כדי להחיל על כל האפליקציה.'
        : 'השעות הנוכחיות שמורות ופעילות בכל הלשוניות ובקובץ היומן (.ics).';
      dirtyHint.className = 'text-xs font-bold ' + (isDirty ? 'brand-text' : 'text-[var(--text-muted)]');
    }
    if (saveBtn) {
      saveBtn.innerHTML = ltIcon('check') + '<span>' + (isDirty ? 'שמרי שעות קבועות' : 'השעות שמורות') + '</span>';
    }
  }

  function getEnrichedLabMetrics() {
    return defaultLabMetrics.map(function (m) {
      var cur = state.labCurrentValues[m.key] !== undefined ? state.labCurrentValues[m.key] : 0;
      var activeColor = state.darkTheme ? m.darkColor || m.color : m.color;
      return Object.assign({}, m, { current: cur, color: activeColor });
    });
  }

  /* ---------- Lab history: dated points per metric ---------- */
  function recordLabPoint(key, val) {
    if (!state.labHistory || typeof state.labHistory !== 'object') state.labHistory = {};
    var list = state.labHistory[key];
    if (!Array.isArray(list)) list = state.labHistory[key] = [];
    var d = getIsraelDateKeyOffset(0);
    var last = list[list.length - 1];
    if (last && last.d === d) last.v = val; else list.push({ d: d, v: val });
    if (list.length > 60) list.splice(0, list.length - 60);
  }
  function renderLabHistoryChart(selected) {
    var box = document.getElementById('labHistoryBox');
    if (!box) return;
    var pts = (state.labHistory && state.labHistory[selected.key]) || [];
    var title = '<h3 class="text-sm font-black">היסטוריית ' + cleanUserText(selected.short) + '</h3>';
    if (pts.length < 2) {
      box.innerHTML = title + '<p class="text-xs text-[var(--text-muted)] font-medium">' + (pts.length ? 'נשמרה בדיקה אחת (' + pts[0].v + ' ' + cleanUserText(selected.unit) + '). אחרי הבדיקה הבאה יופיע כאן גרף.' : 'עדיין לא נשמרו בדיקות עם תאריך. כל עדכון ערך נשמר כאן עם התאריך.') + '</p>';
      return;
    }
    var W = 300, H = 130, padL = 8, padR = 8, padT = 14, padB = 22;
    var vals = pts.map(function (p) { return p.v; }).concat([selected.optimal]);
    var lo = Math.min.apply(null, vals), hi = Math.max.apply(null, vals);
    if (hi === lo) { hi += 1; lo -= 1; }
    var span = hi - lo; lo -= span * 0.1; hi += span * 0.1;
    function x(i) { return padL + (W - padL - padR) * (pts.length === 1 ? 0.5 : i / (pts.length - 1)); }
    function y(v) { return padT + (H - padT - padB) * (1 - (v - lo) / (hi - lo)); }
    var path = pts.map(function (p, i) { return (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(p.v).toFixed(1); }).join(' ');
    var dots = pts.map(function (p, i) { return '<circle cx="' + x(i).toFixed(1) + '" cy="' + y(p.v).toFixed(1) + '" r="3.5" fill="' + selected.color + '"/>'; }).join('');
    function fmt(d) { var a = d.split('-'); return a[2] + '/' + a[1]; }
    var first = pts[0], last = pts[pts.length - 1], diff = Math.round((last.v - first.v) * 10) / 10;
    box.innerHTML = title +
      '<svg viewBox="0 0 ' + W + ' ' + H + '" class="w-full" role="img" aria-label="גרף ' + cleanUserText(selected.short) + ' מ־' + fmt(first.d) + ' עד ' + fmt(last.d) + ': מ־' + first.v + ' ל־' + last.v + '" style="direction:ltr">' +
      '<line x1="' + padL + '" x2="' + (W - padR) + '" y1="' + y(selected.optimal).toFixed(1) + '" y2="' + y(selected.optimal).toFixed(1) + '" stroke="currentColor" stroke-dasharray="4 4" opacity=".45"/>' +
      '<text x="' + (W - padR) + '" y="' + (y(selected.optimal) - 4).toFixed(1) + '" font-size="9" text-anchor="end" fill="currentColor" opacity=".7">יעד ' + selected.optimal + '</text>' +
      '<path d="' + path + '" fill="none" stroke="' + selected.color + '" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>' + dots +
      '<text x="' + x(0) + '" y="' + (H - 6) + '" font-size="9" fill="currentColor" opacity=".7">' + fmt(first.d) + '</text>' +
      '<text x="' + x(pts.length - 1) + '" y="' + (H - 6) + '" font-size="9" text-anchor="end" fill="currentColor" opacity=".7">' + fmt(last.d) + '</text></svg>' +
      '<p class="text-xs font-bold">' + (diff > 0 ? 'עלייה של ' : diff < 0 ? 'ירידה של ' : 'ללא שינוי ') + (diff ? '<bdi>' + Math.abs(diff) + ' ' + cleanUserText(selected.unit) + '</bdi>' : '') + ' מאז ' + fmt(first.d) + '</p>';
  }

  /* Shows whether the server-side scheduler is alive and how many pushes went out today. */
  function loadPushServerStatus() {
    var el = document.getElementById('pushServerStatus');
    if (!el || !/^https?:/.test(location.protocol)) return;
    if (Date.now() - (loadPushServerStatus.__t || 0) < 60000) return;
    loadPushServerStatus.__t = Date.now();
    fetch('/api/cron?status=1&_t=' + Date.now(), { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (d) {
      if (!d || !d.ok) { el.textContent = ''; return; }
      if (!d.lastRunAt) { el.textContent = 'השרת עדיין לא בדק תזכורות. בדקי את ההגדרה ב-cron-job.org.'; return; }
      var mins = Math.max(0, Math.round((Date.now() - new Date(d.lastRunAt).getTime()) / 60000));
      var ago = mins < 2 ? 'ממש עכשיו' : mins < 60 ? 'לפני ' + mins + ' דקות' : 'לפני ' + Math.round(mins / 60) + ' שעות';
      var stale = mins > 45;
      el.textContent = (stale ? '⚠️ ' : '✓ ') + 'השרת בדק תזכורות לאחרונה ' + ago + ' · נשלחו היום ' + d.sentToday + ' התראות' + (stale ? ' (הבדיקה האוטומטית נראית תקועה)' : '');
    }).catch(function () { el.textContent = ''; });
  }

  function renderSettingsAndCharts() {
    renderScheduleEditor();
    var metrics = getEnrichedLabMetrics();
    var selected = metrics.find(function (m) { return m.key === state.selectedLabMetric; }) || metrics[0];

    // 1. Donut Chart SVG (Concentric / Segmented Progress Rings)
    var donutSvg = document.getElementById('labsDonutSvg');
    var legend = document.getElementById('labsDonutLegend');
    if (donutSvg && legend) {
      var cx = 100, cy = 100;
      var svgParts = [];
      // One ring per metric, spread evenly between the outer and inner radius.
      var ringStep = metrics.length > 1 ? Math.min(16, 40 / (metrics.length - 1)) : 0;

      metrics.forEach(function (m, idx) {
        var r = 86 - idx * ringStep;
        var circ = 2 * Math.PI * r;
        var pct = Math.min(100, Math.max(4, Math.round((m.current / m.optimal) * 100)));
        var dash = (pct / 100) * circ;
        var isSel = m.key === selected.key;
        var sw = Math.max(5, Math.min(isSel ? 11 : 8, ringStep - (isSel ? 1 : 3)));

        svgParts.push(
          '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="none" stroke="var(--track-bg)" stroke-width="' + sw + '" />' +
          '<circle data-select-metric="' + m.key + '" cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="none" stroke="' + m.color + '" stroke-width="' + sw + '" ' +
            'stroke-linecap="round" stroke-dasharray="' + dash.toFixed(1) + ' ' + circ.toFixed(1) + '" ' +
            'style="cursor:pointer;transition:all 0.35s ease;opacity:' + (isSel ? '1' : '0.7') + '" />' +
          '<circle cx="' + cx + '" cy="' + cy + '" r="' + (r + sw * 0.2) + '" fill="none" stroke="#fff" stroke-width="' + (sw * 0.24).toFixed(1) + '" stroke-opacity="' + (isSel ? '.75' : '.4') + '" stroke-linecap="round" pointer-events="none" stroke-dasharray="' + (dash * (r + sw * 0.2) / r).toFixed(1) + ' ' + (circ * 1.1).toFixed(1) + '" />'
        );
      });
      donutSvg.innerHTML = svgParts.join('');

      var selPct = Math.min(100, Math.round((selected.current / selected.optimal) * 100));
      var dLbl = document.getElementById('donutCenterLabel');
      var dPct = document.getElementById('donutCenterPct');
      var dSub = document.getElementById('donutCenterSub');
      if (dLbl) dLbl.textContent = selected.short;
      if (dPct) { dPct.textContent = selPct + '%'; dPct.style.color = selected.color; }
      if (dSub) dSub.textContent = selected.current + ' / ' + selected.optimal + '+';

      legend.innerHTML = '';
      metrics.forEach(function (m) {
        var p = Math.min(100, Math.round((m.current / m.optimal) * 100));
        var active = m.key === selected.key;
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'w-full tray-elevated px-3 py-2 flex items-center justify-between gap-2 text-right transition border ' +
          (active ? 'border-[var(--border-accent)] bg-[var(--brand-soft)]' : 'border-transparent hover:border-[var(--border-strong)]');
        btn.innerHTML =
          '<div class="flex items-center gap-2 min-w-0">' +
            '<span class="w-3 h-3 rounded-full shrink-0" style="background:' + m.color + '"></span>' +
            '<div class="min-w-0">' +
              '<div class="text-xs font-black truncate">' + m.short + '</div>' +
              '<div class="num text-[10px] text-[var(--text-muted)] font-bold">' + m.current + ' ' + m.unit + ' ← יעד ' + m.optimal + '+</div>' +
            '</div>' +
          '</div>' +
          '<span class="text-xs font-black tabular-nums" style="color:' + m.color + '">' + p + '%</span>';
        btn.onclick = function () {
          state.selectedLabMetric = m.key;
          saveState();
          renderSettingsAndCharts();
        };
        legend.appendChild(btn);
      });

      donutSvg.querySelectorAll('[data-select-metric]').forEach(function (c) {
        c.onclick = function () {
          state.selectedLabMetric = c.getAttribute('data-select-metric');
          saveState();
          renderSettingsAndCharts();
        };
      });
    }

    loadPushServerStatus();
    // Lab Update Input
    var updLbl = document.getElementById('updateLabLabel');
    var updInp = document.getElementById('updateLabValInput');
    if (updLbl) updLbl.textContent = 'עדכון בדיקה (' + selected.short + '):';
    if (updInp) updInp.value = selected.current;
    try { renderLabHistoryChart(selected); } catch (e) { console.warn('lab history', e); }

    // 2. Future Trajectory SVG Line Chart (Month 0 -> Month 3)
    var trajSvg = document.getElementById('labsTrajectorySvg');
    var trajBadge = document.getElementById('trajectoryTargetBadge');
    var trajSub = document.getElementById('trajectorySubtitle');
    var trajRow = document.getElementById('trajectoryMilestonesRow');
    if (trajBadge) trajBadge.textContent = 'יעד אופטימלי: ' + selected.optimal + '+ ' + selected.unit;
    if (trajSub) trajSub.textContent = selected.name + ' — ' + selected.note;

    var startV = selected.current;
    var optV = selected.optimal;
    var m0 = startV;
    var m1 = Math.round((startV + (optV - startV) * 0.35) * 10) / 10;
    var m2 = Math.round((startV + (optV - startV) * 0.72) * 10) / 10;
    var m3 = Math.max(optV, Math.round((startV + (optV - startV) * 1.05) * 10) / 10);
    var pts = [
      { label: 'היום (חודש 0)', val: m0, x: 65 },
      { label: 'חודש 1', val: m1, x: 215 },
      { label: 'חודש 2', val: m2, x: 365 },
      { label: 'חודש 3 (אופטימלי)', val: m3, x: 505 }
    ];

    var maxVal = Math.max(optV * 1.18, m3 * 1.15, 10);
    var mapY = function (v) { return Math.round(188 - (v / maxVal) * 145); };
    var optY = mapY(optV);

    if (trajSvg) {
      var pathD = pts.map(function (p, i) { return (i === 0 ? 'M ' : 'L ') + p.x + ' ' + mapY(p.val); }).join(' ');
      var areaD = pathD + ' L 505 190 L 65 190 Z';
      var targetColor = state.darkTheme ? '#E4DCFF' : '#5B21B6';

      var dotsSvg = pts.map(function (p) {
        var py = mapY(p.val);
        return '<image href="/img/3d/bead.webp" x="' + (p.x - 11) + '" y="' + (py - 11) + '" width="22" height="22" />' +
          '<text x="' + p.x + '" y="' + (py - 17) + '" text-anchor="middle" style="direction:ltr" fill="var(--text-main)" font-size="21" font-weight="600">' + p.val + '</text>' +
          '<text x="' + p.x + '" y="217" text-anchor="middle" fill="var(--text-muted)" font-size="21" font-weight="500">' + p.label.replace(/ \(.*/, '') + '</text>';
      }).join('');

      trajSvg.innerHTML =
        '<defs>' +
          '<linearGradient id="trajGrad" x1="0" y1="0" x2="0" y2="1">' +
            '<stop offset="0%" stop-color="' + selected.color + '" stop-opacity="0.30" />' +
            '<stop offset="100%" stop-color="' + selected.color + '" stop-opacity="0.02" />' +
          '</linearGradient>' +
        '</defs>' +
        '<line x1="45" y1="65" x2="530" y2="65" stroke="var(--border-subtle)" stroke-width="1" />' +
        '<line x1="45" y1="128" x2="530" y2="128" stroke="var(--border-subtle)" stroke-width="1" />' +
        '<line x1="45" y1="190" x2="530" y2="190" stroke="var(--border-strong)" stroke-width="1" />' +
        '<line x1="45" y1="' + optY + '" x2="530" y2="' + optY + '" stroke="' + targetColor + '" stroke-dasharray="6 5" stroke-width="1.6" stroke-opacity="0.85" />' +
        '<text x="50" y="' + Math.max(18, optY - 8) + '" text-anchor="start" style="direction:ltr" fill="' + targetColor + '" font-size="21" font-weight="600">יעד ' + optV + '</text>' +
        '<path d="' + areaD + '" fill="url(#trajGrad)" />' +
        '<g fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="' + pathD + '" stroke="#1b0a5c" stroke-opacity=".22" stroke-width="11" transform="translate(0 6)" />' +
        '<path d="' + pathD + '" stroke="' + selected.color + '" stroke-width="11" /><path d="' + pathD + '" stroke="#fff" stroke-opacity=".5" stroke-width="3" transform="translate(0 -2.5)" /></g>' +
        dotsSvg;
    }

    if (trajRow) {
      trajRow.innerHTML = pts.map(function (p, idx) {
        return '<div class="tray-elevated p-2.5 text-center">' +
          '<div class="text-[10px] font-bold text-[var(--text-muted)]">' + p.label + '</div>' +
          '<div class="text-sm font-black mt-0.5 tabular-nums" style="color:' + (idx === 3 ? targetColor : selected.color) + '">' + p.val + ' ' + selected.unit + '</div>' +
        '</div>';
      }).join('');
    }

    // 2b. Interactive 4-Card Clinical Snapshot for All Lab Markers
    var snapBox = document.getElementById('allLabsSnapshotCards');
    if (snapBox) {
      snapBox.innerHTML = metrics.map(function (m) {
        var pct = Math.min(100, Math.round((m.current / m.optimal) * 100));
        var statusLbl = pct >= 100 ? '✓ ביעד האופטימלי' : (pct >= 65 ? '📈 קרוב ליעד' : (pct >= 40 ? '⚡ במגמת בנייה' : '🎯 דורש התמדה'));
        return '<button type="button" data-snap-metric="' + m.key + '" class="tray-card tray-elevated-interactive p-4 space-y-2.5 text-right border ' + (m.key === selected.key ? 'border-[var(--border-accent)] bg-[var(--brand-soft)]' : '') + '">' +
          '<div class="flex items-center justify-between gap-2">' +
            '<span class="text-xs font-black">' + m.short + '</span>' +
            '<span class="text-[10px] font-black px-2 py-0.5 rounded-full tray-elevated brand-text">' + statusLbl + '</span>' +
          '</div>' +
          '<div class="flex items-baseline justify-between">' +
            '<span class="text-xl font-black tabular-nums" style="color:' + m.color + '">' + m.current + ' <span class="text-[10px] font-bold text-[var(--text-muted)]">' + m.unit + '</span></span>' +
            '<span class="num text-[11px] font-bold text-[var(--text-muted)]">יעד: ' + m.optimal + '+</span>' +
          '</div>' +
          '<div class="w-full h-1.5 rounded-full progress-track overflow-hidden">' +
            '<div class="h-full rounded-full transition-all duration-300" style="width:' + pct + '%;background:' + m.color + '"></div>' +
          '</div>' +
        '</button>';
      }).join('');

      snapBox.querySelectorAll('[data-snap-metric]').forEach(function (b) {
        b.onclick = function () {
          state.selectedLabMetric = b.getAttribute('data-snap-metric');
          saveState();
          renderSettingsAndCharts();
        };
      });
    }

    // 3. Pill Inventory Grid with Circular Progress Rings
    var invGrid = document.getElementById('pillInventoryGrid');
    if (invGrid) {
      invGrid.innerHTML = '';
      supplementsData.forEach(function (s) {
        var qty = state.pillInventory[s.id] !== undefined ? state.pillInventory[s.id] : 30;
        var pct = Math.min(100, Math.round((qty / s.bottleSize) * 100));
        var low = qty <= 10;

        var card = document.createElement('div');
        card.className = 'tray-elevated p-3.5 space-y-3 border ' + (low ? 'border-[var(--warn-border)] bg-[var(--warn-bg)]' : 'border-transparent');
        card.innerHTML =
          '<div class="flex items-center justify-between gap-2">' +
            '<div class="flex items-center gap-2.5 min-w-0">' +
              '<div class="inv-ring shrink-0">' + ring3d(pct, low ? '#FFB020' : '') + '<b class="num">' + qty + '</b></div>' +
              '<div class="min-w-0">' +
                '<div class="text-xs font-black wrap-text">' + s.shortName.split(' (')[0] + '</div>' +
                '<div class="text-[10px] text-[var(--text-muted)] font-bold wrap-text">' + s.brand + '</div>' +
                '<div class="num text-[10px] font-black mt-0.5 ' + (low ? 'text-[var(--warn-text)]' : 'brand-text') + '">' +
                  (low ? '⚠️ מלאי נמוך — הזמיני בקרוב!' : '✓ מספיק לכ-' + qty + ' ימים') +
                '</div>' +
              '</div>' +
            '</div>' + art3d(s.id, 'o3-lg') +
          '</div>' +
          '<div class="flex items-center justify-between gap-1.5">' +
            '<div class="flex items-center gap-1">' +
              '<button type="button" data-inv-dec="' + s.id + '" class="w-7 h-7 rounded-lg tray-card text-xs font-black">−</button>' +
              '<button type="button" data-inv-inc="' + s.id + '" class="w-7 h-7 rounded-lg tray-card text-xs font-black">+</button>' +
              '<button type="button" data-inv-refill="' + s.id + '" class="px-2 h-7 rounded-lg tray-card text-[10px] font-black brand-text">בקבוק חדש (' + s.bottleSize + ')</button>' +
            '</div>' +
            '<button type="button" data-inv-shop="' + s.id + '" class="px-2 h-7 rounded-lg tray-card text-[10px] font-black brand-text" aria-label="הוספה לסל הקניות">' + ltIcon('cart') + '<span>סל</span></button>' +
          '</div>' +
          '<div class="pt-1 border-t border-[var(--border-subtle)] flex items-center justify-between gap-2">' +
            '<span class="text-[10px] font-bold text-[var(--text-muted)]">חידוש בקבוק:</span>' +
            '<a href="' + (s.id === 'supp_iron' ? 'https://www.thorne.com/products/dp/iron-bisglycinate' : ('https://www.iherb.com/search?kw=' + encodeURIComponent((s.brand || s.shortName || '').split('(')[0].trim()))) + '" target="_blank" rel="noopener noreferrer" class="text-[11px] font-extrabold ' + (low ? 'text-[#B45309] underline' : 'brand-text hover:underline') + '">הזמנה מהירה ↗</a>' +
          '</div>';
        invGrid.appendChild(card);
      });

      invGrid.querySelectorAll('[data-inv-dec]').forEach(function (b) {
        b.onclick = function () {
          var id = b.getAttribute('data-inv-dec');
          if ((state.pillInventory[id] || 0) > 0) state.pillInventory[id]--;
          saveState();
          renderSettingsAndCharts();
          renderPillTray();
        };
      });
      invGrid.querySelectorAll('[data-inv-inc]').forEach(function (b) {
        b.onclick = function () {
          var id = b.getAttribute('data-inv-inc');
          state.pillInventory[id] = (state.pillInventory[id] || 0) + 1;
          saveState();
          renderSettingsAndCharts();
          renderPillTray();
        };
      });
      invGrid.querySelectorAll('[data-inv-refill]').forEach(function (b) {
        b.onclick = function () {
          var id = b.getAttribute('data-inv-refill');
          var sObj = supplementsData.find(function (x) { return x.id === id; });
          if (sObj) state.pillInventory[id] = sObj.bottleSize;
          playChime('tap');
          saveState();
          renderSettingsAndCharts();
          renderPillTray();
          showToast('עודכן בקבוק חדש במלאי ✓');
        };
      });
      invGrid.querySelectorAll('[data-inv-shop]').forEach(function (b) {
        b.onclick = function () {
          var sObj = supplementsData.find(function (x) { return x.id === b.getAttribute('data-inv-shop'); });
          if (sObj) addShoppingItemByName('תוסף: ' + sObj.brand, 'תוספים ושונות');
        };
      });
    }

    // 4. Real Calendar Streak Display + Settings Buttons
    var realStreak = calculateStreak();
    var bestStreak = Math.max(state.bestStreak || 0, realStreak);
    var realDisp = document.getElementById('realStreakBigDisplay');
    var bestBadge = document.getElementById('bestStreakBadge');
    var todayTag = document.getElementById('todayStreakStatusTag');
    var dotsBox = document.getElementById('realStreak7DaysDots');
    var todayKey = getIsraelDateKeyOffset(0);
    var todayDoneForStreak = !!(state.completedDates && state.completedDates[todayKey]);

    if (realDisp) realDisp.textContent = realStreak + (realStreak === 1 ? ' יום' : ' ימים');
    if (bestBadge) bestBadge.textContent = 'שיא: ' + bestStreak;
    if (todayTag) {
      todayTag.textContent = todayDoneForStreak ? '✓ היום נספר ברצף' : 'השלימי 4 כדורים היום';
      todayTag.className = 'text-[10px] font-black ' + (todayDoneForStreak ? 'brand-text' : 'text-[var(--text-muted)]');
    }
    if (dotsBox) {
      dotsBox.innerHTML = '';
      for (var offset = -6; offset <= 0; offset++) {
        var dk = getIsraelDateKeyOffset(offset);
        var ok = !!(state.completedDates && state.completedDates[dk]);
        var dayNum = dk.slice(-2);
        var cell = document.createElement('div');
        cell.className = 'py-1 rounded-lg text-center text-[10px] font-black border ' +
          (ok
            ? 'bg-[#5B21B6] border-[#5B21B6] text-white'
            : (offset === 0 ? 'tray-card border-[#7C3AED] brand-text' : 'tray-card border-transparent opacity-60'));
        cell.innerHTML = '<div>' + (ok ? '🔥' : '•') + '</div><div class="text-[9px]">' + dayNum + '</div>';
        cell.title = dk + (ok ? ' — הושלם' : ' — לא הושלם');
        dotsBox.appendChild(cell);
      }
    }

    document.querySelectorAll('.water-goal-btn').forEach(function (b) {
      var g = parseInt(b.getAttribute('data-water-goal'), 10);
      b.className = 'water-goal-btn py-2 rounded-xl text-xs font-black transition ' +
        (state.waterGoal === g ? 'accent-btn' : 'tray-card');
    });

    document.querySelectorAll('.grace-btn').forEach(function (b) {
      var gr = parseInt(b.getAttribute('data-grace'), 10);
      b.className = 'grace-btn py-2 rounded-xl text-xs font-black transition ' +
        (state.missedGraceMinutes === gr ? 'accent-btn' : 'tray-card');
    });

    var sSound = document.getElementById('settingsSoundBtn');
    if (sSound) sSound.textContent = 'צלילים: ' + (state.soundEnabled ? 'פעיל' : 'כבוי');
  }

  /* ======================================================================
     12. RENDER TAB 5: ALLOWED / FORBIDDEN INTERACTION MATRIX
     ====================================================================== */
  function evaluateMatrixCombo(pillId, foodKey) {
    if (foodKey === 'zinc_iron' && (pillId === 'supp_iron' || pillId === 'supp_zinc')) {
      return {
        status: 'bad',
        title: '⛔ אסור יחד — מתחרים על אותה ספיגה במעי!',
        desc: 'ברזל ואבץ חוסמים זה את זה. בפרוטוקול של ליאור הם מופרדים 13 שעות (ברזל ב-07:00, אבץ ב-20:00).'
      };
    }
    if (foodKey === 'mag_zinc' && (pillId === 'supp_zinc' || pillId === 'supp_magnesium')) {
      return {
        status: 'good',
        title: '✅ בטוח לגמרי בפרוטוקול של ליאור!',
        desc: 'אבץ במינון מתון של 22mg (ב-20:00) מופרד שעתיים מהמגנזיום (ב-22:00) ולא פוגע בספיגת המגנזיום.'
      };
    }
    if (pillId === 'supp_iron') {
      if (foodKey === 'coffee' || foodKey === 'dairy') {
        return { status: 'bad', title: '⛔ אסור! להפריד שעתיים לפחות', desc: 'טאנינים בקפה/תה וסידן בחלב/סויה חוסמים את ספיגת הברזל (Thorne).' };
      }
      if (foodKey === 'vitc' || foodKey === 'empty') {
        return { status: 'good', title: '✅ שילוב מושלם לברזל!', desc: 'קיבה ריקה עם מים ולימון (ויטמין C) מעלה משמעותית את ספיגת הברזל.' };
      }
    }
    if (pillId === 'supp_b12') {
      if (foodKey === 'dairy') {
        return { status: 'warn', title: '⚠️ עדיף בלי מוצרי חלב', desc: 'בפרוטוקול לוקחים ½ B12 ב-08:30 ו-½ ב-14:00 עם ארוחה ללא מוצרי חלב.' };
      }
    }
    if (pillId === 'supp_probiotic') {
      if (foodKey === 'hot' || foodKey === 'coffee') {
        return { status: 'bad', title: '⛔ אסור עם משקה חם/רותח!', desc: 'חום גבוה פוגע בשמר הפרוביוטי Saccharomyces Boulardii — רק עם מים בטמפרטורת החדר.' };
      }
    }
    if (pillId === 'supp_d3') {
      if (foodKey === 'fat') {
        return { status: 'good', title: '✅ חובה ומושלם לספיגה!', desc: 'ויטמין D3 & K2 מסיסים בשומן — אבוקדו, טחינה, סלמון או שמן זית מכפילים את הספיגה.' };
      }
      if (foodKey === 'empty') {
        return { status: 'bad', title: '⛔ לא על קיבה ריקה!', desc: 'ללא שומן בארוחה, רוב הוויטמין D3 & K2 פשוט לא נספג.' };
      }
    }
    if (pillId === 'supp_zinc') {
      if (foodKey === 'empty') {
        return { status: 'bad', title: '⛔ אסור על קיבה ריקה!', desc: 'אבץ פיקולינט 22mg על בטן ריקה גורם לבחילה ולצניחת סוכר. חובה עם ארוחת ערב קלה.' };
      }
      if (foodKey === 'dairy') {
        return { status: 'bad', title: '⛔ להימנע ממוצרי חלב עם אבץ', desc: 'סידן במוצרי חלב מתחרה וכולא את האבץ — עדיף ביצה או עוף ואורז לבן.' };
      }
    }
    if (pillId === 'supp_magnesium') {
      if (foodKey === 'coffee') {
        return { status: 'warn', title: '⚠️ לא מומלץ קפאין בלילה', desc: 'מגנזיום 200mg מיועד להרגעה ושינה ב-22:00 — עדיף חליטת קמומיל נטולת קפאין.' };
      }
    }
    return {
      status: 'good',
      title: '✅ אין התנגשות ישירה',
      desc: 'שילוב תקין — המשיכי להיצמד לשעות התחנות של הפרוטוקול.'
    };
  }

  function renderMatrixTab() {
    var pBox = document.getElementById('matrixPillBtns');
    var fBox = document.getElementById('matrixFoodBtns');
    var vBox = document.getElementById('matrixVerdictBox');
    var tbody = document.getElementById('matrixSummaryTbody');

    if (pBox) {
      pBox.innerHTML = '';
      supplementsData.forEach(function (s) {
        var active = state.matrixPillId === s.id;
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'px-3 py-2 rounded-xl text-xs font-black text-right transition border ' +
          (active ? 'bg-[#5B21B6] text-white border-[#5B21B6]' : 'tray-card border-[var(--border-subtle)] hover:border-[#7C3AED]');
        b.innerHTML = art3d(s.id, 'o3-sm');
        b.appendChild(document.createTextNode(s.shortName.split(' (')[0]));
        b.classList.add('has-o3');
        b.onclick = function () { state.matrixPillId = s.id; renderMatrixTab(); };
        pBox.appendChild(b);
      });
    }

    if (fBox) {
      fBox.innerHTML = '';
      matrixFoods.forEach(function (f) {
        var active = state.matrixFoodKey === f.key;
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'px-3 py-2 rounded-xl text-xs font-bold text-right transition border ' +
          (active ? 'bg-[#7C3AED] text-white border-[#7C3AED] font-black' : 'tray-card border-[var(--border-subtle)] hover:border-[#7C3AED]');
        b.textContent = f.label;
        b.onclick = function () { state.matrixFoodKey = f.key; renderMatrixTab(); };
        fBox.appendChild(b);
      });
    }

    if (vBox) {
      var res = evaluateMatrixCombo(state.matrixPillId, state.matrixFoodKey);
      var cls = res.status === 'bad'
        ? 'status-danger-box'
        : (res.status === 'warn' ? 'status-warn-box' : 'status-ok-box');
      vBox.className = 'p-5 rounded-2xl border-2 space-y-1.5 ' + cls;
      vBox.innerHTML = '<div class="text-sm sm:text-base font-black">' + res.title + '</div><p class="text-xs sm:text-sm font-semibold opacity-95">' + res.desc + '</p>';
    }

    if (tbody) {
      var rows = [
        ['🩸 ברזל Thorne', '⛔ שעתיים', '⛔ שעתיים', '⚠️ עדיף ריק', '✅ מעולה!', '✅ חובה'],
        ['❄️ B12 Jarrow', '✅ מותר', '⚠️ עדיף בלי', '✅ מותר', '✅ מותר', '⚠️ עם אוכל'],
        ['🦠 פרוביוטיקה', '⛔ בלי חם', '✅ מותר', '✅ מותר', '✅ מותר', '✅ מים פושרים'],
        ['☀️ D3 & K2', '✅ מותר', '✅ מותר', '✅ חובה!', '✅ מותר', '⛔ לא נספג'],
        ['🛡️ אבץ 22mg', '⚠️ להפריד', '⛔ חוסם', '✅ מעט', '✅ מותר', '⛔ בחילה!'],
        ['🌙 מגנזיום 200', '⚠️ בלילה לא', '✅ מותר', '✅ מותר', '✅ מותר', '✅ עדין']
      ];
      tbody.innerHTML = rows.map(function (r) {
        return '<tr class="hover:bg-[var(--bg-elevated)] transition">' + r.map(function (c, i) {
          if (i === 0) return '<td class="py-3 px-2.5 font-black whitespace-nowrap">' + c + '</td>';
          var pillCls = c.indexOf('⛔') !== -1
            ? 'status-danger-box'
            : (c.indexOf('⚠️') !== -1
              ? 'status-warn-box'
              : 'status-ok-box');
          return '<td class="py-2.5 px-1.5 text-center"><span class="inline-block px-2.5 py-1 rounded-full text-[11px] font-extrabold whitespace-nowrap ' + pillCls + '">' + c + '</span></td>';
        }).join('') + '</tr>';
      }).join('');
    }
  }

  /* ======================================================================
     13. RENDER TAB 6: REMINDERS, .ICS EXPORT & WHATSAPP TEMPLATES
     ====================================================================== */
  function downloadLiorIcsFile() {
    var now = new Date();
    var y = now.getFullYear();
    var m = String(now.getMonth() + 1).padStart(2, '0');
    var d = String(now.getDate()).padStart(2, '0');
    var dateStamp = y + m + d;

    var lines = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//LIOR TRAY//Protocol Reminders//HE',
      'CALSCALE:GREGORIAN'
    ];

    stationsTemplate.forEach(function (st, idx) {
      var hhmm = st.time.replace(':', '');
      lines.push('BEGIN:VEVENT');
      lines.push('UID:lior-tray-st-' + idx + '@liortray.local');
      lines.push('DTSTAMP:' + dateStamp + 'T050000Z');
      lines.push('DTSTART;TZID=Asia/Jerusalem:' + dateStamp + 'T' + hhmm + '00');
      lines.push('DURATION:PT15M');
      lines.push('RRULE:FREQ=DAILY');
      lines.push('SUMMARY:LIOR TRAY - ' + st.shortLabel);
      lines.push('DESCRIPTION:' + st.quickFood);
      lines.push('BEGIN:VALARM');
      lines.push('TRIGGER:-PT0M');
      lines.push('ACTION:DISPLAY');
      lines.push('DESCRIPTION:' + st.title);
      lines.push('END:VALARM');
      lines.push('END:VEVENT');
    });

    lines.push('END:VCALENDAR');
    var blob = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = 'LIOR_TRAY_Reminders.ics';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    playChime('tap');
    showToast('קובץ היומן (.ics) ירד בהצלחה 📅');
  }

  function renderRemindersTab() {
    var grid = document.getElementById('remindersScheduleGrid');
    if (grid) {
      grid.innerHTML = stationsTemplate.map(function (st) {
        return '<div class="tray-elevated p-4 space-y-2 border-r-4 border-[#5B21B6]">' +
          '<div class="flex items-center justify-between">' +
            '<span class="inline-flex items-center gap-1.5 text-xs font-black brand-text tabular-nums">' +
              art3d(st.slotKey, 'o3-md') + st.time +
            '</span>' +
            '<span class="text-[10px] font-black px-2 py-0.5 rounded-full tray-card text-[var(--text-muted)]">חוזר יומי ↻</span>' +
          '</div>' +
          '<div class="text-sm font-black">' + st.shortLabel + '</div>' +
          '<p class="text-[11px] text-[var(--text-muted)] font-medium leading-relaxed">' + st.quickFood + '</p>' +
        '</div>';
      }).join('');
    }

    var waBox = document.getElementById('whatsappQuickTemplates');
    if (waBox) {
      var sched = Object.assign({}, DEFAULT_CUSTOM_SCHEDULE, state.customSchedule || {});
      var schedCheck = validateCustomSchedule(sched);
      var templates = [
        { title: '☀️ בוקר — ברזל Thorne (' + sched.st_iron + ')', text: 'בוקר טוב אהובה ☀️ תזכורת לברזל Thorne עם מים ולימון על בטן ריקה — שומרים שעתיים בלי קפה/חלב/סויה (עד ' + schedCheck.coffeeSafeTime + ') 💛' },
        { title: '⚡ B12 + פולאט (' + sched.st_breakfast + ' / ' + sched.st_lunch + ')', text: 'מאמי תזכורת לחצי טבליית B12 ⚡ עם ארוחה בלי מוצרי חלב 💚' },
        { title: '🥑 צהריים — D3 & K2 (' + sched.st_lunch + ')', text: 'צהריים טובים 🥑 לא לשכוח את ה-D3 & K2 (וחצי B12 שני) עם שומן בריא — אבוקדו/טחינה/שמן זית ☀️' },
        { title: '🛡️ ערב — אבץ 22mg (' + sched.st_dinner + ')', text: 'תזכורת לערב 🛡️ אבץ 22mg רק עם ארוחת ערב קלה (בלי חלב ובלי עודף סיבים) כדי שלא תהיה בחילה ❤️' },
        { title: '🌙 לילה — מגנזיום 200mg (' + sched.st_night + ')', text: 'לילה רגוע אהובה 🌙 זמן למגנזיום גליצינאט 200mg לפני השינה (מופרד ' + schedCheck.zincMagGapHours + 'ש׳ מהאבץ) ✨' }
      ];
      waBox.innerHTML = '';
      templates.forEach(function (t) {
        var card = document.createElement('div');
        card.className = 'tray-elevated p-4 text-right space-y-3 flex flex-col justify-between';
        card.innerHTML =
          '<div class="space-y-2">' +
            '<div class="text-xs font-black brand-text">' + t.title + '</div>' +
            '<div class="tray-card p-3 rounded-2xl rounded-tr-sm text-xs font-medium leading-relaxed">' + t.text + '</div>' +
          '</div>' +
          '<div class="flex items-center gap-2">' +
            '<a href="https://wa.me/?text=' + encodeURIComponent(t.text) + '" target="_blank" rel="noopener noreferrer" class="flex-1 accent-btn py-2 rounded-xl text-xs text-center">' + ltIcon('send') + ' שליחה בוואטסאפ</a>' +
            '<button type="button" data-copy-wa-tpl="1" class="tray-card px-3.5 py-2 rounded-xl text-xs font-extrabold brand-text hover:border-[#7C3AED] transition">' + ltIcon('copy') + '<span>העתקה</span></button>' +
          '</div>';
        var copyB = card.querySelector('[data-copy-wa-tpl]');
        if (copyB) copyB.onclick = function () { copyTextToClipboard(t.text, 'התזכורת הועתקה לוואטסאפ 💬'); };
        waBox.appendChild(card);
      });
    }
  }

  /* ======================================================================
     14. RENDER TAB 7: DR. GEMINI — PERSONAL PHYSICIAN AI + ADAPTIVE CLINICAL BRAIN
     (100% UNCHANGED & PRESERVED AS REQUESTED)
     ====================================================================== */
  var isAssistantLoading = false;
  var thinkingStepText = 'קורא את השאלה ובודק את התיק של ליאור...';
  var thinkingIntervalId = null;

  function createDoctorSession() {
    return {
      topic: null,
      lastQuestion: null,
      lastReplyIndex: -1,
      turnCount: 0
    };
  }

  var doctorSession = createDoctorSession();

  function renderAiLiveSyncBar() {
    var bar = document.getElementById('aiLiveSyncBar');
    if (!bar) return;
    var il = getIsraelTimeInfo();
    var liveInfo = getActiveStationByTime(il.totalMinutes);
    var todayObj = state.days[il.dayIndex] || createEmptyDay();
    var donePills = supplementsData.filter(function (s) { return !!todayObj.checkedSupplements[s.id]; }).length;
    var missed = getMissedItemsForSelectedDay();
    var missedTotal = missed.missedSupps.length + missed.missedMeals.length;
    var ferritinVal = state.labCurrentValues && state.labCurrentValues.ferritin !== undefined ? state.labCurrentValues.ferritin : 18;
    var b12Val = state.labCurrentValues && state.labCurrentValues.b12 !== undefined ? state.labCurrentValues.b12 : 290;

    bar.innerHTML =
      '<span class="brand-text font-black">🩺 תיק ליאור חי (' + il.timeStr + ')</span>' +
      '<span class="num">פריטין: ' + ferritinVal + '</span>' +
      '<span class="num" dir="ltr">B12: ' + b12Val + '</span>' +
      '<span class="num brand-text font-black">היום: ' + donePills + '/' + supplementsData.length + '</span>' +
      (function () {
        try {
          var r = window.__ltStorage ? window.__ltStorage.get('lior_tray_scanned_labs_v1') : null;
          var p = r ? JSON.parse(r) : null;
          if (p && Array.isArray(p.items) && p.items.length > 0) {
            return '<span class="status-ok-box px-2 py-0.5 rounded-full text-[10px] font-black">🧪 ' + p.items.length + ' בדיקות דם מה-PDF מסונכרנות</span>';
          }
        } catch (e) { ltWarn(e); }
        return '';
      })() +
      '<span class="num">מים: ' + (todayObj.waterCount || 0) + '/' + (state.waterGoal || 10) + '</span>' +
      '<span class="num ' + (missedTotal > 0 ? 'text-[var(--danger-text)]' : 'text-[var(--text-muted)]') + '">' +
        (missedTotal > 0 ? ('🚨 פוספסו: ' + missedTotal) : ('🍽️ ' + liveInfo.currentStation.shortLabel)) +
      '</span>';
  }

  function executeAssistantAction(action, silent) {
    if (!action || !action.type) return null;
    var il = getIsraelTimeInfo();
    var todayObj = state.days[il.dayIndex] || createEmptyDay();
    var syncNote = null;

    if (action.type === 'take_pill' && action.pillId) {
      var sid = action.pillId;
      var supp = supplementsData.find(function (s) { return s.id === sid; });
      if (supp) {
        var prev = countPillsDone(todayObj);
        setMarked(todayObj, pillItem(todayObj, sid), true);
        commitMarks(il.dayIndex);
        checkCelebrationTrigger(prev, countPillsDone(todayObj));
        syncNote = 'סומן: ' + supp.shortName.split(' (')[0];
        if (!silent) showToast('ד״ר Gemini סימן: ' + supp.shortName + ' ✓');
      }
    } else if (action.type === 'uncheck_pill' && action.pillId) {
      var usid = action.pillId;
      var usupp = supplementsData.find(function (s) { return s.id === usid; });
      if (usupp && (todayObj.checkedSupplements[usid] || (usid === 'supp_b12' && (todayObj.b12Halves || {}).morning))) {
        setSupplementChecked(todayObj, usid, false);
        syncDayCompletionToRealCalendar(il.dayIndex);
        saveState();
        renderAll();
        syncNote = 'בוטל סימון: ' + usupp.shortName.split(' (')[0];
        if (!silent) showToast(syncNote);
      }
    } else if (action.type === 'mark_meal' && action.slotKey) {
      var stObj = stationsTemplate.find(function (st) { return st.slotKey === action.slotKey; });
      if (stObj) {
        setMealChecked(todayObj, action.slotKey, true);
        playChime('tap');
        saveState();
        renderAll();
        syncNote = 'סומנה תחנה: ' + stObj.shortLabel;
        if (!silent) showToast(syncNote + ' ✓');
      }
    } else if (action.type === 'add_water') {
      var amt = Math.min(10, Math.max(1, Math.round(Number(action.amount) || 1)));
      todayObj.waterCount = Math.min(20, (todayObj.waterCount || 0) + amt);
      playChime('tap');
      saveState();
      renderAll();
      syncNote = 'נוספו +' + amt + ' מים (' + todayObj.waterCount + '/' + state.waterGoal + ')';
      if (!silent) showToast(syncNote + ' 💧');
    } else if (action.type === 'add_shopping_item' && action.itemName) {
      var cleanItem = cleanUserText(action.itemName).trim().slice(0, 80);
      if (cleanItem) {
        var existingShop = state.shoppingList.find(function (x) { return x.name === cleanItem; });
        if (existingShop) {
          existingShop.qty = (existingShop.qty || 1) + 1;
          existingShop.checked = false;
        } else {
          state.shoppingList.push({
            id: 'sh_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
            name: cleanItem,
            cat: guessShoppingCategory(cleanItem),
            qty: 1,
            checked: false
          });
        }
        playChime('tap');
        saveState();
        renderAll();
        syncNote = 'נוסף לסל: ' + cleanItem;
        if (!silent) showToast(syncNote + ' 🛒');
      }
    } else if (action.type === 'update_lab' && action.labKey && typeof action.amount === 'number' && isFinite(action.amount) && action.amount >= 0 && action.amount < 100000) {
      var mDef = defaultLabMetrics.find(function (m) { return m.key === action.labKey; });
      if (mDef) {
        state.labCurrentValues[action.labKey] = action.amount;
        recordLabPoint(action.labKey, action.amount);
        state.selectedLabMetric = action.labKey;
        playChime('tap');
        saveState();
        renderAll();
        syncNote = 'עודכן ' + mDef.short + ': ' + action.amount + ' ' + mDef.unit;
        if (!silent) showToast(syncNote + ' 📊');
      }
    } else if (action.type === 'log_mood' && ['great', 'lowSugar', 'nausea', 'tired'].indexOf(action.mood) !== -1) {
      todayObj.mood = action.mood;
      saveState();
      renderAll();
      var moodMap = { great: 'מעולה', lowSugar: 'ירידת סוכר', nausea: 'בחילה', tired: 'עייפה' };
      syncNote = 'נרשמה תחושה: ' + (moodMap[action.mood] || action.mood);
    } else if (action.type === 'add_low_stock_to_shop') {
      var c = 0;
      supplementsData.forEach(function (s) {
        if ((state.pillInventory[s.id] || 0) <= 10) {
          var n = 'תוסף: ' + s.brand;
          if (!state.shoppingList.some(function (x) { return x.name === n; })) {
            state.shoppingList.push({ id: 'sh_' + Date.now() + '_' + c, name: n, cat: 'תוספים ושונות', qty: 1, checked: false });
            c++;
          }
        }
      });
      saveState();
      renderAll();
      syncNote = c > 1 ? ('נוספו ' + c + ' תוספים חסרים לסל') : (c === 1 ? 'נוסף תוסף אחד שחסר לסל' : 'כל המלאי תקין');
      if (!silent) showToast(syncNote + ' 🛒');
    } else if (action.type === 'goto_tab' && action.tab && KNOWN_TABS.indexOf(String(action.tab)) !== -1) {
      switchTab(String(action.tab));
      syncNote = 'מעבר ללשונית';
    }
    return syncNote;
  }

  // The protocol as it is right now (custom supplements and personal times included).
  /* ---------- Monthly adherence calendar (protocol tab) ---------- */
  var adhCalMonthOffset = 0;
  /* ---------- Weekly summary (last 7 days vs. the 7 before) ---------- */
  function computeWeeklySummary() {
    var il = getIsraelTimeInfo();
    var base = new Date(il.dateKey ? il.dateKey + 'T12:00:00' : Date.now());
    function keyFor(offset) {
      var d = new Date(base.getTime() - offset * 864e5);
      return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    }
    function checkedFor(key) {
      for (var i = 0; i < 7; i++) {
        var d = state.days[i];
        if (d && d.dateKey === key) return Object.keys(d.checkedSupplements || {}).filter(function (k) { return d.checkedSupplements[k]; });
      }
      var h = state.history && state.history[key];
      return h && h.checked ? h.checked : null;
    }
    var total = supplementsData.length || 6;
    function range(from) {
      var pills = 0, days = 0, best = null, missCount = {};
      for (var o = from; o < from + 7; o++) {
        var key = keyFor(o), sum = getDaySummaryForDate(key);
        if (!sum) continue;
        days++; pills += sum.pills;
        if (!best || sum.pills > best.pills) best = { key: key, pills: sum.pills };
        var done = checkedFor(key);
        if (done) supplementsData.forEach(function (sp) { if (done.indexOf(sp.id) === -1) missCount[sp.id] = (missCount[sp.id] || 0) + 1; });
      }
      return { pills: pills, days: days, best: best, missCount: missCount, pct: days ? Math.round(pills / (days * total) * 100) : null };
    }
    var cur = range(0), prev = range(7);
    var worst = null;
    Object.keys(cur.missCount).forEach(function (id) { if (!worst || cur.missCount[id] > cur.missCount[worst]) worst = id; });
    var worstSupp = worst ? supplementsData.filter(function (sp) { return sp.id === worst; })[0] : null;
    return { cur: cur, prev: prev, worst: worstSupp, worstCount: worst ? cur.missCount[worst] : 0 };
  }
  function renderWeeklySummary() {
    var el = document.getElementById('weeklySummaryCard');
    if (!el) return;
    var w = computeWeeklySummary();
    if (!w.cur.days) { el.innerHTML = '<h3 class="text-base font-black">סיכום 7 הימים האחרונים</h3><p class="text-sm text-[var(--text-muted)]">עוד אין מספיק נתונים. אחרי כמה ימים של סימונים יופיע כאן סיכום.</p>'; return; }
    var delta = (w.prev.pct === null) ? '' : (w.cur.pct - w.prev.pct);
    var deltaTxt = delta === '' ? 'אין עדיין שבוע להשוואה' : (delta > 0 ? 'עלייה של ' + delta + ' נקודות לעומת השבוע שעבר' : delta < 0 ? 'ירידה של ' + Math.abs(delta) + ' נקודות לעומת השבוע שעבר' : 'בדיוק כמו בשבוע שעבר');
    var DAYS = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];
    var bestTxt = w.cur.best ? 'יום ' + DAYS[new Date(w.cur.best.key + 'T12:00:00').getDay()] + ' (' + w.cur.best.pills + ' כדורים)' : '';
    var missTxt = w.worst && w.worstCount > 0 ? w.worst.shortName + ' (פוספס ב־' + w.worstCount + ' ימים)' : 'לא פוספס אף תוסף באופן קבוע';
    el.innerHTML =
      '<div class="flex items-center justify-between gap-3"><h3 class="text-base sm:text-lg font-black">סיכום 7 הימים האחרונים</h3>' +
      '<span class="text-2xl font-black brand-text tabular-nums" aria-label="' + w.cur.pct + ' אחוז עמידה">' + w.cur.pct + '%</span></div>' +
      '<p class="text-sm text-[var(--text-muted)] font-medium">' + deltaTxt + '</p>' +
      '<ul class="text-sm space-y-1.5 font-medium" style="list-style:none;padding:0;margin:0">' +
      (bestTxt ? '<li><span class="text-[var(--text-muted)]">היום הכי טוב: </span><b>' + bestTxt + '</b></li>' : '') +
      '<li><span class="text-[var(--text-muted)]">הכי נשכח: </span><b>' + missTxt + '</b></li></ul>';
  }

  function getDaySummaryForDate(dateKey) {
    var total = supplementsData.length || 6;
    for (var i = 0; i < 7; i++) {
      var d = state.days[i];
      if (d && d.dateKey === dateKey) {
        var pills = Object.keys(d.checkedSupplements || {}).filter(function (k) { return d.checkedSupplements[k]; }).length;
        return { pills: pills, total: total, water: d.waterCount || 0, mood: d.mood || null, live: true };
      }
    }
    var h = state.history && state.history[dateKey];
    if (h) return { pills: h.pills || 0, total: total, water: h.water || 0, mood: h.mood || null };
    if (state.completedDates && typeof state.completedDates[dateKey] === 'number') return { pills: state.completedDates[dateKey], total: total, water: null, mood: null };
    return null;
  }
  function renderAdherenceCalendar() {
    try { renderWeeklySummary(); } catch (e) { console.warn('weekly summary', e); }
    var grid = document.getElementById('adhCalGrid');
    if (!grid) return;
    var il = getIsraelTimeInfo();
    var todayKey = getIsraelDateKeyOffset(0);
    var base = new Date(il.dateObj.getFullYear(), il.dateObj.getMonth() + adhCalMonthOffset, 1);
    var year = base.getFullYear(), month = base.getMonth();
    var daysInMonth = new Date(year, month + 1, 0).getDate();
    var firstDow = base.getDay();
    var title = document.getElementById('adhCalTitle');
    if (title) title.textContent = base.toLocaleDateString('he-IL', { month: 'long', year: 'numeric' });
    var moodHe = { great: 'מעולה', lowSugar: 'ירידת סוכר', nausea: 'בחילה', tired: 'עייפות' };
    var cells = [];
    for (var e = 0; e < firstDow; e++) cells.push('<span class="adh-cell adh-empty" aria-hidden="true"></span>');
    var tracked = 0, full = 0, sumPct = 0;
    for (var dnum = 1; dnum <= daysInMonth; dnum++) {
      var key = year + '-' + String(month + 1).padStart(2, '0') + '-' + String(dnum).padStart(2, '0');
      var sum = getDaySummaryForDate(key);
      var isFuture = key > todayKey;
      var level = 0, pct = 0;
      if (sum && !isFuture) {
        pct = Math.min(1, sum.pills / Math.max(1, sum.total));
        level = pct === 0 ? 0 : pct < 0.34 ? 1 : pct < 0.67 ? 2 : pct < 1 ? 3 : 4;
        if (sum.pills > 0) { tracked++; sumPct += pct; }
        if (pct >= 1) full++;
      }
      var label = dnum + ' — ' + (isFuture ? 'עתידי' : sum ? (sum.pills + ' מתוך ' + sum.total + ' כדורים') : 'אין נתונים');
      cells.push('<button type="button" class="adh-cell adh-l' + level + (key === todayKey ? ' adh-today' : '') + (isFuture ? ' adh-future' : '') + '" data-adh-date="' + key + '" aria-label="' + label + '"' + (isFuture ? ' disabled' : '') + '>' + dnum + '</button>');
    }
    grid.innerHTML = cells.join('');
    var summary = document.getElementById('adhCalSummary');
    if (summary) summary.textContent = tracked ? ((full === 1 ? 'יום מלא אחד' : full + ' ימים מלאים') + ' · ממוצע ' + Math.round((sumPct / tracked) * 100) + '% בימים שסומנו') : 'עוד אין סימונים בחודש הזה';
    var detail = document.getElementById('adhCalDetail');
    grid.querySelectorAll('[data-adh-date]').forEach(function (btn) {
      btn.onclick = function () {
        var k = btn.getAttribute('data-adh-date');
        var sm = getDaySummaryForDate(k);
        var dd = new Date(k + 'T12:00:00');
        var head = dd.toLocaleDateString('he-IL', { weekday: 'long', day: 'numeric', month: 'numeric' });
        if (!detail) return;
        if (!sm) { detail.textContent = head + ': לא נרשמו נתונים'; return; }
        var bits = [sm.pills + '/' + sm.total + ' כדורים'];
        if (sm.water != null) bits.push(sm.water + ' כוסות מים');
        if (sm.mood) bits.push(moodHe[sm.mood] || sm.mood);
        detail.textContent = head + ': ' + bits.join(' · ');
      };
    });
    var prev = document.getElementById('adhCalPrev'), next = document.getElementById('adhCalNext');
    if (prev) prev.onclick = function () { adhCalMonthOffset--; if (detail) detail.textContent = ''; renderAdherenceCalendar(); };
    if (next) { next.disabled = adhCalMonthOffset >= 0; next.onclick = function () { if (adhCalMonthOffset < 0) { adhCalMonthOffset++; if (detail) detail.textContent = ''; renderAdherenceCalendar(); } }; }
  }

  /* ---------- First-run onboarding ---------- */
  var deferredInstallPrompt = null;
  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); deferredInstallPrompt = e; });
  function isStandaloneApp() {
    return !!((navigator && navigator.standalone) || (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches));
  }
  function openOnboarding() {
    var ov = document.getElementById('onboardOverlay');
    if (!ov) return;
    var steps = ov.querySelectorAll('.onb-step');
    var dots = ov.querySelectorAll('.onb-dots span');
    var nextBtn = document.getElementById('onbNextBtn');
    var skipBtn = document.getElementById('onbSkipBtn');
    var sched = state.customSchedule || {};
    document.getElementById('onbWake').value = sched.wakeTime || '07:00';
    document.getElementById('onbSleep').value = sched.sleepTime || '23:00';
    var isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent || '');
    var order = [0, 1, 2].filter(function (i) { return i !== 1 || !isStandaloneApp(); });
    var pos = 0;
    var lastFocus = document.activeElement;

    var installBtn = document.getElementById('onbInstallBtn');
    var installText = document.getElementById('onbInstallText');
    if (isIOS) {
      installText.textContent = 'באייפון: לחצי על כפתור השיתוף (הריבוע עם החץ) בספארי, ואז "הוספה למסך הבית". אחר כך פתחי את האפליקציה מהאייקון.';
    } else if (deferredInstallPrompt) {
      installBtn.hidden = false;
      installBtn.onclick = function () {
        var p = deferredInstallPrompt; deferredInstallPrompt = null;
        p.prompt();
        p.userChoice.then(function (c) { installBtn.hidden = true; if (c && c.outcome === 'accepted') showToast('האפליקציה הותקנה ✓'); }).catch(function () {});
      };
    } else {
      installText.textContent = 'בתפריט הדפדפן בחרי "התקנת אפליקציה" או "הוספה למסך הבית".';
    }

    var notifBtn = document.getElementById('onbNotifBtn');
    var notifText = document.getElementById('onbNotifText');
    var perm = typeof Notification !== 'undefined' ? Notification.permission : 'unsupported';
    if (perm === 'granted') { notifBtn.hidden = true; notifText.textContent = 'ההתראות כבר פעילות במכשיר הזה ✓'; }
    else if (isIOS && !isStandaloneApp()) { notifBtn.hidden = true; notifText.textContent = 'באייפון אפשר להפעיל התראות רק אחרי ההתקנה למסך הבית. פתחי את האפליקציה מהאייקון, ושם תופיע האפשרות.'; }
    notifBtn.onclick = function () {
      var real = document.getElementById('enablePushNotifBtn');
      if (real) real.click();
      setTimeout(function () { if (typeof Notification !== 'undefined' && Notification.permission === 'granted') { notifBtn.hidden = true; notifText.textContent = 'ההתראות הופעלו ✓'; } }, 2500);
    };

    function show() {
      var cur = order[pos];
      steps.forEach(function (st) { st.hidden = +st.getAttribute('data-step') !== cur; });
      dots.forEach(function (d, i) { d.style.display = i < order.length ? '' : 'none'; d.classList.toggle('on', i === pos); });
      nextBtn.textContent = pos === order.length - 1 ? 'סיום' : 'המשך';
      var title = steps[cur].querySelector('.onb-title');
      if (title) { title.setAttribute('tabindex', '-1'); title.focus(); }
    }
    function close() {
      ov.hidden = true;
      document.removeEventListener('keydown', onKey);
      try { localStorage.setItem('lior_tray_onboarded', '1'); } catch (e) { ltWarn(e); }
      if (lastFocus && lastFocus.focus) lastFocus.focus();
    }
    function saveTimes() {
      var w = document.getElementById('onbWake').value, sl = document.getElementById('onbSleep').value;
      if (!w || !sl || (w === (sched.wakeTime || '07:00') && sl === (sched.sleepTime || '23:00'))) return;
      state.customSchedule = Object.assign({}, DEFAULT_CUSTOM_SCHEDULE, computeAutoMetabolicSchedule(w, sl));
      applyCustomScheduleToProtocol();
      saveState();
      renderAll();
      showToast('השעות הותאמו לקימה ב-' + w + ' ✓');
    }
    function onKey(e) {
      if (e.key === 'Escape') { close(); return; }
      if (e.key !== 'Tab') return;
      var f = [].filter.call(ov.querySelectorAll('button, input'), function (el) { return !el.hidden && el.offsetParent !== null; });
      if (!f.length) return;
      if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    }
    nextBtn.onclick = function () {
      if (order[pos] === 0) saveTimes();
      if (pos >= order.length - 1) { close(); return; }
      pos++; show();
    };
    skipBtn.onclick = close;
    document.addEventListener('keydown', onKey);
    ov.hidden = false;
    show();
  }
  window.__ltOpenOnboarding = openOnboarding;

  /* ---------- Doctor report: last N days, printable / save as PDF ---------- */
  function buildDoctorReport(daysBack) {
    var box = document.getElementById('doctorReport');
    if (!box) return;
    if (box.parentElement !== document.body) document.body.appendChild(box);
    var esc = function (v) { return cleanUserText(v); };
    var total = supplementsData.length || 6;
    var perSupp = {}; supplementsData.forEach(function (sp) { perSupp[sp.id] = 0; });
    var tracked = 0, full = 0, pillSum = 0, waterSum = 0, waterDays = 0, moods = {}, symptoms = {};
    for (var off = 0; off < daysBack; off++) {
      var key = getIsraelDateKeyOffset(-off);
      var slot = null;
      for (var i = 0; i < 7; i++) if (state.days[i] && state.days[i].dateKey === key) slot = state.days[i];
      var hist = state.history && state.history[key];
      var checked = slot ? Object.keys(slot.checkedSupplements || {}).filter(function (k) { return slot.checkedSupplements[k]; }) : (hist && hist.checked) || [];
      var pills = slot ? checked.length : hist ? hist.pills : (state.completedDates && state.completedDates[key]) || 0;
      var slotActive = slot && (pills || slot.waterCount || slot.mood || (slot.symptomTags && slot.symptomTags.length));
      if (!pills && !hist && !slotActive) continue;
      tracked++; pillSum += pills; if (pills >= total) full++;
      checked.forEach(function (id) { if (perSupp[id] !== undefined) perSupp[id]++; });
      var water = slot ? slot.waterCount : hist ? hist.water : null;
      if (water != null) { waterSum += water; waterDays++; }
      var mood = slot ? slot.mood : hist && hist.mood;
      if (mood) moods[mood] = (moods[mood] || 0) + 1;
      ((slot ? slot.symptomTags : hist && hist.symptoms) || []).forEach(function (t) { symptoms[t] = (symptoms[t] || 0) + 1; });
    }
    var moodHe = { great: 'מעולה', lowSugar: 'ירידת סוכר', nausea: 'בחילה', tired: 'עייפות' };
    var from = new Date(getIsraelDateKeyOffset(-(daysBack - 1)) + 'T12:00:00').toLocaleDateString('he-IL');
    var to = new Date(getIsraelDateKeyOffset(0) + 'T12:00:00').toLocaleDateString('he-IL');
    var pct = tracked ? Math.round((pillSum / (tracked * total)) * 100) : 0;
    var rows = supplementsData.map(function (sp) {
      return '<tr><td>' + esc(sp.dueTimeStr) + '</td><td>' + esc(sp.shortName) + '</td><td>' + esc(sp.brand || '') + ' · ' + esc(sp.dose || '') + '</td><td>' + (tracked ? perSupp[sp.id] + '/' + tracked : '—') + '</td></tr>';
    }).join('');
    var labs = getEnrichedLabMetrics().map(function (m) {
      return '<tr><td>' + esc(m.name) + '</td><td>' + esc(m.current) + ' ' + esc(m.unit) + '</td><td>' + esc(m.optimal) + '+</td></tr>';
    }).join('');
    var moodTxt = Object.keys(moods).map(function (k) { return (moodHe[k] || esc(k)) + ' ×' + moods[k]; }).join(' · ') || 'לא נרשם';
    var sympTxt = Object.keys(symptoms).sort(function (a, b) { return symptoms[b] - symptoms[a]; }).slice(0, 8).map(function (k) { return esc(k) + ' ×' + symptoms[k]; }).join(' · ') || 'לא נרשמו';
    box.innerHTML =
      '<h1>סיכום פרוטוקול תוספים — ליאור</h1>' +
      '<p class="dr-sub">תקופה: ' + from + ' – ' + to + ' · הופק מ-LIOR TRAY</p>' +
      '<div class="dr-kpis"><div><b>' + pct + '%</b><span>עמידה בכדורים</span></div><div><b>' + full + '</b><span>ימים מלאים</span></div><div><b>' + tracked + '</b><span>ימים מתועדים</span></div><div><b>' + (waterDays ? (waterSum / waterDays).toFixed(1) : '—') + '</b><span>כוסות מים ביום</span></div></div>' +
      '<h2>תוספים ועמידה לפי תוסף</h2><table><thead><tr><th>שעה</th><th>תוסף</th><th>מותג ומינון</th><th>ימים שנלקח</th></tr></thead><tbody>' + rows + '</tbody></table>' +
      '<h2>בדיקות דם אחרונות</h2><table><thead><tr><th>מדד</th><th>ערך</th><th>יעד</th></tr></thead><tbody>' + labs + '</tbody></table>' +
      '<h2>תחושה ותסמינים</h2><p>תחושה: ' + moodTxt + '</p><p>תסמינים: ' + sympTxt + '</p>' +
      '<p class="dr-foot">הדוח מבוסס על סימונים עצמיים באפליקציה ואינו מחליף ייעוץ רפואי.</p>';
  }

  function doctorReportAsText() {
    var box = document.getElementById('doctorReport');
    if (!box) return '';
    var out = [];
    Array.prototype.forEach.call(box.children, function (el) {
      var tag = el.tagName;
      if (tag === 'H1') out.push('*' + el.textContent.trim() + '*');
      else if (tag === 'H2') out.push('\n*' + el.textContent.trim() + '*');
      else if (tag === 'TABLE') {
        Array.prototype.forEach.call(el.querySelectorAll('tbody tr'), function (tr) {
          out.push('• ' + Array.prototype.map.call(tr.children, function (td) { return td.textContent.trim(); }).filter(Boolean).join(' | '));
        });
      } else if (el.classList.contains('dr-kpis')) {
        Array.prototype.forEach.call(el.children, function (k) { out.push('• ' + k.textContent.trim().replace(/\s+/g, ' ')); });
      } else out.push(el.textContent.trim());
    });
    return out.join('\n');
  }
  function shareDoctorReport() {
    buildDoctorReport(30);
    var text = doctorReportAsText();
    if (navigator.share) {
      navigator.share({ title: 'דוח פרוטוקול', text: text }).catch(function (e) { if (e && e.name !== 'AbortError') console.warn('share', e); });
    } else {
      window.open('https://wa.me/?text=' + encodeURIComponent(text), '_blank', 'noopener');
    }
  }

  function buildLiveProtocolForPrompt() {
    return supplementsData.slice().sort(function (a, b) { return (a.dueMinutes || 0) - (b.dueMinutes || 0); }).map(function (sp) {
      var parts = ['- ' + (sp.dueTimeStr || '') + ' ' + (sp.shortName || '') ];
      if (sp.brand) parts.push(sp.brand);
      if (sp.dose) parts.push(sp.dose);
      var line = parts.join(' · ') + ' (pillId: ' + sp.id + ')';
      if (sp.shortRule) line += ': ' + sp.shortRule;
      return line;
    }).join('\n');
  }

  function buildLiveContextSnapshot() {
    var il = getIsraelTimeInfo();
    var liveInfo = getActiveStationByTime(il.totalMinutes);
    var todayObj = state.days[il.dayIndex] || createEmptyDay();
    var missed = getMissedItemsForSelectedDay();

    var ironStatus = 'טרם נלקח היום';
    if (todayObj.checkedSupplements['supp_iron']) {
      if (todayObj.ironTakenAtMs) {
        var elapsedMin = Math.floor((Date.now() - todayObj.ironTakenAtMs) / 60000);
        var remMin = Math.max(0, 120 - elapsedMin);
        ironStatus = remMin > 0
          ? ('נלקח לפני ' + elapsedMin + ' דקות — נותרו עוד ' + remMin + ' דקות להפרדה מקפה/תה/חלב/סויה')
          : ('נלקח לפני ' + elapsedMin + ' דקות — עברו שעתיים, מותר כבר קפה/חלב/סויה');
      } else {
        ironStatus = 'סומן כנלקח היום';
      }
    }

    var pillsStatus = supplementsData.map(function (s) {
      return {
        id: s.id,
        name: s.shortName,
        brand: s.brand,
        dose: s.dose,
        dueTime: s.dueTimeStr,
        takenToday: !!todayObj.checkedSupplements[s.id],
        inventoryLeft: state.pillInventory[s.id] !== undefined ? state.pillInventory[s.id] : 30
      };
    });

    var labs = getEnrichedLabMetrics().map(function (m) {
      return m.short + ': ' + m.current + ' ' + m.unit + ' (יעד ' + m.optimal + '+)';
    });

    var pendingShop = state.shoppingList.filter(function (x) { return !x.checked; }).map(function (x) { return x.name; });

    return JSON.stringify({
      israelTime: il.timeStr,
      israelDate: il.dateLabel,
      currentActiveStation: liveInfo.currentStation.time + ' - ' + liveInfo.currentStation.shortLabel,
      nextStation: liveInfo.nextStation.time + ' - ' + liveInfo.nextStation.shortLabel + ' (' + liveInfo.countdownTxt + ')',
      ironTimerStatus: ironStatus,
      waterToday: (todayObj.waterCount || 0) + ' / ' + (state.waterGoal || 10),
      moodToday: todayObj.mood || 'לא דווח',
      symptomsToday: Array.isArray(todayObj.symptomTags) ? todayObj.symptomTags : [],
      weeklySymptomSummary: (function () {
        var counts = {};
        Object.keys(state.days || {}).forEach(function (k) {
          var arr = state.days[k] && state.days[k].symptomTags;
          if (Array.isArray(arr)) {
            arr.forEach(function (tag) { counts[tag] = (counts[tag] || 0) + 1; });
          }
        });
        return counts;
      })(),
      irregularModeToday: todayObj.irregularMode || 'רגיל',
      realCalendarStreakDays: calculateStreak(),
      missedPillsToday: missed.missedSupps.map(function (s) { return s.dueTimeStr + ' ' + s.shortName; }),
      missedMealsToday: missed.missedMeals.map(function (m) { return m.time + ' ' + m.shortLabel; }),
      pills: pillsStatus,
      bloodLabs: labs,
      scannedPdfLabReport: (function () {
        try {
          var raw = window.__ltStorage ? window.__ltStorage.get('lior_tray_scanned_labs_v1') : null;
          if (!raw) return null;
          var parsed = JSON.parse(raw);
          if (!parsed || !Array.isArray(parsed.items) || parsed.items.length === 0) return null;
          var flagged = [];
          var allCompact = [];
          parsed.items.forEach(function (it) {
            var line = (it.label || it.key) + ': ' + (it.displayVal !== undefined ? it.displayVal : it.val) + ' ' + (it.unit || '') + ' [' + (it.evalLabel || 'תקין') + ']';
            allCompact.push(line);
            if (it.evalCode === 'bad' || it.evalCode === 'warn') flagged.push(line);
          });
          return {
            hmo: (parsed.meta && parsed.meta.hmo) || '',
            date: (parsed.meta && parsed.meta.date) || '',
            totalTestsScanned: parsed.items.length,
            abnormalOrBorderline: flagged,
            allScannedTests: allCompact
          };
        } catch (e) {
          return null;
        }
      })(),
      pendingShoppingItems: pendingShop.slice(0, 12)
    });
  }

  function extractSyncActionsFromReply(rawText) {
    var actions = [];
    var followUpChips = [];
    var cleanText = String(rawText || '')
      .replace(/\[\[SYNC:(\{[\s\S]*?\})\]\]/g, function (_, jsonStr) {
        try {
          var parsed = JSON.parse(jsonStr);
          if (parsed && parsed.type) actions.push(parsed);
        } catch (e) {
          // Ignore malformed sync tag
        }
        return '';
      })
      .replace(/\[\[CHIPS:(\[[\s\S]*?\])\]\]/g, function (_, arrStr) {
        try {
          var parsedArr = JSON.parse(arrStr);
          if (Array.isArray(parsedArr)) {
            followUpChips = parsedArr.map(function (x) { return String(x).trim(); }).filter(Boolean).slice(0, 3);
          }
        } catch (e) {
          // Ignore malformed chips tag
        }
        return '';
      })
      .trim();
    return { reply: cleanText, autoActions: actions, followUpChips: followUpChips };
  }

  function extractGeminiTextFromResult(result) {
    try {
      var candidate = result && result.candidates && result.candidates[0];
      if (!candidate || !candidate.content || !Array.isArray(candidate.content.parts)) {
        return '';
      }
      var parts = candidate.content.parts;
      var visibleParts = parts
        .filter(function (p) { return typeof p.text === 'string' && !p.thought; })
        .map(function (p) { return p.text; });
      if (visibleParts.length > 0) {
        return visibleParts.join('\n').trim();
      }
      return parts
        .filter(function (p) { return typeof p.text === 'string'; })
        .map(function (p) { return p.text; })
        .join('\n')
        .trim();
    } catch (e) {
      return '';
    }
  }

  async function fetchWithTimeout(url, options, timeoutMs) {
    var controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var timerId = null;
    var reqOpts = Object.assign({}, options);
    if (controller) {
      timerId = setTimeout(function () { controller.abort(); }, timeoutMs || 18000);
      reqOpts.signal = controller.signal;
    }
    try {
      return await fetch(url, reqOpts);
    } finally {
      if (timerId) clearTimeout(timerId);
    }
  }

  var cachedWorkingGeminiUrl = null;
  window.__ltResetGeminiCache = function () { cachedWorkingGeminiUrl = null; };

  async function callGeminiDirect(userQuestion) {
    const apiKey = (window.__ltStorage.get('lior_tray_gemini_key') || '').trim();
    const encodedKey = encodeURIComponent(apiKey);
    const isVertexExpressKey = apiKey.indexOf('AQ.') === 0;

    const candidateEndpoints = isVertexExpressKey
      ? [
          `https://aiplatform.googleapis.com/v1/publishers/google/models/gemini-2.5-flash:generateContent?key=${encodedKey}`,
          `https://aiplatform.googleapis.com/v1/publishers/google/models/gemini-3-flash-preview:generateContent?key=${encodedKey}`,
          `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${encodedKey}`,
          `https://generativelanguage.googleapis.com/v1beta/models/gemini-3-flash-preview:generateContent?key=${encodedKey}`
        ]
      : [
          `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${encodedKey}`,
          `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${encodedKey}`,
          `https://generativelanguage.googleapis.com/v1beta/models/gemini-3-flash-preview:generateContent?key=${encodedKey}`
        ];

    const serverProxyList = (window.location && /^https?:/.test(window.location.protocol)) ? ['/api/gemini'] : [];
    const directList = apiKey ? candidateEndpoints : [];
    const allEndpoints = serverProxyList.concat(directList);
    if (allEndpoints.length === 0) {
      return {
        ok: true,
        reply: 'ד״ר ג׳מיני יתחבר אוטומטית ברגע שתעלה את `api/gemini.js` ל-GitHub ותגדיר `GEMINI_API_KEY` ב-Vercel (או הדבק מפתח מקומית בשדה שמעל הצ׳אט).',
        autoActions: [],
        followUpChips: []
      };
    }
    const endpointsToTry = cachedWorkingGeminiUrl
      ? [cachedWorkingGeminiUrl].concat(allEndpoints.filter(function (u) { return u !== cachedWorkingGeminiUrl; }))
      : allEndpoints;

    const systemPrompt =
      'אתה "ד״ר ג׳מיני" — רופא אמיתי, קשוב, חד ואנושי (רפואה פנימית ותזונה קלינית) שמלווה אישית את ליאור ואת בן הזוג שלה.\n' +
      'דבר בעברית טבעית, חמה וישירה — בדיוק כמו שיחת התייעצות בוואטסאפ או במרפאה עם הרופא האישי שלך.\n\n' +
      'כללים קריטיים:\n' +
      '- ענה תמיד בדיוק על מה שהמשתמש כתב או שאל — אל תזרוק סיכומים כלליים של היום שלא ביקשו ממך.\n' +
      '- אל תשתמש באותה תבנית קבועה בכל תשובה, ואל תחזור על עצמך. תתאים את האורך והטון בדיוק לשאלה.\n' +
      '- כשיש שאלה רפואית, תסמין או התלבטות על אוכל/כדור: תן תשובה ישירה קודם, הסבר קצר וברור למה, והנחיה פרקטית לרגע זה. אם חסר פרט קליני חשוב — שאל שאלת המשך אחת טבעית.\n' +
      '- אם יש דגל אדום חריף (כאב חזה, קוצר נשימה, עילפון, חום גבוה מאוד) — הפנה מיידית לבדיקה רפואית.\n\n' +
      'התיק הרפואי והפרוטוקול של ליאור:\n' +
      '- נטייה לירידות סוכר (צומות ארוכים לא מתאימים לה ועלולים לגרום חולשה/סחרחורת) ורגישות לבחילה מאבץ על בטן ריקה.\n' +
      buildLiveProtocolForPrompt() + '\n\n' +
      'סנכרון חי לאפליקציה (רק אם המשתמש מדווח על פעולה שבוצעה או מבקש לעדכן/להוסיף לקניות, צרף בסוף התשובה):\n' +
      '[[SYNC:{"type":"take_pill","pillId":"supp_iron"}]] | [[SYNC:{"type":"uncheck_pill","pillId":"supp_iron"}]] | [[SYNC:{"type":"add_water","amount":1}]] | [[SYNC:{"type":"add_shopping_item","itemName":"אבוקדו"}]] | [[SYNC:{"type":"update_lab","labKey":"ferritin","amount":38}]] | [[SYNC:{"type":"log_mood","mood":"lowSugar"}]] | [[SYNC:{"type":"goto_tab","tab":"recipes"}]]\n' +
      'ואם שאלת שאלת המשך קלינית, אפשר לצרף 2 אפשרויות מענה קצרות: [[CHIPS:["תשובה קצרה 1","תשובה קצרה 2"]]]\n\n' +
      'נתוני התיק החיים כרגע:\n' + buildLiveContextSnapshot();

    const priorMessages = state.chatHistory.slice(-14, -1);
    const contents = [];
    for (let i = 0; i < priorMessages.length; i++) {
      const m = priorMessages[i];
      if (m.isError || m.isFallback) continue;
      const role = m.role === 'user' ? 'user' : 'model';
      const txt = String(m.text || '').trim();
      if (!txt) continue;
      if (contents.length === 0 && role !== 'user') continue;
      if (contents.length > 0 && contents[contents.length - 1].role === role) {
        contents[contents.length - 1].parts[0].text += '\n' + txt;
      } else {
        contents.push({ role: role, parts: [{ text: txt }] });
      }
    }
    if (contents.length > 0 && contents[contents.length - 1].role === 'user') {
      contents[contents.length - 1].parts[0].text += '\n' + userQuestion;
    } else {
      contents.push({ role: 'user', parts: [{ text: userQuestion }] });
    }

    const payload = {
      contents: contents,
      systemInstruction: {
        parts: [{ text: systemPrompt }]
      }
    };

    let lastStatus = 'unknown';
    let lastDetail = '';

    for (let epIdx = 0; epIdx < endpointsToTry.length; epIdx++) {
      const apiUrl = endpointsToTry[epIdx];
      try {
        const response = await fetchWithTimeout(apiUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        }, 25000);

        if (response.ok) {
          const result = await response.json();
          const text = extractGeminiTextFromResult(result);
          if (text) {
            const parsed = extractSyncActionsFromReply(text);
            if (parsed.reply) {
              cachedWorkingGeminiUrl = apiUrl;
              return { ok: true, reply: parsed.reply, autoActions: parsed.autoActions, followUpChips: parsed.followUpChips };
            }
          }
          lastStatus = 'empty';
          continue;
        }

        lastStatus = response.status;
        try {
          const errBody = await response.json();
          lastDetail = (errBody && errBody.error && errBody.error.message) ? errBody.error.message : '';
        } catch (e) {
          lastDetail = '';
        }

        // Ultra-compatible single-turn fallback for this endpoint if 400/422
        if (response.status === 400 || response.status === 422) {
          try {
            const transcript = state.chatHistory.slice(-8, -1).map(function (m) {
              return (m.role === 'user' ? 'משתמש: ' : 'ד״ר ג׳מיני: ') + String(m.text || '').trim();
            }).join('\n');
            const singleCombinedText =
              systemPrompt + '\n\n' +
              (transcript ? ('היסטוריית השיחה האחרונה:\n' + transcript + '\n\n') : '') +
              'שאלת המשתמש עכשיו:\n' + userQuestion;

            const singlePayload = {
              contents: [{
                role: 'user',
                parts: [{ text: singleCombinedText }]
              }]
            };
            const response2 = await fetchWithTimeout(apiUrl, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(singlePayload)
            }, 18000);
            if (response2.ok) {
              const result2 = await response2.json();
              const text2 = extractGeminiTextFromResult(result2);
              if (text2) {
                const parsed2 = extractSyncActionsFromReply(text2);
                if (parsed2.reply) {
                  cachedWorkingGeminiUrl = apiUrl;
                  return { ok: true, reply: parsed2.reply, autoActions: parsed2.autoActions, followUpChips: parsed2.followUpChips };
                }
              }
            }
          } catch (e2) {
            // Move to next endpoint
          }
        }
      } catch (err) {
        lastStatus = (err && err.name === 'AbortError') ? 'timeout' : 'network';
        lastDetail = err && err.message ? err.message : '';
      }
    }

    return { ok: false, errorStatus: lastStatus, errorDetail: lastDetail };
  }

  /* Adaptive Offline Clinical Brain (Used ONLY if live Gemini API is unreachable) */
  function hasHeb(text, patternStr) {
    var re = new RegExp('(?:^|[\\s,?!."\'״׳\\-/()\\[\\]])(?:ו|ב|ל|ה|מ|כ|ש)?(?:' + patternStr + ')', 'i');
    return re.test(text);
  }

  function runSmartDoctorClinicalEngine(rawInput) {
    var text = String(rawInput || '').trim();
    var lower = text.toLowerCase();
    var il = getIsraelTimeInfo();
    var liveInfo = getActiveStationByTime(il.totalMinutes);
    var todayObj = state.days[il.dayIndex] || createEmptyDay();
    var missed = getMissedItemsForSelectedDay();
    var labs = state.labCurrentValues || { ferritin: 18, iron: 52, b12: 290, folate: 6.5 };
    var autoActions = [];
    var actionReplies = [];
    doctorSession.turnCount++;

    // 1. Direct file updates & logging
    var isUncheck = hasHeb(lower, 'בטל|תבטל|לא לקחתי|לא לקחה|אל תסמן|תוריד');
    var isTakeCmd = hasHeb(lower, 'לקחתי|לקחה|נטלתי|נטלה|בלעתי|בלעה|סמן|סמני|תסמן|עדכן בתיק|תעדכן|רשום|תרשום');
    var mentionedPills = [];
    if (hasHeb(lower, 'ברזל|thorne')) mentionedPills.push('supp_iron');
    if (hasHeb(lower, 'b12|בי12|בי 12|פולאט|חומצה פולית|jarrow')) mentionedPills.push('supp_b12');
    if (hasHeb(lower, 'פרוביוטיקה|בולארדי|boulardii')) mentionedPills.push('supp_probiotic');
    if (hasHeb(lower, 'd3|k2|ויטמין d|ויטמין די')) mentionedPills.push('supp_d3');
    if (hasHeb(lower, 'אבץ|zinc|swanson')) mentionedPills.push('supp_zinc');
    if (hasHeb(lower, 'מגנזיום|magnesium')) mentionedPills.push('supp_magnesium');

    var isQuestion = /[?]/.test(text) || hasHeb(lower, 'מותר|אפשר|מתי|כמה|האם|למה|איך|שכחתי|שכחה|פספסתי|פספסה|מה עושים|כדאי');

    if (isUncheck && mentionedPills.length > 0) {
      mentionedPills.forEach(function (pid) { autoActions.push({ type: 'uncheck_pill', pillId: pid }); });
      actionReplies.push('בוטל הסימון בתיק והחזרתי את הכמות למלאי.');
    } else if (isTakeCmd && mentionedPills.length > 0 && !isQuestion) {
      mentionedPills.forEach(function (pid) { autoActions.push({ type: 'take_pill', pillId: pid }); });
      var pNames = mentionedPills.map(function (pid) {
        var s = supplementsData.find(function (x) { return x.id === pid; });
        return s ? s.shortName.split(' (')[0] : pid;
      });
      var ironNote = mentionedPills.indexOf('supp_iron') !== -1
        ? ' הפעלתי גם את טיימר השעתיים כדי שנשמור על ספיגה נקייה בלי קפה, תה, חלב או סויה.'
        : '';
      actionReplies.push('רשמתי בתיק של ליאור: **' + pNames.join(' + ') + '**.' + ironNote);
    }

    if (hasHeb(lower, 'שתיתי|שתתה|הוסף|תוסיף|הוסיפי|עדכן|תעדכן') && hasHeb(lower, 'מים|כוס')) {
      var wMatch = text.match(/(\d+)/);
      var wAmt = wMatch ? parseInt(wMatch[1], 10) : 1;
      autoActions.push({ type: 'add_water', amount: wAmt });
      actionReplies.push('עדכנתי **+' + wAmt + '** כוסות מים במעקב היומי.');
    }

    var shopMatch = text.match(/(?:תוסיף|תוסיפי|הוסף|הוסיפי|שים|תשים)\s+(?:לי\s+|את\s+)?(.+?)\s+(?:לקניות|לסל|לרשימה|לרשימת הקניות)/i);
    if (shopMatch && shopMatch[1]) {
      var itemToAdd = shopMatch[1].replace(/^(?:את|לי)\s+/, '').trim();
      if (itemToAdd.length > 1) {
        autoActions.push({ type: 'add_shopping_item', itemName: itemToAdd });
        actionReplies.push('הוספתי **' + itemToAdd + '** לרשימת הקניות.');
      }
    }

    var labNumMatch = text.match(/(\d+(?:\.\d+)?)/);
    if (labNumMatch && hasHeb(lower, 'עדכן|תעדכן|יצא|תוצאה|תוצאת') && !hasHeb(lower, 'כמה זמן')) {
      var labKey = null;
      if (hasHeb(lower, 'פריטין')) labKey = 'ferritin';
      else if (hasHeb(lower, 'ברזל')) labKey = 'iron';
      else if (hasHeb(lower, 'b12|בי12')) labKey = 'b12';
      else if (hasHeb(lower, 'פולאט|חומצה פולית')) labKey = 'folate';
      if (labKey) {
        var valNum = parseFloat(labNumMatch[1]);
        autoActions.push({ type: 'update_lab', labKey: labKey, amount: valNum });
        actionReplies.push('עדכנתי את התוצאה החדשה (**' + valNum + '**) בתיק ובגרף.');
      }
    }

    if (actionReplies.length > 0) {
      doctorSession.topic = 'after_update';
      return {
        reply: actionReplies.join('\n') + '\nאיך היא מרגישה כרגע?',
        autoActions: autoActions,
        followUpChips: ['מרגישה מעולה ✨', 'קצת חולשה או עייפות']
      };
    }

    // 2. User expresses frustration / meta feedback
    if (hasHeb(lower, 'לא עובד|חוזר על עצמ|גנרי|רובוט|לא עונה|לא הבנת|תתעורר|נו באמת|אתה לא רופא')) {
      return {
        reply: 'צודק שאתה מעיר לי — כרגע אני עובד דרך המנוע המקומי כי החיבור הישיר לענן של Gemini לא הגיב מהדפדפן הזה.\nבוא נהיה תכלס: תכתוב לי בדיוק את התסמין, המאכל, התרופה או הכדור שאתה מתלבט לגביו בשביל ליאור, ואענה לך ישירות ולעניין בלי הקדמות מיותרות.',
        autoActions: [],
        followUpChips: ['יש לה חולשה וכאב ראש', 'שכחה כדור היום — מה עושים?']
      };
    }

    // 3. Context-aware short replies ("כן", "לא", "שעה", "שעתיים", "היא בסדר")
    if (text.length <= 42 && doctorSession.topic) {
      if (doctorSession.topic === 'symptom_head_sugar') {
        if (hasHeb(lower, 'רעב|רעיד|חולש|סחרחור|לא אכל|מזמן|כן')) {
          doctorSession.topic = null;
          return {
            reply: 'זה מתאים מאוד ל**צניחת סוכר קלה**.\nתן לה עכשיו פחמימה מורכבת עם שומן/חלבון (פרוסת כוסמין עם טחינה או אבוקדו, או בננה + 8 שקדים) וכוס מים. תנו לזה 20 דקות במנוחה — לרוב זה עובר לגמרי. אם יש גם סחרחורת חזקה או טשטוש שלא עובר אחרי אוכל ושתייה, שווה למדוד לחץ דם או להתייעץ עם מוקד.',
            autoActions: [{ type: 'log_mood', mood: 'lowSugar' }],
            followUpChips: ['תעדכן ששתתה כוס מים', 'אפשר אקמול לראש?']
          };
        }
        if (hasHeb(lower, 'רקות|עייפ|לחץ|שינה|מתח|לא')) {
          doctorSession.topic = null;
          return {
            reply: 'כאב ראש לוחץ ברקות או מעייפות קשור לרוב למתח שרירי או חוסר נוזלים. כוס מים גדולה, הפסקה ממסכים, ובערב המגנזיום גליצינאט (`200mg`) יעשה עבודה מצוינת. אם הכאב מציק עכשיו — אקמול רגיל בטוח ליד כל התוספים שלה.',
            autoActions: [],
            followUpChips: ['תודה ד״ר!']
          };
        }
      }
      if (doctorSession.topic === 'symptom_gi') {
        if (hasHeb(lower, 'אבץ|ברזל|כדור|אחרי|כן')) {
          doctorSession.topic = null;
          return {
            reply: 'כשבחילה או כבדות מופיעות מיד אחרי כדור, זה כמעט תמיד גירוי מקומי בקיבה — לרוב מאבץ שנלקח קרוב מדי לבטן ריקה, או מברזל הבוקר.\nמהפעם הבאה: את האבץ נותנים **באמצע ארוחת ערב קלה**, ובבוקר אפשר לצרף לברזל 2-3 ביסים של פרי (קיווי/תפוח) עם המים והלימון.',
            autoActions: [],
            followUpChips: ['מה להכין לה לערב לאבץ?']
          };
        }
        if (hasHeb(lower, 'בלי קשר|סתם|וירוס|אוכל|לא')) {
          doctorSession.topic = null;
          return {
            reply: 'אז נלך על הרגעת עיכול פשוטה: מים בטמפרטורת החדר בלגימות קטנות, פרוביוטיקה `Saccharomyces Boulardii`, ואוכל עדין ויבש (אורז לבן, בננה, צנים). את האבץ עדיף לדחות היום עד שהבטן נרגעת לגמרי.',
            autoActions: [],
            followUpChips: ['הבנתי, תודה']
          };
        }
      }
      if (doctorSession.topic === 'acute_illness') {
        if (hasHeb(lower, 'חום|38|39|גבוה|כן')) {
          doctorSession.topic = null;
          return {
            reply: '**כלל רפואי חשוב בזמן חום פעיל או זיהום:** כדאי **להפסיק זמנית את הברזל (`Thorne`)** למשך ימי החום, כי בזמן דלקת הגוף ממילא חוסם ספיגת ברזל (דרך הפסידין) וגם פתוגנים צורכים ברזל.\nבמקום זה להתמקד בשתייה מרובה, מנוחה, הורדת חום (אקמול/נורופן אחרי אוכל), ואם הבטן שקטה — ויטמין D3, פרוביוטיקה ומעט אוכל קל.',
            autoActions: [],
            followUpChips: ['מותר נורופן ואקמול?', 'מתי לחזור לברזל?']
          };
        }
        if (hasHeb(lower, 'אין חום|בלי חום|קלה|לא')) {
          doctorSession.topic = null;
          return {
            reply: 'מצוין שאין חום. בצינון או חולשה קלה אפשר להמשיך את הפרוטוקול כרגיל, להקפיד במיוחד על **שתייה חמימה (חליטות צמחים)**, אוכל מסודר שלא מפיל סוכר, ושינה טובה עם המגנזיום בערב.',
            autoActions: [],
            followUpChips: ['תודה ד״ר!']
          };
        }
      }
      if (doctorSession.topic === 'missed_d3') {
        doctorSession.topic = null;
        if (hasHeb(lower, 'אכל|סיימ|כבר')) {
          return {
            reply: 'אם היא כבר סיימה לאכול מזמן ואין שומן בקיבה — עדיף פשוט לדלג על ה-D3 להיום ולהמשיך מחר ב-14:00. ויטמין D נאגר בגוף לשבועות כך שפספוס חד-פעמי לא משנה כלום.',
            autoActions: [],
            followUpChips: []
          };
        }
        return {
          reply: 'מעולה — שתוסיף לארוחה שמן זית, טחינה או אבוקדו ותיקח את ה-`D3 & K2` באמצע הארוחה. אם היא לוקחת גם אבץ באותה ארוחה, לשמור שהיא תהיה קלה וללא מוצרי חלב.',
          autoActions: [],
          followUpChips: []
        };
      }
    }

    // 4. Acute Illness / Fever / Cold / Sore Throat / General Unwellness
    if (hasHeb(lower, 'חולה|לא מרגישה טוב|מרגישה רע|חום|צמרמור|צינון|מצוננ|שיעול|משתעל|גרון|שפעת|וירוס|דלקת|נזלת')) {
      doctorSession.topic = 'acute_illness';
      if (hasHeb(lower, 'חום|38|39|צמרמור')) {
        return {
          reply: 'כשיש **חום פעיל או זיהום**, כלל רפואי חשוב הוא **לעצור זמנית את הברזל (`Thorne`)** עד שהחום יורד — הגוף בזמן דלקת מוריד ספיגת ברזל בכוונה כחלק ממנגנון ההגנה.\nכרגע להתרכז בהרבה נוזלים, אוכל קל שלא מפיל סוכר (מרק עוף, אורז, בננה), מנוחה ואקמול/נורופן להקלה. אם החום מעל 38.5 ליותר מ-48 שעות או שיש קוצר נשימה/חולשה קיצונית — חשוב להיבדק אצל רופא.\nכמה החום שלה והאם יש גם כאב גרון או בחילה?',
          autoActions: [],
          followUpChips: ['יש חום גבוה', 'אין חום, רק חולשה/צינון']
        };
      }
      return {
        reply: 'מצטער לשמוע שהיא לא מרגישה טוב. בואי נעשה הערכה קצרה כמו במרפאה:\n1. **קודם לבדוק:** יש חום, כאב גרון/צינון, או שזה יותר חולשה/סחרחורת/בטן?\n2. **בינתיים:** לא להכריח אותה לקחת את כל הכדורים אם הבטן רגישה — הכי חשוב מים, ארוחה קלה לייצוב סוכר ומנוחה.\nמה התסמין שהכי מציק לה כרגע?',
        autoActions: [],
        followUpChips: ['יש חום / צינון', 'חולשה וכאב ראש', 'בחילה / כאב בטן']
      };
    }

    // 5. Side effects (dark stool from iron, neon urine from B12, rash/allergy)
    if (hasHeb(lower, 'צואה|קקי|שחור|כהה|שתן|צהוב|פריחה|גירוד|אלרגי|תופעות לוואי')) {
      if (hasHeb(lower, 'צואה|קקי|שחור|כהה')) {
        return {
          reply: 'תוסף ברזל (גם ביסגליצינאט עדין) צובע לעיתים קרובות את הצואה בגוון **ירוק-כהה או כמעט שחור** — זו תופעה מוכרת ותקינה לחלוטין של עודף ברזל שלא נספג במעי.\nהדגל האדום היחיד שדורש בדיקה מיידית הוא צואה שחורה-זפתית דביקה עם ריח חריג המלווה בכאבי בטן עזים או סחרחורת חזקה.',
          autoActions: [],
          followUpChips: []
        };
      }
      if (hasHeb(lower, 'שתן|צהוב')) {
        return {
          reply: 'שתן צהוב בהיר/זרחני ליד תוספי B הוא תקין לגמרי — ויטמיני B מסיסים במים והגוף מפריש בקלות את העודף דרך הכליות.',
          autoActions: [],
          followUpChips: []
        };
      }
      if (hasHeb(lower, 'פריחה|גירוד|אלרגי|נפיחות בשפתיים')) {
        return {
          reply: 'אם הופיעה **פריחה, גירוד או נפיחות** אחרי תוסף חדש — **להפסיק מיד את התוסף האחרון שנכנס** ולפנות לרופא (ובמקרה של קושי בנשימה או נפיחות בפנים/שפתיים — מוקד חירום מיד). איזה תוסף היא לקחה הכי לאחרונה?',
          autoActions: [],
          followUpChips: []
        };
      }
    }

    // 6. Specific Food & Drink Analyzer (Adapts to ANY food the user asks about!)
    if (hasHeb(lower, 'שוקולד|קולה|אקסל|ממתק|עוגה|עוגי|גלידה|מתוק')) {
      return {
        reply: '**שוקולד, קולה או מתוקים:**\n• בשוקולד וקולה יש **קפאין/טאנינים** — להרחיק שעתיים מהברזל בבוקר.\n• מבחינת ליאור, מתוק על בטן ריקה מקפיץ סוכר ואז גורם ל**נפילת סוכר וחולשה** אחרי שעה. אם מתחשק לה משהו מתוק — הכי חכם לאכול אותו **מיד אחרי ארוחה עם חלבון/שומן**, או לצד כמה שקדים.',
        autoActions: [],
        followUpChips: []
      };
    }
    if (hasHeb(lower, 'אלכוהול|יין|בירה|ויסקי|וודקה|קוקטייל|ערק')) {
      return {
        reply: '**אלכוהול אצל ליאור:** כוס מדי פעם עם אוכל זה בסדר, אבל שתי אזהרות קליניות חשובות:\n1. אלכוהול על בטן ריקה מפיל סוכר בדם (במיוחד אצל מי שנוטה להיפוגליקמיה) — חובה לאכול לפני ועם השתייה.\n2. אלכוהול מייבש ומדלל B12 ומגנזיום — אז לשתות כוס מים על כל כוס אלכוהול, ולקחת את המגנזיום בערב עם מים לפני השינה.',
        autoActions: [],
        followUpChips: []
      };
    }
    if (hasHeb(lower, 'חלב שקדים|חלב שיבולת|חלב קוקוס|חלב אורז|תחליף חלב')) {
      return {
        reply: 'נקודה מצוינת! רוב תחליפי החלב מהסופר (שקדים, שיבולת שועל, סויה) **מועשרים בסידן** (`Calcium Carbonate`), וסידן מתחרה עם הברזל ועם האבץ.\nלכן: אם התחליף מועשר בסידן — להפריד **שעתיים מברזל הבוקר ומאבץ הערב**. אם זה חלב שקדים/קוקוס טבעי ללא תוספת סידן וללא קפה — הוא הרבה פחות מפריע, ועדיין את הברזל עצמו עדיף לקחת נקי עם מים ולימון.',
        autoActions: [],
        followUpChips: []
      };
    }
    if (hasHeb(lower, 'פיצה|פסטה|שמנת|טוסט גבינה|חביתה עם גבינה|קוטג|לבנה|יוגורט|גבינה|בורקס')) {
      return {
        reply: 'מאכלים חלביים (גבינה/שמנת/יוגורט/פיצה) עשירים בסידן ש**חוסם ספיגת ברזל וגם מפריע לאבץ**.\n• **מותר לאכול אותם** בכיף בחלון שבין `09:30` ל-`17:30` (לפחות שעתיים אחרי הברזל ושעתיים לפני האבץ של 20:00).\n• עם ויטמין `D3 & K2` בצהריים דווקא אין שום בעיה עם גבינה או שומן — רק את חצי ה-`B12` עדיף להצמיד לארוחה לא חלבית.',
        autoActions: [],
        followUpChips: []
      };
    }
    if (hasHeb(lower, 'סושי|סלמון|דג|בשר|סטייק|המבורגר|עוף|הודו|טונה|ביצ|חומוס|שקשוקה|אבוקדו|טחינה|אורז|פסטה|תפוח אדמה|בטטה')) {
      if (hasHeb(lower, 'אבץ|20:00|ערב')) {
        return {
          reply: '**כן, זה שילוב טוב לאבץ (`22mg`)** כל עוד אין בו מוצרי חלב, אין עומס סיבים כבד (כמו סלט ענק או קטניות כבדות), ועברו מעל שעתיים מברזל הבוקר.\nאם המנה כבדה מדי ומפוצצת — עדיף לחכות קצת או לאכול מנה מתונה יותר כדי שהבטן תרגיש קלילה.',
          autoActions: [],
          followUpChips: ['תעדכן בתיק שלקחה אבץ']
        };
      }
      if (hasHeb(lower, 'סלמון|דג|אבוקדו|טחינה|סטייק|ביצ|שקשוקה')) {
        return {
          reply: '**מעולה!** יש כאן חלבון איכותי ושומן בריא שמייצבים מצוין את הסוכר של ליאור ו**ממקסמים את הספיגה של `D3 & K2`** (אם זו ארוחת הצהריים). אם יש בשר אדום/הודו, זה גם תורם ברזל טבעי (`Heme Iron`) שנספג בקלות.',
          autoActions: [],
          followUpChips: []
        };
      }
      return {
        reply: 'מבחינת הפרוטוקול של ליאור, ארוחה של חלבון + פחמימה מורכבת (בלי חלב ליד הברזל או האבץ) היא בדיוק מה שמחזיק לה סוכר יציב בלי נפילות אנרגיה. אם זו ארוחת הצהריים ל-`D3 & K2`, רק לוודא שיש בה גם שומן טוב כמו שמן זית, טחינה או אבוקדו.',
        autoActions: [],
        followUpChips: []
      };
    }

    // 7. Blood test prep
    if (hasHeb(lower, 'צום לבדיקה|לצום|לפני בדיקת דם|הכנה לבדיקת דם|להפסיק כדורים לפני')) {
      return {
        reply: '**הכנה נכונה לבדיקת דם חוזרת:**\n1. צום של 8-12 שעות (מים חופשי — אפילו מומלץ לשתות 2 כוסות מים בבוקר).\n2. בבוקר הבדיקה **לא לקחת ברזל ו-B12 לפני הדקירה** (אלא רק אחריה), כדי שהתוצאה תשקף את המאגרים האמיתיים ולא קפיצה רגעית בדם.',
        autoActions: [],
        followUpChips: ['כמה זמן לוקח לפריטין לעלות?']
      };
    }

    // 8. Missed dose handling
    if (hasHeb(lower, 'שכחתי|שכחה|פספסתי|פספסה|דילגתי|לא הספקתי|לא הספיקה|איחרתי')) {
      if (hasHeb(lower, 'd3|k2|ויטמין d|ויטמין די')) {
        doctorSession.topic = 'missed_d3';
        return {
          reply: '**אפשר לקחת את ה-D3 & K2 בערב** בתנאי שזה באמצע ארוחה עם שומן בריא (שמן זית/טחינה/אבוקדו/ביצה). אם כבר מאוחר מאוד בלילה — פשוט לדלג ולהמשיך מחר ב-14:00 (בלי להכפיל).\nהיא כבר אכלה ארוחת ערב או עומדת לאכול?',
          autoActions: [],
          followUpChips: ['עומדת לאכול ארוחת ערב', 'כבר אכלה']
        };
      }
      if (hasHeb(lower, 'ברזל|thorne')) {
        var zincDone = !!todayObj.checkedSupplements['supp_zinc'];
        return {
          reply: zincDone
            ? 'אם האבץ כבר נלקח היום — **מדלגים על הברזל היום** וממשיכים כרגיל מחר ב-07:00 (לא מכפילים מינון).'
            : 'אפשר להשלים את הברזל עכשיו **רק אם עברו שעתיים מאוכל/קפה/חלב** ונשארו לפחות שעתיים-שלוש עד האבץ בערב. אם כבר ערב — עדיף להשאיר את הערב לאבץ ולחזור לברזל מחר בבוקר.',
          autoActions: [],
          followUpChips: []
        };
      }
      if (hasHeb(lower, 'b12|בי12|פולאט')) {
        return {
          reply: 'אפשר להשלים את החצי שפוספס עם הארוחה הקרובה (ללא חלב), כל עוד לא מאוחר מדי בלילה (כי B12 עלול לעורר מעט). אם כבר מאוחר — ממשיכים מחר כרגיל בלי להכפיל.',
          autoActions: [],
          followUpChips: []
        };
      }
      if (hasHeb(lower, 'אבץ|zinc')) {
        return {
          reply: 'לא לוקחים אבץ על בטן ריקה כדי להשלים. אם היא אוכלת עכשיו משהו קל ולא חלבי ועברו שעתיים מהברזל — אפשר לקחת. אחרת מדלגים להיום וממשיכים מחר ב-20:00.',
          autoActions: [],
          followUpChips: []
        };
      }
      if (hasHeb(lower, 'פרוביוטיקה|בולארדי')) {
        return {
          reply: 'את ה-`Saccharomyces Boulardii` אפשר להשלים בכל שעה ביום, עם או בלי אוכל — רק עם מים בטמפרטורת החדר ולא ליד שתייה חמה.',
          autoActions: [],
          followUpChips: []
        };
      }
      if (hasHeb(lower, 'מגנזיום')) {
        return {
          reply: 'אם פספסתם מגנזיום אתמול בלילה — לא משלימים בבוקר ולא מכפילים, פשוט לוקחים כרגיל היום ב-22:00.',
          autoActions: [],
          followUpChips: []
        };
      }
      if (missed.missedSupps.length === 0) {
        return {
          reply: 'נכון ל-`' + il.timeStr + '` לא מופיעים כדורים שפוספסו בתיק. איזה כדור ספציפי היא פספסה?',
          autoActions: [],
          followUpChips: []
        };
      }
      return {
        reply: 'בתיק טרם סומנו היום: **' + missed.missedSupps.map(function (s) { return s.shortName.split(' (')[0] + ' (' + s.dueTimeStr + ')'; }).join(', ') + '**.\nכלל האצבע: אף פעם לא מכפילים מינון ולא מצמידים ברזל לאבץ. תגיד לי מה היא אכלה בשעתיים האחרונות ואגיד לך בדיוק מה להשלים עכשיו.',
        autoActions: [],
        followUpChips: []
      };
    }

    // 9. Symptoms (Headache, dizziness, low sugar, nausea, constipation, fatigue, sleep, period)
    if (hasHeb(lower, 'כאב ראש|מיגרנ|ראש כואב|סחרחור|חולש|ירידת סוכר|רועד|טשטוש')) {
      doctorSession.topic = 'symptom_head_sugar';
      if (hasHeb(lower, 'חולש|ירידת סוכר|סחרחור|רועד')) autoActions.push({ type: 'log_mood', mood: 'lowSugar' });
      var lowW = (todayObj.waterCount || 0) < 4 && il.hours >= 13;
      return {
        reply: 'אצל ליאור כאב ראש או חולשה מגיעים בדרך כלל מ**ירידת סוכר**, **חוסר במים**' + (lowW ? ' (בתיק היום רק ' + (todayObj.waterCount || 0) + ' כוסות)' : '') + ', או מאגרי פריטין שעדיין עולים (`' + labs.ferritin + '`).\n**כרגע:** כוס מים מלאה + משהו קטן שמייצב סוכר (פרי + 8 שקדים או פרוסת כוסמין עם טחינה), ומנוחה 15 דקות.\nהכאב בא יחד עם תחושת רעב/רעידות, או יותר כמו לחץ ברקות ועייפות?',
        autoActions: autoActions,
        followUpChips: ['יחד עם רעב / חולשה', 'לחץ ברקות / עייפות']
      };
    }

    if (hasHeb(lower, 'בחיל|מקיא|הקא|צרבת|כאב בטן|בטן כואב|נפיחות|עצירות|שלשול|גזים')) {
      doctorSession.topic = 'symptom_gi';
      autoActions.push({ type: 'log_mood', mood: 'nausea' });
      if (hasHeb(lower, 'עצירות')) {
        return {
          reply: 'לעצירות קלה בתחילת נטילת ברזל: להגדיל מים היום, לשלב שמן זית וירקות בצהריים, ולהתמיד במגנזיום גליצינאט בערב. אם זה מציק מעל כמה ימים — אפשר לעבור זמנית לברזל יום-כן יום-לא בתיאום רופא.',
          autoActions: autoActions,
          followUpChips: []
        };
      }
      if (hasHeb(lower, 'שלשול|נפיחות|גזים')) {
        return {
          reply: 'הפרוביוטיקה שלה (`Saccharomyces Boulardii`) מעולה בדיוק לזה — עם מים בטמפרטורת החדר. לאכול עדין ויבש (אורז לבן, בננה, עוף), וביום של שלשול לוותר על האבץ עד שהבטן נרגעת.',
          autoActions: autoActions,
          followUpChips: []
        };
      }
      return {
        reply: 'אצל ליאור בחילה קשורה לרוב לאבץ קרוב מדי לקיבה ריקה או ברזל בזמן ירידת סוכר. כרגע: לגימות קטנות של מים/קמומיל וצנים או מעט אורז לבן, ולא לקחת כדורים עד שיעבור.\nזה התחיל מיד אחרי כדור מסוים או בלי קשר?',
        autoActions: autoActions,
        followUpChips: ['מיד אחרי כדור', 'בלי קשר לכדורים']
      };
    }

    if (hasHeb(lower, 'עייפ|תשישות|אין לה כוח|אין לי כוח|נשיר|שיער|קר לה|ריכוז|ערפול')) {
      autoActions.push({ type: 'log_mood', mood: 'tired' });
      return {
        reply: 'עייפות, קור, ירידה בריכוז או נשירת שיער מתאימים מאוד לנתוני הפתיחה שלה: **פריטין ' + labs.ferritin + '** (יעד 70+) ו-**B12 ' + labs.b12 + '** (יעד 650+).\nהתמדה עם הפרדה נקייה של שעתיים בין ברזל לקפה/חלב ופיצול ה-B12 בדרך כלל מתחילה לתת שיפור מורגש תוך 3-4 שבועות. כמה זמן היא כבר מתמידה ברצף?',
        autoActions: autoActions,
        followUpChips: ['כמה שבועות', 'כמה זמן לוקח לפריטין לעלות?']
      };
    }

    if (hasHeb(lower, 'נרדמ|שינה|מתעורר|התכווצו|שריר|מתח|לחץ|חרד')) {
      return {
        reply: 'לשינה לא רגועה, מתח או שרירים תפוסים — המגנזיום גליצינאט (`200mg`) ב-22:00 הוא בדיוק המקום הנכון. בנוסף, להפסיק קפאין אחרי 15:00 ולא להגיע למיטה רעבה מדי (נפילת סוכר לילית מעירה באמצע הלילה).',
        autoActions: [],
        followUpChips: []
      };
    }

    if (hasHeb(lower, 'מחזור|וסת|דימום')) {
      return {
        reply: 'בימי מחזור יש איבוד ברזל ולכן חשוב במיוחד להמשיך את ה-`Thorne Iron`, לשתות יותר מים, ולאכול ארוחות קטנות ומסודרות למניעת חולשה. המגנזיום בערב גם מקל על התכווצויות.',
        autoActions: [],
        followUpChips: []
      };
    }

    // 10. Medications & Antibiotics
    if (hasHeb(lower, 'אקמול|נורופן|אדוויל|אופטלגין|איבופרופן|דקסמול|אנטיביוטיק|גלולות|תרופה')) {
      if (hasHeb(lower, 'אנטיביוטיק')) {
        return {
          reply: 'חדשות טובות: `Saccharomyces Boulardii` היא שמר פרוביוטי ולכן **אנטיביוטיקה לא הורגת אותה** — להפך, היא מגנה על המעי משלשולים בזמן הטיפול. לגבי ברזל, אבץ ומגנזיום — להפריד 2-3 שעות מאנטיביוטיקות מסוימות (כמו טטרציקלינים/ציפרו). איזו אנטיביוטיקה זו?',
          autoActions: [],
          followUpChips: []
        };
      }
      return {
        reply: '**אקמול:** בטוח ליד כל 6 התוספים ועדין לקיבה.\n**נורופן / אדוויל:** לקחת **רק אחרי אוכל**, ולהרחיק מברזל הבוקר ומהאבץ כדי לא לגרות את הקיבה.',
        autoActions: [],
        followUpChips: []
      };
    }

    // 11. Labs / Ferritin / Coffee / Zinc / Magnesium / Fasting / Specific Supplements
    if (hasHeb(lower, 'פריטין|בדיקות|בדיקת דם|מדדים|המוגלובין|כמה זמן לוקח|לעלות')) {
      if (hasHeb(lower, 'כמה זמן|מתי יעלה|לעלות')) {
        return {
          reply: 'מ**פריטין ' + labs.ferritin + '** עם `Thorne 25mg` והפרדה טובה מקפה וחלב:\n• שיפור מורגש באנרגיה: לרוב אחרי **3-4 שבועות**.\n• עלייה ברורה בבדיקת דם: אחרי **8-12 שבועות** (לרוב +15 עד +30 יחידות).\n• היעד האופטימלי שלנו: **70+ ng/mL**.',
          autoActions: [],
          followUpChips: ['צריך לצום לפני בדיקת הדם?']
        };
      }
      return {
        reply: 'המדדים העדכניים בתיק של ליאור:\n' + getEnrichedLabMetrics().map(function (m) {
          return '• **' + m.short + ':** ' + m.current + ' ' + m.unit + ' (יעד ' + m.optimal + '+)';
        }).join('\n'),
        autoActions: [],
        followUpChips: ['כמה זמן לוקח לפריטין לעלות?', 'צריך לצום לפני בדיקת הדם?']
      };
    }

    if (hasHeb(lower, 'קפה|תה|קפאין|חלב|סויה|נס|הפוך|לאטה|אספרסו|קפוצינו|חליט|קמומיל|נענע|מאצ')) {
      if (hasHeb(lower, 'חליט|קמומיל|נענע|לואיזה|צמחים') && !hasHeb(lower, 'תה ירוק|תה שחור|מאצ')) {
        return {
          reply: '**חליטות צמחים (קמומיל, נענע, לואיזה, מליסה) מותרות בכל שעה** בלי לחסום ברזל. רק לוודא שהיא לא רותחת אם לוקחים איתה את הפרוביוטיקה.',
          autoActions: [],
          followUpChips: []
        };
      }
      if (hasHeb(lower, 'שעה') && !hasHeb(lower, 'שעתיים') && hasHeb(lower, 'ברזל')) {
        return {
          reply: '**עדיף לחכות עוד שעה.** עברה רק שעה מהברזל, וקפה/תה/חלב/סויה חוסמים חלק ניכר מהספיגה שלו. כרגע עדיף מים או חליטת צמחים נטולת קפאין.',
          autoActions: [],
          followUpChips: []
        };
      }
      if (todayObj.checkedSupplements['supp_iron'] && todayObj.ironTakenAtMs) {
        var el = Math.floor((Date.now() - todayObj.ironTakenAtMs) / 60000);
        var rem = 120 - el;
        if (rem > 0) {
          return {
            reply: 'עברו רק **' + el + ' דקות** מהברזל — כדאי לחכות עוד **' + rem + ' דקות** לפני קפה, תה, חלב או חלב סויה כדי לא לפגוע בספיגה.',
            autoActions: [],
            followUpChips: []
          };
        }
        return {
          reply: '**מותר עכשיו בכיף** — עברו כבר ' + el + ' דקות מברזל הבוקר.',
          autoActions: [],
          followUpChips: []
        };
      }
      return {
        reply: 'הכלל: להפריד **שעתיים מלאות** בין ברזל הבוקר (`Thorne`) לבין קפה, תה (גם ירוק/מאצ׳ה), חלב וחלב סויה. בתיק הברזל היום עדיין לא סומן — היא כבר לקחה אותו?',
        autoActions: [],
        followUpChips: ['כן, תעדכן שלקחה ברזל']
      };
    }

    if (hasHeb(lower, 'אבץ|zinc|נחושת')) {
      if (hasHeb(lower, 'מגנזיום')) {
        return {
          reply: '**לא — אבץ 22 מ״ג לא פוגע במגנזיום.** פגיעה בספיגת מגנזיום מתרחשת רק במינונים קיצוניים (140 מ״ג+ ביום), ואצל ליאור יש גם הפרש של שעתיים בין האבץ (`20:00`) למגנזיום (`22:00`).',
          autoActions: [],
          followUpChips: []
        };
      }
      if (hasHeb(lower, 'נחושת')) {
        return {
          reply: 'פגיעה בנחושת קורית בעיקר בנטילה ממושכת של מינונים גבוהים (40-50 מ״ג+). המינון של ליאור (`22mg`) מתון ונמוך משמעותית מהגבול העליון (`40mg`).',
          autoActions: [],
          followUpChips: []
        };
      }
      return {
        reply: '**אבץ פיקולינט (`Swanson 22mg`)** נלקח ב-`20:00` **עם ארוחת ערב קלה ללא חלב וללא עודף סיבים** (עוף+אורז לבן או ביצה+לחם), ומופרד לחלוטין מברזל הבוקר.',
        autoActions: [],
        followUpChips: []
      };
    }

    if (hasHeb(lower, 'צום|צומות|הפסקות|אינסולין|קרת|דיאט|הרזיה|משמין')) {
      return {
        reply: 'הפסקות אוכל ארוכות (צום לסירוגין) **לא מתאימות כרגע לליאור** בגלל הנטייה שלה לירידות סוכר והצורך בנטילת תוספים עם אוכל קל. אצלה עדיפות ארוחות מסודרות עם חלבון ושומן טוב בלי להגיע לתחושת חולשה.',
        autoActions: [],
        followUpChips: []
      };
    }

    if (hasHeb(lower, 'b12|בי12|פולאט|חומצה פולית|מקרר')) {
      return {
        reply: '**`Jarrow Methyl B-12 & Folate`** נשמר **במקום קריר ויבש (ארון סגור, לא במקרר — כדי למנוע לחות)**, ומתפצל לחצי ב-`08:30` וחצי ב-`14:00` עם ארוחה ללא חלב — הפיצול מגדיל את הספיגה במעי.',
        autoActions: [],
        followUpChips: []
      };
    }

    if (hasHeb(lower, 'd3|k2|ויטמין d|ויטמין די')) {
      return {
        reply: '**`NOW Foods D3 & K2 (1,000 IU / 45 mcg)`** חייב שומן בריא בארוחה (`14:00`: סלמון, אבוקדו, טחינה, שמן זית או ביצה) כדי להיספג.',
        autoActions: [],
        followUpChips: []
      };
    }

    if (hasHeb(lower, 'פרוביוטיקה|בולארדי|boulardii')) {
      return {
        reply: '**`Saccharomyces Boulardii`** נלקחת ב-`12:30` עם כוס מים בטמפרטורת החדר — בלי שתייה חמה או רותחת לידה.',
        autoActions: [],
        followUpChips: []
      };
    }

    if (hasHeb(lower, 'מגנזיום|magnesium')) {
      return {
        reply: '**`Doctor\'s Best Magnesium Lysinate Glycinate (200 mg)`** ב-`22:00` לפני השינה (שעתיים אחרי האבץ) — מרפה שרירים, מפחית מיגרנות ותומך בשינה עמוקה.',
        autoActions: [],
        followUpChips: []
      };
    }

    if (hasHeb(lower, 'ברזל|thorne')) {
      return {
        reply: '**`Thorne Iron Bisglycinate 25mg`** ב-`07:00` על קיבה ריקה עם מים ולימון/ויטמין C, מופרד שעתיים מקפה, תה, חלב, סויה ואבץ.',
        autoActions: [],
        followUpChips: []
      };
    }

    if (hasHeb(lower, 'ספורט|אימון|כושר|הליכה|ריצה')) {
      return {
        reply: 'באימון אצל ליאור: לאכול חצי בננה או פרוסת כוסמין עם טחינה 30-45 דק׳ לפני (לא על בטן ריקה), להשלים מים, ולהשאיר את ברזל הבוקר מרוחק מאימון עצים.',
        autoActions: [],
        followUpChips: []
      };
    }

    if (hasHeb(lower, 'לאכול|אוכל|ארוחה|ארוחת|מתכון|רעב')) {
      var curCat = liveInfo.currentStation.recipeCat || 'lunch';
      var recs = recipesCatalog.filter(function (r) { return r.cat === curCat; }).slice(0, 2);
      return {
        reply: 'לשעה `' + il.timeStr + '` (**' + liveInfo.currentStation.shortLabel + '**), אלה 2 אופציות מצוינות לליאור:\n' +
          recs.map(function (r) { return '• ' + r.emoji + ' **' + r.title + '** — ' + r.whyLior; }).join('\n'),
        autoActions: [],
        followUpChips: []
      };
    }

    if (hasHeb(lower, 'סטטוס|נשאר|מה המצב|איך היום')) {
      var doneP = supplementsData.filter(function (s) { return !!todayObj.checkedSupplements[s.id]; });
      var leftP = supplementsData.filter(function (s) { return !todayObj.checkedSupplements[s.id]; });
      return {
        reply: 'נכון ל-`' + il.timeStr + '`:\n• **כדורים:** ' + doneP.length + '/6' + (leftP.length ? (' | נשארו: ' + leftP.map(function (s) { return s.shortName.split(' (')[0] + ' (' + s.dueTimeStr + ')'; }).join(', ')) : ' — הכל הושלם!') + '\n• **מים:** ' + (todayObj.waterCount || 0) + '/' + (state.waterGoal || 10) + ' | **תחנה:** ' + liveInfo.currentStation.shortLabel + '.',
        autoActions: [],
        followUpChips: []
      };
    }

    if (hasHeb(lower, 'היי|הי|שלום|אהלן|בוקר טוב|צהריים טובים|ערב טוב|מה נשמע|מה קורה|יש לי שאלה|רוצה לשאול')) {
      return {
        reply: 'היי, אני כאן 🩺 התיק של ליאור פתוח מולי — תשאל חופשי מה על הפרק (תסמין, אוכל, כדור או בדיקות דם).',
        autoActions: [],
        followUpChips: []
      };
    }

    if (hasHeb(lower, 'תודה|אלוף|מעולה|סבבה|אחלה|הבנתי|יופי')) {
      return {
        reply: 'בשמחה רבה! אני זמין כאן לכל התייעצות נוספת — רק בריאות לליאור 🌿',
        autoActions: [],
        followUpChips: []
      };
    }

    // Rotating non-repetitive clarification (ONLY if offline AND topic completely unrecognized)
    var clarifications = [
      'לא רוצה לנחש על **"' + text + '"** — זה קשור לתסמין שליאור מרגישה עכשיו, לשילוב של אוכל/תרופה עם אחד הכדורים שלה, או למשהו שתרצה שאעדכן בתיק?',
      'תן לי עוד משפט קצר של הקשר לגבי **"' + text + '"** (מתי זה קרה או איזה כדור/מזון מעורב) ואוכל לתת לך הנחיה רפואית מדויקת לליאור.',
      'שמעתי — כדי שאכוון אותך במדויק לגבי **"' + text + '"**, מדובר בשאלה על הפרוטוקול והמינונים שלה או בהרגשה פיזית כרגע?'
    ];
    var safeIdx = typeof doctorSession.lastReplyIndex === 'number' && !isNaN(doctorSession.lastReplyIndex)
      ? doctorSession.lastReplyIndex
      : -1;
    var pickIdx = (safeIdx + 1) % clarifications.length;
    doctorSession.lastReplyIndex = pickIdx;
    return {
      reply: clarifications[pickIdx],
      autoActions: [],
      followUpChips: ['שאלה על תסמין / הרגשה', 'שאלה על אוכל או תרופה ליד כדור']
    };
  }

  function formatChatMarkup(text) {
    return String(text || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
      .replace(/`(.+?)`/g, '<code class="px-1.5 py-0.5 rounded brand-soft-box font-bold">$1</code>')
      .replace(/\n/g, '<br>');
  }

  function renderChat() {
    renderAiLiveSyncBar();
    var box = document.getElementById('aiChatMessages');
    if (!box) return;
    box.innerHTML = '';
    state.chatHistory.forEach(function (msg) {
      var div = document.createElement('div');
      div.className = 'flex items-start gap-2.5 ' + (msg.role === 'user' ? 'justify-start' : 'justify-end');

      var bubble = document.createElement('div');
      bubble.className = 'max-w-[90%] px-4 py-3 rounded-2xl text-xs sm:text-sm leading-relaxed space-y-2.5 ' +
        (msg.role === 'user'
          ? 'bg-[#5B21B6] text-white font-bold shadow-sm'
          : (msg.isError ? 'tray-card border border-[var(--danger-border)]' : 'tray-card border border-[var(--border-subtle)]'));

      if (msg.role === 'bot') {
        var headerTag = document.createElement('div');
        headerTag.className = 'flex items-center justify-between gap-2 text-[10px] font-black';
        headerTag.innerHTML = '<span class="brand-text">🩺 ד״ר Gemini</span>' +
          (msg.isFallback
            ? '<span class="text-[var(--warn-text)] font-bold">מצב אופליין (' + (msg.errorStatus || 'מקומי') + ')</span>'
            : '<span class="text-[var(--text-muted)] font-bold">Gemini AI חי ✓</span>');
        bubble.appendChild(headerTag);
      }

      var textEl = document.createElement('div');
      textEl.setAttribute('data-keep-emoji', '');
      textEl.innerHTML = formatChatMarkup(msg.text);
      bubble.appendChild(textEl);

      if (msg.role === 'bot' && Array.isArray(msg.syncedNotes) && msg.syncedNotes.length > 0) {
        var syncRow = document.createElement('div');
        syncRow.className = 'flex flex-wrap gap-1.5 pt-1 border-t border-[var(--border-subtle)]';
        msg.syncedNotes.forEach(function (note) {
          var pill = document.createElement('span');
          pill.className = 'text-[10px] font-black px-2 py-0.5 rounded-full brand-soft-box';
          pill.textContent = '✓ עודכן בתיק: ' + note;
          syncRow.appendChild(pill);
        });
        bubble.appendChild(syncRow);
      }

      if (msg.role === 'bot' && Array.isArray(msg.followUpChips) && msg.followUpChips.length > 0) {
        var chipsRow = document.createElement('div');
        chipsRow.className = 'flex flex-wrap gap-1.5 pt-1 border-t border-[var(--border-subtle)]';
        msg.followUpChips.forEach(function (chipTxt) {
          var chipBtn = document.createElement('button');
          chipBtn.type = 'button';
          chipBtn.className = 'tray-elevated tray-elevated-interactive px-2.5 py-1 rounded-full text-[11px] font-extrabold brand-text';
          chipBtn.textContent = chipTxt;
          chipBtn.disabled = isAssistantLoading;
          chipBtn.onclick = function () { sendChatMessage(chipTxt); };
          chipsRow.appendChild(chipBtn);
        });
        bubble.appendChild(chipsRow);
      }

      if (msg.role === 'bot' && msg.retryPrompt) {
        var retryBtn = document.createElement('button');
        retryBtn.type = 'button';
        retryBtn.className = 'tray-elevated tray-elevated-interactive px-3 py-1 rounded-xl text-[11px] font-extrabold brand-text';
        retryBtn.textContent = 'נסה שוב מול Gemini AI ↻';
        retryBtn.disabled = isAssistantLoading;
        retryBtn.onclick = function () { sendChatMessage(msg.retryPrompt); };
        bubble.appendChild(retryBtn);
      }

      div.appendChild(bubble);
      box.appendChild(div);
    });

    if (isAssistantLoading) {
      var loadingWrap = document.createElement('div');
      loadingWrap.className = 'flex justify-end';
      loadingWrap.innerHTML =
        '<div class="tray-card border border-[var(--border-strong)] px-4 py-3 rounded-2xl text-xs font-bold space-y-1.5 max-w-[88%]">' +
          '<div class="flex items-center gap-2">' +
            '<span class="brand-text font-black">🩺 ד״ר Gemini חושב...</span>' +
            '<span class="flex items-center gap-1">' +
              '<span class="w-1.5 h-1.5 rounded-full bg-[#5B21B6] gemini-dot"></span>' +
              '<span class="w-1.5 h-1.5 rounded-full bg-[#7C3AED] gemini-dot"></span>' +
              '<span class="w-1.5 h-1.5 rounded-full bg-[#A78BFA] gemini-dot"></span>' +
            '</span>' +
          '</div>' +
          '<div id="doctorThinkingStepLabel" class="text-[11px] text-[var(--text-muted)] font-semibold">' + thinkingStepText + '</div>' +
        '</div>';
      box.appendChild(loadingWrap);
    }

    box.scrollTop = box.scrollHeight;
  }

  async function sendChatMessage(text) {
    var clean = (text || '').trim();
    if (!clean || isAssistantLoading) return;

    isAssistantLoading = true;
    var startedAt = Date.now();
    var ilNow = getIsraelTimeInfo();
    var thinkingSteps = [
      'קורא את השאלה ומסתכל על התיק של ליאור...',
      'בודק שעה (' + ilNow.timeStr + '), כדורים שנטלה וטיימר ברזל...',
      'מצליב מול מדדי הדם וכללי הספיגה...',
      'מנסח תשובה קלינית מדויקת...'
    ];
    var stepIdx = 0;
    thinkingStepText = thinkingSteps[0];

    clearInterval(thinkingIntervalId);
    thinkingIntervalId = setInterval(function () {
      stepIdx = Math.min(thinkingSteps.length - 1, stepIdx + 1);
      thinkingStepText = thinkingSteps[stepIdx];
      var lbl = document.getElementById('doctorThinkingStepLabel');
      if (lbl) lbl.textContent = thinkingStepText;
    }, 480);

    var sendBtn = document.getElementById('aiChatSendBtn');
    var connBadge = document.getElementById('geminiConnBadge');
    function lockQuestions(on) {
      if (sendBtn) sendBtn.disabled = on;
      document.querySelectorAll('.ai-quick-q, [data-ai-prompt]').forEach(function (b) { b.disabled = on; });
    }
    lockQuestions(true);

    state.chatHistory.push({ role: 'user', text: clean });
    if (state.chatHistory.length > 30) state.chatHistory = state.chatHistory.slice(-30);
    saveState();
    renderChat();

    try {
      var aiResponse = await callGeminiDirect(clean);

      var elapsedMs = Date.now() - startedAt;
      if (elapsedMs < 800) {
        await new Promise(function (r) { setTimeout(r, 800 - elapsedMs); });
      }

      var replyText = '';
      var actionsToRun = [];
      var followUpChips = [];
      var isFallback = false;
      var retryPrompt = null;
      var errStatus = null;

      if (aiResponse && aiResponse.ok && aiResponse.reply) {
        replyText = aiResponse.reply;
        actionsToRun = aiResponse.autoActions || [];
        followUpChips = aiResponse.followUpChips || [];
        if (connBadge) {
          connBadge.title = 'מחובר חי ל-Gemini 3 Flash';
          connBadge.innerHTML = '<span class="w-1.5 h-1.5 rounded-full bg-emerald-400 live-dot"></span> ד״ר Gemini AI חי ✓';
        }
      } else {
        isFallback = true;
        errStatus = aiResponse ? aiResponse.errorStatus : 'offline';
        if (connBadge) {
          connBadge.title = 'פרטי חיבור: ' + errStatus + (aiResponse && aiResponse.errorDetail ? (' — ' + aiResponse.errorDetail) : '');
          connBadge.innerHTML = '<span class="w-1.5 h-1.5 rounded-full bg-amber-400 live-dot"></span> ' + ((errStatus == 400 || errStatus == 401 || errStatus == 403) ? 'מפתח לא תקין (' + errStatus + ')' : 'אופליין (' + errStatus + ')');
        }
        var localRes = runSmartDoctorClinicalEngine(clean);
        replyText = (localRes && localRes.reply) ? localRes.reply : 'אני כאן — תכתוב לי משפט קצר על מה שקרה או איזה כדור/מזון מעורב ואעזור מיד.';
        actionsToRun = localRes.autoActions || [];
        followUpChips = localRes.followUpChips || [];
        retryPrompt = clean;
      }

      var syncedNotes = [];
      actionsToRun.forEach(function (act) {
        var note = executeAssistantAction(act, true);
        if (note) syncedNotes.push(note);
      });

      state.chatHistory.push({
        role: 'bot',
        text: String(replyText || 'אני כאן — נסה לנסח בקצרה את השאלה ואענה מיד.'),
        syncedNotes: syncedNotes,
        followUpChips: followUpChips,
        isFallback: isFallback,
        errorStatus: errStatus,
        retryPrompt: retryPrompt
      });
    } catch (err) {
      var emergencyRes = runSmartDoctorClinicalEngine(clean);
      state.chatHistory.push({
        role: 'bot',
        text: (emergencyRes && emergencyRes.reply) ? emergencyRes.reply : 'קרתה שגיאה רגעית — נסה לשלוח שוב את השאלה.',
        followUpChips: (emergencyRes && emergencyRes.followUpChips) ? emergencyRes.followUpChips : [],
        isFallback: true,
        errorStatus: 'error',
        retryPrompt: clean
      });
    } finally {
      clearInterval(thinkingIntervalId);
      isAssistantLoading = false;
      lockQuestions(false);
      playChime('tap');
      saveState();
      renderAll();
    }
  }

  /* ======================================================================
     15. NAVIGATION, THEME & MASTER RENDER
     ====================================================================== */
  // Until the user picks a theme by hand, follow the phone's light/dark setting.
  var systemDarkQuery = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
  if (systemDarkQuery && systemDarkQuery.addEventListener) {
    systemDarkQuery.addEventListener('change', function () { if (state && !state.themeMode) applyThemeAndSoundIcons(); });
  }
  window.__ltSetThemeManually = function (dark) { state.darkTheme = !!dark; state.themeMode = 'manual'; };

  function applyThemeAndSoundIcons() {
    if (!state.themeMode && systemDarkQuery) state.darkTheme = systemDarkQuery.matches;
    // body.lt carries the look; these two classes only choose its colours.
    document.body.classList.toggle('dark-theme', !!state.darkTheme);
    document.body.classList.toggle('day-scene', !state.darkTheme);
    var metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute('content', state.darkTheme ? '#1B1245' : '#F5F1FF');
    var thBtn = document.getElementById('themeToggleBtn');
    var snBtn = document.getElementById('soundToggleBtn');
    if (thBtn) {
      thBtn.setAttribute('aria-pressed', state.darkTheme ? 'true' : 'false');
      thBtn.innerHTML = state.darkTheme
        ? '<svg viewBox="0 0 24 24" class="w-[17px] h-[17px]" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32l1.41 1.41M2 12h2m16 0h2M4.93 19.07l1.41-1.41m11.32-11.32l1.41-1.41"/></svg>'
        : '<svg viewBox="0 0 24 24" class="w-[17px] h-[17px]" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>';
    }
    if (snBtn) {
      snBtn.setAttribute('aria-pressed', state.soundEnabled ? 'true' : 'false');
      snBtn.innerHTML = state.soundEnabled
        ? '<svg viewBox="0 0 24 24" class="w-[17px] h-[17px]" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>'
        : '<svg viewBox="0 0 24 24" class="w-[17px] h-[17px]" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>';
    }
  }

  var KNOWN_TABS = ['today', 'protocol', 'recipes', 'settings', 'config', 'matrix', 'reminders', 'assistant'];
  window.addEventListener('popstate', function (ev) {
    var t = (ev.state && ev.state.ltTab) || (location.hash || '').replace('#', '') || 'today';
    if (KNOWN_TABS.indexOf(t) === -1) t = 'today';
    switchTab.__fromHistory = true;
    try { switchTab(t); } finally { switchTab.__fromHistory = false; }
  });

  function switchTab(tabName) {
    if (window.LTBoard) window.LTBoard.refold(document.getElementById('homeBoard'));
    if (KNOWN_TABS.indexOf(tabName) === -1) tabName = 'today';
    state.activeTab = tabName;
    document.querySelectorAll('.tab-panel').forEach(function (p) {
      var show = p.id === 'tab-' + tabName;
      p.classList.toggle('hidden', !show);
      p.style.display = show ? '' : 'none';
    });
    document.querySelectorAll('.tab-btn').forEach(function (b) {
      var active = b.getAttribute('data-tab') === tabName;
      b.classList.toggle('active', active);
      if (active) {
        b.classList.remove('tray-elevated');
        try { b.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' }); } catch (e) { ltWarn(e); }
      } else {
        b.classList.add('tray-elevated');
      }
    });
    var inBottomNav = false;
    document.querySelectorAll('#bottomNav .bnav-btn[data-tab]').forEach(function (b) {
      var active = b.getAttribute('data-tab') === tabName;
      if (active) inBottomNav = true;
      b.classList.toggle('active', active);
      if (active) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    });
    var moreBtn = document.getElementById('bnavMoreBtn');
    if (moreBtn) moreBtn.classList.toggle('active', !inBottomNav);
    document.querySelectorAll('#sideNavDrawer .tab-btn').forEach(function (b) {
      if (b.getAttribute('data-tab') === tabName) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    });
    // Device back button: every tab change is a history step.
    if (!switchTab.__fromHistory && window.history && history.pushState) {
      try {
        if (!history.state || history.state.ltTab !== tabName) history.pushState({ ltTab: tabName }, '', '#' + tabName);
      } catch (e) { ltWarn(e); }
    }
    if (typeof window.closeSideNav === 'function') window.closeSideNav();
    if (typeof window.syncSideNavUI === 'function') window.syncSideNavUI(tabName);
    saveLocalUiOnly();
    renderAll();
    if (window.LTMotion) window.LTMotion.enter(tabName);
    try { window.scrollTo({ top: 0, behavior: 'smooth' }); } catch (e) { window.scrollTo(0, 0); }
  }

  var TAB_RENDERERS = {
    today: [renderDayAndWaterRow, renderPillTray, renderStations],
    protocol: [renderProtocolTab, renderAdherenceCalendar],
    recipes: [renderRecipesTab, renderShoppingList],
    settings: [renderSettingsAndCharts],
    config: [renderSettingsAndCharts],
    matrix: [renderMatrixTab],
    reminders: [renderRemindersTab],
    assistant: [renderChat]
  };
  function renderAll() {
    applyCustomScheduleToProtocol();
    applyThemeAndSoundIcons();
    renderHeaderAndHomeHero();
    renderMissedAlertBanner();
    // Only the open tab is drawn. switchTab() calls renderAll(), so every other tab is drawn fresh when it is opened.
    (TAB_RENDERERS[state.activeTab] || TAB_RENDERERS.today).forEach(function (draw) { draw(); });
    if (typeof renderYairLoveNote === 'function') renderYairLoveNote();
  }

  window.__reloadStateFromStorageAndRender = function () {
    try {
      var keepTab = (state && state.activeTab) ? state.activeTab : 'today';
      var ilNow = typeof getIsraelTimeInfo === 'function' ? getIsraelTimeInfo() : null;
      if (typeof loadCustomSupplementsIntoProtocol === 'function') loadCustomSupplementsIntoProtocol();
      var keepSearch = state ? state.recipeSearch : '', keepFilter = state ? state.recipeFilter : 'all';
      var keepDay = state ? state.selectedDayIndex : null;
      loadState();
      if (state) {
        state.recipeSearch = keepSearch || '';
        state.recipeFilter = keepFilter || 'all';
        state.activeTab = keepTab;
        state.selectedDayIndex = typeof keepDay === 'number' && shownToday === ilNow.dateKey ? keepDay : ilNow.dayIndex;
      }
      if (typeof window.__reloadScannedLabsFromStorage === 'function') window.__reloadScannedLabsFromStorage();
      renderAll();
    } catch (e) { ltWarn(e); }
  };



  // ====================================================================
  // VITAMIN EDITOR ACTIONS & CLEAN HOME MODE TOGGLE
  // ====================================================================
  (function initVitaminEditorAndHomeMode() {
    var toggleDetailBtn = document.getElementById('toggleHomeDetailBtn');
    var toggleDetailLabel = document.getElementById('toggleHomeDetailLabel');
    var tabTodayEl = document.getElementById('tab-today');

    if (toggleDetailBtn && tabTodayEl) {
      toggleDetailBtn.addEventListener('click', function () {
        var isCleanNow = tabTodayEl.classList.toggle('home-clean-mode');
        if (toggleDetailLabel) {
          toggleDetailLabel.textContent = isCleanNow ? 'הציגי פירוט מלא' : 'תצוגה נקייה';
        }
      });
    }
  })();

  // ====================================================================
  // YAIR PERSONAL DAILY NOTE & LIVE COFFEE COUNTDOWN SYNC
  // ====================================================================
  function renderYairLoveNote() {
    var banner = document.getElementById('yairLoveNoteBanner');
    var textEl = document.getElementById('yairLoveNoteText');
    var metaEl = document.getElementById('yairNoteTimeMeta');
    var inp = document.getElementById('yairNoteInput');
    var note = (state && typeof state.yairDailyNote === 'string') ? state.yairDailyNote.trim() : '';

    if (inp && document.activeElement !== inp) {
      inp.value = note;
    }
    if (!banner || !textEl) return;
    if (!note) {
      banner.classList.add('hidden');
      return;
    }
    banner.classList.add('hidden');
  }

  (function initYairNoteEditor() {
    var sendPushBtn = document.getElementById('sendYairPushBtn');
    var saveBtn = document.getElementById('saveYairNoteBtn');
    var clearBtn = document.getElementById('clearYairNoteBtn');
    var inp = document.getElementById('yairNoteInput');

    if (sendPushBtn && inp) {
      sendPushBtn.addEventListener('click', async function () {
        var val = (inp.value || '').trim();
        if (!val) {
          if (typeof showToast === 'function') showToast('כתוב קודם הודעה לשליחה');
          return;
        }
        var titleInp = document.getElementById('yairPushTitleInput');
        var customTitle = (titleInp && titleInp.value ? titleInp.value : '').trim() || 'LIOR TRAY ✨';

        if (!window.location || !/^https?:/.test(window.location.protocol)) {
          if (typeof showToast === 'function') showToast('שליחת התראה חיה פועלת באתר lior-tray.vercel.app');
          return;
        }

        sendPushBtn.disabled = true;
        var origLabel = sendPushBtn.innerHTML;
        sendPushBtn.textContent = 'שולח התראה...';
        try {
          var res = await fetch('/api/cron', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ title: customTitle, body: val })
          });
          var data = await res.json().catch(function () { return {}; });
          if (res.ok && data.ok) {
            inp.value = '';
            if (typeof showToast === 'function') showToast('ההתראה נשלחה לטלפון ✓');
          } else {
            if (typeof showToast === 'function') showToast('שגיאה בשליחת ההתראה — בדוק ש-cron.js המעודכן הועלה');
          }
        } catch (e) {
          if (typeof showToast === 'function') showToast('שגיאת חיבור בשליחת ההתראה');
        } finally {
          sendPushBtn.disabled = false;
          sendPushBtn.innerHTML = origLabel;
        }
      });
    }

    if (saveBtn && inp) {
      saveBtn.addEventListener('click', function () {
        var val = (inp.value || '').trim();
        state.yairDailyNote = val;
        state.yairDailyNoteTime = val ? new Date().toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' }) : '';
        saveState();
        renderYairLoveNote();
        if (typeof showToast === 'function') {
          showToast(val ? 'ההודעה נשמרה ותופיע אצל ליאור במסך הבית ❤️' : 'ההודעה נוקתה');
        }
      });
    }
    if (clearBtn && inp) {
      clearBtn.addEventListener('click', function () {
        inp.value = '';
        state.yairDailyNote = '';
        state.yairDailyNoteTime = '';
        saveState();
        renderYairLoveNote();
        if (typeof showToast === 'function') showToast('ההודעה הוסרה ממסך הבית');
      });
    }
  })();


  (function initPillQuickFilters() {
    var bar = document.getElementById('pillQuickFilterBar');
    if (!bar) return;
    bar.querySelectorAll('.pill-qf-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        activePillQuickFilter = btn.getAttribute('data-pill-filter') || 'all';
        bar.querySelectorAll('.pill-qf-btn').forEach(function (b) {
          b.classList.toggle('active', b === btn);
        });
        renderPillTray();
      });
    });
  })();


  // ====================================================================
  // DAILY SYMPTOM, ENERGY & SLEEP CHECK-IN CONTROLLER
  // ====================================================================
  (function initDailySymptomTracker() {
    var row = document.getElementById('dailySymptomChipsRow');
    if (!row) return;

    function refreshSymptomUI() {
      if (typeof state === 'undefined' || !state.days) return;
      var dObj = state.days[state.selectedDayIndex] || {};
      var activeTags = Array.isArray(dObj.symptomTags) ? dObj.symptomTags : [];
      row.querySelectorAll('.symptom-tag-btn').forEach(function (btn) {
        var tag = btn.getAttribute('data-symptom');
        btn.classList.toggle('active', activeTags.indexOf(tag) !== -1);
      });
    }

    row.querySelectorAll('.symptom-tag-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var tag = btn.getAttribute('data-symptom');
        if (!state.days[state.selectedDayIndex]) state.days[state.selectedDayIndex] = createEmptyDay();
        var dObj = state.days[state.selectedDayIndex];
        if (!Array.isArray(dObj.symptomTags)) dObj.symptomTags = [];
        var idx = dObj.symptomTags.indexOf(tag);
        if (idx === -1) dObj.symptomTags.push(tag);
        else dObj.symptomTags.splice(idx, 1);
        saveState();
        refreshSymptomUI();
      });
    });

    // Keep synced when switching weekday or rendering
    var origRenderDay = window.renderDayAndWaterRow;
    document.getElementById('weekdayButtonsRow') && document.getElementById('weekdayButtonsRow').addEventListener('click', function () {
      setTimeout(refreshSymptomUI, 40);
    });
    refreshSymptomUI();
  })();


  // ====================================================================
  // SMART VITAMIN & SCHEDULE MODAL + LIVE CLINICAL CONFLICT ENGINE
  // ====================================================================
  function analyzeProtocolInteractions(list) {
    var findings = [];
    var iron = null, zinc = null, mag = null, d3 = null, b12 = null, prob = null;

    list.forEach(function (s) {
      var name = String(s.shortName || '').toLowerCase();
      var id = String(s.id || '');
      var mins = parseTimeToMinutesSafe(s.dueTimeStr);
      var entry = { item: s, mins: mins };
      if (id === 'supp_iron' || name.indexOf('ברזל') !== -1 || name.indexOf('iron') !== -1) iron = entry;
      if (id === 'supp_zinc' || name.indexOf('אבץ') !== -1 || name.indexOf('zinc') !== -1) zinc = entry;
      if (id === 'supp_magnesium' || name.indexOf('מגנזיום') !== -1 || name.indexOf('magnesium') !== -1) mag = entry;
      if (id === 'supp_d3' || name.indexOf('d3') !== -1 || name.indexOf('ויטמין d') !== -1) d3 = entry;
      if (id === 'supp_b12' || name.indexOf('b12') !== -1) b12 = entry;
      if (id === 'supp_probiotic' || name.indexOf('פרוביוט') !== -1) prob = entry;
    });

    // 1. Iron vs Zinc (< 120 min) — Major absorption conflict
    if (iron && zinc) {
      var diffIZ = Math.abs(iron.mins - zinc.mins);
      if (diffIZ < 120) {
        findings.push({
          severity: 'danger',
          text: 'התנגשות ספיגה: ברזל ואבץ צמודים מדי (' + diffIZ + ' דק׳). יש להפריד לפחות שעתיים.',
          fix: function () {
            zinc.item.dueTimeStr = '20:00';
            zinc.item.dueMinutes = 20 * 60;
          }
        });
      }
    }

    // 2. Zinc vs Magnesium (< 120 min) — Competition on absorption
    if (zinc && mag) {
      var diffZM = Math.abs(zinc.mins - mag.mins);
      if (diffZM < 120) {
        findings.push({
          severity: 'warn',
          text: 'המלצת הפרדה: אבץ ומגנזיום בהפרש של ' + diffZM + ' דק׳ — עדיף לפחות שעתיים (למשל 20:00 ו-22:00).',
          fix: function () {
            mag.item.dueTimeStr = '22:00';
            mag.item.dueMinutes = 22 * 60;
          }
        });
      }
    }

    // 3. Iron vs B12 (< 60 min)
    if (iron && b12) {
      var diffIB = Math.abs(iron.mins - b12.mins);
      if (diffIB < 60) {
        findings.push({
          severity: 'warn',
          text: 'המלצה: עדיף להפריד ברזל מ-B12 לפחות שעה (ברזל על קיבה ריקה ו-B12 בארוחה).',
          fix: function () {
            var newM = Math.min(23 * 60, iron.mins + 90);
            var hh = String(Math.floor(newM / 60)).padStart(2, '0');
            var mm = String(newM % 60).padStart(2, '0');
            b12.item.dueTimeStr = hh + ':' + mm;
            b12.item.dueMinutes = newM;
          }
        });
      }
    }

    // 4. Iron taken late evening (>= 18:00)
    if (iron && iron.mins >= 18 * 60) {
      findings.push({
        severity: 'warn',
        text: 'המלצה: ברזל נספג משמעותית טוב יותר בבוקר על קיבה ריקה (הפצידין נמוך בבוקר).',
        fix: function () {
          iron.item.dueTimeStr = '07:00';
          iron.item.dueMinutes = 7 * 60;
        }
      });
    }

    // 5. Vitamin D3 taken late evening (>= 20:00)
    if (d3 && d3.mins >= 20 * 60) {
      findings.push({
        severity: 'warn',
        text: 'המלצה: ויטמין D3 בערב עלול להפריע לשינה — עדיף בצהריים עם ארוחה שומנית.',
        fix: function () {
          d3.item.dueTimeStr = '14:00';
          d3.item.dueMinutes = 14 * 60;
        }
      });
    }

    // 6. Magnesium taken in morning (< 17:00)
    if (mag && mag.mins < 17 * 60) {
      findings.push({
        severity: 'warn',
        text: 'המלצה: מגנזיום עדיף בערב (שעה לפני שינה) לשיפור שינה והרפיית שרירים.',
        fix: function () {
          mag.item.dueTimeStr = '22:00';
          mag.item.dueMinutes = 22 * 60;
        }
      });
    }

    // 7. Exact same time check for any other pairs (except D3+B12 or D3+Probiotic)
    for (var i = 0; i < list.length; i++) {
      for (var j = i + 1; j < list.length; j++) {
        var a = list[i], b = list[j];
        if (a.dueTimeStr && a.dueTimeStr === b.dueTimeStr) {
          var pairIds = [a.id, b.id].sort().join('+');
          if (pairIds === 'supp_b12+supp_d3' || pairIds === 'supp_d3+supp_probiotic') continue;
          if (pairIds === 'supp_iron+supp_zinc' || pairIds === 'supp_magnesium+supp_zinc' || pairIds === 'supp_b12+supp_iron') continue;
          findings.push({
            severity: 'warn',
            text: 'שים לב: "' + a.shortName + '" ו-"' + b.shortName + '" נקבעו לאותה שעה (' + a.dueTimeStr + ').',
            fix: null
          });
        }
      }
    }

    return findings;
  }

  function renderSmartClinicalStatus() {
    var box = document.getElementById('smartClinicalBox');
    var titleEl = document.getElementById('smartClinicalTitle');
    var itemsEl = document.getElementById('smartClinicalItems');
    var fixBtn = document.getElementById('smartAutoFixBtn');
    if (!box || !titleEl || !itemsEl) return;

    var findings = analyzeProtocolInteractions(supplementsData);
    box.classList.remove('smart-clinical-ok', 'smart-clinical-warn', 'smart-clinical-danger');

    if (findings.length === 0) {
      box.classList.add('smart-clinical-ok');
      titleEl.textContent = '✓ הפרוטוקול מאושר ומאוזן קלינית';
      itemsEl.innerHTML = '<div>אין התנגשויות ספיגה בין התוספים והשעות שבחרת.</div>';
      if (fixBtn) fixBtn.classList.add('hidden');
      return;
    }

    var hasDanger = findings.some(function (f) { return f.severity === 'danger'; });
    box.classList.add(hasDanger ? 'smart-clinical-danger' : 'smart-clinical-warn');
    titleEl.textContent = hasDanger
      ? '⚠️ נמצאה התנגשות ספיגה (' + findings.length + ')'
      : '💡 המלצה לשיפור הספיגה (' + findings.length + ')';

    itemsEl.innerHTML = findings.map(function (f) {
      return '<div>• ' + f.text + '</div>';
    }).join('');

    var hasFix = findings.some(function (f) { return typeof f.fix === 'function'; });
    if (fixBtn) {
      fixBtn.classList.toggle('hidden', !hasFix);
      fixBtn.onclick = function () {
        findings.forEach(function (f) {
          if (typeof f.fix === 'function') f.fix();
        });
        persistCustomSupplements();
        renderSmartVitModalList();
        renderSmartClinicalStatus();
        renderAll();
        if (typeof showToast === 'function') showToast('השעות תוקנו אוטומטית לפי ההמלצה הקלינית ✓');
      };
    }
  }

  function renderSmartVitModalList() {
    var listEl = document.getElementById('smartVitList');
    if (!listEl) return;
    listEl.innerHTML = '';

    supplementsData.forEach(function (s, idx) {
      var card = document.createElement('div');
      card.className = 'sm-vit-card space-y-2.5';
      card.innerHTML =
        '<div class="sm-vit-main-row">' +
          '<div class="min-w-0 flex-1">' +
            '<div class="text-xs sm:text-sm font-black wrap-text">' + (s.shortName || '') + '</div>' +
            '<div class="text-[11px] text-[var(--text-muted)] wrap-text">' + (s.dose || '') + '</div>' +
          '</div>' +
          '<input type="time" class="input-base sm-vit-time-inp" value="' + (s.dueTimeStr || '08:00') + '" aria-label="שעת נטילה" />' +
          '<button type="button" class="sm-vit-edit-btn" title="ערוך שם, מינון או הסר">' +
            '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>' +
          '</button>' +
        '</div>' +
        '<div class="sm-vit-details hidden pt-2.5 border-t border-[var(--border-subtle)] space-y-2">' +
          '<div class="grid grid-cols-1 sm:grid-cols-2 gap-2">' +
            '<input type="text" class="input-base text-xs py-1.5 px-2.5 sm-d-name" placeholder="שם התוסף" />' +
            '<input type="text" class="input-base text-xs py-1.5 px-2.5 sm-d-dose" placeholder="מינון" />' +
          '</div>' +
          '<input type="text" class="input-base w-full text-xs py-1.5 px-2.5 sm-d-rule" placeholder="הנחיה קצרה" />' +
          '<div class="flex items-center justify-between pt-0.5">' +
            '<button type="button" class="vit-del-btn sm-d-del">הסר תוסף</button>' +
            '<button type="button" class="vit-save-btn sm-d-apply">' + ltIcon('check') + '<span>עדכון פרטים</span></button>' +
          '</div>' +
        '</div>';

      var timeInp = card.querySelector('.sm-vit-time-inp');
      var editBtn = card.querySelector('.sm-vit-edit-btn');
      var detailsBox = card.querySelector('.sm-vit-details');
      var dName = card.querySelector('.sm-d-name');
      var dDose = card.querySelector('.sm-d-dose');
      var dRule = card.querySelector('.sm-d-rule');
      dName.value = s.shortName || '';
      dDose.value = s.dose || '';
      dRule.value = s.shortRule || '';

      timeInp.addEventListener('change', function () {
        s.dueTimeStr = timeInp.value || s.dueTimeStr;
        s.dueMinutes = parseTimeToMinutesSafe(s.dueTimeStr);
        persistCustomSupplements();
        renderSmartClinicalStatus();
        renderAll();
      });

      editBtn.addEventListener('click', function () {
        detailsBox.classList.toggle('hidden');
      });

      card.querySelector('.sm-d-apply').addEventListener('click', function () {
        s.shortName = (dName.value || '').trim() || s.shortName;
        s.dose = (dDose.value || '').trim() || s.dose;
        s.shortRule = (dRule.value || '').trim();
        persistCustomSupplements();
        renderSmartVitModalList();
        renderSmartClinicalStatus();
        renderAll();
        if (typeof showToast === 'function') showToast('הפרטים עודכנו ✓');
      });

      card.querySelector('.sm-d-del').addEventListener('click', function () {
        if (supplementsData.length <= 1) {
          if (typeof showToast === 'function') showToast('חייב להישאר לפחות תוסף אחד.');
          return;
        }
        supplementsData.splice(idx, 1);
        persistCustomSupplements();
        renderSmartVitModalList();
        renderSmartClinicalStatus();
        renderAll();
      });

      listEl.appendChild(card);
    });
  }

  function openSmartVitModal() {
    var modal = document.getElementById('smartVitModal');
    if (!modal) return;
    renderSmartVitModalList();
    renderSmartClinicalStatus();
    modal.classList.remove('hidden');
    document.body.classList.add('drawer-open');
  }

  function closeSmartVitModal() {
    var modal = document.getElementById('smartVitModal');
    if (!modal) return;
    modal.classList.add('hidden');
    document.body.classList.remove('drawer-open');
  }

  (function bindSmartVitModal() {
    var modal = document.getElementById('smartVitModal');
    var closeBtn = document.getElementById('closeSmartVitModalBtn');
    var approveBtn = document.getElementById('smApproveAndSaveBtn');
    var resetBtn = document.getElementById('smResetDefaultsBtn');
    var fromSettingsBtn = document.getElementById('openSmartEditorFromSettingsBtn');
    var openEditHomeBtn = document.getElementById('openVitaminEditorBtn');
    var toggleAddBtn = document.getElementById('toggleAddVitFormBtn');
    var addForm = document.getElementById('smartAddVitForm');
    var cancelAddBtn = document.getElementById('smCancelAddBtn');
    var confirmAddBtn = document.getElementById('smConfirmAddBtn');

    if (fromSettingsBtn) fromSettingsBtn.addEventListener('click', openSmartVitModal);
    if (openEditHomeBtn) openEditHomeBtn.addEventListener('click', openSmartVitModal);

    if (closeBtn) closeBtn.addEventListener('click', closeSmartVitModal);
    if (modal) {
      modal.addEventListener('click', function (e) {
        if (e.target === modal) closeSmartVitModal();
      });
    }
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && modal && !modal.classList.contains('hidden')) closeSmartVitModal();
    });

    if (toggleAddBtn && addForm) {
      toggleAddBtn.addEventListener('click', function () {
        addForm.classList.toggle('hidden');
      });
    }
    if (cancelAddBtn && addForm) {
      cancelAddBtn.addEventListener('click', function () {
        addForm.classList.add('hidden');
      });
    }
    if (confirmAddBtn && addForm) {
      confirmAddBtn.addEventListener('click', function () {
        var n = (document.getElementById('smNewName').value || '').trim();
        if (!n) {
          if (typeof showToast === 'function') showToast('יש להזין שם תוסף');
          return;
        }
        var d = (document.getElementById('smNewDose').value || '').trim() || 'כמוסה 1';
        var t = (document.getElementById('smNewTime').value || '13:00').trim();
        var r = (document.getElementById('smNewRule').value || '').trim() || 'לפי ההנחיה האישית.';
        var newId = 'supp_custom_' + Date.now();
        supplementsData.push({
          id: newId,
          shortName: n,
          brand: 'תוסף אישי',
          dose: d,
          dueTimeStr: t,
          dueMinutes: parseTimeToMinutesSafe(t),
          icon: '💊',
          accentHex: '#6D28D9',
          darkAccentHex: '#A78BFA',
          badgeBg: 'pill-icon-tile',
          keyTags: ['תוסף אישי', t],
          shortRule: r,
          why: 'תוסף מותאם אישית.',
          bottleSize: 60
        });
        if (state && state.pillInventory) state.pillInventory[newId] = 30;
        document.getElementById('smNewName').value = '';
        document.getElementById('smNewDose').value = '';
        document.getElementById('smNewRule').value = '';
        addForm.classList.add('hidden');
        persistCustomSupplements();
        saveState();
        renderSmartVitModalList();
        renderSmartClinicalStatus();
        renderAll();
      });
    }

    if (resetBtn) {
      resetBtn.addEventListener('click', function () {
        supplementsData.length = 0;
        DEFAULT_SUPPLEMENTS_SNAPSHOT.forEach(function (orig) {
          supplementsData.push(JSON.parse(JSON.stringify(orig)));
        });
        persistCustomSupplements();
        renderSmartVitModalList();
        renderSmartClinicalStatus();
        renderAll();
        if (typeof showToast === 'function') showToast('ברירת המחדל שוחזרה ✓');
      });
    }

    if (approveBtn) {
      approveBtn.addEventListener('click', function () {
        persistCustomSupplements();
        saveState();
        renderAll();
        var findings = analyzeProtocolInteractions(supplementsData);
        closeSmartVitModal();
        if (typeof showToast === 'function') {
          showToast(findings.length === 0
            ? '✓ הפרוטוקול אושר ונשמר — אין התנגשויות'
            : 'השינויים נשמרו (שימי לב להמלצת ההפרדה)');
        }
      });
    }
  })();

  // ====================================================================
  // ZERO-ERROR 113+ BIOMARKER PDF / IMAGE / TEXT BLOOD LAB SCANNER
  // ====================================================================
  (function initLiorBloodLabScanner() {
    if (window.pdfjsLib && window.pdfjsLib.GlobalWorkerOptions) {
      window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
    }

    function setScanningStatus(msg) {
      var strip = document.getElementById('ltScanStatusStrip');
      if (!strip) return;
      if (!msg) {
        strip.classList.add('hidden');
        strip.textContent = '';
      } else {
        strip.classList.remove('hidden');
        strip.textContent = msg;
      }
    }

var BIOMARKERS = [
    // === A. COMPLETE BLOOD COUNT & DIFFERENTIAL (ספירת דם מלאה) ===
    { key: 'wbc', name: 'כדוריות לבנות (WBC)', cat: 'ספירת דם מלאה', unit: 'K/µL', min: 4.0, optMin: 4.5, optMax: 10.5, max: 10.8, direction: 'range', explain: 'תאי מערכת החיסון — עולים בזיהום או דלקת', aliases: [/\bWBC\b/i, /\bLEUKOCYTES\b/i, /כדוריות\s*לבנות/] },
    { key: 'rbc', name: 'כדוריות אדומות (RBC)', cat: 'ספירת דם מלאה', unit: 'M/µL', min: 3.9, optMin: 4.1, optMax: 5.3, max: 5.5, direction: 'range', explain: 'נושאות חמצן בדם מהריאות לרקמות', aliases: [/\bRBC\b/i, /\bERYTHROCYTES\b/i, /כדוריות\s*אדומות/] },
    { key: 'hba1c', name: 'המוגלובין מסוכרר (HbA1c)', cat: 'סוכר וכליות', unit: '%', min: 0, optMin: 0, optMax: 5.6, max: 5.7, direction: 'low_good', explain: 'ממוצע רמות הסוכר בדם ב-3 החודשים האחרונים', aliases: [/\bHBA1C\b/i, /HEMOGLOBIN\s*A1C/i, /\bA1C\b/i] },
    { key: 'hgb', name: 'המוגלובין (HB / HGB)', cat: 'ספירת דם מלאה', unit: 'g/dL', min: 11.7, optMin: 12.2, optMax: 15.5, max: 16.0, direction: 'range', explain: 'החלבון קושר החמצן — מדד מרכזי לאנמיה', aliases: [/\bHEMOGLOBIN\b/i, /\bHGB\b/i, /\bHB\b/i, /המוגלובין/] },
    { key: 'hct', name: 'המטוקריט (HCT)', cat: 'ספירת דם מלאה', unit: '%', min: 35.0, optMin: 36.0, optMax: 46.0, max: 47.0, direction: 'range', explain: 'אחוז נפח כדוריות הדם האדומות בדם', aliases: [/\bHCT\b/i, /\bHEMATOCRIT\b/i, /המטוקריט/] },
    { key: 'mcv', name: 'נפח כדורית ממוצע (MCV)', cat: 'ספירת דם מלאה', unit: 'fL', min: 79.0, optMin: 82.0, optMax: 95.0, max: 98.0, direction: 'range', explain: 'גודל כדורית אדומה — נמוך בחוסר ברזל, גבוה בחוסר B12/פולאט', aliases: [/\bMCV\b/i] },
    { key: 'mchc', name: 'ריכוז המוגלובין (MCHC)', cat: 'ספירת דם מלאה', unit: 'g/dL', min: 31.5, optMin: 32.0, optMax: 35.5, max: 36.5, direction: 'range', explain: 'צפיפות ההמוגלובין בתוך הכדורית האדומה', aliases: [/\bMCHC\b/i, /\bCHCM\b/i] },
    { key: 'mch', name: 'המוגלובין לכדורית (MCH)', cat: 'ספירת דם מלאה', unit: 'pg', min: 26.0, optMin: 27.0, optMax: 33.0, max: 34.0, direction: 'range', explain: 'כמות ההמוגלובין הממוצעת בכל כדורית אדומה', aliases: [/\bMCH\b/i] },
    { key: 'rdw', name: 'שונות גודל כדוריות (RDW)', cat: 'ספירת דם מלאה', unit: '%', min: 11.5, optMin: 11.5, optMax: 14.5, max: 15.0, direction: 'range', explain: 'פער בגדלי הכדוריות — עולה מוקדם בחוסר ברזל או B12', aliases: [/\bRDW(?:[\-\s]?(?:CV|SD))?\b/i] },
    { key: 'hdw', name: 'שונות המוגלובין (HDW)', cat: 'ספירת דם מלאה', unit: 'g/dL', min: 2.2, optMin: 2.2, optMax: 3.2, max: 3.4, direction: 'range', explain: 'שונות בריכוז ההמוגלובין בין כדוריות', aliases: [/\bHDW\b/i] },
    { key: 'plt', name: 'טסיות דם (PLT)', cat: 'ספירת דם מלאה', unit: 'K/µL', min: 150, optMin: 160, optMax: 400, max: 450, direction: 'range', explain: 'אחראיות על קרישת הדם התקינה', aliases: [/\bPLATELETS\b/i, /\bPLT\b/i, /טסיות/] },
    { key: 'mpv', name: 'נפח טסית ממוצע (MPV)', cat: 'ספירת דם מלאה', unit: 'fL', min: 7.0, optMin: 7.4, optMax: 12.2, max: 12.8, direction: 'range', explain: 'גודל ממוצע של טסיות הדם ופעילות מח העצם', aliases: [/\bMPV\b/i] },
    { key: 'pdw', name: 'שונות טסיות (PDW)', cat: 'ספירת דם מלאה', unit: '%', min: 9.0, optMin: 9.5, optMax: 17.0, max: 18.0, direction: 'range', explain: 'שונות בגודל טסיות הדם', aliases: [/\bPDW\b/i] },
    { key: 'pct', name: 'פלטלטקריט (PCT)', cat: 'ספירת דם מלאה', unit: '%', min: 0.15, optMin: 0.17, optMax: 0.38, max: 0.42, direction: 'range', explain: 'נפח כולל של טסיות הדם', aliases: [/\bPCT\b/i] },
    { key: 'neut_abs', name: 'נויטרופילים מוחלט (NEUT.abs)', cat: 'ספירת דם מלאה', unit: 'K/µL', min: 1.8, optMin: 2.0, optMax: 7.5, max: 7.7, direction: 'range', explain: 'קו ההגנה הראשון נגד זיהומים חיידקיים', aliases: [/NEUT[\.\s\-]*ABS/i, /NEUT#/i, /NEUTROPHILS[\.\s\-]*ABS/i] },
    { key: 'lymp_abs', name: 'לימפוציטים מוחלט (LYMP.abs)', cat: 'ספירת דם מלאה', unit: 'K/µL', min: 1.0, optMin: 1.2, optMax: 4.5, max: 4.8, direction: 'range', explain: 'תאי חיסון מרכזיים מול נגיפים (וירוסים)', aliases: [/LYMP?H?[\.\s\-]*ABS/i, /LYMP?#/i, /LYMPHOCYTES[\.\s\-]*ABS/i] },
    { key: 'mono_abs', name: 'מונוציטים מוחלט (MONO.abs)', cat: 'ספירת דם מלאה', unit: 'K/µL', min: 0.1, optMin: 0.2, optMax: 0.9, max: 1.1, direction: 'range', explain: 'תאי פינוי דלקת ושיקום רקמות', aliases: [/MONO[\.\s\-]*ABS/i, /MONO#/i, /MONOCYTES[\.\s\-]*ABS/i] },
    { key: 'eos_abs', name: 'אאוזינופילים מוחלט (EOS.abs)', cat: 'ספירת דם מלאה', unit: 'K/µL', min: 0.0, optMin: 0.0, optMax: 0.5, max: 0.6, direction: 'low_good', explain: 'עולים בעיקר באלרגיות או רגישות (ערך 0.0 תקין)', aliases: [/EOS[\.\s\-]*ABS/i, /EOS#/i, /EOSINOPHILS[\.\s\-]*ABS/i] },
    { key: 'baso_abs', name: 'בזופילים מוחלט (BASO.abs)', cat: 'ספירת דם מלאה', unit: 'K/µL', min: 0.0, optMin: 0.0, optMax: 0.2, max: 0.2, direction: 'low_good', explain: 'תאים מעורבים בתגובות אלרגיות (ערך 0.0 תקין)', aliases: [/BASO[\.\s\-]*ABS/i, /BASO#/i, /BASOPHILS[\.\s\-]*ABS/i] },
    { key: 'luc_abs', name: 'תאים בלתי צבועים (LUC.abs)', cat: 'ספירת דם מלאה', unit: 'K/µL', min: 0.0, optMin: 0.0, optMax: 0.4, max: 0.4, direction: 'low_good', explain: 'תאים לבנים גדולים במכשיר הספירה', aliases: [/LUC[\.\s\-]*ABS/i] },
    { key: 'ig_abs', name: 'גרנולוציטים צעירים (IG.abs)', cat: 'ספירת דם מלאה', unit: 'K/µL', min: 0.0, optMin: 0.0, optMax: 0.09, max: 0.1, direction: 'low_good', explain: 'תאים לבנים צעירים במחזור הדם', aliases: [/\bIG[\.\s\-]*ABS\b/i, /\bIG#/i] },
    { key: 'nrbc_abs', name: 'NRBC מוחלט (NRBC.abs)', cat: 'ספירת דם מלאה', unit: 'K/µL', min: 0.0, optMin: 0.0, optMax: 0.05, max: 0.05, direction: 'low_good', explain: 'ספירה מוחלטת של כדוריות עם גרעין', aliases: [/NRBC[\.\s\-]*ABS/i, /NRBC#/i] },
    { key: 'neut_pct', name: 'נויטרופילים (NEUT%)', cat: 'ספירת דם מלאה', unit: '%', min: 40, optMin: 42, optMax: 72, max: 75, direction: 'range', explain: 'אחוז הנויטרופילים מכלל הכדוריות הלבנות', aliases: [/NEUT[\.\s]*%/i, /NEUTROPHILS\s*%/i, /\bNEUT\b/i] },
    { key: 'lymp_pct', name: 'לימפוציטים (LYMP%)', cat: 'ספירת דם מלאה', unit: '%', min: 19, optMin: 20, optMax: 45, max: 48, direction: 'range', explain: 'אחוז הלימפוציטים מכלל הכדוריות הלבנות', aliases: [/LYMP?H?[\.\s]*%/i, /LYMPHOCYTES\s*%/i, /\bLYMP?\b/i] },
    { key: 'mono_pct', name: 'מונוציטים (MONO%)', cat: 'ספירת דם מלאה', unit: '%', min: 2, optMin: 2, optMax: 11, max: 12, direction: 'range', explain: 'אחוז המונוציטים מכלל הכדוריות הלבנות', aliases: [/MONO[\.\s]*%/i, /MONOCYTES\s*%/i, /\bMONO\b/i] },
    { key: 'eos_pct', name: 'אאוזינופילים (EOS%)', cat: 'ספירת דם מלאה', unit: '%', min: 0, optMin: 0, optMax: 6, max: 7, direction: 'low_good', explain: 'אחוז האאוזינופילים מכלל הכדוריות הלבנות', aliases: [/EOS[\.\s]*%/i, /EOSINOPHILS\s*%/i, /\bEOS\b/i] },
    { key: 'baso_pct', name: 'בזופילים (BASO%)', cat: 'ספירת דם מלאה', unit: '%', min: 0, optMin: 0, optMax: 2, max: 2, direction: 'low_good', explain: 'אחוז הבזופילים מכלל הכדוריות הלבנות', aliases: [/BASO[\.\s]*%/i, /BASOPHILS\s*%/i, /\bBASO\b/i] },
    { key: 'luc_pct', name: 'LUC%', cat: 'ספירת דם מלאה', unit: '%', min: 0, optMin: 0, optMax: 4, max: 4, direction: 'low_good', explain: 'אחוז תאים לבנים גדולים בלתי צבועים', aliases: [/LUC[\.\s]*%/i, /\bLUC\b/i] },
    { key: 'ig_pct', name: 'IG%', cat: 'ספירת דם מלאה', unit: '%', min: 0, optMin: 0, optMax: 0.6, max: 0.6, direction: 'low_good', explain: 'אחוז גרנולוציטים צעירים', aliases: [/\bIG[\.\s]*%/i] },
    { key: 'macro_pct', name: 'כדוריות גדולות (MACRO%)', cat: 'ספירת דם מלאה', unit: '%', min: 0, optMin: 0, optMax: 2.5, max: 2.5, direction: 'low_good', explain: 'אחוז כדוריות אדומות גדולות מהממוצע', aliases: [/MACRO[\.\s]*%/i, /\bMACRO\b/i] },
    { key: 'micro_pct', name: 'כדוריות קטנות (MICRO%)', cat: 'ספירת דם מלאה', unit: '%', min: 0, optMin: 0, optMax: 2.5, max: 2.5, direction: 'low_good', explain: 'אחוז כדוריות אדומות קטנות מהממוצע', aliases: [/MICRO[\.\s]*%/i, /\bMICRO\b/i] },
    { key: 'hypo_pct', name: 'היפוכרומיה (HYPO%)', cat: 'ספירת דם מלאה', unit: '%', min: 0, optMin: 0, optMax: 5.0, max: 5.0, direction: 'low_good', explain: 'אחוז כדוריות חיוורות (עולה בחוסר ברזל)', aliases: [/HYPO[\.\s]*%/i, /\bHYPO\b/i] },
    { key: 'hyper_pct', name: 'היפרכרומיה (HYPER%)', cat: 'ספירת דם מלאה', unit: '%', min: 0, optMin: 0, optMax: 4.0, max: 4.0, direction: 'low_good', explain: 'אחוז כדוריות עתירות המוגלובין', aliases: [/HYPER[\.\s]*%/i, /\bHYPER\b/i] },
    { key: 'nrbc', name: 'כדוריות עם גרעין (NRBC%)', cat: 'ספירת דם מלאה', unit: '%', min: 0, optMin: 0, optMax: 0.5, max: 0.5, direction: 'low_good', explain: 'כדוריות אדומות צעירות (תקין בערך 0)', aliases: [/\bNRBC/i] },
    { key: 'retic', name: 'רטיקולוציטים (RETIC)', cat: 'ספירת דם מלאה', unit: '%', min: 0.5, optMin: 0.5, optMax: 2.0, max: 2.5, direction: 'range', explain: 'קצב ייצור כדוריות אדומות חדשות במח העצם', aliases: [/\bRETIC/i] },

    // === B. IRON, ANEMIA & VITAMINS (ברזל וויטמינים) ===
    { key: 'ferritin', name: 'פריטין (Ferritin)', cat: 'ברזל וויטמינים', unit: 'ng/mL', min: 15, optMin: 70, optMax: 150, direction: 'high_good', explain: 'מאגרי הברזל בגוף — המדד המדויק ביותר לעייפות ונשירה', aliases: [/\bFERRITIN\b/i, /פריטין/] },
    { key: 'transferrin_sat', name: 'רוויון טרנספרין (Sat%)', cat: 'ברזל וויטמינים', unit: '%', min: 15, optMin: 22, optMax: 45, max: 50, direction: 'range', explain: 'אחוז החלבון הנושא ברזל שרווי בפועל בברזל', aliases: [/TRANSFERRIN\s*SAT/i, /IRON\s*SAT/i, /SATURATION/i] },
    { key: 'transferrin', name: 'טרנספרין (Transferrin)', cat: 'ברזל וויטמינים', unit: 'mg/dL', min: 200, optMin: 215, optMax: 360, max: 380, direction: 'range', explain: 'החלבון שמוביל ברזל בדם', aliases: [/\bTRANSFERRIN\b/i, /טרנספרין/] },
    { key: 'tibc', name: 'כושר קשירת ברזל (TIBC)', cat: 'ברזל וויטמינים', unit: 'µg/dL', min: 250, optMin: 260, optMax: 420, max: 450, direction: 'range', explain: 'עולה כשהגוף רעב לברזל', aliases: [/\bTIBC\b/i, /\bUIBC\b/i] },
    { key: 'iron', name: 'ברזל בדם (Iron)', cat: 'ברזל וויטמינים', unit: 'µg/dL', min: 60, optMin: 90, optMax: 170, direction: 'high_good', explain: 'רמת הברזל הזמין בזרם הדם ברגע הבדיקה', aliases: [/\bIRON\b/i, /ברזל/] },
    { key: 'b12', name: 'ויטמין B12', cat: 'ברזל וויטמינים', unit: 'pmol/L', min: 160, optMin: 350, optMax: 670, direction: 'high_good', explain: 'חיוני למערכת העצבים, ריכוז וייצור כדוריות דם', aliases: [/VITAMIN\s*B[\-\s]?12/i, /\bB12\b/i, /ויטמין\s*B12/i],
      altUnits: { 'pg/ml': { min: 211, optMin: 500, optMax: 911 } } },
    { key: 'folate', name: 'חומצה פולית (Folic Acid)', cat: 'ברזל וויטמינים', unit: 'nmol/L', min: 7.1, optMin: 20, optMax: 47, direction: 'high_good', explain: 'פועלת יחד עם B12 לבניית תאים ודם', aliases: [/FOLIC\s*ACID/i, /\bFOLATE\b/i, /חומצה\s*פולית/],
      altUnits: { 'ng/ml': { min: 4.5, optMin: 12, optMax: 24 } } },
    { key: 'vitd', name: 'ויטמין D (25-OH)', cat: 'ברזל וויטמינים', unit: 'ng/mL', min: 20, optMin: 40, optMax: 70, direction: 'high_good', explain: 'תומך בחיסוניות, עצמות, ספיגת סידן ומצב רוח', aliases: [/VITAMIN\s*D/i, /25[\-\s]?OH/i, /ויטמין\s*D/i],
      altUnits: { 'nmol/l': { min: 50, optMin: 100, optMax: 175 } } },
    { key: 'zinc_blood', name: 'אבץ בדם (Zinc)', cat: 'ברזל וויטמינים', unit: 'µg/dL', min: 60, optMin: 80, optMax: 120, max: 130, direction: 'range', explain: 'מינרל מפתח לחיסוניות, עור וריפוי', aliases: [/\bZINC\b/i, /אבץ/] },
    { key: 'homocysteine', name: 'הומוציסטאין (Homocysteine)', cat: 'ברזל וויטמינים', unit: 'µmol/L', min: 0, optMin: 0, optMax: 10, max: 15, direction: 'low_good', explain: 'עולה במחסור ב-B12/פולאט — מדד לבריאות כלי דם', aliases: [/HOMOCYSTEINE/i, /הומוציסטאין/] },

    // === C. THYROID & HORMONES (בלוטת התריס והורמונים) ===
    { key: 'tsh', name: 'בלוטת התריס (TSH)', cat: 'בלוטת התריס והורמונים', unit: 'mIU/L', min: 0.55, optMin: 0.8, optMax: 2.5, max: 4.78, direction: 'range', explain: 'הורמון מווסת חילוף חומרים ואנרגיה מבלוטת התריס', aliases: [/\bTSH\b/i] },
    { key: 't3_free', name: 'T3-FREE (תריס)', cat: 'בלוטת התריס והורמונים', unit: 'pmol/L', min: 3.5, optMin: 4.2, optMax: 6.2, max: 6.5, direction: 'range', explain: 'הצורה הפעילה של הורמון בלוטת התריס', aliases: [/T3[\-\s]*FREE/i, /\bFT3\b/i, /FREE\s*T3/i] },
    { key: 't4_free', name: 'T4-FREE (תריס)', cat: 'בלוטת התריס והורמונים', unit: 'pmol/L', min: 11.5, optMin: 13.0, optMax: 20.0, max: 22.7, direction: 'range', explain: 'הורמון בלוטת התריס החופשי בדם', aliases: [/T4[\-\s]*FREE/i, /\bFT4\b/i, /FREE\s*T4/i] },
    { key: 'anti_tpo', name: 'נוגדני תריס (Anti-TPO)', cat: 'בלוטת התריס והורמונים', unit: 'IU/mL', min: 0, optMin: 0, optMax: 35, max: 35, direction: 'low_good', explain: 'בדיקת נוגדנים אוטואימוניים לבלוטת התריס', aliases: [/ANTI[\-\s]*TPO/i, /THYROID\s*PEROXIDASE/i, /\bTPO\s*AB\b/i] },
    { key: 'anti_tg', name: 'נוגדני תירוגלובולין (Anti-TG)', cat: 'בלוטת התריס והורמונים', unit: 'IU/mL', min: 0, optMin: 0, optMax: 40, max: 40, direction: 'low_good', explain: 'נוגדנים לחלבון בלוטת התריס', aliases: [/ANTI[\-\s]*TG/i, /THYROGLOBULIN\s*AB/i] },
    { key: 'prolactin', name: 'פרולקטין (Prolactin)', cat: 'בלוטת התריס והורמונים', unit: 'mIU/L', min: 50, optMin: 80, optMax: 500, max: 620, direction: 'range', explain: 'הורמון יותרת המוח (מושפע גם מסטרס ושעת ערות)', aliases: [/\bPROLACTIN\b/i, /פרולקטין/] },
    { key: 'cortisol', name: 'קורטיזול (Cortisol)', cat: 'בלוטת התריס והורמונים', unit: 'nmol/L', min: 138, optMin: 170, optMax: 550, max: 690, direction: 'range', explain: 'הורמון הערות והסטרס (נמדד בבוקר)', aliases: [/\bCORTISOL\b/i, /קורטיזול/] },
    { key: 'insulin', name: 'אינסולין בצום (Insulin)', cat: 'בלוטת התריס והורמונים', unit: 'mIU/L', min: 2, optMin: 3, optMax: 10, max: 25, direction: 'range', explain: 'מדד רגישות לאינסולין ואיזון סוכר', aliases: [/\bINSULIN\b/i, /אינסולין/] },
    { key: 'estradiol', name: 'אסטרדיול (Estradiol E2)', cat: 'בלוטת התריס והורמונים', unit: 'pmol/L', min: 0, optMin: 0, optMax: 1500, max: 2000, direction: 'range', explain: 'הורמון מין נשי (משתנה לפי שלב המחזור)', aliases: [/ESTRADIOL/i, /\bE[\-\s]?2\b/i] },
    { key: 'progesterone_17oh', name: '17-OH-Progesterone', cat: 'בלוטת התריס והורמונים', unit: 'nmol/L', min: 0, optMin: 0, optMax: 10, max: 12, direction: 'range', explain: 'הורמון סטרואידי של יותרת הכליה', aliases: [/17[\-\s]*OH[\-\s]*PROG/i] },
    { key: 'progesterone', name: 'פרוגסטרון (Progesterone)', cat: 'בלוטת התריס והורמונים', unit: 'nmol/L', min: 0, optMin: 0, optMax: 80, max: 90, direction: 'range', explain: 'משתנה לפי שלב המחזור והביוץ', aliases: [/PROGESTERONE/i, /פרוגסטרון/] },
    { key: 'lh', name: 'הורמון LH', cat: 'בלוטת התריס והורמונים', unit: 'IU/L', min: 1, optMin: 1, optMax: 90, max: 95, direction: 'range', explain: 'הורמון ביוץ וויסות הורמונלי (משתנה לפי שלב המחזור)', aliases: [/\bLH\b/i] },
    { key: 'fsh', name: 'הורמון FSH', cat: 'בלוטת התריס והורמונים', unit: 'IU/L', min: 1.5, optMin: 2.0, optMax: 12.5, max: 25, direction: 'range', explain: 'הורמון מגרה זקיקים — מדד פוריות ואיזון הורמונלי', aliases: [/\bFSH\b/i] },
    { key: 'amh', name: 'הורמון AMH', cat: 'בלוטת התריס והורמונים', unit: 'ng/mL', min: 0.5, optMin: 1.0, optMax: 5.0, max: 8.0, direction: 'range', explain: 'מדד רזרבה שחלתית', aliases: [/\bAMH\b/i] },
    { key: 'beta_hcg', name: 'בטא HCG (היריון)', cat: 'בלוטת התריס והורמונים', unit: 'mIU/mL', min: 0, optMin: 0, optMax: 5, max: 5, direction: 'range', explain: 'הורמון היריון', aliases: [/BETA[\-\s]*HCG/i, /HCG[\-\s]*B/i, /\bBHCG\b/i] },
    { key: 'testosterone', name: 'טסטוסטרון (Testosterone)', cat: 'בלוטת התריס והורמונים', unit: 'nmol/L', min: 0.3, optMin: 0.5, optMax: 30, max: 35, direction: 'range', explain: 'הורמון אנרגיה, שריר ואיזון הורמונלי', aliases: [/TESTOSTERONE/i, /טסטוסטרון/] },
    { key: 'shbg', name: 'SHBG', cat: 'בלוטת התריס והורמונים', unit: 'nmol/L', min: 18, optMin: 25, optMax: 114, max: 144, direction: 'range', explain: 'חלבון קושר הורמוני מין', aliases: [/\bSHBG\b/i] },
    { key: 'dheas', name: 'DHEA-S (סולפט)', cat: 'בלוטת התריס והורמונים', unit: 'µmol/L', min: 1.0, optMin: 2.0, optMax: 11.0, max: 12.0, direction: 'range', explain: 'הורמון יותרת הכליה', aliases: [/DHEA[\-\s]*S(?:ULP?H?ATE)?/i, /DHEA\s+SULP?H?ATE/i] },
    { key: 'androstenedione', name: 'אנדרוסטנדיון', cat: 'בלוטת התריס והורמונים', unit: 'nmol/L', min: 1.0, optMin: 1.5, optMax: 11.5, max: 12.0, direction: 'range', explain: 'הורמון אנדרוגני', aliases: [/ANDROSTENEDIONE/i] },
    { key: 'pth', name: 'הורמון PTH', cat: 'בלוטת התריס והורמונים', unit: 'pg/mL', min: 15, optMin: 18, optMax: 65, max: 68, direction: 'range', explain: 'מווסת סידן וויטמין D', aliases: [/\bPTH\b/i, /PARATHYROID/i] },

    // === D. MINERALS & ELECTROLYTES (מינרלים ומלחים) ===
    { key: 'magnesium', name: 'מגנזיום (Magnesium)', cat: 'מינרלים ומלחים', unit: 'mg/dL', min: 1.6, optMin: 2.0, optMax: 2.6, direction: 'high_good', explain: 'חיוני לשרירים, מערכת עצבים, מיגרנות ושינה', aliases: [/\bMAGNESIUM\b/i, /מגנזיום/] },
    { key: 'calcium', name: 'סידן (Calcium)', cat: 'מינרלים ומלחים', unit: 'mg/dL', min: 8.6, optMin: 8.8, optMax: 10.2, max: 10.6, direction: 'range', explain: 'מינרל עצמות, שרירים ועצבים', aliases: [/\bCALCIUM\b/i, /סידן/] },
    { key: 'phosphorus', name: 'זרחן (Phosphorus)', cat: 'מינרלים ומלחים', unit: 'mg/dL', min: 2.5, optMin: 2.8, optMax: 4.5, max: 5.0, direction: 'range', explain: 'פועל יחד עם סידן לייצור אנרגיה ועצם', aliases: [/\bPHOSPHORUS\b/i, /זרחן/] },
    { key: 'sodium', name: 'נתרן (Sodium)', cat: 'מינרלים ומלחים', unit: 'mEq/L', min: 135, optMin: 137, optMax: 143, max: 145, direction: 'range', explain: 'מלח מרכזי לאיזון נוזלים ולחץ דם', aliases: [/\bSODIUM\b/i, /נתרן/] },
    { key: 'potassium', name: 'אשלגן (Potassium)', cat: 'מינרלים ומלחים', unit: 'mEq/L', min: 3.5, optMin: 3.8, optMax: 4.8, max: 5.1, direction: 'range', explain: 'אלקטרוליט חיוני ללב ולשרירים', aliases: [/\bPOTASSIUM\b/i, /אשלגן/] },
    { key: 'chloride', name: 'כלוריד (Chloride)', cat: 'מינרלים ומלחים', unit: 'mEq/L', min: 98, optMin: 99, optMax: 107, max: 108, direction: 'range', explain: 'אלקטרוליט לאיזון חומצה-בסיס ונוזלים', aliases: [/\bCHLORIDE\b/i, /כלוריד/] },

    // === E. LIPIDS (פרופיל שומנים) ===
    { key: 'non_hdl', name: 'NON-HDL כולסטרול', cat: 'פרופיל שומנים', unit: 'mg/dL', min: 0, optMin: 0, optMax: 130, direction: 'low_good', explain: 'סך חלקיקי הכולסטרול שאינם HDL', aliases: [/NON[\-\s_]*HDL/i] },
    { key: 'hdl', name: 'כולסטרול HDL', cat: 'פרופיל שומנים', unit: 'mg/dL', min: 40, optMin: 55, optMax: 100, direction: 'high_good', explain: 'כולסטרול "טוב" שמפנה עודפים מכלי הדם', aliases: [/CHOLESTEROL[\-\s]*HDL/i, /\bHDL\b/i] },
    { key: 'ldl', name: 'כולסטרול LDL', cat: 'פרופיל שומנים', unit: 'mg/dL', min: 0, optMin: 0, optMax: 100, direction: 'low_good', explain: 'כולסטרול LDL — יעד רצוי מתחת ל-100', aliases: [/CHOLESTEROL[\-\s]*LDL/i, /\bLDL\b/i] },
    { key: 'vldl', name: 'כולסטרול VLDL', cat: 'פרופיל שומנים', unit: 'mg/dL', min: 0, optMin: 0, optMax: 30, direction: 'low_good', explain: 'חלקיקי שומן עשירים בטריגליצרידים', aliases: [/\bVLDL\b/i] },
    { key: 'cholesterol', name: 'כולסטרול כללי', cat: 'פרופיל שומנים', unit: 'mg/dL', min: 0, optMin: 0, optMax: 200, direction: 'low_good', explain: 'סך הכולסטרול בדם (רצוי מתחת ל-200)', aliases: [/\bCHOLESTEROL[\-\s]*TOTAL\b/i, /\bCHOLESTEROL\b/i, /כולסטרול\s*כללי/] },
    { key: 'triglycerides', name: 'טריגליצרידים', cat: 'פרופיל שומנים', unit: 'mg/dL', min: 0, optMin: 0, optMax: 150, direction: 'low_good', explain: 'שומני דם המושפעים מאוד מפחמימות וסוכר', aliases: [/\bTRIGLYCERIDES\b/i, /טריגליצרידים/] },
    { key: 'apob', name: 'ApoB', cat: 'פרופיל שומנים', unit: 'mg/dL', min: 0, optMin: 0, optMax: 90, max: 100, direction: 'low_good', explain: 'ספירת חלקיקים אתרוגניים בדם', aliases: [/\bAPO[\-\s]*B\b/i] },
    { key: 'lpa', name: 'Lipoprotein(a)', cat: 'פרופיל שומנים', unit: 'nmol/L', min: 0, optMin: 0, optMax: 75, max: 75, direction: 'low_good', explain: 'מדד גנטי לבריאות לב וכלי דם', aliases: [/LP\s*\(A\)/i, /LIPOPROTEIN\s*\(?A\)?/i] },

    // === F. SUGAR & KIDNEYS (סוכר וכליות) ===
    { key: 'glucose', name: 'גלוקוז בצום (Glucose)', cat: 'סוכר וכליות', unit: 'mg/dL', min: 70, optMin: 75, optMax: 95, max: 100, direction: 'range', explain: 'רמת הסוכר בדם בצום', aliases: [/\bGLUCOSE\b/i, /גלוקוז/] },
    { key: 'creatinine', name: 'קריאטינין (Creatinine)', cat: 'סוכר וכליות', unit: 'mg/dL', min: 0.51, optMin: 0.51, optMax: 0.95, max: 1.1, direction: 'range', explain: 'מדד מרכזי לסינון ותפקוד הכליות', aliases: [/\bCREATININE\b/i, /קריאטינין/] },
    { key: 'egfr', name: 'תפקוד כליה (eGFR)', cat: 'סוכר וכליות', unit: 'mL/min', min: 60, optMin: 90, optMax: 150, direction: 'high_good', explain: 'קצב הסינון הכלייתי המשוער', aliases: [/\bEGFR\b/i, /\bGFR\b/i] },
    { key: 'urea', name: 'אוריאה (Urea)', cat: 'סוכר וכליות', unit: 'mg/dL', min: 15, optMin: 17, optMax: 43, max: 45, direction: 'range', explain: 'תוצר פירוק חלבון — מדד כליות והתייבשות', aliases: [/\bUREA\b/i, /\bBUN\b/i, /אוריאה/] },
    { key: 'uric_acid', name: 'חומצה אורית (Uric Acid)', cat: 'סוכר וכליות', unit: 'mg/dL', min: 2.6, optMin: 2.6, optMax: 6.0, max: 6.5, direction: 'range', explain: 'מדד מטבולי ובריאות מפרקים/כליות', aliases: [/URIC\s*ACID/i, /חומצה\s*אורית/] },

    // === G. LIVER, PANCREAS & PROTEINS (כבד וחלבונים) ===
    { key: 'protein_total', name: 'חלבון כללי (Protein)', cat: 'כבד וחלבונים', unit: 'g/dL', min: 6.6, optMin: 6.6, optMax: 8.3, max: 8.3, direction: 'range', explain: 'סך חלבוני הפלזמה בדם', aliases: [/PROTEIN[\-\s]*TOTAL/i, /חלבון\s*כללי/] },
    { key: 'albumin', name: 'אלבומין (Albumin)', cat: 'כבד וחלבונים', unit: 'g/dL', min: 3.5, optMin: 3.8, optMax: 5.2, max: 5.2, direction: 'range', explain: 'חלבון כבד מרכזי — מדד תזונה ותפקוד כבד', aliases: [/\bALBUMIN\b/i, /אלבומין/] },
    { key: 'globulin', name: 'גלובולין (Globulin)', cat: 'כבד וחלבונים', unit: 'g/dL', min: 1.9, optMin: 2.0, optMax: 3.5, max: 3.5, direction: 'range', explain: 'קבוצת חלבוני חיסון והובלה', aliases: [/\bGLOBULIN\b/i, /גלובולין/] },
    { key: 'alk_phos', name: 'פוספטאז בסיסי (ALP)', cat: 'כבד וחלבונים', unit: 'U/L', min: 30, optMin: 30, optMax: 120, max: 120, direction: 'range', explain: 'אנזים דרכי מרה ועצם', aliases: [/ALK\.?\s*PHOSPHATASE/i, /\bALP\b/i] },
    { key: 'ast', name: 'אנזים כבד AST (GOT)', cat: 'כבד וחלבונים', unit: 'U/L', min: 5, optMin: 5, optMax: 31, max: 35, direction: 'range', explain: 'אנזים תאי כבד ושריר', aliases: [/\bAST\b/i, /\bGOT\b/i] },
    { key: 'alt', name: 'אנזים כבד ALT (GPT)', cat: 'כבד וחלבונים', unit: 'U/L', min: 5, optMin: 5, optMax: 34, max: 35, direction: 'range', explain: 'אנזים ספציפי לתפקוד תאי הכבד', aliases: [/\bALT\b/i, /\bGPT\b/i] },
    { key: 'ggt', name: 'אנזים כבד GGT', cat: 'כבד וחלבונים', unit: 'U/L', min: 0, optMin: 0, optMax: 38, direction: 'low_good', explain: 'אנזים דרכי מרה וכבד', aliases: [/\bGGT\b/i] },
    { key: 'bilirubin_direct', name: 'בילירובין ישיר', cat: 'כבד וחלבונים', unit: 'mg/dL', min: 0, optMin: 0, optMax: 0.3, max: 0.3, direction: 'low_good', explain: 'פינוי בילירובין דרך דרכי המרה', aliases: [/BILIRUBIN[\-\s]*DIRECT/i, /בילירובין\s*ישיר/] },
    { key: 'bilirubin_indirect', name: 'בילירובין עקיף', cat: 'כבד וחלבונים', unit: 'mg/dL', min: 0, optMin: 0, optMax: 0.9, max: 1.0, direction: 'low_good', explain: 'בילירובין בלתי ישיר', aliases: [/BILIRUBIN[\-\s]*INDIRECT/i, /בילירובין\s*עקיף/] },
    { key: 'bilirubin', name: 'בילירובין כללי', cat: 'כבד וחלבונים', unit: 'mg/dL', min: 0.3, optMin: 0.3, optMax: 1.2, max: 1.2, direction: 'range', explain: 'תוצר פירוק כדוריות אדומות המפונה בכבד', aliases: [/BILIRUBIN[\-\s]*TOTAL/i, /\bBILIRUBIN\b/i, /בילירובין/] },
    { key: 'ldh', name: 'אנזים LDH', cat: 'כבד וחלבונים', unit: 'U/L', min: 120, optMin: 120, optMax: 246, max: 250, direction: 'range', explain: 'אנזים תאי כללי של רקמות', aliases: [/\bLDH\b/i] },
    { key: 'cpk', name: 'אנזים שריר (CPK / CK)', cat: 'כבד וחלבונים', unit: 'U/L', min: 20, optMin: 20, optMax: 170, max: 200, direction: 'range', explain: 'עולה לאחר אימון גופני מאומץ או מאמץ שריר', aliases: [/\bCPK\b/i, /\bCK\b/i, /CREATINE\s*KINASE/i] },
    { key: 'amylase', name: 'עמילאז (Amylase)', cat: 'כבד וחלבונים', unit: 'U/L', min: 28, optMin: 28, optMax: 100, max: 105, direction: 'range', explain: 'אנזים לבלב ועיכול', aliases: [/\bAMYLASE\b/i] },
    { key: 'lipase', name: 'ליפאז (Lipase)', cat: 'כבד וחלבונים', unit: 'U/L', min: 13, optMin: 13, optMax: 60, max: 65, direction: 'range', explain: 'אנזים לבלב לפירוק שומנים', aliases: [/\bLIPASE\b/i] },

    // === H. INFLAMMATION, COAGULATION & IMMUNITY (דלקת, קרישה וחיסון) ===
    { key: 'crp', name: 'מדד דלקת (CRP)', cat: 'דלקת וקרישה', unit: 'mg/dL', min: 0, optMin: 0, optMax: 0.5, max: 0.5, direction: 'low_good', explain: 'מדד רגיש לדלקת או זיהום פעיל בגוף', aliases: [/\bHS[\-\s]*CRP\b/i, /\bCRP\b/i, /C[\-\s]*REACTIVE\s*PROTEIN/i] },
    { key: 'esr', name: 'שקיעת דם (ESR)', cat: 'דלקת וקרישה', unit: 'mm/hr', min: 0, optMin: 0, optMax: 20, max: 25, direction: 'low_good', explain: 'מדד כללי לדלקת כרונית או חריפה', aliases: [/\bESR\b/i, /שקיעת\s*דם/] },
    { key: 'pt_inr', name: 'קרישה (INR)', cat: 'דלקת וקרישה', unit: 'INR', min: 0.8, optMin: 0.85, optMax: 1.2, max: 1.25, direction: 'range', explain: 'מדד מתוקנן לזמן קרישת הדם', aliases: [/\bINR\b/i, /PT[\-\s]*INR/i] },
    { key: 'pt_pct', name: 'קרישה (PT %)', cat: 'דלקת וקרישה', unit: '%', min: 70, optMin: 75, optMax: 120, max: 130, direction: 'range', explain: 'פעילות קרישה באחוזים', aliases: [/\bPT\s*\(%\)/i, /\bPT\s*%/i] },
    { key: 'ptt', name: 'זמן קרישה (PTT / aPTT)', cat: 'דלקת וקרישה', unit: 'sec', min: 22, optMin: 24, optMax: 36, max: 38, direction: 'range', explain: 'מסלול הקרישה הפנימי', aliases: [/\bA?PTT\b/i] },
    { key: 'pt_sec', name: 'זמן קרישה (PT)', cat: 'דלקת וקרישה', unit: 'sec', min: 9.5, optMin: 10, optMax: 14, max: 14.5, direction: 'range', explain: 'זמן קרישת הדם בשניות', aliases: [/\bPT\s*\(SEC\)/i, /\bPT[\-\s]*SEC/i, /\bPT\b/i] },
    { key: 'fibrinogen', name: 'פיברינוגן (Fibrinogen)', cat: 'דלקת וקרישה', unit: 'mg/dL', min: 200, optMin: 200, optMax: 400, max: 450, direction: 'range', explain: 'חלבון קרישה ודלקת', aliases: [/FIBRINOGEN/i] },
    { key: 'd_dimer', name: 'D-DIMER', cat: 'דלקת וקרישה', unit: 'ng/mL', min: 0, optMin: 0, optMax: 500, max: 500, direction: 'low_good', explain: 'מדד פירוק קרישים', aliases: [/D[\-\s]*DIMER/i] },
    { key: 'ttg_iga', name: 'צליאק (tTG-IgA)', cat: 'דלקת וקרישה', unit: 'U/mL', min: 0, optMin: 0, optMax: 7, max: 10, direction: 'low_good', explain: 'בדיקת סינון מרכזית לצליאק', aliases: [/TTG/i, /TRANSGLUTAMINASE/i, /CELIAC/i] },
    { key: 'iga', name: 'נוגדן IgA', cat: 'דלקת וקרישה', unit: 'mg/dL', min: 70, optMin: 70, optMax: 400, max: 400, direction: 'range', explain: 'נוגדן ריריות מערכת העיכול והנשימה', aliases: [/\bIGA\b/i, /IMMUNOGLOBULIN\s*A/i] },
    { key: 'igg', name: 'נוגדן IgG', cat: 'דלקת וקרישה', unit: 'mg/dL', min: 700, optMin: 700, optMax: 1600, max: 1600, direction: 'range', explain: 'נוגדן זיכרון חיסוני מרכזי', aliases: [/\bIGG\b/i] },
    { key: 'igm', name: 'נוגדן IgM', cat: 'דלקת וקרישה', unit: 'mg/dL', min: 40, optMin: 40, optMax: 230, max: 230, direction: 'range', explain: 'נוגדן תגובה חיסונית ראשונית', aliases: [/\bIGM\b/i] },
    { key: 'ige', name: 'נוגדן אלרגיה (IgE)', cat: 'דלקת וקרישה', unit: 'IU/mL', min: 0, optMin: 0, optMax: 100, max: 120, direction: 'low_good', explain: 'מדד נטייה אלרגית', aliases: [/\bIGE\b/i] },

    // === I. URINALYSIS (בדיקת שתן) ===
    { key: 'urine_ph', name: 'חומציות שתן (pH)', cat: 'בדיקת שתן', unit: 'pH', min: 5.0, optMin: 5.5, optMax: 7.5, max: 8.0, direction: 'range', explain: 'רמת החומציות של השתן', aliases: [/URINE\s*PH/i, /PH[\-\s]*U\b/i, /\bPH\b/i] },
    { key: 'urine_sg', name: 'משקל סגולי שתן (SG)', cat: 'בדיקת שתן', unit: 'SG', min: 1.005, optMin: 1.010, optMax: 1.025, max: 1.030, direction: 'range', explain: 'ריכוז השתן — מדד ישיר לרמת שתייה והתייבשות', aliases: [/\bSG\b/i, /SPECIFIC\s*GRAVITY/i] }
  ];

  /* --------------------------------------------------------------------
     2. AGGRESSIVE UNICODE / BIDI SANITIZER + ALL MEDICAL UNITS REGEX
     -------------------------------------------------------------------- */
  function sanitizePdfLine(raw) {
    return String(raw || '')
      .replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF\u00AD]/g, '') // Strip ALL invisible bidi/control chars!
      .replace(/[\u00A0\u2000-\u200A\u202F\u205F\u3000]/g, ' ')             // Normalize non-breaking/thin spaces
      .replace(/[־–—−]/g, '-')                                               // Normalize Hebrew maqaf & dashes
      .replace(/μ/g, 'µ')                                                    // Unify Greek mu -> micro sign
      .replace(/≤/g, '<=').replace(/≥/g, '>=')
      .replace(/\s+/g, ' ')
      .trim();
  }

  // Compound units ordered longest-first; supports optional spaces inside slashes ("K / µl")
  var UNIT_RE = /(10\s*[\*\^]\s*[369]\s*\/\s*[µu]l|10\s*[\*\^]\s*12\s*\/\s*l|mL\s*\/\s*min\s*\/\s*1\.73m2|mL\s*\/\s*min|[KM]\s*\/\s*[µu]l|pmol\s*\/\s*L|nmol\s*\/\s*L|mmol\s*\/\s*L|[µu]mol\s*\/\s*L|mmol\s*\/\s*mol|[µu]IU\s*\/\s*mL|mIU\s*\/\s*mL|IU\s*\/\s*mL|mIU\s*\/\s*L|mlU\s*\/\s*L|IU\s*\/\s*L|mU\s*\/\s*L|kU\s*\/\s*L|mg\s*\/\s*dL|mg\s*\/\s*L|[µu]g\s*\/\s*dL|[µu]g\s*\/\s*mL|[µu]g\s*\/\s*L|ng\s*\/\s*mL|ng\s*\/\s*dL|ng\s*\/\s*L|pg\s*\/\s*mL|pg\s*\/\s*dL|mEq\s*\/\s*L|g\s*\/\s*dL|g\s*\/\s*L|U\s*\/\s*mL|AU\s*\/\s*mL|BAU\s*\/\s*mL|U\s*\/\s*L|S\s*\/\s*CO|COI|mm\s*\/\s*hr|mm\s*\/\s*h|sec|INR|Ratio|Index|fL|pg|%)(?![A-Za-z])/i;

  function normalizeUnit(u) {
    if (!u) return '';
    var s = sanitizePdfLine(u).replace(/\s+/g, '');
    if (/^k\/[µu]l$/i.test(s) || /^10[\*\^]3\/[µu]l$/i.test(s)) return 'K/µL';
    if (/^m\/[µu]l$/i.test(s) || /^10[\*\^]6\/[µu]l$/i.test(s)) return 'M/µL';
    if (/^fl$/i.test(s)) return 'fL';
    if (/^pg$/i.test(s)) return 'pg';
    if (/^mlu\/l$/i.test(s) || /^miu\/l$/i.test(s)) return 'mIU/L';
    if (/^ug\/dl$/i.test(s) || /^µg\/dl$/i.test(s)) return 'µg/dL';
    if (/^mg\/dl$/i.test(s)) return 'mg/dL';
    if (/^g\/dl$/i.test(s)) return 'g/dL';
    if (/^ng\/ml$/i.test(s)) return 'ng/mL';
    if (/^pg\/ml$/i.test(s)) return 'pg/mL';
    if (/^pmol\/l$/i.test(s)) return 'pmol/L';
    if (/^nmol\/l$/i.test(s)) return 'nmol/L';
    if (/^mmol\/l$/i.test(s)) return 'mmol/L';
    if (/^meq\/l$/i.test(s)) return 'mEq/L';
    if (/^[µu]mol\/l$/i.test(s)) return 'µmol/L';
    if (/^iu\/l$/i.test(s)) return 'IU/L';
    if (/^u\/l$/i.test(s)) return 'U/L';
    return s;
  }

  function matchBio(nameStr) {
    var c = sanitizePdfLine(nameStr);
    for (var i = 0; i < BIOMARKERS.length; i++) {
      for (var j = 0; j < BIOMARKERS[i].aliases.length; j++) {
        if (BIOMARKERS[i].aliases[j].test(c)) return BIOMARKERS[i];
      }
    }
    return null;
  }

  function evalBio(def, val, unit) {
    if (val === null || val === undefined || val === '' || isNaN(Number(val))) {
      return { label: 'נקלט', cls: 'brand-soft-box', code: 'ok' };
    }
    if (!def) return { label: 'נקלט', cls: 'brand-soft-box', code: 'ok' };
    var n = Number(val);
    var u = String(unit || def.unit || '').toLowerCase();
    var minV = def.min, optMin = def.optMin, optMax = def.optMax, maxV = def.max;
    if (def.altUnits && def.altUnits[u]) {
      var au = def.altUnits[u];
      if (au.min !== undefined) minV = au.min;
      if (au.optMin !== undefined) optMin = au.optMin;
      if (au.optMax !== undefined) optMax = au.optMax;
      if (au.max !== undefined) maxV = au.max;
    }
    if (def.direction === 'low_good') {
      if (n <= optMax) return { label: 'תקין', cls: 'status-ok-box', code: 'ok' };
      if (n <= (maxV !== undefined ? maxV : optMax) + 30) return { label: 'מעט גבוה', cls: 'status-warn-box', code: 'warn' };
      return { label: 'גבוה', cls: 'status-danger-box', code: 'bad' };
    }
    if (def.direction === 'range') {
      var up = maxV !== undefined ? maxV : optMax;
      if (n < minV) return { label: 'נמוך', cls: 'status-danger-box', code: 'bad' };
      if (n > up) return { label: 'גבוה', cls: 'status-danger-box', code: 'bad' };
      if (optMin !== undefined && n < optMin) return { label: 'גבולי נמוך', cls: 'status-warn-box', code: 'warn' };
      if (optMax !== undefined && n > optMax) return { label: 'גבולי גבוה', cls: 'status-warn-box', code: 'warn' };
      return { label: 'תקין', cls: 'status-ok-box', code: 'ok' };
    }
    if (n < minV) return { label: 'נמוך', cls: 'status-danger-box', code: 'bad' };
    if (n < optMin) return { label: 'מתחת לאופטימלי', cls: 'status-warn-box', code: 'warn' };
    return { label: 'אופטימלי', cls: 'status-ok-box', code: 'ok' };
  }

  function stripStrayNormNumbers(str) {
    return sanitizePdfLine(str)
      .replace(/(^|\s)[<>]=?\s*\d+(?:\.\d+)?(?=\s|$)/g, ' ')
      .replace(/(^|\s)\d+(?:\.\d+)?\s*-\s*\d+(?:\.\d+)?(?=\s|$)/g, ' ')
      .replace(/(^|\s)\d+(?:\.\d+)?(?=\s|$)/g, ' ')
      .replace(/[|:]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  /* --------------------------------------------------------------------
     3. ENGINE 1: ULTRA-RESILIENT 4-LAYER LOCAL ROW PARSER
     -------------------------------------------------------------------- */
  function parseRowsFromPage(rawRows) {
    var found = {};
    var pending = [];
    var unscanned = [];
    var meta = { hmo: '', date: '' };
    var inFootnotes = false;

    // Pre-sanitize and merge wrapped 2-line rows (name on line i, value+unit on line i+1)
    var cleanRows = rawRows.map(sanitizePdfLine).filter(Boolean);
    var valOnlyRe = new RegExp('^[<>]=?\\s*\\d+(?:\\.\\d+)?\\s*' + UNIT_RE.source + '$', 'i');
    var rows = [];
    for (var k = 0; k < cleanRows.length; k++) {
      if (k + 1 < cleanRows.length && valOnlyRe.test(cleanRows[k + 1]) && /[A-Za-z\u0590-\u05FF]{2,}/.test(cleanRows[k]) && !valOnlyRe.test(cleanRows[k])) {
        rows.push(cleanRows[k] + ' ' + cleanRows[k + 1]);
        k++;
      } else {
        rows.push(cleanRows[k]);
      }
    }

    for (var i = 0; i < rows.length; i++) {
      var line = rows[i];
      if (!line) continue;

      if (!meta.hmo) {
        if (/כללית/.test(line)) meta.hmo = 'כללית';
        else if (/מכבי/.test(line)) meta.hmo = 'מכבי';
        else if (/מאוחדת/.test(line)) meta.hmo = 'מאוחדת';
        else if (/לאומית/.test(line)) meta.hmo = 'לאומית';
      }
      if (!meta.date && /תאריך/.test(line)) {
        var dm = line.match(/(\d{2}\.\d{2}\.\d{4})/);
        if (dm) meta.date = dm[1];
      }

      if (/פירוט תוצאות הבדיקה|הערות לבדיקות|הודפס מאתר/.test(line)) {
        inFootnotes = true;
      }
      if (inFootnotes) continue;
      if (/שם הבדיקה|תוצאה לעומת טווח|תדפיס של טבלה|מידע רפואי רגיש|מספר תעודת זהות|צפי בתוצאות|תאריך הבדיקה|עמוד\s*\d|יחידות\s*מידה|טווח\s*נורמה/.test(line)) continue;

      if (/בעבודה|בבדיקה|טרם\s*בוצע|pending/i.test(line)) {
        var pName = line.replace(/בעבודה|בבדיקה|טרם\s*בוצע|pending/gi, '').replace(/[|:]/g, '').trim();
        if (pName && pName.length >= 2) pending.push(pName);
        continue;
      }

      // LAYER 1: Match comparator? + Value + Unit (both LTR & RTL order, zero bidi interference)
      var valUnit1 = new RegExp('([<>]=?\\s*)?(\\d+(?:\\.\\d+)?)\\s*' + UNIT_RE.source, 'i');
      var valUnit2 = new RegExp(UNIT_RE.source + '\\s*([<>]=?\\s*)?(\\d+(?:\\.\\d+)?)', 'i');
      var vm = line.match(valUnit1);
      var val = null, prefix = '', unit = '', matchStart = -1, matchLen = 0;

      if (vm) {
        prefix = (vm[1] || '').trim();
        val = parseFloat(vm[2]);
        unit = normalizeUnit(vm[3]);
        matchStart = vm.index;
        matchLen = vm[0].length;
      } else {
        var vm2 = line.match(valUnit2);
        if (vm2) {
          unit = normalizeUnit(vm2[1]);
          prefix = (vm2[2] || '').trim();
          val = parseFloat(vm2[3]);
          matchStart = vm2.index;
          matchLen = vm2[0].length;
        }
      }

      if (val !== null && !isNaN(val)) {
        var rawNamePart = (line.slice(0, matchStart) + ' ' + line.slice(matchStart + matchLen)).trim();
        var namePart = stripStrayNormNumbers(rawNamePart);
        if (namePart.length >= 2) {
          var b = matchBio(namePart);
          var finalUnit = unit || (b ? b.unit : '');
          var ev = evalBio(b, val, finalUnit);
          var dispVal = prefix ? (prefix + String(val)) : val;
          if (b) {
            found[b.key] = { key: b.key, name: b.name, val: val, displayVal: dispVal, unit: finalUnit, cat: b.cat, explain: b.explain || '', statusLabel: ev.label, statusCls: ev.cls };
          } else {
            var ck = 'custom_' + namePart.toLowerCase().replace(/[^a-z0-9\u0590-\u05ff]+/g, '_').replace(/^_|_$/g, '');
            if (ck.length > 7) {
              found[ck] = { key: ck, name: namePart, val: val, displayVal: dispVal, unit: finalUnit, cat: 'מדדים נוספים', explain: 'מדד מעבדה שזוהה אוטומטית מהקובץ', statusLabel: 'נקלט', statusCls: 'brand-soft-box' };
            }
          }
          continue;
        }
      }

      // LAYER 2: Known biomarker without explicit unit (or qualitative result)
      var kb = matchBio(line);
      if (kb) {
        var nm = line.match(/([<>]=?\s*)?(\d+(?:\.\d+)?)/);
        if (nm) {
          var pfx2 = (nm[1] || '').trim();
          var fv = parseFloat(nm[2]);
          if (!isNaN(fv) && fv < 10000) {
            var ev2 = evalBio(kb, fv, kb.unit);
            found[kb.key] = { key: kb.key, name: kb.name, val: fv, displayVal: pfx2 ? (pfx2 + String(fv)) : fv, unit: kb.unit, cat: kb.cat, explain: kb.explain || '', statusLabel: ev2.label, statusCls: ev2.cls };
            continue;
          }
        }
        var qm = line.match(/(NEGATIVE|POSITIVE|NON[\-\s]?REACTIVE|REACTIVE|NORMAL|BORDERLINE|TRACE|שלילי|חיובי|תקין|עקבות)/i);
        if (qm) {
          var qv = qm[1];
          var qGood = /NEGATIVE|NON[\-\s]?REACTIVE|NORMAL|שלילי|תקין/i.test(qv);
          found[kb.key] = { key: kb.key, name: kb.name, val: 0, displayVal: qv, unit: '', cat: kb.cat, explain: kb.explain || '', statusLabel: qGood ? 'תקין' : 'לתשומת לב', statusCls: qGood ? 'status-ok-box' : 'status-warn-box' };
          continue;
        }
      }

      // LAYER 3: Bidirectional Universal Catch-All ("TestName 5.9 AnyUnit" AND "5.9 AnyUnit TestName")
      var univLtr = line.match(/^([A-Za-z\u0590-\u05FF][A-Za-z0-9\u0590-\u05FF\.\-\s\/%#\(\)_]{1,42}?)\s+([<>]=?\s*)?(\d+(?:\.\d+)?)\s*([A-Za-zµμ%\/\*\^0-9\.\-]{0,18})?$/);
      var univRtl = !univLtr ? line.match(/^([<>]=?\s*)?(\d+(?:\.\d+)?)\s*([A-Za-zµμ%\/\*\^0-9\.\-]{1,18})\s+([A-Za-z\u0590-\u05FF][A-Za-z0-9\u0590-\u05FF\.\-\s\/%#\(\)_]{1,42})$/) : null;
      if (univLtr || univRtl) {
        var uName = stripStrayNormNumbers(univLtr ? univLtr[1] : univRtl[4]);
        var uPfx = ((univLtr ? univLtr[2] : univRtl[1]) || '').trim();
        var uVal = parseFloat(univLtr ? univLtr[3] : univRtl[2]);
        var uUnit = normalizeUnit(((univLtr ? univLtr[4] : univRtl[3]) || '').trim());
        if (!isNaN(uVal) && uName.length >= 2 && !/^(page|date|time|id|tel|fax|desirable|borderline|high|low|normal|עמוד|תאריך)$/i.test(uName)) {
          var ub = matchBio(uName);
          var uEv = evalBio(ub, uVal, uUnit || (ub ? ub.unit : ''));
          var uKey = ub ? ub.key : ('custom_' + uName.toLowerCase().replace(/[^a-z0-9\u0590-\u05ff]+/g, '_').replace(/^_|_$/g, ''));
          found[uKey] = {
            key: uKey,
            name: ub ? ub.name : uName,
            val: uVal,
            displayVal: uPfx ? (uPfx + String(uVal)) : uVal,
            unit: uUnit || (ub ? ub.unit : ''),
            cat: ub ? ub.cat : 'מדדים נוספים',
            explain: ub ? (ub.explain || '') : 'מדד מעבדה שזוהה אוטומטית מהקובץ',
            statusLabel: uEv.label,
            statusCls: uEv.cls
          };
          continue;
        }
      }

      // Qualitative universal catch-all
      var univQual = line.match(/^([A-Za-z\u0590-\u05FF][A-Za-z0-9\u0590-\u05FF\.\-\s\/\(\)]{1,35}?)\s+(NEGATIVE|POSITIVE|NON[\-\s]?REACTIVE|REACTIVE|NORMAL|TRACE|שלילי|חיובי|תקין|עקבות)$/i);
      if (univQual) {
        var qName = univQual[1].trim();
        var qVal = univQual[2].trim();
        var qOk = /NEGATIVE|NON[\-\s]?REACTIVE|NORMAL|שלילי|תקין/i.test(qVal);
        var qKey = 'custom_' + qName.toLowerCase().replace(/[^a-z0-9\u0590-\u05ff]+/g, '_').replace(/^_|_$/g, '');
        found[qKey] = { key: qKey, name: qName, val: 0, displayVal: qVal, unit: '', cat: 'סרולוגיה ושתן', explain: 'תוצאה איכותית', statusLabel: qOk ? 'תקין' : 'לתשומת לב', statusCls: qOk ? 'status-ok-box' : 'status-warn-box' };
        continue;
      }

      // LAYER 4: Flag genuine lab-like row for Gemini AI Auto-Rescue!
      if (/[A-Z]{2,}/.test(line) && line.length < 70 && !/^(DESIRABLE|BORDERLINE|HIGH|VERY HIGH|LOW|NORMAL|CLALIT|MACCABI)/i.test(line)) {
        unscanned.push(line);
      }
    }

    return { meta: meta, found: found, pending: pending, unscanned: unscanned };
  }

  /* --------------------------------------------------------------------
     4. ENGINE 2: GEMINI MULTIMODAL AI LAB EXPERT (VISION + TEXT RESCUE)
     -------------------------------------------------------------------- */
  async function callGeminiLabExtractor(partsArray) {
    var liveKey = ((window.__ltStorage ? window.__ltStorage.get('lior_tray_gemini_key') : '') || '').trim();
    var endpoints = [];
    if (window.location && /^https?:/.test(window.location.protocol)) {
      endpoints.push('/api/gemini');
    }
    if (liveKey) {
      var enc = encodeURIComponent(liveKey);
      endpoints.push(
        'https://aiplatform.googleapis.com/v1/publishers/google/models/gemini-2.5-flash:generateContent?key=' + enc,
        'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=' + enc,
        'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=' + enc
      );
    }
    if (endpoints.length === 0) return null;
    var instruction =
      'אתה מומחה עולמי לפענוח בדיקות דם ומעבדה (קופות חולים בישראל: כללית, מכבי, מאוחדת, לאומית ובתי חולים).\n' +
      'חלץ את כל תוצאות המעבדה מהטקסט או מהתמונה שצורפו והחזר אך ורק JSON תקין במבנה הבא (בלי טקסט נוסף ובלי markdown):\n' +
      '{"hmo":"","date":"","tests":[{"rawName":"NEUT.abs","val":5.9,"displayVal":"5.9","unit":"K/µL"}],"pending":["GLUCOSE"]}\n' +
      'כללים:\n' +
      '- אל תדלג על שום בדיקה! כולל ערכי 0.0 (כמו EOS.abs 0.0, BASO abs 0.0), כולל MCV/MCH/MPV, כולל תוצאות איכותיות (NEGATIVE/שלילי).\n' +
      '- התעלם ממספרי טווח הנורמה (מינימום/מקסימום) ומהערות שוליים/תאריכי שיטה.\n' +
      '- בדיקות שרשום לידן "בעבודה" הכנס רק ל-pending.';

    var payload = {
      contents: [{ role: 'user', parts: [{ text: instruction }].concat(partsArray) }]
    };

    for (var i = 0; i < endpoints.length; i++) {
      try {
        var ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
        var tid = ctrl ? setTimeout(function () { ctrl.abort(); }, 22000) : null;
        var resp = await fetch(endpoints[i], {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
          signal: ctrl ? ctrl.signal : undefined
        });
        if (!resp.ok) continue;
        var data = await resp.json();
        var cands = data && data.candidates && data.candidates[0];
        var pList = cands && cands.content && cands.content.parts ? cands.content.parts : [];
        var rawOut = pList.filter(function (p) { return typeof p.text === 'string' && !p.thought; }).map(function (p) { return p.text; }).join('\n').trim();
        var jMatch = rawOut.match(/\{[\s\S]*\}/);
        if (jMatch) {
          var parsed = JSON.parse(jMatch[0]);
          if (parsed && Array.isArray(parsed.tests)) return window.__ltSanitizeDeep ? window.__ltSanitizeDeep(parsed) : parsed;
        }
      } catch (e) {
        // Try next endpoint
      } finally {
        if (tid) clearTimeout(tid);
      }
    }
    return null;
  }

  function convertAiTestsToFoundMap(aiJson) {
    var found = {};
    if (!aiJson || !Array.isArray(aiJson.tests)) return found;
    aiJson.tests.forEach(function (t) {
      if (!t || !t.rawName) return;
      var nameClean = sanitizePdfLine(t.rawName);
      var unitClean = normalizeUnit(t.unit || '');
      var numVal = (t.val !== null && t.val !== undefined && t.val !== '' && !isNaN(Number(t.val))) ? Number(t.val) : null;
      var disp = (t.displayVal !== undefined && t.displayVal !== '') ? String(t.displayVal) : (numVal !== null ? numVal : '');
      if (disp === '') return;
      var b = matchBio(nameClean);
      var finalUnit = unitClean || (b ? b.unit : '');
      var ev = evalBio(b, numVal, finalUnit);
      var k = b ? b.key : ('custom_' + nameClean.toLowerCase().replace(/[^a-z0-9\u0590-\u05ff]+/g, '_').replace(/^_|_$/g, ''));
      found[k] = {
        key: k,
        name: b ? b.name : nameClean,
        val: numVal !== null ? numVal : 0,
        displayVal: disp,
        unit: finalUnit,
        cat: b ? b.cat : 'מדדים נוספים',
        explain: b ? (b.explain || '') : 'פוענח ע״י מומחה AI',
        statusLabel: ev.label,
        statusCls: ev.cls
      };
    });
    return found;
  }

  async function renderPdfPagesToBase64Images(pdf, maxPages) {
    var imgs = [];
    var count = Math.min(pdf.numPages, maxPages || 3);
    for (var p = 1; p <= count; p++) {
      var page = await pdf.getPage(p);
      var vp = page.getViewport({ scale: 1.65 });
      var canvas = document.createElement('canvas');
      canvas.width = vp.width;
      canvas.height = vp.height;
      var ctx = canvas.getContext('2d');
      await page.render({ canvasContext: ctx, viewport: vp }).promise;
      var dataUrl = canvas.toDataURL('image/jpeg', 0.85);
      var b64 = dataUrl.split(',')[1];
      if (b64) imgs.push({ inlineData: { mimeType: 'image/jpeg', data: b64 } });
    }
    return imgs;
  }

  function fileToBase64Part(file) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onload = function () {
        var res = String(reader.result || '');
        var b64 = res.indexOf(',') !== -1 ? res.split(',')[1] : res;
        resolve({ inlineData: { mimeType: file.type || 'image/jpeg', data: b64 } });
      };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }

  /* Bulletproof Hybrid PDF Reader (Coordinate Local + Automatic AI Rescue & Vision OCR) */
  async function readPdfFileHybrid(file, forceAi) {
    if (!window.pdfjsLib) {
      setScanningStatus('טוען מנוע קריאת PDF...');
      await new Promise(function (resolve, reject) {
        var sc = document.createElement('script');
        sc.src = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';
        sc.onload = resolve;
        sc.onerror = function () { reject(new Error('לא ניתן לטעון את ספריית ה-PDF — בדקי חיבור לאינטרנט.')); };
        document.head.appendChild(sc);
      });
      if (window.pdfjsLib && window.pdfjsLib.GlobalWorkerOptions) {
        window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
      }
    }
    if (!window.pdfjsLib) throw new Error('ספריית קריאת ה-PDF לא נטענה (בדקו חיבור לאינטרנט).');
    var buf = await file.arrayBuffer();
    var pdf = null;
    try {
      pdf = await window.pdfjsLib.getDocument({ data: buf, disableWorker: true }).promise;
    } catch (e1) {
      pdf = await window.pdfjsLib.getDocument({ data: buf }).promise;
    }

    var mergedFound = {};
    var mergedPending = [];
    var mergedUnscanned = [];
    var mergedMeta = { hmo: '', date: '' };
    var rawLines = [];
    var totalTextItems = 0;

    for (var p = 1; p <= pdf.numPages; p++) {
      var page = await pdf.getPage(p);
      var tc = await page.getTextContent();
      var items = [];
      tc.items.forEach(function (it) {
        var s = sanitizePdfLine(it.str);
        if (!s) return;
        totalTextItems++;
        var x = (it.transform && it.transform[4] !== undefined) ? it.transform[4] : 0;
        var y = (it.transform && it.transform[5] !== undefined) ? it.transform[5] : 0;
        items.push({ x: x, y: y, str: s });
      });

      items.sort(function (a, b) { return (b.y - a.y) || (b.x - a.x); });
      var rows = [];
      items.forEach(function (it) {
        var placed = false;
        for (var r = 0; r < rows.length; r++) {
          if (Math.abs(rows[r].y - it.y) <= 7) {
            rows[r].cells.push(it);
            placed = true;
            break;
          }
        }
        if (!placed) rows.push({ y: it.y, cells: [it] });
      });

      var pageRowStrings = rows.map(function (r) {
        r.cells.sort(function (a, b) { return b.x - a.x; });
        return sanitizePdfLine(r.cells.map(function (c) { return c.str; }).join(' '));
      });

      rawLines.push('=== ' + file.name + ' (עמוד ' + p + '/' + pdf.numPages + ') ===');
      rawLines = rawLines.concat(pageRowStrings);

      var pr = parseRowsFromPage(pageRowStrings);
      if (pr.meta.hmo && !mergedMeta.hmo) mergedMeta.hmo = pr.meta.hmo;
      if (pr.meta.date && !mergedMeta.date) mergedMeta.date = pr.meta.date;
      Object.keys(pr.found).forEach(function (k) { mergedFound[k] = pr.found[k]; });
      pr.pending.forEach(function (x) { if (mergedPending.indexOf(x) === -1) mergedPending.push(x); });
      pr.unscanned.forEach(function (x) { if (mergedUnscanned.indexOf(x) === -1) mergedUnscanned.push(x); });
    }

    var isImageOnly = totalTextItems < 6;
    var usedAi = false;

    // Automatic AI Vision if scanned image-only PDF, OR AI Text Rescue if any rows were unscanned or forceAi
    if (isImageOnly || forceAi) {
      setScanningStatus('מפעיל מנוע AI Vision לסריקת עמודי ה-PDF "' + file.name + '"...');
      var pageImgs = await renderPdfPagesToBase64Images(pdf, 3);
      if (pageImgs.length > 0) {
        var aiRes = await callGeminiLabExtractor(pageImgs);
        if (aiRes) {
          usedAi = true;
          isImageOnly = false;
          var aiMap = convertAiTestsToFoundMap(aiRes);
          Object.keys(aiMap).forEach(function (k) { mergedFound[k] = aiMap[k]; });
          if (aiRes.hmo && !mergedMeta.hmo) mergedMeta.hmo = aiRes.hmo;
          if (aiRes.date && !mergedMeta.date) mergedMeta.date = aiRes.date;
          (aiRes.pending || []).forEach(function (x) { if (mergedPending.indexOf(x) === -1) mergedPending.push(x); });
          mergedUnscanned = [];
        }
      }
    } else if (mergedUnscanned.length > 0) {
      setScanningStatus('מפעיל חילוץ משלים עם AI עבור ' + mergedUnscanned.length + ' שורות מורכבות...');
      var aiTextRes = await callGeminiLabExtractor([{ text: 'שורות לבדיקה מתוך ' + file.name + ':\n' + mergedUnscanned.join('\n') }]);
      if (aiTextRes) {
        usedAi = true;
        var rescueMap = convertAiTestsToFoundMap(aiTextRes);
        if (Object.keys(rescueMap).length > 0) {
          Object.keys(rescueMap).forEach(function (k) { mergedFound[k] = rescueMap[k]; });
          mergedUnscanned = [];
        }
      }
    }

    return {
      fileObj: file,
      fileName: file.name,
      pages: pdf.numPages,
      meta: mergedMeta,
      found: mergedFound,
      pending: mergedPending,
      unscanned: mergedUnscanned,
      rawLines: rawLines,
      isImageOnly: isImageOnly,
      usedAi: usedAi
    };
  }

  

    var SCANNED_STORAGE_KEY = 'lior_tray_scanned_labs_v1';
    var currentScannedState = { meta: { hmo: '', date: '' }, items: [] };
    var activeLabFilter = 'all';

    function loadSavedScannedLabs() {
      try {
        var raw = window.__ltStorage ? window.__ltStorage.get(SCANNED_STORAGE_KEY) : null;
        if (!raw) return;
        var parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.items)) {
          if (window.__ltSanitizeDeep) window.__ltSanitizeDeep(parsed);
          currentScannedState = parsed;
        }
      } catch (e) { ltWarn(e); }
    }

    var LAB_HISTORY_KEY = 'lior_tray_lab_prev_scan_v1';
    var prevLabValuesMap = {};

    function loadPreviousLabSnapshot() {
      try {
        var raw = window.__ltStorage ? window.__ltStorage.get(LAB_HISTORY_KEY) : null;
        if (raw) {
          var parsed = JSON.parse(raw);
          if (parsed && typeof parsed === 'object') prevLabValuesMap = window.__ltSanitizeDeep ? window.__ltSanitizeDeep(parsed) : parsed;
        }
      } catch (e) { ltWarn(e); }
    }

    function archiveCurrentAsPreviousIfDifferent(newItems) {
      try {
        if (!currentScannedState || !Array.isArray(currentScannedState.items) || currentScannedState.items.length === 0) return;
        var changed = false;
        var prevMap = {};
        currentScannedState.items.forEach(function (it) {
          if (it.val !== null && it.val !== undefined && !isNaN(Number(it.val))) {
            prevMap[it.key] = Number(it.val);
          }
        });
        (newItems || []).forEach(function (it) {
          if (prevMap[it.key] !== undefined && Number(it.val) !== prevMap[it.key]) changed = true;
        });
        if (changed) {
          prevLabValuesMap = prevMap;
          if (window.__ltStorage) window.__ltStorage.set(LAB_HISTORY_KEY, JSON.stringify(prevLabValuesMap));
        }
      } catch (e) { ltWarn(e); }
    }

    function saveScannedLabs() {
      try {
        if (window.__ltStorage) {
          window.__ltStorage.set(SCANNED_STORAGE_KEY, JSON.stringify(currentScannedState));
          if (typeof window.__scheduleCloudPush === 'function') window.__scheduleCloudPush();
        }
      } catch (e) { ltWarn(e); }
    }

    function findBiomarkerDef(key) {
      for (var i = 0; i < BIOMARKERS.length; i++) {
        if (BIOMARKERS[i].key === key) return BIOMARKERS[i];
      }
      return null;
    }

    function syncScannedLabsToDashboard(items, skipCloudSave) {
      if (!state || !state.labCurrentValues || !Array.isArray(items)) return 0;
      var palette = ['#5B21B6', '#7C3AED', '#0284C7', '#0D9488', '#D97706', '#E11D48'];
      var synced = 0;

      // Key metrics we always want reflected in the Donut / Optimal Target chart when scanned
      var chartPriorityKeys = {
        ferritin: true, b12: true, folate: true, magnesium: true, tsh: true, iron: true,
        vitd: true, hgb: true, wbc: true, glucose: true, hba1c: true, t3_free: true, t4_free: true
      };

      items.forEach(function (it) {
        if (it.val === null || it.val === undefined || isNaN(Number(it.val))) return;
        var numVal = Number(it.val);
        var existsInDefaults = defaultLabMetrics.some(function (m) { return m.key === it.key; });

        if (existsInDefaults) {
          state.labCurrentValues[it.key] = numVal;
          recordLabPoint(it.key, numVal);
          if (it.unit) {
            defaultLabMetrics.forEach(function (m) {
              if (m.key === it.key) m.unit = it.unit;
            });
          }
          synced++;
        } else if (chartPriorityKeys[it.key] && it.optMax) {
          var optTarget = it.direction === 'low_good' ? it.optMax : (it.optMin && it.optMax ? Number(((it.optMin + it.optMax) / 2).toFixed(1)) : (it.optMin || it.optMax));
          defaultLabMetrics.push({
            key: it.key,
            name: it.label,
            short: (it.label || it.key).split('(')[0].trim(),
            unit: it.unit || '',
            optimal: optTarget || numVal,
            color: palette[defaultLabMetrics.length % palette.length],
            darkColor: '#A78BFA',
            note: it.explain || 'חולץ אוטומטית מקובץ בדיקות הדם'
          });
          state.labCurrentValues[it.key] = numVal;
          recordLabPoint(it.key, numVal);
          synced++;
        }
      });

      if (synced > 0) {
        // Focus Donut chart on the first updated scanned metric so the user immediately sees it update
        for (var j = 0; j < items.length; j++) {
          if (state.labCurrentValues[items[j].key] !== undefined && defaultLabMetrics.some(function (m) { return m.key === items[j].key; })) {
            state.selectedLabMetric = items[j].key;
            break;
          }
        }
        if (!skipCloudSave) saveState();
        renderAll();
      }
      return synced;
    }

    function computeGaugePosition(it) {
      var n = Number(it.val);
      if (isNaN(n)) return null;
      var minV = (it.min !== undefined && it.min !== null) ? Number(it.min) : null;
      var maxV = (it.max !== undefined && it.max !== null) ? Number(it.max) : (it.optMax !== undefined ? Number(it.optMax) : null);
      if (minV === null || maxV === null || maxV <= minV) return null;

      var span = maxV - minV;
      var scaleMin = Math.max(0, minV - span * 0.25);
      var scaleMax = maxV + span * 0.25;
      var pct = ((n - scaleMin) / Math.max(0.0001, scaleMax - scaleMin)) * 100;
      pct = Math.max(3, Math.min(97, pct));

      var optL = ((minV - scaleMin) / (scaleMax - scaleMin)) * 100;
      var optW = ((maxV - minV) / (scaleMax - scaleMin)) * 100;
      return { pct: pct, optLeft: Math.max(0, optL), optWidth: Math.min(100, optW), minV: minV, maxV: maxV };
    }

    function renderScannedLabsUI() {
      var wrap = document.getElementById('ltScannedResultsWrap');
      var grid = document.getElementById('ltScannedLabsGrid');
      var metaEl = document.getElementById('ltScanMetaSummary');
      var clearBtn = document.getElementById('ltClearScannedLabsBtn');
      if (!wrap || !grid) return;

      // Always re-evaluate freshly against BIOMARKERS so evalCode ('bad'/'warn'/'ok') is 100% accurate
      var items = (currentScannedState.items || []).map(function (it) {
        var def = findBiomarkerDef(it.key);
        var ev = evalBio(def, it.val, it.unit);
        return {
          key: it.key,
          label: def ? (def.name || it.label || it.key) : (it.label || it.key),
          rawName: it.rawName || (def ? def.key : it.key),
          cat: def ? (def.cat || 'בדיקות נוספות') : (it.cat || 'בדיקות נוספות'),
          explain: def ? (def.explain || '') : (it.explain || ''),
          val: it.val,
          displayVal: it.displayVal !== undefined ? it.displayVal : it.val,
          unit: it.unit || (def ? def.unit : ''),
          min: def ? def.min : it.min,
          optMin: def ? def.optMin : it.optMin,
          optMax: def ? def.optMax : it.optMax,
          max: def ? def.max : it.max,
          direction: def ? (def.direction || 'range') : (it.direction || 'range'),
          evalLabel: ev.label,
          evalCls: ev.cls,
          evalCode: ev.code
        };
      });

      if (items.length === 0) {
        wrap.classList.add('hidden');
        if (clearBtn) clearBtn.classList.add('hidden');
        return;
      }

      wrap.classList.remove('hidden');
      if (clearBtn) clearBtn.classList.remove('hidden');

      var badItems = items.filter(function (x) { return x.evalCode === 'bad'; });
      var warnItems = items.filter(function (x) { return x.evalCode === 'warn'; });
      var okItems = items.filter(function (x) { return x.evalCode === 'ok'; });

      var metaParts = [];
      if (currentScannedState.meta && currentScannedState.meta.hmo) metaParts.push(currentScannedState.meta.hmo);
      if (currentScannedState.meta && currentScannedState.meta.date) metaParts.push(currentScannedState.meta.date);
      metaParts.push(items.length + ' מדדים');
      if (metaEl) metaEl.textContent = metaParts.join(' • ');

      var filtered = items.filter(function (x) {
        if (activeLabFilter === 'abnormal') return x.evalCode === 'bad' || x.evalCode === 'warn';
        if (activeLabFilter === 'ok') return x.evalCode === 'ok';
        return true;
      });

      grid.className = 'space-y-3';
      grid.innerHTML = '';

      // 1. Sleek, Minimal 1-Line Clinical Summary Strip (Zero Cartoon Pastel Boxes)
      var sumLine = document.createElement('div');
      sumLine.className = 'lt-clean-summary-bar';
      sumLine.innerHTML =
        '<span class="lt-dot-stat"><i style="background:#E11D48"></i><strong>' + badItems.length + '</strong> חריגים</span>' +
        '<span class="lt-dot-stat"><i style="background:#D97706"></i><strong>' + warnItems.length + '</strong> גבוליים</span>' +
        '<span class="lt-dot-stat"><i style="background:#10B981"></i><strong>' + okItems.length + '</strong> תקינים</span>';
      grid.appendChild(sumLine);

      function buildLabRow(it) {
        var row = document.createElement('div');
        row.className = 'lt-lab-row';
        var badgeTone = it.evalCode === 'bad' ? 'lt-badge-bad' : (it.evalCode === 'warn' ? 'lt-badge-warn' : 'lt-badge-ok');
        var dotTone = it.evalCode === 'bad' ? '#E11D48' : (it.evalCode === 'warn' ? '#D97706' : '#10B981');
        var gauge = computeGaugePosition(it);
        var gaugeHtml = gauge
          ? '<div class="lt-mini-gauge-wrap" title="טווח תקין: ' + gauge.minV + '–' + gauge.maxV + '">' +
              '<div class="lt-gauge-track">' +
                '<div class="lt-gauge-opt" style="left:' + gauge.optLeft.toFixed(1) + '%;width:' + gauge.optWidth.toFixed(1) + '%;"></div>' +
                '<div class="lt-gauge-dot" style="left:' + gauge.pct.toFixed(1) + '%;background:' + dotTone + ';"></div>' +
              '</div>' +
              '<div class="lt-mini-range-nums" dir="ltr"><span>' + gauge.minV + '</span><span>' + gauge.maxV + '</span></div>' +
            '</div>'
          : '';

        row.innerHTML =
          '<div class="min-w-0 flex-1">' +
            '<div class="text-xs sm:text-[13px] font-bold leading-snug">' + (it.label || it.key) + '</div>' +
            (it.explain ? '<div class="text-[11px] text-[var(--text-muted)] wrap-text">' + it.explain + '</div>' : '') +
          '</div>' +
          gaugeHtml +
          (function () {
            var prev = prevLabValuesMap && prevLabValuesMap[it.key];
            var curr = Number(it.val);
            var deltaHtml = '';
            if (prev !== undefined && !isNaN(curr) && curr !== prev) {
              var diff = Number((curr - prev).toFixed(2));
              var sign = diff > 0 ? '↑ +' : '↓ ';
              deltaHtml = '<span class="lt-delta-pill" title="לעומת בדיקה קודמת (' + prev + ')">' + sign + diff + '</span>';
            }
            return '<div class="lt-row-val-col">' +
              deltaHtml +
              '<span class="text-sm font-black tabular-nums">' + (it.displayVal !== undefined ? it.displayVal : it.val) + '</span>' +
              '<span class="text-[10px] font-semibold text-[var(--text-muted)]">' + (it.unit || '') + '</span>' +
            '</div>';
          })() +
          '<span class="lt-status-pill ' + badgeTone + '">' + (it.evalLabel || 'תקין') + '</span>';
        return row;
      }

      // 2. Show Flagged (Abnormal + Borderline) prominently at top
      var flagged = filtered.filter(function (x) { return x.evalCode === 'bad' || x.evalCode === 'warn'; });
      var normals = filtered.filter(function (x) { return x.evalCode === 'ok'; });
      flagged.sort(function (a, b) { return (a.evalCode === 'bad' ? 0 : 1) - (b.evalCode === 'bad' ? 0 : 1); });

      if (flagged.length > 0) {
        var flagWrap = document.createElement('div');
        flagWrap.className = 'lt-lab-table-box';
        var fh = document.createElement('div');
        fh.className = 'lt-lab-table-head';
        fh.textContent = 'מדדים שדורשים תשומת לב (' + flagged.length + ')';
        flagWrap.appendChild(fh);
        flagged.forEach(function (it) { flagWrap.appendChild(buildLabRow(it)); });
        grid.appendChild(flagWrap);
      }

      // 3. Normal tests inside a clean collapsible section (or open when filter === 'ok' or no flagged)
      if (normals.length > 0) {
        var det = document.createElement('details');
        det.className = 'lt-lab-table-box';
        if (activeLabFilter === 'ok' || flagged.length === 0) det.open = true;
        var sum = document.createElement('summary');
        sum.className = 'lt-lab-table-head cursor-pointer select-none flex items-center justify-between';
        sum.innerHTML = '<span>בדיקות תקינות (' + normals.length + ')</span><span class="text-[11px] font-bold text-[var(--text-muted)]">הצג / הסתר ▾</span>';
        det.appendChild(sum);
        normals.forEach(function (it) { det.appendChild(buildLabRow(it)); });
        grid.appendChild(det);
      }
    }

    function mapFoundToDisplayItems(foundMap) {
      var list = [];
      Object.keys(foundMap || {}).forEach(function (k) {
        var entry = foundMap[k];
        if (!entry) return;
        var def = findBiomarkerDef(k) || entry.def || null;
        var ev = evalBio(def, entry.val, entry.unit);
        list.push({
          key: k,
          label: def ? (def.name || def.key) : (entry.rawName || k),
          rawName: entry.rawName || (def ? def.key : k),
          cat: def ? (def.cat || 'בדיקות נוספות') : 'בדיקות נוספות',
          explain: def ? (def.explain || '') : '',
          val: entry.val,
          displayVal: entry.displayVal !== undefined ? entry.displayVal : entry.val,
          unit: entry.unit || (def ? def.unit : ''),
          min: def ? def.min : null,
          optMin: def ? def.optMin : null,
          optMax: def ? def.optMax : null,
          max: def ? def.max : null,
          direction: def ? (def.direction || 'range') : 'range',
          evalLabel: ev.label,
          evalCls: ev.cls,
          evalCode: ev.code
        });
      });
      return list;
    }

    async function handleLabFilesSelected(fileList) {
      if (!fileList || !fileList.length) return;
      var mergedFound = {};
      var mergedMeta = { hmo: '', date: '' };

      try {
        for (var i = 0; i < fileList.length; i++) {
          var file = fileList[i];
          var isPdf = /\.pdf$/i.test(file.name) || file.type === 'application/pdf';
          setScanningStatus('סורק את "' + file.name + '" (' + (i + 1) + '/' + fileList.length + ')...');

          if (isPdf) {
            var pdfRes = await readPdfFileHybrid(file, false);
            if (pdfRes.meta && pdfRes.meta.hmo && !mergedMeta.hmo) mergedMeta.hmo = pdfRes.meta.hmo;
            if (pdfRes.meta && pdfRes.meta.date && !mergedMeta.date) mergedMeta.date = pdfRes.meta.date;
            Object.keys(pdfRes.found || {}).forEach(function (k) { mergedFound[k] = pdfRes.found[k]; });
          } else if (/^image\//.test(file.type) || /\.(png|jpe?g|webp|heic)$/i.test(file.name)) {
            setScanningStatus('מפענח תמונת בדיקות דם "' + file.name + '" עם Gemini Vision...');
            var imgPart = await fileToBase64Part(file);
            var aiRes = await callGeminiLabExtractor([imgPart]);
            if (!aiRes) {
              setScanningStatus('לסריקת תמונה יש להגדיר מפתח Gemini בלשונית "הרופא של ליאור" (קובץ PDF נסרק אוטומטית גם בלי מפתח!).');
              return;
            }
            if (aiRes.hmo && !mergedMeta.hmo) mergedMeta.hmo = aiRes.hmo;
            if (aiRes.date && !mergedMeta.date) mergedMeta.date = aiRes.date;
            var aiMap = convertAiTestsToFoundMap(aiRes);
            Object.keys(aiMap).forEach(function (k) { mergedFound[k] = aiMap[k]; });
          }
        }

        var items = mapFoundToDisplayItems(mergedFound);
        if (items.length === 0) {
          setScanningStatus('לא זוהו תוצאות מעבדה בקובץ. נסי להעלות קובץ PDF ישיר מאפליקציית קופת החולים או להדביק טקסט.');
          return;
        }

        archiveCurrentAsPreviousIfDifferent(items);
        currentScannedState = { meta: mergedMeta, items: items };
        saveScannedLabs();
        var syncedCount = syncScannedLabsToDashboard(items);
        renderScannedLabsUI();
        setScanningStatus('✓ הסריקה הושלמה: חולצו ' + items.length + ' בדיקות דם' + (syncedCount > 0 ? ' ו-' + syncedCount + ' מדדי מפתח סונכרנו לגרפים!' : '.'));
        if (typeof showToast === 'function') showToast('חולצו ' + items.length + ' בדיקות דם בהצלחה ✓');
      } catch (err) {
        setScanningStatus('שגיאה בסריקה: ' + (err && err.message ? err.message : 'בדקי שהקובץ תקין ונסי שוב.'));
      }
    }

    // Bind UI Controls
    var fileInp = document.getElementById('ltLabFileInput');
    var togglePasteBtn = document.getElementById('ltTogglePasteLabBtn');
    var pasteBox = document.getElementById('ltPasteLabBox');
    var pasteRunBtn = document.getElementById('ltRunPasteScanBtn');
    var clearBtn = document.getElementById('ltClearScannedLabsBtn');
    var filterBtns = document.querySelectorAll('.lt-lab-filter-btn');

    if (fileInp) {
      fileInp.addEventListener('change', function () {
        handleLabFilesSelected(fileInp.files);
        fileInp.value = '';
      });
    }

    if (togglePasteBtn && pasteBox) {
      togglePasteBtn.addEventListener('click', function () {
        pasteBox.classList.toggle('hidden');
      });
    }

    if (pasteRunBtn) {
      pasteRunBtn.addEventListener('click', function () {
        var ta = document.getElementById('ltPasteLabTextarea');
        var raw = (ta && ta.value || '').trim();
        if (!raw) { setScanningStatus('הדביקי קודם את תוצאות הבדיקה בתיבה.'); if (ta) ta.focus(); return; }
        var lines = raw.split(/\r?\n/).map(sanitizePdfLine).filter(Boolean);
        var pr = parseRowsFromPage(lines);
        var items = mapFoundToDisplayItems(pr.found);
        if (items.length === 0) {
          setScanningStatus('לא זוהו ערכי מעבדה בטקסט שהודבק.');
          return;
        }
        archiveCurrentAsPreviousIfDifferent(items);
        currentScannedState = { meta: pr.meta || {}, items: items };
        saveScannedLabs();
        var syncedCount = syncScannedLabsToDashboard(items);
        renderScannedLabsUI();
        if (pasteBox) pasteBox.classList.add('hidden');
        setScanningStatus('✓ חולצו ' + items.length + ' בדיקות דם מהטקסט' + (syncedCount > 0 ? ' ו-' + syncedCount + ' מדדים עודכנו בגרפים!' : '.'));
      });
    }

    if (clearBtn) {
      clearBtn.addEventListener('click', function () {
        currentScannedState = { meta: { hmo: '', date: '' }, items: [] };
        saveScannedLabs();
        setScanningStatus('');
        renderScannedLabsUI();
      });
    }

    filterBtns.forEach(function (btn) {
      btn.addEventListener('click', function () {
        activeLabFilter = btn.getAttribute('data-lab-filter') || 'all';
        filterBtns.forEach(function (b) { b.classList.toggle('active', b === btn); });
        renderScannedLabsUI();
      });
    });

    window.__reloadScannedLabsFromStorage = function () {
      loadPreviousLabSnapshot();
      loadSavedScannedLabs();
      renderScannedLabsUI();
    };
    loadPreviousLabSnapshot();
    loadSavedScannedLabs();
    if (currentScannedState.items && currentScannedState.items.length > 0) {
      syncScannedLabsToDashboard(currentScannedState.items.map(function (it) {
        var def = findBiomarkerDef(it.key);
        return def ? Object.assign({}, it, { label: def.name, explain: def.explain, min: def.min, optMin: def.optMin, optMax: def.optMax, max: def.max, direction: def.direction }) : it;
      }), true);
    }
    renderScannedLabsUI();
  })();



  /* ======================================================================
     16. EVENT LISTENERS & BOOTSTRAP
     ====================================================================== */
  document.addEventListener('DOMContentLoaded', function () {
    loadState();
    applyCustomScheduleToProtocol();

    // Always open on today, and move to the new day even if the app stayed open overnight.
    ensureToday();
    setInterval(ensureToday, 20000);
    ['visibilitychange', 'pageshow'].forEach(function (ev) {
      (ev === 'pageshow' ? window : document).addEventListener(ev, function () { if (document.visibilityState === 'visible') ensureToday(); });
    });
    window.addEventListener('focus', ensureToday);

    // Tab Navigation
    document.querySelectorAll('[data-tab]').forEach(function (btn) {
      btn.onclick = function () { switchTab(btn.getAttribute('data-tab')); };
    });
    var bnavMore = document.getElementById('bnavMoreBtn');
    if (bnavMore) bnavMore.onclick = function () { if (typeof window.openSideNav === 'function') window.openSideNav(); };
    var replayOnb = document.getElementById('replayOnboardingBtn');
    if (replayOnb) replayOnb.onclick = openOnboarding;
    // First run: short onboarding (skipped when opened from a notification link).
    try {
      if (!localStorage.getItem('lior_tray_onboarded') && !location.search) setTimeout(openOnboarding, 600);
    } catch (e) { ltWarn(e); }
    // Opened from a supplement notification: ?take=<id> marks it, ?focus=<id> highlights it.
    setTimeout(function () {
      var qs;
      try { qs = new URLSearchParams(location.search); } catch (e) { return; }
      var takeId = qs.get('take'), focusId = qs.get('focus');
      if (qs.get('lowstock') === '1') {
        try { history.replaceState(history.state, '', location.pathname + location.hash); } catch (e) { ltWarn(e); }
        var note = executeAssistantAction({ type: 'add_low_stock_to_shop' }, true);
        switchTab('recipes');
        showToast(note || 'המלאי נבדק');
        return;
      }
      if (qs.get('inventory') === '1') {
        try { history.replaceState(history.state, '', location.pathname + location.hash); } catch (e) { ltWarn(e); }
        var invSeg = document.querySelector('[data-seg-target="metricsInventoryPanel"]');
        if (invSeg) invSeg.click();
        return;
      }
      if (!takeId && !focusId) return;
      try { history.replaceState(history.state, '', location.pathname + location.hash); } catch (e) { ltWarn(e); }
      var sid = String(takeId || focusId).split(':')[0];
      var supp = supplementsData.find(function (x) { return x.id === sid; });
      if (!supp) return;
      var ilN = getIsraelTimeInfo();
      state.selectedDayIndex = ilN.dayIndex;
      var dayN = state.days[ilN.dayIndex];
      var name = supp.shortName.split(' (')[0];
      var item = pillItem(dayN, takeId || focusId);
      if (takeId) {
        if (isMarked(dayN, item)) { showToast(itemName(item) + ' כבר מסומן להיום ✓'); return; }
        markItems(ilN.dayIndex, [item], 'סומן: ' + itemName(item) + ' ✓');
      } else {
        switchTab('today');
        var card = document.querySelector('[data-pill-toggle="' + sid + '"]');
        var shell = card && card.closest('.pill-card-shell, .tray-card, li, article, div');
        if (shell) {
          shell.scrollIntoView({ behavior: 'smooth', block: 'center' });
          shell.classList.add('pill-focus-flash');
          setTimeout(function () { shell.classList.remove('pill-focus-flash'); }, 2400);
        }
        if (!isMarked(dayN, item)) {
          showToast('הגיע הזמן ל' + name, function () { setTimeout(function () { markItems(getIsraelTimeInfo().dayIndex, [item], 'סומן: ' + itemName(item) + ' ✓'); }, 0); }, 'לקחתי ✓');
        }
      }
    }, 350);

    // Deep link (#recipes etc.) and a clean first history entry; other hashes (#key=, #yair) are left alone.
    (function () {
      var h = (location.hash || '').replace('#', '');
      if (h && KNOWN_TABS.indexOf(h) === -1) return;
      if (h) state.activeTab = h;
      try { history.replaceState({ ltTab: state.activeTab || 'today' }, '', '#' + (state.activeTab || 'today')); } catch (e) { ltWarn(e); }
    })();

    function jumpToScheduleEditor() {
      switchTab('config');
      var schedSeg = document.querySelector('[data-seg-target="configSchedulePanel"]');
      if (schedSeg) schedSeg.click();
      setTimeout(function () {
        var card = document.getElementById('personalScheduleCard');
        if (card) card.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 100);
    }

    // Header buttons
    var hStreak = document.getElementById('headerStreakBtn');
    if (hStreak) hStreak.onclick = function () {
      switchTab('config');
      var prefsSeg = document.querySelector('[data-seg-target="configPrefsPanel"]');
      if (prefsSeg) prefsSeg.click();
    };

    var soundBtn = document.getElementById('soundToggleBtn');
    if (soundBtn) {
      soundBtn.onclick = function () {
        state.soundEnabled = !state.soundEnabled;
        saveState();
        applyThemeAndSoundIcons();
        renderSettingsAndCharts();
        showToast(state.soundEnabled ? 'צלילים הופעלו 🔊' : 'צלילים הושתקו 🔇');
      };
    }

    var themeBtn = document.getElementById('themeToggleBtn');
    if (themeBtn) {
      themeBtn.onclick = function () {
        window.__ltSetThemeManually(!state.darkTheme);
        saveState();
        renderAll();
      };
    }

    // Home Quick Shortcuts
    var heroSchedBtn = document.getElementById('heroQuickScheduleBtn');
    if (heroSchedBtn) heroSchedBtn.onclick = jumpToScheduleEditor;

    var homeFixBtn = document.getElementById('homeScheduleFixBtn');
    if (homeFixBtn) homeFixBtn.onclick = jumpToScheduleEditor;

    var protoEditSchedBtn = document.getElementById('protoEditScheduleBtn');
    if (protoEditSchedBtn) protoEditSchedBtn.onclick = jumpToScheduleEditor;

    var remEditSchedBtn = document.getElementById('remindersEditSchedBtn');
    if (remEditSchedBtn) remEditSchedBtn.onclick = jumpToScheduleEditor;

    var heroIcs = document.getElementById('heroQuickIcsBtn');
    if (heroIcs) heroIcs.onclick = function () { switchTab('reminders'); };

    var missedAi = document.getElementById('missedAskAiBtn');
    if (missedAi) {
      missedAi.onclick = function () {
        switchTab('assistant');
        sendChatMessage('פספסנו היום חלק מהכדורים או הארוחות — ד״ר, מה הכי נכון לעשות עכשיו?');
      };
    }

    // Personal Schedule Builder Listeners
    var schedWakeInp = document.getElementById('schedWakeInput');
    var schedSleepInp = document.getElementById('schedSleepInput');
    var schedAutoChk = document.getElementById('schedAutoSyncChk');

    function handleWakeOrSleepUpdate(newWake, newSleep) {
      var d = getActiveScheduleDraft();
      var w = newWake || d.wakeTime || '07:00';
      var sl = newSleep || d.sleepTime || '23:00';
      if (autoShiftOnWakeChange) {
        scheduleDraft = computeAutoMetabolicSchedule(w, sl);
      } else {
        d.wakeTime = w;
        d.sleepTime = sl;
      }
      renderScheduleEditor();
    }

    if (schedAutoChk) {
      schedAutoChk.onchange = function () {
        autoShiftOnWakeChange = !!schedAutoChk.checked;
      };
    }

    // 1-Tap Routine Preset Buttons
    document.querySelectorAll('.sched-preset-btn').forEach(function (b) {
      b.onclick = function () {
        var pair = (b.getAttribute('data-sched-preset') || '').split('|');
        if (pair.length === 2) {
          scheduleDraft = computeAutoMetabolicSchedule(pair[0], pair[1]);
          playChime('tap');
          renderScheduleEditor();
          showToast('נבחרה שגרת ' + pair[0] + '–' + pair[1] + ' ✨ לחצי "שמור שעות" להחלה');
        }
      };
    });

    // Wake & Sleep ±30m Stepper Buttons
    var wakeMinus = document.getElementById('schedWakeMinusBtn');
    var wakePlus = document.getElementById('schedWakePlusBtn');
    var sleepMinus = document.getElementById('schedSleepMinusBtn');
    var sleepPlus = document.getElementById('schedSleepPlusBtn');

    if (wakeMinus) wakeMinus.onclick = function () {
      var d = getActiveScheduleDraft();
      playChime('tap');
      handleWakeOrSleepUpdate(nudgeTimeStr(d.wakeTime, -30), d.sleepTime);
    };
    if (wakePlus) wakePlus.onclick = function () {
      var d = getActiveScheduleDraft();
      playChime('tap');
      handleWakeOrSleepUpdate(nudgeTimeStr(d.wakeTime, 30), d.sleepTime);
    };
    if (sleepMinus) sleepMinus.onclick = function () {
      var d = getActiveScheduleDraft();
      playChime('tap');
      handleWakeOrSleepUpdate(d.wakeTime, nudgeTimeStr(d.sleepTime, -30));
    };
    if (sleepPlus) sleepPlus.onclick = function () {
      var d = getActiveScheduleDraft();
      playChime('tap');
      handleWakeOrSleepUpdate(d.wakeTime, nudgeTimeStr(d.sleepTime, 30));
    };

    if (schedWakeInp) {
      schedWakeInp.onchange = function () {
        handleWakeOrSleepUpdate(schedWakeInp.value || '07:00', getActiveScheduleDraft().sleepTime);
      };
    }
    if (schedSleepInp) {
      schedSleepInp.onchange = function () {
        handleWakeOrSleepUpdate(getActiveScheduleDraft().wakeTime, schedSleepInp.value || '23:00');
      };
    }

    var schedAutoBtn = document.getElementById('schedAutoBuildBtn');
    if (schedAutoBtn) {
      schedAutoBtn.onclick = function () {
        var w = (schedWakeInp && schedWakeInp.value) || '07:00';
        var sl = (schedSleepInp && schedSleepInp.value) || '23:00';
        scheduleDraft = computeAutoMetabolicSchedule(w, sl);
        playChime('tap');
        renderScheduleEditor();
        showToast('נבנה לו״ז מטבולי מותאם לקימה ב-' + w + ' ✨ לחצי "שמור" להחלה');
      };
    }

    var schedResetBtn = document.getElementById('schedResetDefaultBtn');
    if (schedResetBtn) {
      schedResetBtn.onclick = function () {
        scheduleDraft = Object.assign({}, DEFAULT_CUSTOM_SCHEDULE);
        playChime('tap');
        renderScheduleEditor();
        showToast('שוחזרו שעות המקור (07:00) — לחצי "שמור" להחלה');
      };
    }

    var schedSaveBtn = document.getElementById('schedSaveApplyBtn');
    if (schedSaveBtn) {
      schedSaveBtn.onclick = function () {
        var draft = getActiveScheduleDraft();
        state.customSchedule = Object.assign({}, DEFAULT_CUSTOM_SCHEDULE, draft);
        var res = applyCustomScheduleToProtocol();
        saveState();
        renderAll();
        playChime(res.status === 'ok' ? 'celebrate' : 'tap');
        if (res.status === 'danger') {
          showToast('השעות נשמרו — שימי לב להתראת ההתנגשות המטבולית ⛔');
        } else if (res.status === 'warn') {
          showToast('השעות נשמרו בכל האפליקציה עם ' + res.warnCount + ' הערות מטבוליות ⚠️');
        } else {
          showToast('השעות האישיות של ליאור נשמרו וסונכרנו בכל האפליקציה ✓');
        }
      };
    }

    var wPlus = document.getElementById('waterPlusBtn');
    var wMinus = document.getElementById('waterMinusBtn');
    if (wPlus) wPlus.onclick = function () {
      var d = state.days[state.selectedDayIndex] || createEmptyDay();
      d.waterCount = Math.min(20, (d.waterCount || 0) + 1);
      playChime('tap');
      saveState();
      renderAll();
    };
    if (wMinus) wMinus.onclick = function () {
      var d = state.days[state.selectedDayIndex] || createEmptyDay();
      if ((d.waterCount || 0) > 0) d.waterCount--;
      saveState();
      renderAll();
    };

    var moodClose = document.getElementById('moodTipCloseBtn');
    if (moodClose) moodClose.onclick = function () {
      var d = state.days[state.selectedDayIndex];
      if (d) d.mood = null;
      saveState();
      renderDayAndWaterRow();
    };

    // 2-step accidental-tap protection for Reset Day
    var resetDay = document.getElementById('resetCurrentDayBtn');
    var resetArmTimer = null;
    var resetArmed = false;
    if (resetDay) {
      resetDay.onclick = function () {
        if (!resetArmed) {
          resetArmed = true;
          resetDay.textContent = 'לחצי שוב לאישור איפוס ⚠️';
          resetDay.classList.add('text-rose-400');
          clearTimeout(resetArmTimer);
          resetArmTimer = setTimeout(function () {
            resetArmed = false;
            resetDay.textContent = 'איפוס יום ↺';
            resetDay.classList.remove('text-rose-400');
          }, 3200);
          return;
        }
        resetArmed = false;
        clearTimeout(resetArmTimer);
        resetDay.textContent = 'איפוס יום ↺';
        resetDay.classList.remove('text-rose-400');
        state.days[state.selectedDayIndex] = createEmptyDay(getDateKeyForWeekDayIndex(state.selectedDayIndex));
        syncDayCompletionToRealCalendar(state.selectedDayIndex);
        saveState();
        renderAll();
        showToast('היום אופס בהצלחה ✓');
      };
    }

    // Protocol tab actions
    var copyProto = document.getElementById('copyProtocolWaBtn');
    if (copyProto) {
      copyProto.onclick = function () {
        var lines = ['🌿 *פרוטוקול התוספים של ליאור:*'];
        supplementsData.forEach(function (s) {
          lines.push(s.dueTimeStr + ' • ' + s.icon + ' ' + s.shortName + ' (' + s.brand + ' — ' + s.dose + ')');
        });
        copyTextToClipboard(lines.join('\n'), 'הפרוטוקול הועתק לוואטסאפ 📋');
      };
    }
    var printProto = document.getElementById('printProtocolBtn');
    if (printProto) printProto.onclick = function () { window.print(); };
    var docShareBtn = document.getElementById('doctorReportShareBtn');
    if (docShareBtn) docShareBtn.onclick = shareDoctorReport;
    var docReportBtn = document.getElementById('doctorReportBtn');
    if (docReportBtn) docReportBtn.onclick = function () {
      buildDoctorReport(30);
      document.body.classList.add('printing-doctor-report');
      var done = function () { document.body.classList.remove('printing-doctor-report'); window.removeEventListener('afterprint', done); };
      window.addEventListener('afterprint', done);
      setTimeout(function () { window.print(); setTimeout(done, 1500); }, 50);
    };

    // Recipes & Shopping actions
    document.querySelectorAll('.recipes-view-btn').forEach(function (b) {
      b.onclick = function () {
        state.recipesSubTab = b.getAttribute('data-recipes-view') || 'recipes';
        saveState();
        renderRecipesTab();
        renderShoppingList();
      };
    });

    var recSearch = document.getElementById('recipeSearchInput');
    var clearRecSearch = document.getElementById('clearRecipeSearchBtn');
    if (recSearch) {
      recSearch.oninput = function () {
        state.recipeSearch = recSearch.value;
        renderRecipesTab();
      };
    }
    var resetFiltersBtn = document.getElementById('recipeResetFiltersBtn');
    if (resetFiltersBtn) {
      resetFiltersBtn.onclick = function () {
        state.recipeSearch = '';
        state.recipeFilter = 'all';
        renderRecipesTab();
      };
    }
    if (clearRecSearch && recSearch) {
      clearRecSearch.onclick = function () {
        recSearch.value = '';
        state.recipeSearch = '';
        renderRecipesTab();
      };
    }
    var rndRecBtn = document.getElementById('randomRecipeBtn');
    if (rndRecBtn) {
      rndRecBtn.onclick = function () {
        var pick = recipesCatalog[Math.floor(Math.random() * recipesCatalog.length)];
        if (!pick) return;
        state.recipeFilter = 'all';
        state.recipeSearch = '';
        playChime('tap');
        renderRecipesTab();
        window.openCookingMode(pick.id);
      };
    }
    document.querySelectorAll('.rec-filter-btn').forEach(function (b) {
      b.onclick = function () {
        state.recipeFilter = b.getAttribute('data-rec-filter');
        renderRecipesTab();
      };
    });

    var addShopInp = document.getElementById('newShopItemInput');
    var addShopCatSel = document.getElementById('newShopCatSelect');
    var addShopBtn = document.getElementById('addShopItemBtn');
    if (addShopBtn && addShopInp) {
      addShopBtn.onclick = function () {
        if (!addShopInp.value.trim()) { showToast('כתבי שם של מוצר ואז לחצי הוספה'); addShopInp.focus(); return; }
        addShoppingItemByName(addShopInp.value, addShopCatSel ? addShopCatSel.value : 'auto');
        addShopInp.value = '';
      };
      addShopInp.onkeydown = function (e) {
        if (e.key === 'Enter') {
          addShoppingItemByName(addShopInp.value, addShopCatSel ? addShopCatSel.value : 'auto');
          addShopInp.value = '';
        }
      };
    }

    document.querySelectorAll('.quick-shop-btn').forEach(function (b) {
      b.onclick = function () { addShoppingItemByName(b.getAttribute('data-quick-shop')); };
    });

    document.querySelectorAll('.shop-cat-filter-btn').forEach(function (b) {
      b.onclick = function () {
        state.shoppingCatFilter = b.getAttribute('data-shop-cat-filter') || 'all';
        saveState();
        renderShoppingList();
      };
    });

    var copyShopWa = document.getElementById('copyShoppingWaBtn');
    if (copyShopWa) {
      copyShopWa.onclick = function () {
        var pending = state.shoppingList.filter(function (x) { return !x.checked; });
        if (pending.length === 0) { showToast('אין פריטים פתוחים להעתקה'); return; }
        var msg = '🛒 *רשימת הקניות של ליאור:*\n' + pending.map(function (x) { return '• ' + x.name + ' ×' + (x.qty || 1); }).join('\n');
        copyTextToClipboard(msg, 'רשימת הקניות הועתקה לוואטסאפ 📲');
      };
    }

    var clearCheckedShop = document.getElementById('clearCheckedShopBtn');
    if (clearCheckedShop) {
      clearCheckedShop.onclick = function () {
        var before = state.shoppingList.slice();
        var removed = before.length - before.filter(function (x) { return !x.checked; }).length;
        if (!removed) { showToast('אין פריטים מסומנים לניקוי'); return; }
        state.shoppingList = before.filter(function (x) { return !x.checked; });
        saveState();
        renderShoppingList();
        showToast((removed === 1 ? 'נוקה פריט אחד שנקנה' : 'נוקו ' + removed + ' פריטים שנקנו') + ' 🧹', function () {
          state.shoppingList = before;
          saveState();
          renderShoppingList();
        });
      };
    }

    var restoreBaseShop = document.getElementById('restoreBaseShopBtn');
    if (restoreBaseShop) {
      restoreBaseShop.onclick = function () {
        defaultShoppingItems.forEach(function (it) {
          if (!state.shoppingList.some(function (x) { return x.name === it.name; })) {
            state.shoppingList.push(Object.assign({}, it, { id: 'sh_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6) }));
          }
        });
        saveState();
        renderShoppingList();
        showToast('סל הבסיס נטען ✓');
      };
    }

    // Settings & Lab Updates
    var saveLabBtn = document.getElementById('saveLabValBtn');
    var labValInp = document.getElementById('updateLabValInput');
    if (saveLabBtn && labValInp) {
      saveLabBtn.onclick = function () {
        var v = parseFloat(labValInp.value);
        if (isNaN(v) || v < 0) { showToast('הקלידי ערך של בדיקה'); labValInp.focus(); return; }
        state.labCurrentValues[state.selectedLabMetric] = v;
        recordLabPoint(state.selectedLabMetric, v);
        playChime('tap');
        saveState();
        renderSettingsAndCharts();
        showToast('המדד עודכן בגרף העוגה ובמסלול האופטימלי 📊');
      };
    }

    var addLowBtn = document.getElementById('addAllLowStockBtn');
    if (addLowBtn) {
      addLowBtn.onclick = function () {
        executeAssistantAction({ type: 'add_low_stock_to_shop' });
      };
    }

    document.querySelectorAll('.water-goal-btn').forEach(function (b) {
      b.onclick = function () {
        state.waterGoal = parseInt(b.getAttribute('data-water-goal'), 10);
        saveState();
        renderAll();
        showToast('יעד המים עודכן ל-' + state.waterGoal + ' כוסות 💧');
      };
    });

    document.querySelectorAll('.grace-btn').forEach(function (b) {
      b.onclick = function () {
        state.missedGraceMinutes = parseInt(b.getAttribute('data-grace'), 10);
        saveState();
        renderAll();
        showToast('זמן התראת הפספוס עודכן ✓');
      };
    });

    var sThemeBtn = document.getElementById('settingsThemeBtn');
    if (sThemeBtn) sThemeBtn.onclick = function () { window.__ltSetThemeManually(!state.darkTheme); saveState(); renderAll(); };
    var sSoundBtn = document.getElementById('settingsSoundBtn');
    if (sSoundBtn) sSoundBtn.onclick = function () { state.soundEnabled = !state.soundEnabled; saveState(); applyThemeAndSoundIcons(); renderSettingsAndCharts(); };

    // Backup & Restore JSON
    var exportBtn = document.getElementById('exportBackupBtn');
    if (exportBtn) {
      exportBtn.onclick = function () {
        try {
          var blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json;charset=utf-8' });
          var url = URL.createObjectURL(blob);
          var a = document.createElement('a');
          a.href = url;
          a.download = 'LIOR_TRAY_Backup_' + getIsraelDateKeyOffset(0) + '.json';
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          URL.revokeObjectURL(url);
          showToast('קובץ הגיבוי נשמר בהצלחה 💾');
        } catch (e) {
          showToast('שגיאה ביצירת קובץ גיבוי');
        }
      };
    }

    var importInp = document.getElementById('importBackupInput');
    if (importInp) {
      importInp.onchange = function (e) {
        var file = e.target && e.target.files && e.target.files[0];
        if (!file) return;
        var reader = new FileReader();
        reader.onload = function (ev) {
          try {
            var imported = JSON.parse(String(ev.target.result || '{}'));
            if (imported && imported.days && imported.labCurrentValues) {
              if (!window.confirm('שחזור הגיבוי יחליף את כל הנתונים הנוכחיים במכשיר ובענן. להמשיך?')) { importInp.value = ''; return; }
              sanitizeDeep(imported);
              state = Object.assign(buildDefaultState(), imported, { trackingResetAt: Math.max(TRACKING_START, state.trackingResetAt || 0) });
              rolloverWeekDays();
              state.selectedDayIndex = getIsraelTimeInfo().dayIndex;
              scheduleDraft = Object.assign({}, DEFAULT_CUSTOM_SCHEDULE, state.customSchedule || {});
              applyCustomScheduleToProtocol();
              saveState();
              renderAll();
              playChime('celebrate');
              showToast('הנתונים שוחזרו בהצלחה ✓');
            } else {
              showToast('קובץ גיבוי לא תקין');
            }
          } catch (err) {
            showToast('לא ניתן לקרוא את הקובץ');
          }
          importInp.value = '';
        };
        reader.readAsText(file);
      };
    }

    var restartBtn = document.getElementById('restartTrackingBtn');
    if (restartBtn) {
      restartBtn.onclick = function () {
        if (!window.confirm('כל הסימונים, המים, מצב הרוח, ההיסטוריה והרצף יימחקו בכל המכשירים. השעות, בדיקות הדם והקניות נשארות. להתחיל מחדש?')) return;
        restartTracking(state, Date.now());
        saveState();
        renderAll();
        showToast('המעקב התחיל מחדש ✓');
      };
    }

    // Matrix Preset Buttons
    document.querySelectorAll('.matrix-preset-btn').forEach(function (b) {
      b.onclick = function () {
        state.matrixPillId = b.getAttribute('data-preset-pill') || 'supp_iron';
        state.matrixFoodKey = b.getAttribute('data-preset-food') || 'coffee';
        playChime('tap');
        renderMatrixTab();
      };
    });

    // Reminders ICS & Daily Summary WhatsApp
    var icsBtn = document.getElementById('downloadIcsBtn');
    if (icsBtn) icsBtn.onclick = downloadLiorIcsFile;

    var dailySummaryWaBtn = document.getElementById('sendDailySummaryWaBtn');
    if (dailySummaryWaBtn) {
      dailySummaryWaBtn.onclick = function () {
        var il = getIsraelTimeInfo();
        var d = state.days[il.dayIndex] || createEmptyDay();
        var pDone = supplementsData.filter(function (s) { return !!d.checkedSupplements[s.id]; });
        var mDone = stationsTemplate.filter(function (st) { return !!d.checkedMeals[st.slotKey]; });
        var msg = '🌿 *סיכום יומי — LIOR TRAY* (' + il.dateLabel + ')\n' +
          '🔥 רצף התמדה: ' + calculateStreak() + ' ימים\n' +
          '💊 כדורים: ' + pDone.length + '/6' + (pDone.length ? (' (' + pDone.map(function (s) { return s.shortName.split(' (')[0]; }).join(', ') + ')') : '') + '\n' +
          '🍽️ ארוחות ותחנות: ' + mDone.length + '/6\n' +
          '💧 מים: ' + (d.waterCount || 0) + '/' + (state.waterGoal || 10);
        copyTextToClipboard(msg, 'סיכום היום הועתק לוואטסאפ 📊');
      };
    }

    // Assistant Chat (100% Preserved)
    var chatInp = document.getElementById('aiChatInput');
    var chatSend = document.getElementById('aiChatSendBtn');
    if (chatSend && chatInp) {
      var sendTyped = function () {
        if (isAssistantLoading) return; // keep the text until the previous answer arrives
        if (!chatInp.value.trim()) { showToast('כתבי שאלה ואז לחצי על התייעצי'); chatInp.focus(); return; }
        sendChatMessage(chatInp.value);
        chatInp.value = '';
      };
      chatSend.onclick = sendTyped;
      chatInp.onkeydown = function (e) {
        if (e.key === 'Enter' && !e.isComposing) {
          e.preventDefault();
          sendTyped();
        }
      };
    }
    document.querySelectorAll('.ai-quick-q, [data-ai-prompt]').forEach(function (b) {
      b.onclick = function () { sendChatMessage(b.getAttribute('data-ai-prompt') || b.textContent); };
    });
    var clearChat = document.getElementById('clearChatBtn');
    if (clearChat) {
      clearChat.onclick = function () {
        var prevHistory = state.chatHistory.slice();
        var prevSession = doctorSession;
        doctorSession = createDoctorSession();
        state.chatHistory = buildDefaultState().chatHistory;
        saveState();
        renderChat();
        showToast('השיחה נוקתה', function () {
          doctorSession = prevSession;
          state.chatHistory = prevHistory;
          saveState();
          renderChat();
        });
      };
    }

    // Irregular Day Mode Listeners (Temporary for Today Only)
    var irregLate = document.getElementById('irregularLateBtn');
    var irregSick = document.getElementById('irregularSickBtn');
    var irregReset = document.getElementById('irregularResetBtn');
    var sugarSnackBtn = document.getElementById('sugarGapSnackBtn');

    if (irregLate) {
      irregLate.onclick = function () {
        var d = state.days[state.selectedDayIndex] || createEmptyDay();
        d.irregularMode = (d.irregularMode === 'late') ? null : 'late';
        playChime('tap');
        saveState();
        renderAll();
        showToast(d.irregularMode === 'late' ? 'הופעל מצב "קמתי מאוחר" (+2ש׳ להיום בלבד) 🌤️' : 'חזרה לשעות הרגילות ✓');
      };
    }
    if (irregSick) {
      irregSick.onclick = function () {
        var d = state.days[state.selectedDayIndex] || createEmptyDay();
        d.irregularMode = (d.irregularMode === 'sick') ? null : 'sick';
        playChime('tap');
        saveState();
        renderAll();
        showToast(d.irregularMode === 'sick' ? 'הופעל "יום מחלה" — ברזל מושהה להיום, דגש על שתייה ומנוחה 🤒' : 'חזרה למצב רגיל ✓');
      };
    }
    if (irregReset) {
      irregReset.onclick = function () {
        var d = state.days[state.selectedDayIndex] || createEmptyDay();
        d.irregularMode = null;
        playChime('tap');
        saveState();
        renderAll();
        showToast('חזרת ליום רגיל ✓');
      };
    }
    if (sugarSnackBtn) {
      sugarSnackBtn.onclick = function () {
        state.recipeFilter = 'snack';
        state.recipesSubTab = 'recipes';
        switchTab('recipes');
      };
    }

    // Supermarket One-Hand Mode Toggle
    var superToggle = document.getElementById('supermarketModeToggleBtn');
    if (superToggle) {
      superToggle.onclick = function () {
        state.supermarketMode = !state.supermarketMode;
        playChime('tap');
        saveState();
        renderShoppingList();
        showToast(state.supermarketMode ? 'מצב סופר הופעל — שורות גדולות ליד אחת 🛒' : 'חזרה לתצוגת מחלקות ✓');
      };
    }

    // Distraction-Free Cooking Mode Controller (with Wake Lock API)
    var cookWakeLockSentinel = null;
    var activeCookRecipeId = null;
    var activeCookDoneSteps = {};

    async function requestCookWakeLock() {
      var badge = document.getElementById('cookWakeLockBadge');
      try {
        if ('wakeLock' in navigator && navigator.wakeLock) {
          cookWakeLockSentinel = await navigator.wakeLock.request('screen');
          if (badge) badge.classList.remove('hidden');
        }
      } catch (e) {
        if (badge) badge.classList.add('hidden');
      }
    }

    function releaseCookWakeLock() {
      var badge = document.getElementById('cookWakeLockBadge');
      if (badge) badge.classList.add('hidden');
      try {
        if (cookWakeLockSentinel) {
          cookWakeLockSentinel.release();
          cookWakeLockSentinel = null;
        }
      } catch (e) { ltWarn(e); }
    }

    function renderCookModalSteps(rec) {
      var stepsBox = document.getElementById('cookModalSteps');
      var progEl = document.getElementById('cookStepsProgress');
      if (!stepsBox || !rec) return;
      var steps = rec.prepSteps || [];
      var doneCount = 0;
      stepsBox.innerHTML = steps.map(function (st, idx) {
        var isDone = !!activeCookDoneSteps[idx];
        if (isDone) doneCount++;
        return '<button type="button" data-cook-step="' + idx + '" class="cook-step-card w-full text-right tray-elevated p-4 rounded-2xl border flex items-start gap-3 ' + (isDone ? 'step-done' : 'border-[var(--border-subtle)]') + '">' +
          '<span class="w-7 h-7 rounded-xl font-black text-xs flex items-center justify-center shrink-0 mt-0.5 ' + (isDone ? 'bg-[var(--brand)] text-white check-pop' : 'tray-card brand-text') + '">' + (isDone ? '✓' : (idx + 1)) + '</span>' +
          '<span class="text-sm sm:text-base font-bold leading-relaxed ' + (isDone ? 'line-through' : '') + '">' + st + '</span>' +
        '</button>';
      }).join('');
      if (progEl) progEl.textContent = doneCount + '/' + steps.length;
      stepsBox.querySelectorAll('[data-cook-step]').forEach(function (b) {
        b.onclick = function () {
          var i = b.getAttribute('data-cook-step');
          activeCookDoneSteps[i] = !activeCookDoneSteps[i];
          playChime('tap');
          renderCookModalSteps(rec);
        };
      });
    }

    function setCookHeader(rec) {
      document.getElementById('cookModalArt').innerHTML = art3d(rec.art || 'bowl', '');
      document.getElementById('cookModalWhy').textContent = rec.whyLior;
      document.getElementById('cookModalTags').innerHTML = rec.tags.map(function (t) { return '<span>' + t + '</span>'; }).join('');
      var fav = document.getElementById('cookModalFav');
      fav.innerHTML = favButton(rec.id, state.favoriteRecipes.indexOf(rec.id) !== -1);
      fav.firstChild.onclick = function () { toggleFavorite(rec.id); setCookHeader(rec); };
      document.getElementById('cookShareBtn').onclick = function () { shareRecipe(rec); };
    }

    window.openCookingMode = function (recId) {
      var rec = recipesCatalog.find(function (x) { return x.id === recId; });
      var modal = document.getElementById('cookingModeModal');
      if (!rec || !modal) return;
      activeCookRecipeId = rec.id;
      activeCookDoneSteps = {};
      var titleEl = document.getElementById('cookModalTitle');
      var metaEl = document.getElementById('cookModalMeta');
      var ingEl = document.getElementById('cookModalIngredients');
      if (titleEl) titleEl.textContent = rec.title;
      setCookHeader(rec);
      if (metaEl) metaEl.textContent = rec.time + ' · ' + rec.catLabel.split(' (')[0];
      if (ingEl) {
        ingEl.innerHTML = rec.ingredients.map(function (ing) {
          return '<span class="text-xs font-bold px-2.5 py-1 rounded-xl tray-card">' + ing + '</span>';
        }).join('');
      }
      renderCookModalSteps(rec);
      modal.classList.remove('hidden');
      document.body.style.overflow = 'hidden';
      requestCookWakeLock();
    };

    function closeCookingMode() {
      var modal = document.getElementById('cookingModeModal');
      if (modal) modal.classList.add('hidden');
      document.body.style.overflow = '';
      releaseCookWakeLock();
    }

    var closeCookBtn = document.getElementById('closeCookingModalBtn');
    var doneCookBtn = document.getElementById('cookDoneCloseBtn');
    var cookAddShop = document.getElementById('cookAddShopBtn');
    var cookBackdrop = document.getElementById('cookingModeModal');
    if (closeCookBtn) closeCookBtn.onclick = closeCookingMode;
    if (doneCookBtn) doneCookBtn.onclick = closeCookingMode;
    if (cookBackdrop) {
      cookBackdrop.onclick = function (e) {
        if (e.target === cookBackdrop) closeCookingMode();
      };
    }
    if (cookAddShop) {
      cookAddShop.onclick = function () {
        var rec = recipesCatalog.find(function (x) { return x.id === activeCookRecipeId; });
        if (!rec) return;
        rec.ingredients.forEach(function (ing) { addShoppingItemByName(ing, 'auto'); });
        showToast('כל מצרכי "' + rec.title + '" נוספו לסל 🛒');
      };
    }

    // Instant Smart Free-Text Search in Tab 5 (Matrix)
    var matrixSearchInp = document.getElementById('matrixInstantSearchInput');
    var matrixClearBtn = document.getElementById('clearMatrixSearchBtn');
    var matrixResBox = document.getElementById('matrixInstantSearchResult');

    function evaluateFreeTextMatrix(rawQ) {
      var q = (rawQ || '').trim().toLowerCase();
      if (!q) return null;
      if (/(קפה|אספרסו|הפוך|נס|לאטה|קפוצינו|תה שחור|תה ירוק|מאצ)/.test(q)) {
        return { level: 'danger', title: '⛔ להפריד שעתיים מהברזל (ומהפרוביוטיקה אם רותח)', desc: 'קפאין וטאנינים חוסמים ספיגת ברזל Thorne. מותר שעתיים אחרי ברזל הבוקר; לא לשתות רותח ליד הפרוביוטיקה.' };
      }
      if (/(יוגורט|גבינה|חלב|קוטג|לבנה|שמנת|פיצה|סויה|שקדים|שיבולת)/.test(q)) {
        return { level: 'danger', title: '⛔ מוצרי חלב / תחליפים מועשרי סידן: להפריד מברזל ומאבץ', desc: 'סידן חוסם ספיגת ברזל ואבץ. מותר בכיף בין 09:30 ל-17:30 (שעתיים אחרי ברזל ושעתיים לפני אבץ הערב).' };
      }
      if (/(אקמול|פאראצטמול|דקסמול)/.test(q)) {
        return { level: 'ok', title: '✅ אקמול — בטוח ליד כל 6 התוספים', desc: 'אין התנגשות ישירה עם הברזל, ה-B12, ה-D3, הפרוביוטיקה, האבץ או המגנזיום.' };
      }
      if (/(נורופן|אדוויל|איבופרופן|אופטלגין)/.test(q)) {
        return { level: 'warn', title: '⚠️ נורופן / אדוויל — רק אחרי אוכל, רחוק מברזל ואבץ', desc: 'עלול לגרות קיבה רגישה. לקחת רק על בטן מלאה ולהפריד מברזל הבוקר ומאבץ הערב.' };
      }
      if (/(לימון|תפוז|קיווי|תות|פלפל|ויטמין c)/.test(q)) {
        return { level: 'ok', title: '✅ מצוין לברזל הבוקר!', desc: 'ויטמין C מכפיל את ספיגת ברזל ה-Thorne בבוקר.' };
      }
      if (/(אבוקדו|טחינה|שמן זית|סלמון|אגוז|ביצה)/.test(q)) {
        return { level: 'ok', title: '✅ שומן בריא — מושלם ל-D3 & K2 בצהריים', desc: 'ממקסם את ספיגת ה-D3+K2 ומייצב את הסוכר של ליאור.' };
      }
      if (/(שוקולד|קולה|מתוק|עוגה)/.test(q)) {
        return { level: 'warn', title: '⚠️ להרחיק שעתיים מהברזל + לא על בטן ריקה', desc: 'בשוקולד וקולה יש קפאין/טאנינים, ומתוק על בטן ריקה עלול לגרום לנפילת סוכר וחולשה אחרי שעה.' };
      }
      if (/(קמומיל|נענע|לואיזה|מליסה|חליטה)/.test(q)) {
        return { level: 'ok', title: '✅ חליטות צמחים ללא קפאין — מותרות בכל שעה', desc: 'לא חוסמות ברזל ומעולות להרגעה ליד המגנזיום בערב (רק לא רותח ליד הפרוביוטיקה).' };
      }
      return { level: 'ok', title: 'ℹ️ אין התנגשות מוכרת ישירה עבור "' + rawQ.trim() + '"', desc: 'שמרי על כללי הבסיס: שעתיים הפרדה מברזל לקפה/חלב/סויה, ובערב ארוחה קלה ללא חלב ליד האבץ. להתייעצות ספציפית אפשר לשאול את ד״ר Gemini.' };
    }

    if (matrixSearchInp && matrixResBox) {
      matrixSearchInp.oninput = function () {
        var val = matrixSearchInp.value;
        if (matrixClearBtn) matrixClearBtn.classList.toggle('hidden', !val.trim());
        var r = evaluateFreeTextMatrix(val);
        if (!r) {
          matrixResBox.classList.add('hidden');
          return;
        }
        var boxCls = r.level === 'danger' ? 'status-danger-box' : (r.level === 'warn' ? 'status-warn-box' : 'status-ok-box');
        matrixResBox.className = 'p-4 rounded-2xl border-2 space-y-1 transition-all ' + boxCls;
        matrixResBox.innerHTML = '<div class="text-xs sm:text-sm font-black">' + r.title + '</div><p class="text-xs font-semibold opacity-95">' + r.desc + '</p>';
        matrixResBox.classList.remove('hidden');
      };
    }
    if (matrixClearBtn && matrixSearchInp && matrixResBox) {
      matrixClearBtn.onclick = function () {
        matrixSearchInp.value = '';
        matrixClearBtn.classList.add('hidden');
        matrixResBox.classList.add('hidden');
      };
    }

    // Initial Render
    switchTab(state.activeTab || 'today');

    // Live 30s refresh for clock, timer & missed alerts
    setInterval(function () {
      renderHeaderAndHomeHero();
      renderMissedAlertBanner();
      renderPillTray();
      renderStations();
      renderAiLiveSyncBar();
    }, 30000);
  });
})();
  
  (function() {
    // 1. Support one-time magic link import: https://lior-tray.vercel.app/#key=YOUR_KEY
    try {
      var hash = window.location.hash || '';
      var m = hash.match(/key=([^&]+)/);
      if (m && m[1]) {
        var importedKey = decodeURIComponent(m[1]).trim();
        if (importedKey && window.__ltStorage) {
          window.__ltStorage.set('lior_tray_gemini_key', importedKey);
          if (window.history && window.history.replaceState) {
            window.history.replaceState(null, '', window.location.pathname + window.location.search);
          }
        }
      }
    } catch (e) { ltWarn(e); }

    var keyInput = document.getElementById('geminiApiKeyInput');
    var saveKeyBtn = document.getElementById('saveGeminiKeyBtn');
    var inputRow = document.getElementById('geminiKeyInputRow');
    var statusText = document.getElementById('geminiKeyStatusText');
    var toggleEditBtn = document.getElementById('toggleGeminiKeyEditBtn');

    function refreshKeyPanelUI() {
      var savedKey = ((window.__ltStorage ? window.__ltStorage.get('lior_tray_gemini_key') : '') || '').trim();
      if (keyInput && savedKey) keyInput.value = savedKey;
      if (savedKey) {
        if (statusText) statusText.textContent = '🟢 ד״ר Gemini מחובר ומוכן במכשיר זה';
        if (inputRow) inputRow.classList.add('hidden');
        if (toggleEditBtn) toggleEditBtn.classList.remove('hidden');
      } else {
        if (window.location && window.location.protocol === 'https:') {
          if (statusText) statusText.textContent = '🟢 ד״ר Gemini מחובר דרך שרת Vercel המאובטח';
          if (inputRow) inputRow.classList.add('hidden');
          if (toggleEditBtn) { toggleEditBtn.classList.remove('hidden'); toggleEditBtn.textContent = 'מפתח אישי (אופציונלי)'; }
        } else {
          if (statusText) statusText.textContent = '🟡 להפעלה מקומית בלי שרת, הדבק מפתח API פעם אחת:';
          if (inputRow) inputRow.classList.remove('hidden');
          if (toggleEditBtn) toggleEditBtn.classList.add('hidden');
        }
      }
    }

    if (toggleEditBtn && inputRow) {
      toggleEditBtn.addEventListener('click', function() {
        inputRow.classList.toggle('hidden');
      });
    }

    if (saveKeyBtn && keyInput) {
      saveKeyBtn.addEventListener('click', function() {
        var val = (keyInput.value || '').trim();
        if (window.__ltStorage) {
          window.__ltStorage.set('lior_tray_gemini_key', val);
        }
        if (typeof window.__ltResetGeminiCache === 'function') window.__ltResetGeminiCache();
        refreshKeyPanelUI();
        if (typeof showToast === 'function') {
          showToast(val ? 'מפתח Gemini נשמר במכשיר — אפשר לשאול עכשיו ✅' : 'המפתח נמחק מהמכשיר');
        }
      });
    }

    refreshKeyPanelUI();
  })();

  // ====================================================================
  // RIGHT-SIDE NAVIGATION DRAWER CONTROLLER (MOBILE & DESKTOP)
  // ====================================================================
  var TAB_DISPLAY_LABELS = {
    today: '🏠 היום',
    protocol: '📋 הפרוטוקול',
    recipes: '🍲 מתכונים',
    settings: '⚙️ מדדים ומלאי',
    matrix: '🧪 מותר / אסור',
    reminders: '📅 תזכורות',
    assistant: '🩺 הרופא',
    config: '⚙️ הגדרות ובדיקות דם'
  };

  function openSideNav() {
    var drawer = document.getElementById('sideNavDrawer');
    var backdrop = document.getElementById('sideNavBackdrop');
    var toggleBtn = document.getElementById('mobileMenuToggleBtn');
    if (drawer) drawer.classList.add('open');
    if (backdrop) backdrop.classList.add('open');
    document.body.classList.add('drawer-open');
    if (toggleBtn) toggleBtn.setAttribute('aria-expanded', 'true');
  }

  function closeSideNav() {
    var drawer = document.getElementById('sideNavDrawer');
    var backdrop = document.getElementById('sideNavBackdrop');
    var toggleBtn = document.getElementById('mobileMenuToggleBtn');
    if (drawer) drawer.classList.remove('open');
    if (backdrop) backdrop.classList.remove('open');
    document.body.classList.remove('drawer-open');
    if (toggleBtn) toggleBtn.setAttribute('aria-expanded', 'false');
  }

  function syncSideNavUI(tabName) {
    var lbl = document.getElementById('mobileActiveTabLabel');
    if (lbl && TAB_DISPLAY_LABELS[tabName]) {
      lbl.textContent = TAB_DISPLAY_LABELS[tabName];
    }
    var headerPct = document.getElementById('headerPctBadge');
    var sidePct = document.getElementById('sideNavPctBadge');
    if (headerPct && sidePct) {
      sidePct.textContent = headerPct.textContent;
    }
  }

  window.openSideNav = openSideNav;
  window.closeSideNav = closeSideNav;
  window.syncSideNavUI = syncSideNavUI;

  (function initRightSideDrawer() {
    var toggleBtn = document.getElementById('mobileMenuToggleBtn');
    var activeTabBtn = document.getElementById('mobileActiveTabBtn');
    var closeBtn = document.getElementById('closeSideNavBtn');
    var backdrop = document.getElementById('sideNavBackdrop');
    var drawer = document.getElementById('sideNavDrawer');

    if (toggleBtn) {
      toggleBtn.addEventListener('click', function () {
        if (drawer && drawer.classList.contains('open')) closeSideNav();
        else openSideNav();
      });
    }
    if (activeTabBtn) {
      activeTabBtn.addEventListener('click', openSideNav);
    }
    if (closeBtn) {
      closeBtn.addEventListener('click', closeSideNav);
    }
    if (backdrop) {
      backdrop.addEventListener('click', closeSideNav);
    }
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') closeSideNav();
    });

    // Native-like touch swipe from right edge to open, or swipe right to close
    var touchStartX = null;
    var touchStartY = null;
    document.addEventListener('touchstart', function (e) {
      if (!e.touches || e.touches.length !== 1) return;
      touchStartX = e.touches[0].clientX;
      touchStartY = e.touches[0].clientY;
    }, { passive: true });

    document.addEventListener('touchend', function (e) {
      if (touchStartX === null || !e.changedTouches || !e.changedTouches.length) return;
      var dx = e.changedTouches[0].clientX - touchStartX;
      var dy = Math.abs(e.changedTouches[0].clientY - touchStartY);
      var winW = window.innerWidth || 0;
      if (winW < 1100 && dy < 70) {
        // Swipe left starting near the right edge -> open right drawer
        if (touchStartX >= winW - 34 && dx < -55) {
          openSideNav();
        }
        // Swipe right while drawer is open -> close right drawer
        if (drawer && drawer.classList.contains('open') && dx > 60) {
          closeSideNav();
        }
      }
      touchStartX = null;
      touchStartY = null;
    }, { passive: true });

    // Keep sidebar percentage badge in sync whenever header percentage updates
    var pctEl = document.getElementById('headerPctBadge');
    if (pctEl && typeof MutationObserver !== 'undefined') {
      var obs = new MutationObserver(function () {
        var sidePct = document.getElementById('sideNavPctBadge');
        if (sidePct) sidePct.textContent = pctEl.textContent;
      });
      obs.observe(pctEl, { childList: true, characterData: true, subtree: true });
    }
  })();

  (function syncInitialActiveTab() {
    try {
      var activeBtn = document.querySelector('#sideNavDrawer .tab-btn.active');
      var initTab = activeBtn ? activeBtn.getAttribute('data-tab') : 'today';
      if (typeof window.syncSideNavUI === 'function') window.syncSideNavUI(initTab || 'today');
    } catch (e) { ltWarn(e); }
  })();

  // ====================================================================
  // LIVE NOTIFICATIONS CENTER & HEADER MINI-RING CONTROLLER
  // ====================================================================
  (function initHeaderNotifsAndRing() {
    var bellBtn = document.getElementById('notifBellBtn');
    var panel = document.getElementById('notifCenterPanel');
    var badgeEl = document.getElementById('notifBadgeCount');
    var listBody = document.getElementById('notifListBody');
    var markReadBtn = document.getElementById('notifMarkReadBtn');
    var pctEl = document.getElementById('headerPctBadge');
    var miniRing = document.getElementById('headerMiniRingCircle');
    var dismissed = false;

    function syncMiniRing() {
      if (!pctEl || !miniRing) return;
      var num = parseInt(String(pctEl.textContent || '0').replace(/[^0-9]/g, ''), 10) || 0;
      num = Math.max(0, Math.min(100, num));
      var circ = 56.55;
      var dash = ((num / 100) * circ).toFixed(2);
      miniRing.setAttribute('stroke-dasharray', dash + ' ' + circ);
    }

    function buildRelevantNotifications() {
      var items = [];
      var missedBanner = document.getElementById('missedAlertBanner');
      var isMissedVisible = missedBanner && !missedBanner.classList.contains('hidden');
      var missedTitle = document.getElementById('missedAlertTitle');

      if (isMissedVisible && missedTitle && missedTitle.textContent.trim()) {
        items.push({
          tone: 'warn',
          icon: '⚠️',
          title: missedTitle.textContent.trim(),
          desc: 'לחצי כאן כדי לחזור ללוח היום ולהשלים או להתייעץ עם הרופא.',
          tab: 'today'
        });
      }

      var nextBadge = document.getElementById('heroNextCountdownBadge');
      var currTitle = document.getElementById('heroCurrentMealTitle');
      if (currTitle && currTitle.textContent.trim() && currTitle.textContent.indexOf('טוען') === -1) {
        items.push({
          tone: 'info',
          icon: '⏰',
          title: 'התחנה הפעילה: ' + currTitle.textContent.trim(),
          desc: (nextBadge && nextBadge.textContent.trim()) ? nextBadge.textContent.trim() : 'מומלץ לסמן מיד לאחר הנטילה.',
          tab: 'today'
        });
      }

      var waterEl = document.getElementById('kpiWaterVal');
      if (waterEl) {
        var drunk = parseInt(waterEl.getAttribute('data-water'), 10) || 0;
        if (drunk < 8) {
          items.push({
            tone: 'info',
            icon: '💧',
            title: 'תזכורת שתייה (' + drunk + '/10 כוסות)',
            desc: 'שתייה מספקת משפרת ספיגת ברזל ומגנזיום ומונעת עייפות.',
            tab: 'today'
          });
        }
      }

      var savedKey = (window.__ltStorage ? window.__ltStorage.get('lior_tray_gemini_key') : '') || '';
      if (!savedKey.trim()) {
        items.push({
          tone: 'info',
          icon: '🩺',
          title: 'חיבור ד״ר Gemini במכשיר',
          desc: 'לחצי כדי להגדיר מפתח API פעם אחת ולהפעיל התייעצות חיה.',
          tab: 'assistant'
        });
      }

      if (items.length === 0) {
        items.push({
          tone: 'ok',
          icon: '✨',
          title: 'הכל מסודר ומעודכן להיום!',
          desc: 'אין פספוסים או התראות דחופות כרגע. כל הכבוד על ההתמדה.',
          tab: 'today'
        });
      }
      return items;
    }

    function renderNotifs() {
      if (!listBody || !badgeEl) return;
      var items = buildRelevantNotifications();
      var urgentCount = items.filter(function (it) { return it.tone !== 'ok'; }).length;

      if (!dismissed && urgentCount > 0) {
        badgeEl.textContent = String(urgentCount);
        badgeEl.classList.remove('hidden');
      } else {
        badgeEl.classList.add('hidden');
      }

      listBody.innerHTML = '';
      items.forEach(function (it) {
        var row = document.createElement('div');
        row.className = 'notif-item' + (it.tone === 'warn' ? ' notif-item-warn' : (it.tone === 'ok' ? ' notif-item-ok' : ''));
        row.innerHTML =
          '<div class="text-base leading-none mt-0.5 shrink-0">' + it.icon + '</div>' +
          '<div class="min-w-0 flex-1 space-y-0.5">' +
            '<div class="text-xs font-black leading-snug">' + it.title + '</div>' +
            '<div class="text-[11px] text-[var(--text-muted)] leading-snug">' + it.desc + '</div>' +
          '</div>';
        row.addEventListener('click', function () {
          if (panel) panel.classList.add('hidden');
          if (bellBtn) bellBtn.setAttribute('aria-expanded', 'false');
          var targetBtn = document.querySelector('#sideNavDrawer .tab-btn[data-tab="' + it.tab + '"]');
          if (targetBtn) targetBtn.click();
        });
        listBody.appendChild(row);
      });
    }

    if (bellBtn && panel) {
      bellBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        var willOpen = panel.classList.contains('hidden');
        panel.classList.toggle('hidden', !willOpen);
        bellBtn.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
        if (willOpen) renderNotifs();
      });
    }

    if (markReadBtn) {
      markReadBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        dismissed = true;
        if (badgeEl) badgeEl.classList.add('hidden');
        if (panel) panel.classList.add('hidden');
        if (bellBtn) bellBtn.setAttribute('aria-expanded', 'false');
      });
    }

    document.addEventListener('click', function (e) {
      if (!panel || panel.classList.contains('hidden')) return;
      if (bellBtn && (bellBtn.contains(e.target) || panel.contains(e.target))) return;
      panel.classList.add('hidden');
      if (bellBtn) bellBtn.setAttribute('aria-expanded', 'false');
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && panel && !panel.classList.contains('hidden')) {
        panel.classList.add('hidden');
        if (bellBtn) bellBtn.setAttribute('aria-expanded', 'false');
      }
    });

    if (pctEl && typeof MutationObserver !== 'undefined') {
      var ringObs = new MutationObserver(function () {
        syncMiniRing();
        renderNotifs();
      });
      ringObs.observe(pctEl, { childList: true, characterData: true, subtree: true });
    }

    setTimeout(function () {
      syncMiniRing();
      renderNotifs();
    }, 250);
  })();


  // ====================================================================
  // INTERACTIVE SCROLL PROGRESS BAR & HERO SPOTLIGHT SHEEN
  // ====================================================================
  (function initVisualMotion() {
    var scrollBar = document.getElementById('topScrollBar');
    if (scrollBar) {
      var updateScrollBar = function () {
        var docH = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
        var pct = Math.max(0, Math.min(100, (window.scrollY / docH) * 100));
        scrollBar.style.width = pct.toFixed(1) + '%';
      };
      window.addEventListener('scroll', updateScrollBar, { passive: true });
      updateScrollBar();
    }

    var heroCard = document.querySelector('.tray-card.hero-command-bg');
    if (heroCard && window.matchMedia && window.matchMedia('(pointer: fine)').matches) {
      heroCard.addEventListener('mousemove', function (e) {
        var rect = heroCard.getBoundingClientRect();
        var x = ((e.clientX - rect.left) / rect.width) * 100;
        var y = ((e.clientY - rect.top) / rect.height) * 100;
        heroCard.style.setProperty('--hx', x.toFixed(1) + '%');
        heroCard.style.setProperty('--hy', y.toFixed(1) + '%');
      }, { passive: true });
    }
  })();


  // ====================================================================
  // HOME SEGMENTED SWITCH & MOBILE HERO COLLAPSIBLE DRAWER
  // ====================================================================
  (function initHomeMobileArchitecture() {
    var segBtns = document.querySelectorAll('#homeSegmentedSwitch .home-seg-btn');
    var panels = {
      pills: document.getElementById('homeSubpanelPills'),
      meals: document.getElementById('homeSubpanelMeals'),
      day: document.getElementById('homeSubpanelDay')
    };

    // The board above already covers the day, so the detailed lists stay closed until asked for.
    function setHomeSubpanel(key, toggle) {
      segBtns.forEach(function (btn) {
        var isMatch = btn.getAttribute('data-home-sub') === key && !(btn.classList.contains('active') && toggle);
        if (btn.getAttribute('data-home-sub') === key && !isMatch) key = null;
        btn.classList.toggle('active', isMatch);
        btn.setAttribute('aria-expanded', isMatch ? 'true' : 'false');
      });
      Object.keys(panels).forEach(function (k) {
        var el = panels[k];
        if (!el) return;
        var show = (k === key);
        el.classList.toggle('hidden', !show);
        el.style.display = show ? '' : 'none';
      });
    }

    window.setHomeSubpanel = setHomeSubpanel;

    segBtns.forEach(function (btn) {
      btn.addEventListener('click', function () {
        setHomeSubpanel(btn.getAttribute('data-home-sub'), true);
        // Bring the opened list up from under the bottom bar.
        if (btn.classList.contains('active')) btn.parentNode.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    });

    setHomeSubpanel(null);

    // Mobile Hero Extras Toggle
    var extrasBtn = document.getElementById('heroExtrasToggleBtn');
    var extrasBox = document.getElementById('heroExtrasCollapsible');
    var extrasChev = document.getElementById('heroExtrasChevron');
    if (extrasBtn && extrasBox) {
      extrasBtn.addEventListener('click', function () {
        var isOpen = extrasBox.classList.toggle('is-open');
        extrasBtn.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
        if (extrasChev) extrasChev.style.transform = isOpen ? 'rotate(180deg)' : '';
      });
    }
  })();


  // ====================================================================
  // UNIVERSAL 2-TAB IOS SEGMENTED CONTROLLER FOR INTERNAL TABS
  // ====================================================================
  (function initInternalTabSegments() {
    document.querySelectorAll('[data-seg-group]').forEach(function (bar) {
      var group = bar.getAttribute('data-seg-group');
      var btns = bar.querySelectorAll('.tab-seg-btn');
      var panels = document.querySelectorAll('[data-seg-panel="' + group + '"]');

      btns.forEach(function (btn) {
        btn.addEventListener('click', function () {
          var targetId = btn.getAttribute('data-seg-target');
          btns.forEach(function (b) { b.classList.toggle('active', b === btn); });
          panels.forEach(function (p) {
            var show = p.id === targetId;
            p.classList.toggle('hidden', !show);
            p.style.display = show ? '' : 'none';
          });
        });
      });
    });
  })();


  (function wireConfigTabShortcuts() {
    var jumpScanBtn = document.getElementById('jumpToConfigLabScanBtn');
    if (jumpScanBtn) {
      jumpScanBtn.addEventListener('click', function () {
        var cfgBtn = document.querySelector('#sideNavDrawer .tab-btn[data-tab="config"]');
        if (cfgBtn) cfgBtn.click();
        var scanSeg = document.querySelector('[data-seg-target="configScanPanel"]');
        if (scanSeg) scanSeg.click();
      });
    }

  })();


  // ====================================================================
  // IPHONE / ONESIGNAL PUSH NOTIFICATIONS PERMISSION CONTROLLER
  // ====================================================================
  (function initPushNotifControl() {
    var btn = document.getElementById('enablePushNotifBtn');
    var desc = document.getElementById('pushNotifStatusDesc');
    if (!btn) return;

    function notifyUser(msg) {
      if (typeof window.showToast === 'function') window.showToast(msg);
    }

    function refreshPushUI() {
      try {
        if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
          btn.textContent = 'התראות פעילות — שלח בדיקה';
          if (desc) desc.textContent = '🟢 המכשיר מאושר לקבלת התראות דחיפה. לחץ לשליחת התראת בדיקה.';
        } else if (typeof Notification !== 'undefined' && Notification.permission === 'denied') {
          btn.textContent = 'התראות חסומות בדפדפן';
          if (desc) desc.textContent = 'יש לאשר התראות בהגדרות הטלפון ← התראות ← LIOR TRAY.';
        } else {
          btn.textContent = 'הפעל התראות לטלפון';
        }
      } catch (e) { ltWarn(e); }
    }

    btn.addEventListener('click', async function () {
      var isStandalone = (window.navigator && window.navigator.standalone) ||
        (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches);
      var isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent || '');

      // If already granted -> send a real 1-tap test push!
      if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
        if (window.location && /^https?:/.test(window.location.protocol)) {
          btn.disabled = true;
          var origTxt = btn.innerHTML;
          btn.textContent = 'שולח בדיקה...';
          try {
            var r = await fetch('/api/cron?test=1&_t=' + Date.now(), { cache: 'no-store' });
            var d = await r.json().catch(function () { return {}; });
            notifyUser(r.ok && d.ok ? 'התראת בדיקה נשלחה לטלפון ✓' : 'לא ניתן לשלוח בדיקה כרגע');
          } catch (e) {
            notifyUser('שגיאת חיבור בשליחת בדיקה');
          } finally {
            btn.disabled = false;
            btn.innerHTML = origTxt;
          }
        } else {
          notifyUser('התראות פעילות ✓ (בדיקת שרת פועלת באתר lior-tray.vercel.app)');
        }
        return;
      }

      if (isIOS && !isStandalone) {
        if (desc) desc.textContent = 'באייפון יש לשמור קודם למסך הבית (שיתוף ← הוספה למסך הבית) ולפתוח מהאייקון.';
        notifyUser('באייפון יש לפתוח מהאייקון שעל מסך הבית כדי להפעיל התראות');
        return;
      }

      if (typeof Notification !== 'undefined' && Notification.permission === 'denied') {
        notifyUser('ההתראות חסומות בהגדרות המכשיר — יש לאשר אותן בהגדרות הדפדפן/טלפון');
        return;
      }

      try {
        if (window.OneSignalDeferred && window.location && window.location.protocol === 'https:') {
          window.OneSignalDeferred.push(async function (OneSignal) {
            try {
              await OneSignal.Notifications.requestPermission();
              refreshPushUI();
              notifyUser('בקשת אישור ההתראות נשלחה ✓');
            } catch (e) {
              notifyUser('לא ניתן להפעיל התראות בדפדפן זה');
            }
          });
        } else if (typeof Notification !== 'undefined' && Notification.requestPermission) {
          await Notification.requestPermission();
          refreshPushUI();
          notifyUser(Notification.permission === 'granted' ? 'התראות הופעלו בהצלחה ✓' : 'ההתראות לא אושרו');
        } else {
          notifyUser('הדפדפן הנוכחי אינו תומך בהתראות דחיפה');
        }
      } catch (e) {
        notifyUser('לא ניתן להפעיל התראות כרגע');
      }
    });

    refreshPushUI();
  })();


  // ====================================================================
  // LIVE SUPABASE CLOUD SYNC CONTROLLER (/api/sync) — ZERO CLOCK SKEW
  // ====================================================================
  (function initSupabaseCloudSync() {
    var isHttps = window.location && /^https?:/.test(window.location.protocol);
    var statusEl = document.getElementById('cloudSyncStatusText');
    var forceBtn = document.getElementById('forceCloudSyncBtn');
    var pushTimer = null;
    var MAIN_KEY = 'lior_tray_v9_clean_full';
    var DIRTY_KEY = 'lior_tray_unsynced', AUX_KEY = 'lior_tray_aux_synced', TS_KEY = 'lior_tray_cloud_ts';
    var AUX = { customSuppsRaw: 'lior_tray_custom_supps_v1', scannedLabsRaw: 'lior_tray_scanned_labs_v1', prevLabsRaw: 'lior_tray_lab_prev_scan_v1' };
    var isApplyingRemote = false;
    var busy = null; // one sync conversation at a time
    var editSeq = 0; // grows with every local edit, so an answer from the cloud knows whether it is already outdated
    function read(k) { return window.__ltStorage ? window.__ltStorage.get(k) : null; }
    function write(k, v) { if (window.__ltStorage) window.__ltStorage.set(k, v); }
    // Unsaved edits are remembered on the phone, so a mark made offline is still sent after the app was closed.
    function isDirty() { return read(DIRTY_KEY) === '1'; }
    function setDirty(v) { write(DIRTY_KEY, v ? '1' : '0'); }

    function setSyncText(txt) {
      if (statusEl) statusEl.textContent = txt;
    }
    function notifyUser(msg) {
      if (typeof window.showToast === 'function') window.showToast(msg);
    }

    function fetchWithAbort(url, opts, ms) {
      var controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
      var timer = controller ? setTimeout(function () { controller.abort(); }, ms || 9000) : null;
      var o = Object.assign({}, opts || {}, controller ? { signal: controller.signal } : {});
      return fetch(url, o).finally(function () {
        if (timer) clearTimeout(timer);
      });
    }

    function buildFullSyncPayload() {
      var out = { mainStateRaw: read(MAIN_KEY) };
      Object.keys(AUX).forEach(function (k) { out[k] = read(AUX[k]) || null; });
      return out;
    }
    function auxOf(p) { return JSON.stringify(Object.keys(AUX).map(function (k) { return (p && p[k]) || null; })); }

    /* Cloud data comes in. With unsaved local edits the two are merged fact by fact; otherwise the cloud copy is taken as is. */
    function applyRemotePayload(payload, updatedAt) {
      if (!payload) return;
      var keepLocal = isDirty(), localRaw = read(MAIN_KEY), mainRaw = payload.mainStateRaw || localRaw;
      if (keepLocal && localRaw && payload.mainStateRaw) {
        try { mainRaw = JSON.stringify(window.__mergeStates(JSON.parse(localRaw), JSON.parse(payload.mainStateRaw), !read(TS_KEY))); } catch (e) { ltWarnSync(e); mainRaw = localRaw; }
      }
      var lastAux = [];
      try { lastAux = JSON.parse(read(AUX_KEY) || '[]'); } catch (e) { ltWarnSync(e); }
      isApplyingRemote = true;
      try {
        if (mainRaw) write(MAIN_KEY, mainRaw);
        Object.keys(AUX).forEach(function (k, i) {
          var mine = read(AUX[k]) || null, editedHere = keepLocal && lastAux.length && mine !== lastAux[i];
          if (payload[k] && !(editedHere && mine)) write(AUX[k], payload[k]);
        });
        write(AUX_KEY, auxOf(payload));
        if (updatedAt) write(TS_KEY, updatedAt);
        if (typeof window.__reloadStateFromStorageAndRender === 'function') window.__reloadStateFromStorageAndRender();
        if (window.__trackingRestarted) { window.__trackingRestarted = false; setDirty(true); }
      } finally {
        isApplyingRemote = false;
      }
    }
    function ltWarnSync(e) { if (window.console) console.warn('sync', e && e.message); }

    function describe(data, res) { return (data && data.error && (data.error.message || data.error)) || ('HTTP ' + res.status); }

    async function getCloud() {
      var res = await fetchWithAbort('/api/sync?_t=' + Date.now(), { method: 'GET', cache: 'no-store' }, 9000);
      var data = await res.json().catch(function () { return {}; });
      if (!res.ok || !data.ok) throw new Error(describe(data, res));
      return data;
    }

    /* Sends local edits until the cloud holds all of them. Throws when the cloud cannot be reached. */
    async function pushEdits() {
      for (var round = 0; round < 5; round++) {
        if (!read(TS_KEY)) {
          // This device has never read the cloud: look first, so an empty phone can never replace real data.
          var first = await getCloud();
          if (first.payload && first.updatedAt) applyRemotePayload(first.payload, first.updatedAt);
        }
        var seq = editSeq, payload = buildFullSyncPayload();
        var res = await fetchWithAbort('/api/sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ payload: payload, baseUpdatedAt: read(TS_KEY) || undefined })
        }, 9000);
        var data = await res.json().catch(function () { return {}; });
        if (res.status === 409 && data.conflict) {
          applyRemotePayload(data.payload, data.updatedAt); // merged; the next round saves the result
          continue;
        }
        if (!res.ok || !data.ok) throw new Error(describe(data, res));
        if (data.updatedAt) write(TS_KEY, data.updatedAt);
        write(AUX_KEY, auxOf(payload));
        if (seq === editSeq) { setDirty(false); return data.updatedAt; }
      }
      return null;
    }

    async function pullCloud() {
      var data = await getCloud();
      if (!data.payload || !data.updatedAt) { setDirty(true); return pushEdits(); }
      if (data.updatedAt !== read(TS_KEY)) {
        applyRemotePayload(data.payload, data.updatedAt);
        if (isDirty()) return pushEdits();
      }
      return data.updatedAt;
    }

    function clockText(iso) { return (iso ? new Date(iso) : new Date()).toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' }); }

    async function sync(manual) {
      if (!isHttps) {
        setSyncText('מצב מקומי — הסנכרון פועל אוטומטית באתר lior-tray.vercel.app');
        if (manual) notifyUser('הסנכרון החי פועל באתר lior-tray.vercel.app');
        return;
      }
      if (busy) { if (!manual) return; await busy; }
      if (pushTimer) { clearTimeout(pushTimer); pushTimer = null; }
      if (manual && forceBtn) { forceBtn.disabled = true; forceBtn.textContent = 'מסנכרן...'; }
      var ok = true;
      busy = (async function () {
        try {
          var at = isDirty() ? await pushEdits() : null;
          if (!at || manual) at = await pullCloud();
          setSyncText('🟢 מחובר ומסונכרן בענן (עודכן ב-' + clockText(at) + ')');
          if (manual) notifyUser('הנתונים מסונכרנים בענן ✓');
        } catch (e) {
          ok = false;
          setSyncText('⚠️ הענן לא זמין כרגע. הכל נשמר בטלפון ויעלה כשהחיבור יחזור');
          if (manual) notifyUser('אין חיבור לענן כרגע. הנתונים שמורים בטלפון');
        }
      })();
      await busy;
      busy = null;
      if (manual && forceBtn) { forceBtn.disabled = false; forceBtn.textContent = 'סנכרן עכשיו ↻'; }
      if (isDirty() && navigator.onLine !== false && !pushTimer) pushTimer = setTimeout(function () { pushTimer = null; sync(false); }, ok ? 300 : 15000);
    }

    window.__scheduleCloudPush = function () {
      if (isApplyingRemote) return;
      editSeq++;
      setDirty(true);
      if (!isHttps) return;
      if (pushTimer) clearTimeout(pushTimer);
      pushTimer = setTimeout(function () { pushTimer = null; sync(false); }, 500);
    };

    // Leaving the app right after a tap: send at once. The "unsaved" flag stays on, so the next open checks it arrived.
    function flushOnLeave() {
      if (!isHttps || !isDirty() || !read(TS_KEY)) return;
      var body = JSON.stringify({ payload: buildFullSyncPayload(), baseUpdatedAt: read(TS_KEY) });
      var small = new Blob([body]).size < 60000;
      try { fetch('/api/sync', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: body, keepalive: small }).catch(function () { /* retried on next open */ }); } catch (e) { ltWarnSync(e); }
    }

    if (forceBtn) {
      forceBtn.addEventListener('click', function () {
        setSyncText('מסנכרן...');
        sync(true);
      });
    }

    if (window.__trackingRestarted) { window.__trackingRestarted = false; setDirty(true); }
    // Pull on startup, when the app comes back to the foreground, and every 30 seconds while visible.
    setTimeout(function () { sync(false); }, 80);
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible') sync(false);
      else flushOnLeave();
    });
    window.addEventListener('focus', function () { sync(false); });
    window.addEventListener('online', function () { sync(false); });
    setInterval(function () {
      if (document.visibilityState === 'visible') sync(false);
    }, 30000);
  })();


  // ====================================================================
  // SECRET PUSH PANEL UNLOCK (5 TAPS ON LOGO OR #yair IN URL)
  // ====================================================================
  (function initSecretPushUnlock() {
    var card = document.getElementById('yairNoteEditorCard');
    var hideBtn = document.getElementById('hideSecretPushCardBtn');
    if (!card) return;

    function revealSecretPanel() {
      var cfgBtn = document.querySelector('#sideNavDrawer .tab-btn[data-tab="config"]');
      if (cfgBtn) cfgBtn.click();
      var prefsSeg = document.querySelector('[data-seg-target="configPrefsPanel"]');
      if (prefsSeg) prefsSeg.click();
      card.classList.remove('hidden');
      setTimeout(function () {
        try { card.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) { ltWarn(e); }
      }, 120);
    }

    if (hideBtn) {
      hideBtn.addEventListener('click', function () {
        card.classList.add('hidden');
      });
    }

    // Unlock via #yair URL hash (and immediately clean the hash so it's invisible)
    try {
      if (window.location && (window.location.hash === '#yair' || window.location.hash === '#secret')) {
        setTimeout(revealSecretPanel, 250);
        if (window.history && window.history.replaceState) {
          window.history.replaceState(null, '', window.location.pathname + window.location.search);
        }
      }
    } catch (e) { ltWarn(e); }

    // Unlock via 5 quick taps on the purple brand logo (header or sidebar)
    var tapCount = 0;
    var tapTimer = null;
    document.querySelectorAll('header .bg-\\[var\\(--brand\\)\\], #sideNavDrawer .bg-\\[var\\(--brand\\)\\]').forEach(function (logoEl) {
      logoEl.style.cursor = 'pointer';
      logoEl.addEventListener('click', function () {
        tapCount++;
        if (tapTimer) clearTimeout(tapTimer);
        if (tapCount >= 5) {
          tapCount = 0;
          revealSecretPanel();
        } else {
          tapTimer = setTimeout(function () { tapCount = 0; }, 1600);
        }
      });
    });
  })();
