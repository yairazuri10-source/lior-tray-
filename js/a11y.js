/* Focus management for overlays: moves focus in, keeps Tab inside, restores focus on close. */
(function () {
  'use strict';
  var FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';
  var overlays = [
    { id: 'smartVitModal', isOpen: function (el) { return !el.classList.contains('hidden'); } },
    { id: 'cookingModeModal', isOpen: function (el) { return !el.classList.contains('hidden'); } },
    { id: 'sideNavDrawer', isOpen: function (el) { return el.classList.contains('open'); } },
    { id: 'notifCenterPanel', isOpen: function (el) { return !el.classList.contains('hidden'); } }
  ];
  var active = null, opener = null;

  function visibleFocusables(el) {
    return Array.prototype.filter.call(el.querySelectorAll(FOCUSABLE), function (n) { return n.offsetParent !== null || getComputedStyle(n).position === 'fixed'; });
  }
  function onOpen(el) {
    if (active === el) return;
    active = el;
    opener = document.activeElement;
    if (!el.getAttribute('role')) el.setAttribute('role', 'dialog');
    if (el.id !== 'notifCenterPanel') el.setAttribute('aria-modal', 'true');
    if (!el.getAttribute('aria-label') && !el.getAttribute('aria-labelledby')) el.setAttribute('aria-label', 'חלון');
    var tries = 0;
    (function focusFirst() {
      if (active !== el) return;
      var f = visibleFocusables(el);
      if (f[0]) f[0].focus();
      if (!el.contains(document.activeElement) && tries++ < 12) setTimeout(focusFirst, 50);
    })();
  }
  function onClose(el) {
    if (active !== el) return;
    active = null;
    if (opener && document.contains(opener) && opener.focus) { try { opener.focus(); } catch (e) {} }
    opener = null;
  }
  function check(o) {
    var el = document.getElementById(o.id);
    if (!el) return;
    if (o.isOpen(el)) onOpen(el); else onClose(el);
  }
  function init() {
    overlays.forEach(function (o) {
      var el = document.getElementById(o.id);
      if (!el) return;
      new MutationObserver(function () { check(o); }).observe(el, { attributes: true, attributeFilter: ['class'] });
    });
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Tab' || !active) return;
      var f = visibleFocusables(active);
      if (!f.length) return;
      var first = f[0], last = f[f.length - 1];
      if (!active.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
      else if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
