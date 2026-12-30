/* LIOR TRAY — home board: every number is drawn as the thing it measures.
   Pure view: window.LTBoard.render(rootEl, data, handlers). No storage, no app state. */
(function () {
  'use strict';

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function hhmm(m) { m = ((Math.round(m) % 1440) + 1440) % 1440; return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); }
  function setHtml(el, html) { if (el && el.__h !== html) { el.innerHTML = html; el.__h = html; } }

  /* ---------- Pills: shaded solids, one shape and colour per supplement ---------- */
  var DEFS =
    '<svg width="0" height="0" class="bd-defs" aria-hidden="true"><defs>' +
      '<linearGradient id="bdCyl" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".25"/><stop offset=".22" stop-color="#fff" stop-opacity=".55"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/><stop offset=".78" stop-color="#1a0550" stop-opacity=".22"/><stop offset="1" stop-color="#1a0550" stop-opacity=".5"/></linearGradient>' +
      '<linearGradient id="bdCylV" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity=".2"/><stop offset=".25" stop-color="#fff" stop-opacity=".6"/><stop offset=".55" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#1a0550" stop-opacity=".45"/></linearGradient>' +
      '<radialGradient id="bdShadow"><stop offset="0" stop-color="#1d0a5c" stop-opacity=".5"/><stop offset=".6" stop-color="#1d0a5c" stop-opacity=".2"/><stop offset="1" stop-color="#1d0a5c" stop-opacity="0"/></radialGradient>' +
      '<radialGradient id="bdGel" cx=".38" cy=".3" r=".85"><stop offset="0" stop-color="#FFF3B8"/><stop offset=".35" stop-color="#FFC93A"/><stop offset=".75" stop-color="#F08A00"/><stop offset="1" stop-color="#B85600"/></radialGradient>' +
      '<linearGradient id="bdTab" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff"/><stop offset=".6" stop-color="#EDEBFA"/><stop offset="1" stop-color="#C9C3EA"/></linearGradient>' +
      '<linearGradient id="bdWater" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#D5FAFF"/><stop offset=".25" stop-color="#7FE3FF"/><stop offset="1" stop-color="#2E9BFF"/></linearGradient>' +
      '<linearGradient id="bdCurve" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".7"/><stop offset="1" stop-color="#fff" stop-opacity=".06"/></linearGradient>' +
      '<radialGradient id="bdKnob"><stop offset="0" stop-color="#fff"/><stop offset=".45" stop-color="#fff" stop-opacity=".95"/><stop offset=".5" stop-color="#fff" stop-opacity=".35"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>' +
    '</defs></svg>';

  var SHADOW = '<ellipse cx="50" cy="82" rx="34" ry="9" fill="url(#bdShadow)"/>';
  function capsule(a, b) {
    return SHADOW + '<g transform="rotate(-36 50 48)">' +
      '<path d="M50 31H27a17 17 0 0 0 0 34h23z" fill="' + a + '"/><path d="M50 31H27a17 17 0 0 0 0 34h23z" fill="url(#bdCyl)"/>' +
      '<path d="M46 29.500h27a18.5 18.5 0 0 1 0 37H46z" fill="' + b + '"/><path d="M46 29.500h27a18.5 18.5 0 0 1 0 37H46z" fill="url(#bdCyl)"/>' +
      '<path d="M46 29.500v37" stroke="#1a0550" stroke-opacity=".28" stroke-width="1.2"/>' +
      '<rect x="22" y="35.5" width="20" height="4.5" rx="2.25" fill="#fff" opacity=".85"/><rect x="51" y="34.5" width="25" height="5" rx="2.5" fill="#fff" opacity=".9"/></g>';
  }
  var PILL_ART = {
    supp_iron: capsule('#FFF7F2', '#C2183F'),
    supp_probiotic: capsule('#FFFFFF', '#18A999'),
    supp_d3: SHADOW + '<g transform="rotate(-24 50 48)"><rect x="13" y="27" width="74" height="43" rx="21.5" fill="url(#bdGel)"/><rect x="15.5" y="29.5" width="69" height="38" rx="19" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="1.5"/><path d="M28 37c6-5 20-6 32-5" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".9"/><path d="M66 62c6-1 11-5 13-10" fill="none" stroke="#FFE9A0" stroke-width="3" stroke-linecap="round" opacity=".7"/></g>',
    supp_zinc: SHADOW + '<g transform="rotate(-14 50 48)"><path d="M17 45v10c0 13 15 22 33 22s33-9 33-22V45z" fill="#A9A1D6"/><path d="M17 45v10c0 13 15 22 33 22s33-9 33-22V45z" fill="url(#bdCylV)" opacity=".7"/><ellipse cx="50" cy="45" rx="33" ry="22" fill="url(#bdTab)"/><ellipse cx="50" cy="45" rx="28.5" ry="18" fill="none" stroke="#B9B1E0" stroke-width="1.3"/><path d="M27 55 73 35" stroke="#A79FD4" stroke-width="3" stroke-linecap="round"/><path d="M27.5 56.8 73.5 36.8" stroke="#fff" stroke-width="1.3" stroke-linecap="round"/></g>',
    supp_magnesium: SHADOW + '<g transform="rotate(-30 50 48)"><rect x="10" y="33" width="80" height="33" rx="16.5" fill="#9A7BFF"/><rect x="10" y="33" width="80" height="33" rx="16.5" fill="url(#bdCyl)"/><path d="M50 35v29" stroke="#4a24c4" stroke-opacity=".5" stroke-width="2"/><rect x="20" y="38" width="25" height="4.5" rx="2.25" fill="#fff" opacity=".85"/><rect x="55" y="38" width="22" height="4.5" rx="2.25" fill="#fff" opacity=".85"/></g>'
  };
  function pillSvg(id) { return '<svg class="bd-pill" viewBox="0 0 100 96" aria-hidden="true">' + (PILL_ART[id] || capsule('#FFFFFF', '#6D4CF5')) + '</svg>'; }
  function halfSvg(top) {
    var body = 'M8 58V29a17 17 0 0 1 34 0v29z', col = top ? '#E0329B' : '#FFB8DF';
    return '<svg class="bd-pill" viewBox="0 0 50 96" aria-hidden="true"><ellipse cx="25" cy="80" rx="19" ry="7" fill="url(#bdShadow)"/><g' + (top ? '' : ' transform="rotate(180 25 41)"') + '>' +
      '<path d="' + body + '" fill="' + col + '"/><path d="' + body + '" fill="url(#bdCylV)"/><ellipse cx="25" cy="58" rx="17" ry="5" fill="' + (top ? '#8E1560' : '#C9649F') + '"/>' +
      '<rect x="14" y="21" width="4.5" height="28" rx="2.25" fill="#fff" opacity=".85"/></g></svg>';
  }
  var CHECK = '<svg class="bd-check" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.500l4.5 4.500L19 7"/></svg>';

  /* ---------- Moods: drawn faces ---------- */
  var MOODS = [
    ['great', 'מעולה', '<path d="M8.5 14.200c1.8 2.6 5.2 2.6 7 0"/><path d="M8 9.800h.01M16 9.800h.01" stroke-width="2.6"/>'],
    ['tired', 'עייפה', '<path d="M7 10.200h2.500M14.5 10.200H17"/><path d="M10 15.500h4"/>'],
    ['lowSugar', 'סוכר נמוך', '<path d="M8 9.800h.01M16 9.800h.01" stroke-width="2.6"/><path d="M8.8 16.200c1.7-2.2 4.7-2.2 6.4 0"/>'],
    ['nausea', 'בחילה', '<path d="M7.5 9l2 1.3-2 1.300M16.5 9l-2 1.3 2 1.3"/><path d="M8 15.800c1.3-1.4 2.7 1.2 4 0s2.7 1.2 4 0"/>']
  ];

  function skeleton(d) {
    var cells = d.pills.map(function (p) {
      var label = '<span class="bd-cell-name">' + esc(p.name) + '</span><span class="bd-cell-meta" data-meta></span>';
      if (p.half) {
        return '<div class="bd-cell bd-cell-split" data-cell="' + esc(p.id) + '"><div class="bd-halves">' +
          '<button type="button" class="bd-well" data-half="morning">' + halfSvg(true) + CHECK + '</button>' +
          '<button type="button" class="bd-well" data-half="noon">' + halfSvg(false) + CHECK + '</button></div>' + label + '</div>';
      }
      return '<div class="bd-cell" data-cell="' + esc(p.id) + '"><button type="button" class="bd-well" data-pill="' + esc(p.id) + '">' + pillSvg(p.id) + CHECK + '</button>' + label + '</div>';
    }).join('');

    return DEFS +
      '<section class="bd-tile bd-tray" aria-label="מגש הכדורים"><header class="bd-head"><h3 data-tray-title></h3><p class="bd-num"><b data-tray-count></b></p></header><div class="bd-cells">' + cells + '</div></section>' +

      '<section class="bd-tile bd-water" aria-label="שתייה"><button type="button" id="boardWaterBtn" class="bd-hit" aria-label="הוספת כוס מים"></button>' +
        '<h3>מים</h3><p class="bd-num" id="kpiWaterVal"></p>' +
        '<svg class="bd-glass" viewBox="0 0 120 142" aria-hidden="true"><defs><clipPath id="bdGlassClip"><path d="M19 8 29.5 127q.8 8 9 8h43q8.2 0 9-8L101 8z"/></clipPath></defs>' +
          '<ellipse cx="60" cy="136" rx="40" ry="5" fill="#12045a" opacity=".35"/>' +
          '<path d="M16 6 27 128q1 10 11 10h44q10 0 11-10L104 6z" fill="#fff" fill-opacity=".1"/>' +
          '<g clip-path="url(#bdGlassClip)"><g class="bd-level"><path d="M-60 6q15-7 30 0t30 0 30 0 30 0 30 0 30 0 30 0 30 0V160H-60z" fill="#B9F3FF" opacity=".55" transform="translate(-14 -4)"/><path d="M-60 6q15-6 30 0t30 0 30 0 30 0 30 0 30 0 30 0 30 0V160H-60z" fill="url(#bdWater)"/></g></g>' +
          '<path d="M16 6 27 128q1 10 11 10h44q10 0 11-10L104 6" fill="none" stroke="#fff" stroke-opacity=".75" stroke-width="2.2" stroke-linecap="round"/>' +
          '<path d="M28 18l8 96" stroke="#fff" stroke-opacity=".6" stroke-width="4" stroke-linecap="round"/><path d="M92 20l-3 34" stroke="#fff" stroke-opacity=".35" stroke-width="2.5" stroke-linecap="round"/></svg>' +
        '<div class="bd-step"><button type="button" id="boardWaterMinus" aria-label="הורדת כוס מים">−</button><span aria-hidden="true">+</span></div></section>' +

      '<button type="button" id="boardDialBtn" class="bd-tile bd-dial" aria-label="חוגת היום. עריכת שעות"><h3>היום שלך</h3><div data-dial></div></button>' +
      '<section class="bd-tile bd-iron" aria-label="ברזל וקפה"><header class="bd-head"><h3>קפה וחלב אחרי ברזל</h3><p class="bd-num" data-iron-num></p></header><div data-iron></div><p class="bd-note" data-iron-note></p></section>' +
      '<section class="bd-tile bd-week" aria-label="השבוע"><h3>השבוע</h3><div data-week></div></section>' +
      '<button type="button" id="boardLabsBtn" class="bd-tile bd-labs" aria-label="בדיקות דם, פתיחת הפירוט"><h3>בדיקות דם</h3><div data-labs></div></button>' +
      '<section class="bd-tile bd-streak" aria-label="רצף"><h3>רצף</h3><p class="bd-num"><b data-streak></b> <small data-streak-unit></small></p><div data-streak-art></div><p class="bd-note" data-best></p></section>' +
      '<section class="bd-tile bd-mood" aria-label="איך את מרגישה"><h3>איך את מרגישה?</h3><div class="bd-moods">' +
        MOODS.map(function (m) { return '<button type="button" data-board-mood="' + m[0] + '" aria-pressed="false"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9.5"/>' + m[2] + '</svg><span>' + m[1] + '</span></button>'; }).join('') +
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
    for (var i = 0; i < 48; i++) { var p = polar(i * 30, 68), q = polar(i * 30, i % 12 === 0 ? 58 : (i % 2 ? 65 : 62)); ticks += 'M' + p.join(' ') + 'L' + q.join(' '); }
    var dots = d.stations.map(function (s) {
      var p = polar(s.min, 84);
      return '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="6" fill="' + (s.done ? '#fff' : 'var(--bd-deep)') + '" stroke="#fff" stroke-width="2"/>';
    }).join('');
    var now = polar(d.nowMin, 84);
    return '<svg viewBox="0 0 200 200" aria-hidden="true"><path d="' + arc(d.wake, d.sleep, 84) + '" fill="none" stroke="#fff" stroke-opacity=".34" stroke-width="20" stroke-linecap="round"/>' +
      '<path d="' + arc(d.sleep, d.wake, 84) + '" fill="none" stroke="#0a0140" stroke-opacity=".5" stroke-width="20"/>' +
      '<path d="' + ticks + '" stroke="#fff" stroke-opacity=".5" stroke-width="1.2"/>' + dots +
      '<circle cx="' + now[0] + '" cy="' + now[1] + '" r="21" fill="url(#bdKnob)"/>' +
      '<text x="100" y="107" text-anchor="middle" class="bd-dial-time">' + hhmm(d.nowMin) + '</text><text x="100" y="127" text-anchor="middle" class="bd-dial-sub">הבא ' + esc(d.next) + '</text></svg>';
  }

  /* ---------- Two-hour iron window ---------- */
  function ironSvg(iron) {
    var W = 320, H = 92, pts = [];
    function xy(t) { return [(t * W).toFixed(1), (10 + (H - 18) * (1 - Math.pow(1 - t, 1.7))).toFixed(1)]; }
    for (var i = 0; i <= 40; i++) pts.push(xy(i / 40).join(' '));
    var line = 'M' + pts.join('L'), t = Math.max(0, Math.min(1, iron.progress || 0)), m = xy(t), live = iron.state === 'wait';
    return '<svg viewBox="-12 0 344 100" aria-hidden="true"><path d="' + line + 'V' + H + 'H0z" fill="url(#bdCurve)" opacity="' + (live ? 1 : .45) + '"/>' +
      '<path d="' + line + '" fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round"' + (live ? '' : ' stroke-dasharray="1 7" opacity=".8"') + '/>' +
      '<path d="M0 ' + H + 'H' + W + '" stroke="#fff" stroke-opacity=".3"/>' +
      (live ? '<path d="M' + m[0] + ' ' + m[1] + 'V' + H + '" stroke="#fff" stroke-opacity=".8" stroke-width="1.5"/><circle cx="' + m[0] + '" cy="' + m[1] + '" r="12" fill="url(#bdKnob)"/>' : '') +
      (iron.state === 'ok' ? '<circle cx="' + W + '" cy="' + (H - 8) + '" r="12" fill="url(#bdKnob)"/>' : '') + '</svg>';
  }

  function ring(pct, r, w) {
    var c = 2 * Math.PI * r;
    return '<circle cx="50" cy="50" r="' + r + '" fill="none" stroke="#fff" stroke-opacity=".18" stroke-width="' + w + '"/><circle cx="50" cy="50" r="' + r + '" fill="none" stroke="#fff" stroke-width="' + w + '" stroke-linecap="round" stroke-dasharray="' + (c * pct / 100).toFixed(1) + ' ' + c.toFixed(1) + '" transform="rotate(-90 50 50)"/>';
  }

  function update(root, d) {
    function q(s) { return root.querySelector(s); }
    q('[data-tray-title]').textContent = d.isToday ? 'הכדורים של היום' : 'הכדורים של ' + d.dayLabel;
    var done = d.pills.filter(function (p) { return p.done; }).length;
    setHtml(q('[data-tray-count]'), done + '<small>/' + d.pills.length + '</small>');

    d.pills.forEach(function (p) {
      var cell = root.querySelector('[data-cell="' + p.id + '"]');
      if (!cell) return;
      cell.classList.toggle('is-done', p.done);
      cell.classList.toggle('is-missed', p.missed && !p.done);
      cell.querySelector('[data-meta]').textContent = p.done ? 'נלקח' : (p.missed ? 'פוספס ' : '') + p.time;
      cell.querySelectorAll('.bd-well').forEach(function (b) {
        var h = b.getAttribute('data-half'), on = h ? !!p.half[h] : p.done;
        b.classList.toggle('on', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
        b.setAttribute('aria-label', (on ? 'ביטול סימון: ' : 'סימון שנלקח: ') + p.name + (h ? (h === 'morning' ? ', חצי בוקר' : ', חצי צהריים') : ''));
      });
    });

    setHtml(q('#kpiWaterVal'), '<b>' + d.water + '</b><small>/' + d.waterGoal + '</small>');
    q('.bd-level').style.transform = 'translateY(' + (d.water ? 118 - 96 * Math.min(1, d.water / d.waterGoal) : 140) + 'px)';
    q('#boardWaterMinus').disabled = !d.water;

    setHtml(q('[data-dial]'), dialSvg(d));

    var ir = d.iron;
    setHtml(q('[data-iron]'), ironSvg(ir));
    setHtml(q('[data-iron-num]'), ir.state === 'wait' ? '<b>' + Math.floor(ir.remMin / 60) + ':' + String(ir.remMin % 60).padStart(2, '0') + '</b> <small>נשארו</small>' : ir.state === 'ok' ? '<b>מותר</b>' : '<b>2</b> <small>שעות</small>');
    q('[data-iron-note]').textContent = ir.state === 'wait' ? 'קפה, תה, חלב וסויה מותרים מ־' + ir.unlock : ir.state === 'ok' ? 'עברו שעתיים מהברזל, מאז ' + ir.unlock : 'הספירה מתחילה כשמסמנים ברזל';

    setHtml(q('[data-week]'), '<table><thead><tr><td></td>' + d.week.days.map(function (x) { return '<th scope="col"' + (x.today ? ' class="now"' : '') + '>' + x.letter + '</th>'; }).join('') + '</tr></thead><tbody>' +
      d.week.rows.map(function (r) {
        return '<tr><th scope="row">' + esc(r.name) + '</th>' + r.cells.map(function (v, i) {
          var x = d.week.days[i];
          return '<td><i class="' + (v ? 'on' : x.future ? 'later' : '') + (x.today ? ' now' : '') + '"></i><span class="bd-sr">' + (v ? 'נלקח' : x.future ? 'עוד לא' : 'לא נלקח') + '</span></td>';
        }).join('') + '</tr>';
      }).join('') + '</tbody></table>');

    var main = d.labs[0], rest = d.labs.slice(1);
    setHtml(q('[data-labs]'), main ? '<div class="bd-lab-main"><svg viewBox="0 0 100 100" aria-hidden="true">' + ring(main.pct, 43, 7) + '</svg><p><b>' + esc(main.val) + '</b><small>' + esc(main.name) + '</small></p></div><div class="bd-lab-row">' +
      rest.map(function (l) { return '<span><svg viewBox="0 0 100 100" aria-hidden="true">' + ring(l.pct, 40, 12) + '</svg><small>' + esc(l.name) + '</small></span>'; }).join('') + '</div>' : '');

    q('[data-streak]').textContent = d.streak;
    q('[data-streak-unit]').textContent = d.streak === 1 ? 'יום' : 'ימים';
    setHtml(q('[data-streak-art]'), '<div class="bd-bars" aria-hidden="true">' + d.week.days.map(function (x, i) {
      var n = d.week.rows.filter(function (r) { return r.cells[i]; }).length;
      return '<i class="' + (x.today ? 'now' : '') + '" style="height:' + Math.max(6, 100 * n / Math.max(1, d.week.rows.length)) + '%"></i>';
    }).join('') + '</div>');
    q('[data-best]').textContent = d.best > d.streak ? 'השיא שלך: ' + d.best : 'לפחות 4 כדורים ביום';

    root.querySelectorAll('[data-board-mood]').forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-board-mood') === d.mood ? 'true' : 'false'); });
  }

  window.LTBoard = {
    render: function (root, d, on) {
      if (!root) return;
      var sig = d.pills.map(function (p) { return p.id + '|' + p.name; }).join();
      if (root.__sig !== sig) {
        root.innerHTML = skeleton(d);
        root.__sig = sig;
        root.onclick = function (ev) {
          var b = ev.target.closest('button');
          if (!b) return;
          var h = root.__on;
          if (b.hasAttribute('data-pill')) h.pill(b.getAttribute('data-pill'));
          else if (b.hasAttribute('data-half')) h.half(b.getAttribute('data-half'));
          else if (b.id === 'boardWaterBtn') h.water(1);
          else if (b.id === 'boardWaterMinus') h.water(-1);
          else if (b.id === 'boardDialBtn') h.schedule();
          else if (b.id === 'boardLabsBtn') h.labs();
          else if (b.hasAttribute('data-board-mood')) h.mood(b.getAttribute('data-board-mood'));
        };
      }
      root.__on = on;
      update(root, d);
    }
  };
})();
