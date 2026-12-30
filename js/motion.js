/* LIOR TRAY — numbers that roll up, rings and bars that fill.
   Loaded before app.js. Watches the page, so the renderers just write plain text:
   each number is wrapped in <lt-num>, which rolls the first time it is seen and whenever it changes.
   At rest an <lt-num> is ordinary text, so copying, printing and screen readers are unaffected. */
(function () {
  'use strict';
  if (!window.customElements || !window.IntersectionObserver || !Element.prototype.attachShadow) return;
  var still = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  var EASE = 'cubic-bezier(.16,.84,.24,1)';
  var seen = new Map(); // where a value lives -> the value last shown there

  var CSS = ':host{display:inline-block;direction:ltr;unicode-bidi:isolate;white-space:pre;line-height:inherit}' +
    ':host([wait]){opacity:0}@media print{:host([wait]){opacity:1}}' +
    '.under{position:absolute;opacity:0}:host{position:relative}' +
    '.d{position:relative;display:inline-block;clip-path:inset(-.06em -.1em)}' +
    '.d>b{font-weight:inherit;visibility:hidden}' +
    '.r{position:absolute;inset:0;will-change:transform}.r>i{font-style:normal;display:block;height:100%;text-align:center}';

  class LtNum extends HTMLElement {
    constructor() {
      super();
      this.attachShadow({ mode: 'open' }).innerHTML = '<style>' + CSS + '</style><span><slot></slot></span><span aria-hidden="true"></span>';
    }
    roll(from) {
      this.removeAttribute('wait');
      var to = this.textContent, slot = this.shadowRoot.children[1], box = this.shadowRoot.children[2];
      if (still.matches || !this.animate) return;
      var a = String(from).replace(/\D/g, ''), digits = to.replace(/\D/g, '').length, seat = 0, strips = [];
      box.textContent = '';
      to.split('').forEach(function (ch) {
        if (!/\d/.test(ch)) { box.appendChild(document.createTextNode(ch)); return; }
        var place = digits - 1 - seat++, start = +(a.charAt(a.length - 1 - place) || 0), end = +ch;
        // lower places travel further, like a counter
        var steps = (end - start + 10) % 10 + (place === 0 && digits > 1 && (start !== end || from === 0) ? 10 : 0);
        var d = document.createElement('span'), keep = document.createElement('b'), r = document.createElement('span');
        d.className = 'd'; r.className = 'r'; keep.textContent = ch;
        for (var i = 0; i <= steps; i++) { var row = document.createElement('i'); row.textContent = (start + i) % 10; r.appendChild(row); }
        d.appendChild(keep); d.appendChild(r); box.appendChild(d);
        strips.push([r, steps, place]);
      });
      slot.className = 'under';
      var last = null;
      strips.forEach(function (s) {
        var an = s[0].animate([{ transform: 'translateY(0)' }, { transform: 'translateY(' + -100 * s[1] + '%)' }], { duration: 850 + 130 * (strips.length - 1 - s[2]), easing: EASE, fill: 'forwards' });
        if (!last || an.effect.getTiming().duration > last.effect.getTiming().duration) last = an;
      });
      var done = function () { slot.className = ''; box.textContent = ''; };
      if (last) last.onfinish = last.oncancel = done; else done();
    }
  }
  customElements.define('lt-num', LtNum);

  function place(el) {
    var root = el.closest('[id]') || document.body;
    var peers = root === el ? [el] : Array.prototype.slice.call(root.getElementsByTagName(el.tagName));
    return root.id + '/' + el.tagName + peers.indexOf(el);
  }

  /* ---------- Reveal on sight ---------- */
  var eye = new IntersectionObserver(function (list) {
    list.forEach(function (e) {
      if (!e.isIntersecting) return;
      eye.unobserve(e.target);
      var job = e.target.__job; e.target.__job = null;
      if (job) job();
    });
  }, { threshold: 0.2 });
  function whenSeen(el, job) { el.__job = job; eye.observe(el); }

  var NUM = /\d+(?:(?: ?\/ ?|[.,:])\d+)*[%+]?/g, CLOCK = /^\s*\d+:\d\d\s*$/, SKIP = /\d:\d\d|\d[./]\d+[./]\d|\d{4}-\d|½/;
  function wrap(el) {
    var texts = Array.prototype.filter.call(el.childNodes, function (n) { return n.nodeType === 3 && /\d/.test(n.nodeValue) && (!SKIP.test(n.nodeValue) || (CLOCK.test(n.nodeValue) && el.classList.contains('num-time'))); });
    if (!texts.length) return;
    var base = place(el), k = 0;
    texts.forEach(function (n) {
      var s = n.nodeValue, at = 0, out = document.createDocumentFragment(), m;
      NUM.lastIndex = 0;
      while ((m = NUM.exec(s))) {
        if (m.index > at) out.appendChild(document.createTextNode(s.slice(at, m.index)));
        var num = document.createElement('lt-num'); num.textContent = m[0]; num.__key = base + '#' + k++;
        out.appendChild(num); at = m.index + m[0].length;
        start(num);
      }
      if (at < s.length) out.appendChild(document.createTextNode(s.slice(at)));
      el.replaceChild(out, n);
    });
  }
  function start(num) {
    var was = seen.get(num.__key), val = num.textContent;
    if (was === val) return;
    if (was === undefined) num.setAttribute('wait', '');
    whenSeen(num, function () { seen.set(num.__key, num.textContent); num.roll(was === undefined ? 0 : was); });
  }

  /* ---------- Rings and bars ---------- */
  function fill(el) {
    var ring = el.tagName === 'circle', tube = el.classList.contains('ring3d'), val = tube ? el.style.getPropertyValue('--p') : ring ? el.getAttribute('stroke-dasharray') : el.style.width || el.style.height;
    if (el.__v === val) return;
    var key = place(el), was = seen.get(key);
    el.__v = val;
    if (was === val || still.matches || !el.animate) return;
    var prop = tube ? '--p' : ring ? 'strokeDasharray' : el.style.width ? 'width' : 'height';
    var zero = tube ? '0' : ring ? '0 ' + String(val).split(/[ ,]+/)[1] : '0%';
    whenSeen(ring ? el.ownerSVGElement : el, function () {
      seen.set(key, val);
      var svg = ring ? el.ownerSVGElement.querySelectorAll('circle[stroke-dasharray]') : [el];
      Array.prototype.forEach.call(svg, function (c, i) {
        var a = {}, v = ring ? c.getAttribute('stroke-dasharray') : val; seen.set(place(c), v);
        a[prop] = [ring ? '0 ' + v.split(/[ ,]+/)[1] : was && !ring ? was : zero, v];
        c.animate(a, { duration: 1100, delay: i * 70, easing: EASE, fill: 'backwards' });
      });
    });
  }

  var WATCH = '.tabular-nums,.num,.num-time';
  function scan() {
    document.querySelectorAll('main ' + WATCH.split(',').join(',main ')).forEach(wrap);
    document.querySelectorAll('main circle[stroke-dasharray],main .progress-track>[style*="width"],main .bar3d>[style*="height"],main .ring3d').forEach(fill);
  }
  var queued = false;
  // Runs before the next paint, so an unrolled number never flashes.
  new MutationObserver(function () {
    if (queued) return;
    queued = true;
    Promise.resolve().then(function () { queued = false; scan(); });
  }).observe(document.documentElement, { childList: true, subtree: true, characterData: true });

  window.LTMotion = {
    /* A tab was opened: let its numbers play again. */
    enter: function (tab) {
      var panel = document.getElementById('tab-' + tab);
      if (!panel) return;
      panel.querySelectorAll('lt-num').forEach(function (n) { seen.delete(n.__key); start(n); });
      panel.querySelectorAll('circle[stroke-dasharray],.progress-track>[style*="width"],.bar3d>[style*="height"],.ring3d').forEach(function (c) { seen.delete(place(c)); c.__v = null; fill(c); });
    }
  };
})();
