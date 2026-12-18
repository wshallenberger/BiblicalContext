/* r196: Split view for a sideways tablet and a computer.
 * One view full screen, or two views side by side: any view on either side, a divider to drag, swap sides,
 * and quick widths. Each side has its own round buttons (r206); the side you last touched is "in front" (gold line on top).
 * Saved in localStorage 'vi_split'. Only offered where html.tab-side is set (see the script at the top of index.html). */
(function () {
  'use strict';
  var KEY = 'vi_split';
  var VIEWS = [
    ['read', 'Read'], ['deepdive', 'Chapter Deep Dive'], ['notes', 'Notes'], ['commentary', 'Commentary'], ['parallels', 'Compare'],
    ['glossary', 'Glossary'], ['map', 'Map'], ['timeline', 'Timeline'], ['genealogy', 'Family Tree'], ['poetry', 'Hebrew poetry'],
    ['heatmap', 'Words'], ['divehome', 'Study'], ['home', 'Home'], ['saved', 'Saved'], ['plans', 'Reading plans'], ['search', 'Search'], ['settings', 'Settings']
  ];
  var S = { on: false, l: 'read', r: 'deepdive', f: 'l', ratio: 0.55 };
  try { var o = JSON.parse(localStorage.getItem(KEY) || '{}'); for (var k in o) if (k in S) S[k] = o[k]; } catch (e) {}
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }

  var root = document.documentElement, ph = document.querySelector('.phone'), area = document.querySelector('.screen-area');
  if (!ph || !area) return;
  function $(id) { return document.getElementById(id); }
  function can() { return root.classList.contains('tab-side'); }
  function has(name) { return !!$('screen-' + name) && VIEWS.some(function (v) { return v[0] === name; }); }
  function other(p) { return p === 'l' ? 'r' : 'l'; }
  function label(name) { for (var i = 0; i < VIEWS.length; i++) if (VIEWS[i][0] === name) return VIEWS[i][1]; return name; }
  function isOn() { return S.on && can(); }

  // the divider between the two sides
  var div = document.createElement('div');
  div.className = 'split-div'; div.setAttribute('role', 'separator'); div.setAttribute('aria-label', 'Drag to change the widths');
  div.innerHTML = '<i></i>';
  area.appendChild(div);

  // the layout button (bottom right) and its menu
  var btn = document.createElement('button');
  btn.type = 'button'; btn.className = 'split-btn'; btn.id = 'splitBtn'; btn.setAttribute('aria-label', 'Layout: full screen, dual screen or study mode'); btn.setAttribute('aria-expanded', 'false');
  btn.innerHTML = '<i class="nav-glass" aria-hidden="true"></i><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><rect x="3.5" y="5" width="17" height="14" rx="2.5"/><path d="M12 5v14"/></svg>';
  var menu = document.createElement('div');
  menu.className = 'split-menu'; menu.id = 'splitMenu'; menu.hidden = true; menu.setAttribute('role', 'dialog'); menu.setAttribute('aria-label', 'Layout');
  ph.appendChild(btn); ph.appendChild(menu);

  // r237: on a computer with room beside the app, the layout button sits out in the right margin so it never covers
  // the text; with no margin (an iPad, or a narrow window) it stays inside at the bottom right. While the Verse Inspector
  // has slid in over the margin, the button steps aside (fades) until it closes.
  function placeBtn() {
    if (!can()) return;
    var pr = ph.getBoundingClientRect(), m = window.innerWidth - pr.right, size = btn.offsetWidth || 62;
    var glide = ph.classList.contains('vi-glide') && ph.classList.contains('side-open');
    var out = m >= size + 20 || (glide && btn.parentNode === document.body);
    if (out) {
      if (btn.parentNode !== document.body) document.body.appendChild(btn);
      if (!glide) btn.style.left = Math.round(pr.right + (m - size) / 2) + 'px';
      btn.classList.add('lb-out');
    } else {
      if (btn.parentNode !== ph) ph.insertBefore(btn, menu);
      btn.style.left = ''; btn.classList.remove('lb-out');
    }
    btn.classList.toggle('lb-hide', out && glide);
    root.classList.toggle('lb-out', out);
    btn.classList.toggle('lay-on', S.on || studyOn());
  }
  var placeT = 0;
  function placeSoon() { clearTimeout(placeT); placeBtn(); placeT = setTimeout(placeBtn, 480); }   // again once a slide has finished
  window.addEventListener('resize', placeSoon);
  if (window.MutationObserver) {
    new MutationObserver(placeSoon).observe(ph, { attributes: true, attributeFilter: ['class'] });
    new MutationObserver(placeSoon).observe(root, { attributes: true, attributeFilter: ['class'] });
  }

  function opts(sel) {
    return VIEWS.filter(function (v) { return $('screen-' + v[0]); }).map(function (v) {
      return '<option value="' + v[0] + '"' + (v[0] === sel ? ' selected' : '') + '>' + v[1] + '</option>';
    }).join('');
  }
  // r205: zoom the whole page content (not the round buttons) for anyone who wants it bigger or smaller
  var ZL = [0.8, 0.9, 1, 1.1, 1.25, 1.4, 1.5], Z = 1;
  try { var zq = Number(localStorage.getItem('vi_zoom')); if (ZL.indexOf(zq) >= 0) Z = zq; } catch (e) {}
  function zoomApply() { document.documentElement.style.setProperty('--uz', String(Z)); document.documentElement.classList.toggle('zoomed', Z !== 1); }
  function zoomStep(d) {
    var i = ZL.indexOf(Z); Z = d === 0 ? 1 : ZL[Math.max(0, Math.min(ZL.length - 1, i + d))];
    try { localStorage.setItem('vi_zoom', String(Z)); } catch (e) {}
    zoomApply(); try { window.dispatchEvent(new Event('resize')); } catch (e) {}
  }
  zoomApply();
  function studyOn() { try { return !!(window.Study && Study.on()); } catch (e) { return false; } }
  function drawMenu() {
    var on = S.on, st = !on && studyOn();
    var I = {
      full: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="4" y="5" width="16" height="14" rx="2.5"/></svg>',
      split: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="3.5" y="5" width="17" height="14" rx="2.5"/><path d="M12 5v14"/></svg>',
      study: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="3.5" y="5" width="17" height="14" rx="2.5"/><path d="M12 5v14M12 12h8.5"/></svg>'
    };
    menu.innerHTML =
      '<p class="sm-h">Layout</p>' +
      '<div class="sm-seg sm-seg3"><button type="button" data-lay="full" class="' + (on || st ? '' : 'on') + '">' + I.full + 'Full screen</button>' +
      '<button type="button" data-lay="split" class="' + (on ? 'on' : '') + '">' + I.split + 'Dual screen</button>' +
      '<button type="button" data-lay="study" class="' + (st ? 'on' : '') + '">' + I.study + 'Study mode</button></div>' +
      (on ? '<button type="button" class="sm-swap" data-swap>\u21c4 Swap sides</button><p class="sm-note">Drag the line between the sides to change their widths, and use each side\u2019s own round buttons to change what it shows.</p>'
        : st ? '<p class="sm-note">Read on the left, your notes at the top right, and the Verse Inspector or the chapter\u2019s Deep Dive under them. Drag the lines to change the sizes.</p>'
        : '<p class="sm-note"><b>Dual screen</b> shows any two views side by side. <b>Study mode</b> keeps Read on the left with your notes and the Verse Inspector or Deep Dive on the right.</p>') +
      '<p class="sm-h sm-h2">Zoom</p><div class="sm-zoom"><button type="button" data-z="-1" aria-label="Zoom out">\u2212</button><b aria-live="polite">' + Math.round(Z * 100) + '%</b><button type="button" data-z="1" aria-label="Zoom in">+</button>' +
      '<button type="button" class="sm-zr" data-z="0"' + (Z === 1 ? ' disabled' : '') + '>Reset</button></div>';
  }
  function openMenu(show) {
    if (show == null) show = menu.hidden;
    if (show) drawMenu();
    menu.hidden = !show; btn.setAttribute('aria-expanded', show ? 'true' : 'false');
  }
  btn.addEventListener('click', function (e) { e.stopPropagation(); openMenu(); });
  document.addEventListener('click', function (e) { if (!menu.hidden && !e.target.closest('#splitMenu, #splitBtn')) openMenu(false); });
  menu.addEventListener('click', function (e) {
    e.stopPropagation(); // the menu redraws itself, so the outside-click check below would see a detached button
    var b;
    if ((b = e.target.closest('[data-lay]'))) {
      var L = b.dataset.lay;
      if (L === 'study') { if (S.on) setOn(false); try { Study.set(true); } catch (x) {} }
      else { try { if (studyOn()) Study.set(false); } catch (x) {} setOn(L === 'split'); }
      drawMenu(); return;
    }
    if ((b = e.target.closest('[data-w]'))) { S.ratio = Number(b.dataset.w); save(); apply(); drawMenu(); return; }
    if ((b = e.target.closest('[data-z]'))) { zoomStep(Number(b.dataset.z)); drawMenu(); return; }
    if (e.target.closest('[data-swap]')) { var t = S.l; S.l = S.r; S.r = t; S.f = other(S.f); if (sheetSide) sheetSide = other(sheetSide); save(); apply(); drawMenu(); return; }
  });
  menu.addEventListener('change', function (e) {
    var s = e.target.closest('select[data-side]'); if (!s) return;
    show(s.dataset.side, s.value); drawMenu();
  });

  // show a view on one side (and bring that side to the front)
  function show(side, name) {
    if (!has(name)) return;
    if (S[other(side)] === name) { S[other(side)] = S[side]; }     // the same view can't be on both sides: they trade places
    S.f = side; save();
    goTo(name);
  }

  // ---------- going to a screen while side by side ----------
  var origGo = window.goToScreen;
  function goTo(name) {
    if (!isOn()) return origGo(name);
    if (!has(name)) {       // a page that isn't a view of its own (More, Install, Customize Home...) opens in the side in front
      origGo(name); S[S.f] = name; apply(); return;
    }
    if (S[other(S.f)] === name) S.f = other(S.f);                  // already showing on the other side: bring that side forward
    S[S.f] = name; save();
    undock(S.f);
    origGo(name);
    apply();
  }
  window.goToScreen = goTo;

  function setOn(on) {
    S.on = !!on;
    if (S.on) {
      var cur = (typeof currentScreen !== 'undefined' && currentScreen) || 'read';
      if (has(cur)) { S.l = cur; if (S.r === cur) S.r = cur === 'read' ? 'deepdive' : 'read'; }
      if (!has(S.r)) S.r = S.l === 'read' ? 'deepdive' : 'read';
      S.f = 'l';
      if (S.r === 'deepdive' || S.l === 'deepdive') { try { renderDeepDive(); } catch (e) {} }
      if (S.r === 'notes' || S.l === 'notes') { try { if (window.Notes) Notes.render(); } catch (e) {} }
    }
    save(); apply();
    if (S.on) renderSide(S.r);
  }

  // draw a screen that is on show but not in front (its own goToScreen code isn't run for it)
  function renderSide(name) {
    try {
      if (name === 'deepdive') renderDeepDive();
      else if (name === 'divehome') renderDiveHome();
      else if (name === 'commentary') Cm.render();
      else if (name === 'glossary') Gl.render();
      else if (name === 'home') Home.render();
      else if (name === 'saved') Saved.render();
      else if (name === 'plans') Plans.render();
      else if (name === 'search') Search.render();
      else if (name === 'genealogy') Gen.render();
      else if (name === 'poetry') PoetryViz.render();
      else if (name === 'timeline') renderTimeline();
      else if (name === 'map') showMapScreen(false);
      else if (name === 'parallels') { try { Cmp.show(); } catch (e) { Par.render(); } }
      else if (name === 'notes' && window.Notes) Notes.render();
    } catch (e) { /* a view that isn't ready yet draws itself when it is opened */ }
  }

  // ---------- drawing the two sides ----------
  function apply() {
    var on = isOn();
    ph.classList.toggle('split', on);
    if (on) ph.classList.remove('vi-glide');                  // r236: undo the Verse Inspector's slide-left, or the app stays off-centre
    root.classList.toggle('split-ok', can());
    btn.hidden = !can();
    if (!can() && !menu.hidden) openMenu(false);
    ph.style.setProperty('--split', String(Math.max(0.25, Math.min(0.75, S.ratio))));
    Array.prototype.forEach.call(area.querySelectorAll('.screen'), function (s) {
      var n = s.id.replace('screen-', '');
      s.classList.toggle('pane-l', on && n === S.l);
      s.classList.toggle('pane-r', on && n === S.r);
      s.classList.toggle('pane-front', on && n === S[S.f]);
    });
    placeSheet(); placeNavs(); placeSoon();
    clearTimeout(apply._t); apply._t = setTimeout(function () { window.dispatchEvent(new Event('resize')); try { if (window.mapMain) mapMain.resize(); } catch (e) {} }, 60);
  }

  // r210: the Verse Inspector opens over the side you are using (the one in front) and stays on that side while open
  var sheetSide = null;
  function placeSheet() {
    var sh = $('sheet'); if (!sh) return;
    if (!isOn()) { ph.classList.remove('split-sheet'); sheetSide = null; return; }
    if (!sh.classList.contains('open') || !sheetSide) sheetSide = S.f;
    var pane = $('screen-' + S[sheetSide]);
    if (!pane) return;
    var a = ph.getBoundingClientRect(), r = pane.getBoundingClientRect();
    ph.style.setProperty('--sxl', (r.left - a.left) + 'px');
    ph.style.setProperty('--sxw', r.width + 'px');
    ph.classList.add('split-sheet');
  }
  (function () {
    var sh = $('sheet'); if (!sh || !window.MutationObserver) return;
    var was = sh.classList.contains('open');
    new MutationObserver(function () {
      var o = sh.classList.contains('open'); if (o === was) return; was = o;
      if (o) { sheetSide = null; placeSheet(); }
    }).observe(sh, { attributes: true, attributeFilter: ['class'] });
  })();

  // touching a side brings it to the front (its own round buttons and the Verse Inspector act on it)
  function front(side) {
    if (!isOn() || side === S.f) return;
    var n = S[side], s = $('screen-' + n); if (!s) return;
    S.f = side; save();
    try { leaveScreen(currentScreen); } catch (x) {}
    currentScreen = n;
    Array.prototype.forEach.call(area.querySelectorAll('.screen'), function (x) { x.classList.toggle('active', x === s); });
    try { navReserve(n); } catch (x) {}
    try { Home.go(n, n); } catch (x) {}
    try { tlApplyWide(); } catch (x) {}
    apply();
  }
  area.addEventListener('pointerdown', function (e) {
    if (!isOn()) return;
    var s = e.target.closest('.screen'); if (!s) return;
    var n = s.id.replace('screen-', ''), side = n === S.l ? 'l' : n === S.r ? 'r' : null;
    if (side) front(side);
  }, true);

  // r206: each side has its own round buttons. The left row is the app's own; the right row is a copy that
  // brings its side to the front and then presses the same button on the real row.
  var nav = document.querySelector('.bottom-nav'), nav2 = null, fwd = false;
  if (nav) {
    nav2 = nav.cloneNode(true);
    nav2.classList.add('nav-r'); nav2.setAttribute('aria-label', 'Main, right side');
    Array.prototype.forEach.call(nav2.querySelectorAll('[id]'), function (x) { x.removeAttribute('id'); });
    nav.parentNode.insertBefore(nav2, nav.nextSibling);
    nav.addEventListener('click', function (e) { if (!fwd && isOn() && e.target.closest('[data-nav]')) front('l'); }, true);
    nav2.addEventListener('click', function (e) {
      var b = e.target.closest('[data-nav]'); if (!b) return;
      e.preventDefault(); e.stopPropagation();
      var real = nav.querySelector('[data-nav="' + b.dataset.nav + '"]'); if (!real) return;
      front('r'); fwd = true; try { real.click(); } finally { fwd = false; }
    });
  }
  // r208: each row shrinks and drops down with its own side's scrolling (app.js calls this instead of docking both)
  function dockSide(t, on) {
    if (!nav || !nav2 || !isOn()) return;
    var sc = t && t.closest && t.closest('.screen'); if (!sc) return;
    var n = sc.id.replace('screen-', ''), el = n === S.l ? nav : n === S.r ? nav2 : null; if (!el) return;
    var keep = (window.NAV_RESERVE || []).indexOf(n) >= 0;               // map, timeline and word heatmap keep their row as it is
    el.classList.toggle('nd', !!on && !keep);
  }
  function undock(side) { var el = side === 'l' ? nav : nav2; if (el) el.classList.remove('nd'); }
  // put each row under its own side, smaller when a side is narrow (the right row keeps clear of the layout button)
  function placeNavs() {
    if (!nav || !nav2) return;
    if (!isOn()) { nav.style.left = nav.style.right = nav.style.transform = ''; nav.classList.remove('nd'); nav2.classList.remove('nd'); return; }
    var a = ph.getBoundingClientRect();
    [[nav, $('screen-' + S.l), 24], [nav2, $('screen-' + S.r), 170]].forEach(function (x) {
      var el = x[0], pane = x[1]; if (!pane) return;
      var r = pane.getBoundingClientRect(), k = Math.min(1, Math.max(0.6, (r.width - x[2]) / 300));
      el.style.left = (r.left - a.left) + 'px'; el.style.right = (a.right - r.right) + 'px';
      el.style.transform = k < 1 ? 'scale(' + k.toFixed(3) + ')' : '';
    });
    var g = function (n) { try { return Home.group(n); } catch (e) { return n; } };
    var gl = g(S.l), gr = g(S.r);
    nav.querySelectorAll('[data-nav]').forEach(function (b) { b.classList.toggle('active', b.dataset.nav === gl); });
    nav2.querySelectorAll('[data-nav]').forEach(function (b) { b.classList.toggle('active', b.dataset.nav === gr); });
  }

  // dragging the divider
  var drag = null;
  div.addEventListener('pointerdown', function (e) {
    e.preventDefault(); drag = { a: area.getBoundingClientRect() };
    try { div.setPointerCapture(e.pointerId); } catch (x) {}
    div.classList.add('drag'); ph.classList.add('split-dragging');
  });
  div.addEventListener('pointermove', function (e) {
    if (!drag) return;
    S.ratio = Math.max(0.25, Math.min(0.75, (e.clientX - drag.a.left) / drag.a.width));
    ph.style.setProperty('--split', String(S.ratio));
    placeSheet(); placeNavs();
  });
  function endDrag() { if (!drag) return; drag = null; div.classList.remove('drag'); ph.classList.remove('split-dragging'); save(); apply(); }
  div.addEventListener('pointerup', endDrag); div.addEventListener('pointercancel', endDrag); div.addEventListener('lostpointercapture', endDrag);
  div.addEventListener('dblclick', function () { S.ratio = 0.5; save(); apply(); });

  // a new chapter in the reader also updates a Chapter Deep Dive shown beside it
  document.addEventListener('vi-chapter', function () {
    if (!isOn()) return;
    var dd = S.l === 'deepdive' || S.r === 'deepdive';
    if (dd && currentScreen !== 'deepdive') { try { renderDeepDive(); } catch (e) {} }
  });

  window.addEventListener('resize', function () { clearTimeout(window._splitR); window._splitR = setTimeout(function () { apply(); }, 120); });
  window.Split = { on: isOn, set: setOn, show: show, dock: dockSide, state: function () { return S; }, views: VIEWS };
  // start once the app has opened its first screen
  setTimeout(function () { apply(); if (isOn()) { renderSide(S.l === currentScreen ? S.r : S.l); } }, 600);
})();
