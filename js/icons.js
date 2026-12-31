/* LIOR TRAY — one icon language.
   The app's texts (and the messages it shares to WhatsApp) use emoji. On screen each one is swapped for a
   line icon in the app's own style, in a single place, so the texts themselves stay untouched.
   Words written by people (Yair's note, chat, form fields) are left exactly as they were typed. */
(function () {
  'use strict';
  var P = {
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M18.4 5.6 17 7M7 17l-1.4 1.4"/>',
    moon: '<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z"/>',
    ok: '<circle cx="12" cy="12" r="9"/><path d="m8 12.2 2.7 2.7L16 9.5"/>',
    warn: '<path d="M12 4 2.8 19.5h18.4z"/><path d="M12 10v4M12 16.8v.1"/>',
    ban: '<circle cx="12" cy="12" r="9"/><path d="M7.5 12h9"/>',
    leaf: '<path d="M5 19C4 10 9 4.5 20 4c.5 11-5 16-13 14"/><path d="M4 21c2-6 5-9 9-11"/>',
    shield: '<path d="M12 3 5 5.5V11c0 5 3 8 7 10 4-2 7-5 7-10V5.5z"/>',
    drop: '<path d="M12 3.5s6 6.3 6 10.5a6 6 0 0 1-12 0c0-4.2 6-10.5 6-10.5z"/>',
    egg: '<path d="M12 3.5c3.6 0 6.5 5.5 6.5 10a6.5 6.5 0 0 1-13 0c0-4.5 2.9-10 6.5-10z"/>',
    pill: '<rect x="2.5" y="8" width="19" height="8" rx="4" transform="rotate(-45 12 12)"/><path d="m9.2 9.2 5.6 5.6"/>',
    bolt: '<path d="M13 3 5 13.5h6L10 21l8-10.5h-6z"/>',
    chart: '<path d="M4 4v16h16"/><path d="m7.5 14.5 3.5-4 3 2.5 5-6"/>',
    target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4.5"/><path d="M12 12v.1"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    phone: '<rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18.5h2"/>',
    flame: '<path d="M12 3c1 4 6 5.5 6 11a6 6 0 0 1-12 0c0-2.5 1.2-4 2.5-5 .3 1.5 1 2.3 2 2.5C10 8.5 10.5 5.5 12 3z"/>',
    calendar: '<rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
    heart: '<path d="M12 20S3.5 15 3.5 8.8A4.8 4.8 0 0 1 12 6a4.8 4.8 0 0 1 8.5 2.8C20.5 15 12 20 12 20z"/>',
    flask: '<path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 1.8 3h10.4a2 2 0 0 0 1.8-3l-5-9V3M7.5 15h9"/>',
    fork: '<path d="M7 3v7a2.5 2.5 0 0 1-5 0V3M4.5 12.5V21M19 3c-2.5 1-4 4-4 8h4zM19 11v10" transform="translate(1.3 0)"/>',
    list: '<rect x="5" y="4" width="14" height="17" rx="2.5"/><path d="M9 4V2.5h6V4M8.5 10h7M8.5 14h7"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.2 2.2M16.2 16.2l2.2 2.2M18.4 5.6l-2.2 2.2M7.8 16.2l-2.2 2.2"/>',
    box: '<path d="M4 8l8-4.5L20 8v8l-8 4.5L4 16z"/><path d="m4 8 8 4.5L20 8M12 12.5v8"/>',
    temp: '<path d="M10 13.5V5a2 2 0 0 1 4 0v8.5a4.5 4.5 0 1 1-4 0z"/><path d="M12 9v8"/>',
    face: '<circle cx="12" cy="12" r="9"/><path d="M8.5 15.5c2-1.5 5-1.5 7 0M9 9.5v.5M15 9.5v.5"/>',
    cup: '<path d="M5 9h12v6a5 5 0 0 1-5 5h-2a5 5 0 0 1-5-5zM17 10.5h1.5a2.5 2.5 0 0 1 0 5H17M9 3v2.5M13 3v2.5"/>',
    glass: '<path d="M6 3.5h12l-1.5 17h-9z"/><path d="M6.8 10h10.4"/>',
    citrus: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5.8"/><path d="M12 6.2v11.6M7 9l10 6M17 9 7 15"/>',
    apple: '<path d="M12 8c-3-2-8-1-8 4 0 5 4 9.5 8 8.5 4 1 8-3.5 8-8.5 0-5-5-6-8-4z"/><path d="M12 8c0-2.5 1-4 3-5"/>',
    fish: '<path d="M3 12c3-5 9-6.5 14-1l4-3.5v9L17 13c-5 5.5-11 4-14-1z"/><path d="M7.5 11.5v.1"/>',
    wind: '<path d="M3 9h11a2.5 2.5 0 1 0-2.5-2.5M3 13h15a2.5 2.5 0 1 1-2.5 2.5M3 17h7"/>',
    swap: '<path d="M4 9h14l-3.5-3.5M20 15H6l3.5 3.5"/>',
    chat: '<path d="M4 5h16v11H10l-4.5 4V16H4z"/>',
    bell: '<path d="M6 16v-5a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 21h4"/>',
    bulb: '<path d="M9 17a7 7 0 1 1 6 0v1.5H9zM10 21.5h4"/>',
    sound: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4zM15.5 9a4.5 4.5 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11"/>',
    mute: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4zM16 9.5l5 5M21 9.5l-5 5"/>',
    folder: '<path d="M3.5 6h6l2 2.5h9V19h-17z"/>',
    key: '<circle cx="8" cy="15" r="4"/><path d="m11 12 8.5-8.5M16 7l3 3"/>',
    compass: '<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5z"/>',
    sliders: '<path d="M4 7h9M18 7h2M4 17h2M11 17h9"/><circle cx="15.5" cy="7" r="2.5"/><circle cx="8.5" cy="17" r="2.5"/>',
    snow: '<path d="M12 3v18M4.2 7.5l15.6 9M19.8 7.5l-15.6 9"/>',
    pot: '<path d="M4 11h16a8 8 0 0 1-16 0z"/><path d="M8 7c0-1.5 1-2.5 1-4M12 7c0-1.5 1-2.5 1-4M16 7c0-1.5 1-2.5 1-4"/>',
    cart: '<path d="M3 4h2.5l2.2 11h10l2-8H6.5"/><circle cx="9" cy="19" r="1.5"/><circle cx="16.5" cy="19" r="1.5"/>',
    save: '<path d="M12 4v11M7.5 11 12 15.5 16.5 11M5 20h14"/>',
    trash: '<path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/>',
    pin: '<path d="M12 21s6.5-6 6.5-11a6.5 6.5 0 0 0-13 0c0 5 6.5 11 6.5 11z"/><circle cx="12" cy="10" r="2.3"/>',
    home: '<path d="m4 11 8-7 8 7v9h-5.5v-5h-5v5H4z"/>',
    spark: '<path d="M12 3.5 14 10l6.5 2L14 14l-2 6.5L10 14l-6.5-2L10 10z"/>',
    steth: '<path d="M4.5 3v6a4.5 4.5 0 0 0 9 0V3"/><path d="M9 13.5V16a5 5 0 0 0 10 0v-2"/><circle cx="19" cy="12" r="2"/>',
    brush: '<path d="M14 4.5 19.5 10 11 18.5l-5.5-5.5z"/><path d="M8.5 16c-1 3-3 4-5 4 1-1 1-3 2-5"/>',
    dot: '<circle cx="12" cy="12" r="5" fill="currentColor" stroke="none"/>'
  };
  var OF = {
    '☀': 'sun', '🌅': 'sun', '🌤': 'sun', '🔆': 'sun', '🌙': 'moon', '🌆': 'moon', '🦉': 'moon', '✅': 'ok', '⚠': 'warn', '⛔': 'ban',
    '🌿': 'leaf', '🥬': 'leaf', '🌾': 'leaf', '🥑': 'leaf', '🥗': 'leaf', '🌰': 'leaf', '🛡': 'shield', '💧': 'drop', '🩸': 'drop', '🍳': 'egg', '🥚': 'egg',
    '💊': 'pill', '🦠': 'pill', '⚡': 'bolt', '📊': 'chart', '📈': 'chart', '📉': 'chart', '🎯': 'target', '⏱': 'clock', '⏰': 'clock', '📲': 'phone',
    '🔥': 'flame', '📅': 'calendar', '❤': 'heart', '💛': 'heart', '💚': 'heart', '🧪': 'flask', '🍽': 'fork', '📋': 'list', '⚙': 'gear', '📦': 'box', '🤒': 'temp',
    '🤢': 'face', '😴': 'face', '☕': 'cup', '🍵': 'cup', '🥛': 'glass', '🧀': 'glass', '🍋': 'citrus', '🍊': 'citrus', '🍎': 'apple', '🐟': 'fish', '🐠': 'fish',
    '💨': 'wind', '🔄': 'swap', '💬': 'chat', '🚨': 'bell', '🔔': 'bell', '💡': 'bulb', '🔊': 'sound', '🔇': 'mute', '📂': 'folder', '🔑': 'key', '🧭': 'compass',
    '🎛': 'sliders', '❄': 'snow', '🍲': 'pot', '🥣': 'pot', '🍚': 'pot', '👨\u200d🍳': 'pot', '🍗': 'fork', '🥔': 'leaf', '🛒': 'cart', '💾': 'save', '🧹': 'trash',
    '📌': 'pin', '🏠': 'home', '✨': 'spark', '🎉': 'spark', '🩺': 'steth', '🎨': 'brush', '🟢': 'dot', '🟡': 'dot'
  };
  var RE = new RegExp('(' + Object.keys(OF).sort(function (a, b) { return b.length - a.length; }).join('|') + ')\\uFE0F?', 'gu');
  var SKIP = 'script,style,title,textarea,option,svg,[contenteditable],#yairLoveNoteText,[data-keep-emoji]';

  function svg(name, ch) {
    return '<svg class="btn-ico lt-ic" data-ic="' + name + '"' + (ch === '🟢' ? ' style="color:var(--ok-dot,#0FA37F)"' : ch === '🟡' ? ' style="color:#D99A00"' : '') +
      ' viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + P[name] + '</svg>';
  }
  function swap(text) {
    var s = text.nodeValue, el = text.parentElement;
    RE.lastIndex = 0;
    if (!el || !RE.test(s) || el.closest(SKIP)) return;
    var out = document.createDocumentFragment(), at = 0, m, t = document.createElement('template');
    RE.lastIndex = 0;
    while ((m = RE.exec(s))) {
      if (m.index > at) out.appendChild(document.createTextNode(s.slice(at, m.index)));
      t.innerHTML = svg(OF[m[1]], m[1]);
      out.appendChild(t.content.firstChild);
      at = m.index + m[0].length;
    }
    if (at < s.length) out.appendChild(document.createTextNode(s.slice(at)));
    el.replaceChild(out, text);
  }
  function walk(root) {
    if (root.nodeType === 3) return swap(root);
    if (root.nodeType !== 1) return;
    var w = document.createTreeWalker(root, 4), all = [], n;
    while ((n = w.nextNode())) all.push(n);
    all.forEach(swap);
  }
  walk(document.body);
  // Runs before the next paint, so an emoji never flashes.
  new MutationObserver(function (list) {
    list.forEach(function (m) {
      if (m.type === 'characterData') return swap(m.target);
      for (var i = 0; i < m.addedNodes.length; i++) walk(m.addedNodes[i]);
    });
  }).observe(document.body, { childList: true, subtree: true, characterData: true });
})();
