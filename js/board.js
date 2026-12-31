/* LIOR TRAY — home board: every number is drawn as the thing it measures.
   Pure view: window.LTBoard.render(rootEl, data, handlers). No storage, no app state. */
(function () {
  'use strict';

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function hhmm(m) { m = ((Math.round(m) % 1440) + 1440) % 1440; return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); }
  function setHtml(el, html) { if (el && el.__h !== html) { el.innerHTML = html; el.__h = html; } }

  /* ---------- Objects rendered in 3D (tools/render3d.py) ---------- */
  var DEFS =
    '<svg width="0" height="0" class="bd-defs" aria-hidden="true"><defs>' +
      '<linearGradient id="bdCurve" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--bd-area)" stop-opacity=".55"/><stop offset="1" style="stop-color:var(--bd-area)" stop-opacity="0"/></linearGradient>' +
    '</defs></svg>';
  var ART = { supp_iron: 'iron', supp_probiotic: 'probiotic', supp_d3: 'd3', supp_zinc: 'zinc', supp_magnesium: 'magnesium' };
  // Small pictures get a 160px copy: scaling 384px down to 50 looks soft on ordinary screens.
  function art(name, cls) { return '<img class="' + cls + '"' + (/hero/.test(cls) ? '' : ' srcset="/img/3d/' + name + '-s.webp 160w, /img/3d/' + name + '-m.webp 256w, /img/3d/' + name + '.webp 512w" sizes="80px"') + ' src="/img/3d/' + name + '.webp" alt="" width="384" height="384" decoding="async">'; }
  var FOOD = { st_iron: 'lemon', st_breakfast: 'egg', st_snack: 'apple', st_lunch: 'bowl', st_dinner: 'toast', st_night: 'tea' };
  function itemArt(it) { return art(it.kind === 'half' ? (it.id === 'noon' ? 'b12b' : 'b12a') : it.kind === 'meal' ? FOOD[it.id] || 'bowl' : ART[it.id] || 'b12', 'bd-pill'); }
  function ring(pct, color) {
    return '<span class="ring3d" style="--p:' + Math.max(0, Math.min(100, pct)) + (color ? ';--ring:' + esc(color) : '') + '" aria-hidden="true"><i></i><i class="lit"></i><i class="cap"></i></span>';
  }
  var CHECK = art('check', 'bd-check');

  /* ---------- Moods: drawn faces ---------- */
  var MOODS = [
    ['great', 'מעולה'],
    ['tired', 'עייפה'],
    ['lowSugar', 'סוכר נמוך'],
    ['nausea', 'בחילה']
  ];

  function skeleton(d) {
    var rows = d.rows.map(function (r, i) {
      return '<li class="bd-row" data-row="' + i + '"><p class="bd-when"><time></time><span data-now>עכשיו</span></p><div class="bd-pair">' + r.items.map(function (it) {
        return '<button type="button" class="bd-key" data-kind="' + it.kind + '" data-item="' + esc(it.id) + '">' + itemArt(it) + '<span class="bd-key-txt"><b>' + esc(it.name) + '</b><small></small></span>' + CHECK + '</button>';
      }).join('') + '</div></li>';
    }).join('');

    return DEFS +
      '<section class="bd-tile bd-tray" aria-label="כדורים ואוכל"><header class="bd-head"><h3 data-tray-title></h3><p class="bd-num"><b class="num" data-tray-count></b></p></header><button type="button" class="bd-fold" data-fold aria-expanded="false">' + art('check', 'bd-fold-ic') + '<span></span></button><ol class="bd-rows">' + rows + '</ol></section>' +

      '<section class="bd-tile bd-water" aria-label="שתייה"><button type="button" id="boardWaterBtn" class="bd-hit" aria-label="הוספת כוס מים"></button>' +
        '<h3>מים</h3><p class="bd-num" id="kpiWaterVal"></p>' +
        '<div class="bd-glass" aria-hidden="true"></div>' +
        '<div class="bd-step"><button type="button" id="boardWaterMinus" aria-label="הורדת כוס מים">−</button><span aria-hidden="true">+</span></div></section>' +

      '<button type="button" id="boardDialBtn" class="bd-tile bd-dial" aria-label="חוגת היום. עריכת שעות"><h3>היום שלך</h3><div data-dial></div></button>' +
      '<section class="bd-tile bd-iron" aria-label="ברזל וקפה"><header class="bd-head"><h3>קפה וחלב אחרי ברזל</h3><p class="bd-num" data-iron-num></p></header><div data-iron></div><p class="bd-note" data-iron-note></p></section>' +
      '<section class="bd-tile bd-week" aria-label="השבוע"><h3>השבוע</h3><div data-week></div></section>' +
      '<button type="button" id="boardLabsBtn" class="bd-tile bd-labs" aria-label="בדיקות דם, פתיחת הפירוט"><h3>בדיקות דם</h3><div data-labs></div></button>' +
      '<section class="bd-tile bd-streak" aria-label="רצף"><h3>רצף</h3>' + art('flame', 'bd-flame') + '<p class="bd-num"><b class="num" data-streak></b> <small data-streak-unit></small></p><div data-streak-art></div><p class="bd-note" data-best></p></section>' +
      '<section class="bd-tile bd-mood" aria-label="איך את מרגישה"><h3>איך את מרגישה?</h3><div class="bd-moods">' +
        MOODS.map(function (m) { return '<button type="button" data-board-mood="' + m[0] + '" aria-pressed="false">' + art(m[0], 'bd-face') + '<span>' + m[1] + '</span></button>'; }).join('') +
      '</div></section>';
  }

  /* ---------- 24h dial: noon on top, midnight at the bottom ---------- */
  function polar(min, r) { var a = (min / 1440) * 2 * Math.PI + Math.PI / 2; return [(100 + r * Math.cos(a)).toFixed(1), (100 + r * Math.sin(a)).toFixed(1)]; }
  function arc(from, to, r) {
    var span = ((to - from) % 1440 + 1440) % 1440, a = polar(from, r), b = polar(to, r);
    return 'M' + a.join(' ') + 'A' + r + ' ' + r + ' 0 ' + (span > 720 ? 1 : 0) + ' 1 ' + b.join(' ');
  }
  function dialSvg(d) {
    var ticks = '';
    for (var i = 0; i < 48; i++) { var p = polar(i * 30, 60), q = polar(i * 30, i % 12 === 0 ? 55 : 58); ticks += 'M' + p.join(' ') + 'L' + q.join(' '); }
    var dots = d.stations.map(function (s) {
      var p = polar(s.min, 78);
      return s.done ? '<image href="/img/3d/bead.webp" x="' + (p[0] - 8) + '" y="' + (p[1] - 8) + '" width="16" height="16"/>' : '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="5.5" style="fill:var(--bd-chip);stroke:var(--bd-ring)" stroke-width="2"/>';
    }).join('');
    var now = polar(d.nowMin, 78);
    return '<div class="bd-clock"><i class="bd-bezel"></i><svg viewBox="0 0 200 200" aria-hidden="true">' +
      '<path d="' + arc(d.sleep, d.wake, 78) + '" fill="none" style="stroke:var(--bd-sleep)" stroke-width="22" stroke-linecap="round"/>' +
      '<path d="' + ticks + '" style="stroke:var(--bd-ink)" stroke-opacity=".45" stroke-width="1.2"/>' + dots +
      '<circle class="bd-now" cx="' + now[0] + '" cy="' + now[1] + '" r="17" style="fill:var(--bd-ring)" fill-opacity=".4"/><image href="/img/3d/bead.webp" x="' + (now[0] - 14) + '" y="' + (now[1] - 14) + '" width="28" height="28"/></svg>' +
      '<p><b class="num-time">' + hhmm(d.nowMin) + '</b><small>הבא ' + esc(d.next) + '</small></p></div>';
  }

  /* ---------- Two-hour iron window ---------- */
  function ironSvg(iron) {
    var W = 320, H = 92, pts = [];
    function xy(t) { return [(t * W).toFixed(1), (10 + (H - 18) * (1 - Math.pow(1 - t, 1.7))).toFixed(1)]; }
    for (var i = 0; i <= 40; i++) pts.push(xy(i / 40).join(' '));
    var line = 'M' + pts.join('L'), t = Math.max(0, Math.min(1, iron.progress || 0)), m = xy(t), live = iron.state === 'wait';
    var at = live ? m : iron.state === 'ok' ? [W, H - 8] : [0, 10];
    return '<div class="bd-slope' + (t < .22 && iron.state !== 'ok' ? ' is-top' : '') + '"><svg viewBox="-16 -8 352 112" aria-hidden="true"><path d="' + line + 'V' + H + 'H0z" fill="url(#bdCurve)"/>' +
      '<path d="' + line + '" fill="none" style="stroke:var(--bd-line-sh)" stroke-width="11" stroke-linecap="round" transform="translate(0 5)"/>' +
      '<path d="' + line + '" fill="none" style="stroke:var(--bd-line-2)" stroke-width="10" stroke-linecap="round"/><path d="' + line + '" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" transform="translate(0 -2)"/></svg>' +
      '<img src="/img/3d/iron.webp" srcset="/img/3d/iron-s.webp 160w, /img/3d/iron-m.webp 256w, /img/3d/iron.webp 512w" sizes="80px" alt="" width="384" height="384" style="left:' + ((+at[0] + 16) / 3.52).toFixed(1) + '%;top:' + ((+at[1] + 8) / 1.12).toFixed(1) + '%"></div>';
  }

  /* The glass is a strip of 21 rendered water levels; stepping through them pours the water. */
  var calm = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function pour(el, to) {
    if (el.__to === to) return;
    el.__to = to; clearInterval(el.__t);
    var show = function (f) { el.__f = f; el.style.backgroundPosition = f * 5 + '% 0'; };
    if (el.__f === undefined) show(0);
    if (calm) return show(to);
    el.__t = setInterval(function () {
      if (el.__f === to) return clearInterval(el.__t);
      show(el.__f + (to > el.__f ? 1 : -1));
    }, Math.max(40, Math.min(150, 800 / Math.max(1, Math.abs(to - el.__f)))));
  }

  /* Rows that are fully marked fold into one line. Decided when the screen is opened (or the day/hour changes),
     so a row never jumps away under the finger that just marked it. */
  function fold(root, d) {
    var btn = root.querySelector('[data-fold]'), key = d.dayLabel + d.rows.map(function (r) { return r.now ? 1 : 0; }).join('');
    if (root.__foldKey !== key) {
      root.__foldKey = key;
      root.__folded = d.rows.map(function (r) { return !r.now && r.items.every(function (it) { return it.done; }); });
      root.__open = false;
    }
    var times = [];
    d.rows.forEach(function (r, i) {
      if (root.__folded[i] && !r.items.every(function (it) { return it.done; })) root.__folded[i] = false;
      if (root.__folded[i]) times.push(r.time);
      root.querySelector('[data-row="' + i + '"]').hidden = root.__folded[i] && !root.__open;
    });
    btn.hidden = !times.length;
    btn.setAttribute('aria-expanded', root.__open ? 'true' : 'false');
    btn.lastChild.textContent = root.__open ? 'הסתרת מה שכבר סומן' : 'כבר סומן: ' + times.join(', ');
  }

  function update(root, d) {
    fold(root, d);
    function q(s) { return root.querySelector(s); }
    q('[data-tray-title]').textContent = d.isToday ? 'כדורים ואוכל' : 'כדורים ואוכל, ' + d.dayLabel;
    setHtml(q('[data-tray-count]'), d.done + '<small>/' + d.total + '</small>');
    d.rows.forEach(function (r, i) {
      var row = q('[data-row="' + i + '"]');
      row.classList.toggle('is-now', r.now);
      row.querySelector('time').textContent = r.time;
      r.items.forEach(function (it, n) {
        var b = row.querySelectorAll('.bd-key')[n], sub = it.done ? 'סומן' : it.missed ? 'פוספס' : it.kind === 'meal' ? 'אוכל' : 'כדור';
        if (it.kind === 'meal' && it.id === 'st_iron' && sub === 'אוכל') sub = 'שתייה';
        b.classList.toggle('on', it.done);
        b.classList.toggle('is-missed', it.missed && !it.done);
        setHtml(b.querySelector('small'), it.done && it.at ? '<span>סומן </span>' + it.at : sub);
        b.setAttribute('aria-pressed', it.done ? 'true' : 'false');
        b.setAttribute('aria-label', it.full + ', ' + r.time + (it.done ? ', סומן' : it.missed ? ', פוספס. לחיצה מסמנת' : '. לחיצה מסמנת'));
      });
    });

    setHtml(q('#kpiWaterVal'), '<b class="num">' + d.water + '</b><small>/' + d.waterGoal + '</small>');
    q('#kpiWaterVal').setAttribute('data-water', d.water);
    pour(q('.bd-glass'), Math.round(20 * Math.min(1, d.water / d.waterGoal)));
    q('#boardWaterMinus').disabled = !d.water;

    setHtml(q('[data-dial]'), dialSvg(d));

    var ir = d.iron;
    setHtml(q('[data-iron]'), ironSvg(ir));
    setHtml(q('[data-iron-num]'), ir.state === 'wait' ? '<b class="num-time">' + Math.floor(ir.remMin / 60) + ':' + String(ir.remMin % 60).padStart(2, '0') + '</b> <small>נשארו</small>' : ir.state === 'ok' ? '<b>מותר</b>' : '<b>2</b> <small>שעות</small>');
    q('[data-iron-note]').textContent = ir.state === 'wait' ? 'קפה, תה, חלב וסויה מותרים מ־' + ir.unlock : ir.state === 'ok' ? 'עברו שעתיים מהברזל, מאז ' + ir.unlock : 'הספירה מתחילה כשמסמנים ברזל';

    setHtml(q('[data-week]'), '<table><thead><tr><td></td>' + d.week.days.map(function (x) { return '<th scope="col"' + (x.today ? ' class="now"' : '') + '>' + x.letter + '</th>'; }).join('') + '</tr></thead><tbody>' +
      d.week.rows.map(function (r) {
        return '<tr><th scope="row">' + esc(r.name) + '</th>' + r.cells.map(function (v, i) {
          var x = d.week.days[i];
          return '<td><i class="' + (v ? 'on' : x.future ? 'later' : '') + (x.today ? ' now' : '') + '"></i><span class="bd-sr">' + (v ? 'נלקח' : x.future ? 'עוד לא' : 'לא נלקח') + '</span></td>';
        }).join('') + '</tr>';
      }).join('') + '</tbody></table>');

    var main = d.labs[0], rest = d.labs.slice(1);
    setHtml(q('[data-labs]'), main ? '<div class="bd-lab-main">' + ring(main.pct) + '<p><b class="num">' + esc(main.val) + '</b><small>' + esc(main.name) + '</small></p></div><div class="bd-lab-row">' +
      rest.map(function (l) { return '<span>' + ring(l.pct) + '<small>' + esc(l.name) + '</small></span>'; }).join('') + '</div>' : '');

    q('[data-streak]').textContent = d.streak;
    q('[data-streak-unit]').textContent = d.streak === 1 ? 'יום' : 'ימים';
    setHtml(q('[data-streak-art]'), '<div class="bd-bars bar3d-row" aria-hidden="true">' + d.week.days.map(function (x, i) {
      var n = d.week.rows.filter(function (r) { return r.cells[i]; }).length;
      return '<span class="bar3d"><i class="' + (x.today ? 'now' : '') + '" style="height:' + Math.round(Math.max(14, 100 * n / Math.max(1, d.week.rows.length))) + '%"></i></span>';
    }).join('') + '</div>');
    q('[data-best]').textContent = d.best > d.streak ? 'השיא שלך: ' + d.best : 'לפחות 4 כדורים ביום';

    root.querySelectorAll('[data-board-mood]').forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-board-mood') === d.mood ? 'true' : 'false'); });
  }

  window.LTBoard = {
    ring: ring,
    art: art,
    refold: function (root) { if (root) root.__foldKey = null; },
    FOOD: FOOD,
    render: function (root, d, on) {
      if (!root) return;
      var sig = d.rows.map(function (r) { return r.items.map(function (it) { return it.kind + it.id + '|' + it.name; }).join('+'); }).join();
      if (root.__sig !== sig) {
        root.innerHTML = skeleton(d);
        root.__sig = sig;
        root.onclick = function (ev) {
          var b = ev.target.closest('button');
          if (!b) return;
          var h = root.__on;
          if (b.hasAttribute('data-fold')) { root.__open = !root.__open; fold(root, root.__d); }
          else if (b.hasAttribute('data-item')) h.item(b.getAttribute('data-kind'), b.getAttribute('data-item'));
          else if (b.id === 'boardWaterBtn') h.water(1);
          else if (b.id === 'boardWaterMinus') h.water(-1);
          else if (b.id === 'boardDialBtn') h.schedule();
          else if (b.id === 'boardLabsBtn') h.labs();
          else if (b.hasAttribute('data-board-mood')) h.mood(b.getAttribute('data-board-mood'));
        };
      }
      root.__on = on;
      root.__d = d;
      update(root, d);
    }
  };
})();
