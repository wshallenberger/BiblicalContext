/* notedock.js (r215) — the notes panel.
 * A pencil in Read's top bar opens your notes beside the text (a sideways tablet or a computer) or rising from the
 * bottom (a phone or an upright tablet). The same Notes editor is used (notes.js): its #ntWrap moves into the panel
 * while the panel shows and goes back to the Notes page when it hides.
 *  - r236: in Study mode (study.js) the panel is always open in Read, above the Verse Inspector / Deep Dive pane.
 *  - Keep open (on by default): the panel stays while you go to Study or anywhere else. Off: it shows in Read only.
 *  - Beside the text, drag the line between them to change the widths; the Verse Inspector opens under the notes,
 *    and the line between those two drags too. On a phone, drag the bar at the top to make the panel taller or shorter.
 *  - The pen adds handwriting to the note; the gear sets the font, size and color of your notes (all of them).
 * r225: tap the bar at the top of the panel (or the word Notes) to close it; touching the Bible text while typing a note
 * puts the keyboard away so the text scrolls again; the notes start closed each time the app opens.
 * Saved in localStorage 'vi_ndock' { open, keep, w, sp, h } and 'vi_ntstyle' { f, s, c }. Not offered in split view. */
(function () {
  'use strict';
  var KEY = 'vi_ndock', SKEY = 'vi_ntstyle';
  var S = { open: false, keep: true, w: 0.38, sp: 0.52, h: 0.5 };
  try { var o = JSON.parse(localStorage.getItem(KEY) || '{}'); for (var k in o) if (k in S) S[k] = o[k]; } catch (e) {}
  S.open = false;     // r225: the notes do not open by themselves when the app starts again; the pencil brings them back
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }
  var root = document.documentElement, ph = document.querySelector('.phone');
  if (!ph) return;
  function $(id) { return document.getElementById(id); }
  function scr() { try { return currentScreen; } catch (e) { return 'read'; } }
  function side() { return root.classList.contains('tab-side'); }
  function over() { return scr() === 'read' && !!document.querySelector('#screen-read.sb-on'); }
  function overW() {
    var vl = document.getElementById('verseList'), pr = ph.getBoundingClientRect(), dflt = 420;
    if (vl) dflt = pr.right - vl.getBoundingClientRect().right - 14;
    var w = S.wo || dflt;
    return Math.round(Math.max(300, Math.min(pr.width * 0.6, w)));
  }
  function splitOn() { try { return !!(window.Split && Split.on()); } catch (e) { return false; } }
  function usable() { return !splitOn(); }

  // ---------- note style: font, size, color ----------
  var FONTS = [
    { k: 'patrick', n: 'Patrick Hand', css: "'Patrick Hand', 'Literata', serif", sc: 1, lh: 1.5, tw: 400 },
    { k: 'kalam', n: 'Kalam', css: "'Kalam', 'Literata', serif", sc: 0.88, lh: 1.6, tw: 400 },
    { k: 'caveat', n: 'Caveat', css: "'Caveat', 'Literata', serif", sc: 1.2, lh: 1.32, tw: 500 },
    { k: 'classic', n: 'Classic', css: "'Literata', serif", sc: 0.85, lh: 1.65, tw: 600 }
  ];
  var COLORS = [['def', 'Default'], ['blue', 'Ink blue'], ['red', 'Red'], ['green', 'Green'], ['gold', 'Gold']];
  var ST = { f: 'patrick', s: 19, c: 'def' };
  try { var so = JSON.parse(localStorage.getItem(SKEY) || '{}'); for (var k2 in so) if (k2 in ST) ST[k2] = so[k2]; } catch (e) {}
  function font() { for (var i = 0; i < FONTS.length; i++) if (FONTS[i].k === ST.f) return FONTS[i]; return FONTS[0]; }
  function applyStyle() {
    var f = font(), sz = Math.max(13, Math.min(34, Math.round(Number(ST.s || 19) * f.sc)));
    root.style.setProperty('--ntf', f.css);
    root.style.setProperty('--nts', sz + 'px');
    root.style.setProperty('--ntlh', String(f.lh));
    root.style.setProperty('--nttw', String(f.tw));
    root.style.setProperty('--ntc', ST.c && ST.c !== 'def' ? 'var(--ntc-' + ST.c + ')' : 'var(--parchment)');
    try { window.dispatchEvent(new Event('resize')); } catch (e) {}     // the note box and its highlight layer measure again
  }
  function saveStyle() { try { localStorage.setItem(SKEY, JSON.stringify(ST)); } catch (e) {} applyStyle(); }
  applyStyle();

  // ---------- the panel ----------
  var ICON = {
    pen: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4z"/><path d="M13.5 6.5l4 4"/></svg>',
    hand: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 17c3-4 5-9 7-9s-1 8 1 8 3-5 5-5-1 5 1 5 2-2 4-3"/></svg>',
    gear: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>'
  };
  var nd = document.createElement('aside');
  nd.className = 'nd'; nd.id = 'nd'; nd.setAttribute('aria-label', 'Notes'); nd.hidden = true;
  nd.innerHTML =
    '<div class="nd-grip" id="ndGrip" role="separator" aria-label="Drag to change the size"><i></i></div>' +
    '<div class="nd-head">' +
      '<b class="nd-t">Notes</b>' +
      '<label class="nd-keep" title="Keep the notes open when you go to other pages"><span>Keep open</span><input type="checkbox" id="ndKeep"><i aria-hidden="true"></i></label>' +
      '<button type="button" class="nd-ib" id="ndInk" aria-label="Write by hand" title="Write by hand">' + ICON.hand + '</button>' +
      '<button type="button" class="nd-ib" id="ndGear" aria-label="Note font, size and color" title="Font, size and color" aria-haspopup="true" aria-expanded="false">' + ICON.gear + '</button>' +
      '<button type="button" class="nd-ib nd-x" id="ndClose" aria-label="Close the notes">&times;</button>' +
    '</div>' +
    '<div class="nd-body" id="ndBody"></div>' +
    '<div class="nd-hgrip" id="ndHGrip" role="separator" aria-label="Drag to share the space with the Verse Inspector"><i></i></div>';
  ph.appendChild(nd);

  // the pencil in Read's top bar
  var pen = document.createElement('button');
  pen.type = 'button'; pen.className = 'rd-notes'; pen.id = 'rdNotes'; pen.setAttribute('aria-label', 'Notes'); pen.title = 'Notes';
  pen.setAttribute('aria-pressed', 'false'); pen.innerHTML = ICON.pen;
  (function () { var top = document.querySelector('#screen-read .rd-top'); if (top) top.appendChild(pen); })();

  // the note style menu (from the panel's gear, or the gear in the Notes page)
  var sm = document.createElement('div');
  sm.className = 'nd-style'; sm.id = 'ndStyle'; sm.hidden = true; sm.setAttribute('role', 'dialog'); sm.setAttribute('aria-label', 'Note font, size and color');
  ph.appendChild(sm);
  function paintStyle() {
    sm.innerHTML = '<p class="nds-h">Font</p><div class="nds-fonts">' +
      FONTS.map(function (f) { return '<button type="button" data-f="' + f.k + '" class="' + (ST.f === f.k ? 'on' : '') + '" style="font-family:' + f.css.replace(/"/g, '&quot;') + '">' + f.n + '</button>'; }).join('') + '</div>' +
      '<p class="nds-h">Size <span id="ndsSz">' + ST.s + '</span></p><div class="nds-size"><span style="font-size:13px">A</span><input type="range" min="14" max="28" step="1" value="' + ST.s + '" id="ndsRange" aria-label="Size"><span style="font-size:20px">A</span></div>' +
      '<p class="nds-h">Color</p><div class="nds-cols">' +
      COLORS.map(function (c) { return '<button type="button" data-c="' + c[0] + '" class="' + (ST.c === c[0] ? 'on' : '') + '" aria-label="' + c[1] + '" title="' + c[1] + '"><i style="background:' + (c[0] === 'def' ? 'var(--parchment)' : 'var(--ntc-' + c[0] + ')') + '"></i></button>'; }).join('') + '</div>' +
      '<p class="nds-eg" style="font-family:' + font().css.replace(/"/g, '&quot;') + ';color:var(--ntc)">For God so loved the world…</p>';
  }
  var smFrom = null;
  function openStyle(anchor) {
    paintStyle(); sm.hidden = false; smFrom = anchor;
    var pr = ph.getBoundingClientRect(), ar = anchor.getBoundingClientRect(), w = sm.offsetWidth || 280;
    var left = Math.min(pr.width - w - 8, Math.max(8, ar.right - pr.left - w)), top = ar.bottom - pr.top + 6;
    sm.style.left = left + 'px'; sm.style.top = Math.min(top, pr.height - sm.offsetHeight - 8) + 'px';
    anchor.setAttribute('aria-expanded', 'true');
  }
  function closeStyle() { if (sm.hidden) return; sm.hidden = true; if (smFrom) smFrom.setAttribute('aria-expanded', 'false'); smFrom = null; }
  sm.addEventListener('click', function (e) {
    var b;
    if ((b = e.target.closest('[data-f]'))) { ST.f = b.dataset.f; saveStyle(); paintStyle(); return; }
    if ((b = e.target.closest('[data-c]'))) { ST.c = b.dataset.c; saveStyle(); paintStyle(); return; }
  });
  sm.addEventListener('input', function (e) { if (e.target.id === 'ndsRange') { ST.s = Number(e.target.value); var t = $('ndsSz'); if (t) t.textContent = ST.s; saveStyle(); } });

  // ---------- showing and hiding ----------
  var home = null, homeNext = null, shown = false;
  function studyOn() { try { return !!(window.Study && Study.active()); } catch (e) { return false; } }
  function wantShown() {
    if (studyOn()) return true;                       // r236: Study mode keeps the notes open at the top right
    if (!S.open || !usable()) return false;
    var s = scr();
    if (s === 'notes') return false;                 // the Notes page has the notes itself
    return S.keep || s === 'read';
  }
  function grab() {          // the Notes editor moves into the panel
    var w = $('ntWrap'); if (!w) return;
    if (w.parentNode !== $('ndBody')) { home = w.parentNode; homeNext = w.nextSibling; $('ndBody').appendChild(w); }
  }
  function giveBack() {
    var w = $('ntWrap'); if (!w || !home || w.parentNode === home) return;
    home.insertBefore(w, homeNext && homeNext.parentNode === home ? homeNext : null);
  }
  function layout() {
    var sd = side();
    ph.classList.toggle('nd-on', shown);
    ph.classList.toggle('nd-side', shown && sd);
    ph.classList.toggle('nd-bottom', shown && !sd);
    if (shown && sd) ph.classList.remove('vi-glide');      // r236: the Verse Inspector's slide-left is undone, or the app stays off-centre with the notes open
    var ov = shown && sd && over();   // r399: in the Study layout the notes slide over the right-hand margin; the text stays put
    ph.classList.toggle('nd-over', ov);
    if (ov) ph.style.setProperty('--ndw', overW() + 'px');
    else ph.style.setProperty('--ndw', Math.round(Math.max(0.22, Math.min(0.7, S.w)) * 1000) / 10 + '%');
    ph.style.setProperty('--ndsp', String(Math.max(0.22, Math.min(0.8, S.sp))));
    ph.style.setProperty('--ndh', Math.round(Math.max(0.24, Math.min(0.86, S.h)) * 1000) / 10 + '%');
    ph.style.setProperty('--ndhpx', Math.round(ph.clientHeight * Math.max(0.24, Math.min(0.86, S.h))) + 'px');
    pen.classList.toggle('on', S.open && usable());
    pen.setAttribute('aria-pressed', String(S.open && usable()));
    var kb = $('ndKeep'); if (kb) kb.checked = !!S.keep;
  }
  function sync(first) {
    var want = wantShown();
    if (want && !shown) {
      grab(); nd.hidden = false; shown = true; layout();
      try { Notes.dockOpen(); } catch (e) {}
    } else if (!want && shown) {
      closeStyle(); shown = false; nd.hidden = true; giveBack(); layout();
      try { if (scr() === 'notes') Notes.render(); } catch (e) {}
    } else layout();
    try { Notes.pill(); } catch (e) {}
  }
  function show() { S.open = true; save(); sync(); }
  function hide() { S.open = false; save(); sync(); }
  pen.addEventListener('click', function () {
    if (!usable()) { try { Notes.open(null); } catch (e) {} return; }      // split view: the Notes page as before
    if (S.open && shown) hide(); else show();
  });
  $('ndClose').addEventListener('click', hide);
  // r225: a tap on the top of the panel (the word Notes, or the empty part of the bar) closes it too
  nd.querySelector('.nd-head').addEventListener('click', function (e) { if (e.target === this || e.target.closest('.nd-t')) hide(); });

  // r225: touching the Bible text while a note is being typed puts the keyboard away, so the text can be scrolled
  // (on a phone the keyboard holds the focus and the page underneath stops scrolling until it goes)
  function typing() { var a = document.activeElement; return !!(a && nd.contains(a) && (a.matches('input, textarea, select') || a.isContentEditable)); }
  document.addEventListener('touchstart', function (e) {
    if (!shown || !typing() || nd.contains(e.target) || (sm && sm.contains(e.target))) return;
    try { document.activeElement.blur(); } catch (x) {}
  }, { passive: true, capture: true });
  nd.addEventListener('focusout', function () {
    setTimeout(function () {       // the phone may have pushed the whole page up for the keyboard: put it back
      if (typing()) return;
      try { if (window.scrollY) window.scrollTo(0, 0); var se = document.scrollingElement; if (se && se.scrollTop) se.scrollTop = 0; } catch (x) {}
    }, 60);
  });
  $('ndKeep').addEventListener('change', function () { S.keep = this.checked; save(); sync(); });
  $('ndInk').addEventListener('click', function () { try { Notes.addInk(); } catch (e) {} });
  $('ndGear').addEventListener('click', function (e) { e.stopPropagation(); if (!sm.hidden && smFrom === this) closeStyle(); else openStyle(this); });
  document.addEventListener('click', function (e) {
    var g = e.target.closest && e.target.closest('[data-ntstyle]');
    if (g) { e.stopPropagation(); if (!sm.hidden && smFrom === g) closeStyle(); else openStyle(g); return; }
    if (!sm.hidden && !e.target.closest('#ndStyle')) closeStyle();
  }, true);
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeStyle(); });

  // the page changing (app.js keeps it on .phone as data-screen), split view, and the window size
  if (window.MutationObserver) new MutationObserver(function () { sync(); }).observe(ph, { attributes: true, attributeFilter: ['data-screen'] });
  new MutationObserver(function () { layout(); }).observe(root, { attributes: true, attributeFilter: ['class'] });
  window.addEventListener('resize', function () { if (shown) layout(); });
  document.addEventListener('click', function (e) { if (e.target.closest && e.target.closest('.split-menu, .split-btn')) setTimeout(sync, 80); });

  // ---------- dragging: the width (beside the text), the share with the Verse Inspector, the height (phone) ----------
  // after a tap closes the panel, the click that follows must not land on the verse that was underneath
  function eatClick() {
    var t0 = Date.now();
    function eat(ev) { document.removeEventListener('click', eat, true); if (Date.now() - t0 < 600) { ev.preventDefault(); ev.stopPropagation(); } }
    document.addEventListener('click', eat, true);
    setTimeout(function () { document.removeEventListener('click', eat, true); }, 650);
  }
  function drag(el, onMove, onTap) {
    var on = false, x0 = 0, y0 = 0, moved = false;
    el.addEventListener('pointerdown', function (e) {
      on = true; moved = false; x0 = e.clientX; y0 = e.clientY;
      try { el.setPointerCapture(e.pointerId); } catch (x) {} ph.classList.add('nd-drag'); e.preventDefault();
    });
    el.addEventListener('pointermove', function (e) {
      if (!on) return;
      if (!moved && Math.abs(e.clientX - x0) + Math.abs(e.clientY - y0) < 6) return;     // a tap, not a drag (yet)
      moved = true; onMove(e, ph.getBoundingClientRect());
    });
    function end(e) {
      if (!on) return; on = false; ph.classList.remove('nd-drag');
      if (!moved && e && e.type === 'pointerup' && onTap) { eatClick(); onTap(); return; }
      save(); try { window.dispatchEvent(new Event('resize')); } catch (x) {}
    }
    el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
    el.addEventListener('lostpointercapture', function () { if (on) { on = false; ph.classList.remove('nd-drag'); } });
  }
  drag($('ndGrip'), function (e, r) {
    if (side() && ph.classList.contains('nd-over')) S.wo = Math.round(Math.max(300, Math.min(r.width * 0.6, r.right - e.clientX)));
    else if (side()) S.w = Math.max(0.22, Math.min(0.7, (r.right - e.clientX) / r.width));
    else S.h = Math.max(0.24, Math.min(0.86, (r.bottom - e.clientY) / r.height));
    layout();
  }, function () { if (!side()) hide(); });       // on a phone, a tap on the bar closes the notes
  drag($('ndHGrip'), function (e, r) { S.sp = Math.max(0.22, Math.min(0.8, (e.clientY - r.top) / r.height)); layout(); });
  // a double tap on the line puts it back in the middle
  $('ndGrip').addEventListener('dblclick', function () { if (ph.classList.contains('nd-over')) S.wo = 0; else if (side()) S.w = 0.38; else S.h = 0.5; save(); layout(); });

  window.NDock = { show: show, hide: hide, visible: function () { return shown; }, usable: usable, sync: sync, style: function () { return Object.assign({}, ST); } };
  function init() { sync(true); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(init, 0); }); else setTimeout(init, 0);
})();
