/* study.js (r236) — Study mode, for a computer or a sideways iPad (html.tab-side).
 * Picked from the layout button (bottom right): Full screen, Dual screen (split.js) or Study mode.
 *  - Read stays on the left, top to bottom.
 *  - Your notes stay open at the top right (notedock.js shows them whenever Study mode is on in Read; no Keep open, no close).
 *  - The bottom right shows the Verse Inspector or the Chapter Deep Dive ("Study"), with a small switch between them.
 *    Tapping a verse shows it in the Verse Inspector; the Deep Dive follows the chapter you are reading.
 *    "Chapter Deep Dive" buttons open it in this pane instead of leaving Read.
 * The Deep Dive screen (#screen-deepdive) moves into the pane while Study mode shows and goes back when it hides.
 * Saved in localStorage 'vi_study' { on, tab: 'vi' | 'dive' }. */
(function () {
  'use strict';
  var KEY = 'vi_study';
  var S = { on: false, tab: 'vi' };
  try { var o = JSON.parse(localStorage.getItem(KEY) || '{}'); for (var k in o) if (k in S) S[k] = o[k]; } catch (e) {}
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }
  var root = document.documentElement, ph = document.querySelector('.phone');
  var dd = document.getElementById('screen-deepdive');
  if (!ph || !dd) return;
  function $(id) { return document.getElementById(id); }
  function scr() { try { return currentScreen; } catch (e) { return 'read'; } }
  function can() { return root.classList.contains('tab-side'); }
  function splitOn() { try { return !!(window.Split && Split.on()); } catch (e) { return false; } }
  function active() { return S.on && can() && !splitOn() && scr() === 'read'; }

  // ---------- the bottom-right pane ----------
  var pane = document.createElement('div');
  pane.className = 'st-pane'; pane.id = 'stPane'; pane.hidden = true;
  pane.innerHTML =
    '<div class="st-tabs" role="tablist" aria-label="Bottom panel">' +
      '<button type="button" role="tab" data-st="vi">Verse Inspector</button>' +
      '<button type="button" role="tab" data-st="dive">Study</button>' +
    '</div>' +
    '<div class="st-body" id="stBody"><p class="st-empty" id="stEmpty">Tap any verse to look into it here.</p></div>';
  ph.appendChild(pane);
  var body = $('stBody');

  var ddHome = dd.parentNode, ddNext = dd.nextSibling, mounted = false;
  function mount() {
    if (mounted) return;
    ddNext = dd.nextSibling; body.appendChild(dd); dd.classList.add('st-dd'); mounted = true;
  }
  function unmount() {
    if (!mounted) return;
    ddHome.insertBefore(dd, ddNext && ddNext.parentNode === ddHome ? ddNext : null);
    dd.classList.remove('st-dd'); mounted = false;
  }
  function sheetOpen() { var s = $('sheet'); return !!(s && s.classList.contains('open')); }
  var drawnKey = '';
  function key() { try { return currentBook + ':' + currentChapterNum; } catch (e) { return ''; } }
  function drawDive(force) {
    if (!force && drawnKey === key()) return;
    drawnKey = key();
    try { renderDeepDive(); } catch (e) {}
  }
  function paint() {
    Array.prototype.forEach.call(pane.querySelectorAll('[data-st]'), function (b) {
      var on = b.dataset.st === S.tab; b.classList.toggle('on', on); b.setAttribute('aria-selected', String(on));
    });
    $('stEmpty').hidden = !(S.tab === 'vi' && !sheetOpen());
  }

  function sync() {
    var a = active();
    ph.classList.toggle('study', a);
    ph.classList.toggle('st-dive', a && S.tab === 'dive');
    pane.hidden = !a;
    if (a) { mount(); if (S.tab === 'dive') drawDive(); paint(); }
    else { unmount(); drawnKey = ''; }
    try { if (window.NDock) NDock.sync(); } catch (e) {}
    try { window.dispatchEvent(new Event('resize')); } catch (e) {}
  }
  function setTab(t) {
    if (t !== 'vi' && t !== 'dive') return;
    S.tab = t; save();
    ph.classList.toggle('st-dive', active() && t === 'dive');
    if (active() && t === 'dive') drawDive();
    paint();
  }
  function set(on) {
    S.on = !!on; save();
    if (S.on) {
      try { if (splitOn()) Split.set(false); } catch (e) {}
      if (scr() !== 'read') { try { goToScreen('read'); } catch (e) {} }
    }
    sync();
  }

  pane.addEventListener('click', function (e) {
    var b = e.target.closest('[data-st]'); if (b) setTab(b.dataset.st);
  });

  // a verse tapped in Read shows in the Verse Inspector
  (function () {
    var sh = $('sheet'); if (!sh || !window.MutationObserver) return;
    var was = sh.classList.contains('open');
    new MutationObserver(function () {
      var o = sh.classList.contains('open'); if (o === was) return; was = o;
      if (o && active() && S.tab !== 'vi') setTab('vi'); else paint();
    }).observe(sh, { attributes: true, attributeFilter: ['class'] });
  })();

  // tapping a verse while the Deep Dive shows goes back to the Verse Inspector (the sheet may already be open)
  document.addEventListener('click', function (e) {
    if (!active() || S.tab === 'vi' || !e.target.closest || !e.target.closest('#verseList .verse')) return;
    setTimeout(function () { if (sheetOpen()) setTab('vi'); }, 0);
  });

  // the Deep Dive follows the chapter you are reading
  document.addEventListener('vi-chapter', function () { if (active() && S.tab === 'dive') drawDive(true); else drawnKey = ''; });

  // "Chapter Deep Dive" (and anything else that opens it) shows it in the pane rather than leaving Read
  var prevGo = window.goToScreen;
  window.goToScreen = function (name) {
    if (S.on && can() && !splitOn() && name === 'deepdive' && (scr() === 'read' || scr() === 'deepdive')) {
      if (scr() !== 'read') prevGo('read');
      S.tab = 'dive'; save(); sync(); drawDive(true);
      return;
    }
    var r = prevGo.apply(this, arguments);
    sync();
    return r;
  };

  // the page changing, the window size (tab-side comes and goes), and split view
  if (window.MutationObserver) {
    new MutationObserver(function () { sync(); }).observe(ph, { attributes: true, attributeFilter: ['data-screen'] });
    var wasCan = can(), wasSplit = splitOn();
    new MutationObserver(function () {
      var c = can(), sp = splitOn(); if (c === wasCan && sp === wasSplit) return; wasCan = c; wasSplit = sp; sync();
    }).observe(root, { attributes: true, attributeFilter: ['class'] });
    new MutationObserver(function () {
      var sp = splitOn(); if (sp === wasSplit) return; wasSplit = sp; if (sp && S.on) { S.on = false; save(); } sync();
    }).observe(ph, { attributes: true, attributeFilter: ['class'] });
  }

  window.Study = { on: function () { return S.on; }, active: active, set: set, tab: setTab };
  function init() { sync(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(init, 30); }); else setTimeout(init, 30);
})();
