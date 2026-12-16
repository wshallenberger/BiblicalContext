/* ink.js — handwriting and drawing areas for Notes.
   Drawings stay as ink (strokes), saved in IndexedDB (falls back to localStorage), sized in a 1000-wide space so they
   scale to any screen. With an Apple Pencil, only the Pencil draws and a finger scrolls; without one, a finger draws. */
(function () {
  'use strict';
  var W = 1000, DB = 'vi_ink', STORE = 'd', LSK = 'vi_ink_';
  var cache = {}, db = null, ready, penSeen = false;
  try { penSeen = localStorage.getItem('vi_ink_pen') === '1'; } catch (e) {}
  var tool = { t: 'pen', c: 'k', z: 'm' };
  try { var tq = JSON.parse(localStorage.getItem('vi_ink_tool') || 'null'); if (tq && tq.t) tool = tq; } catch (e) {}
  function saveTool() { try { localStorage.setItem('vi_ink_tool', JSON.stringify(tool)); } catch (e) {} }

  // ---------- storage ----------
  function idb(fn) {
    return new Promise(function (res, rej) {
      if (!db) return rej(new Error('no db'));
      var tx = db.transaction(STORE, 'readwrite'), st = tx.objectStore(STORE), r = fn(st);
      tx.oncomplete = function () { res(r && r.result); }; tx.onerror = tx.onabort = function () { rej(tx.error); };
    });
  }
  ready = new Promise(function (res) {
    var done = false; function fin() { if (!done) { done = true; res(); } }
    function fromLS() { try { for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (k && k.indexOf(LSK) === 0 && k !== 'vi_ink_tool' && k !== 'vi_ink_pen') { var d = JSON.parse(localStorage.getItem(k)); if (d && d.id) cache[d.id] = d; } } } catch (e) {} }
    try {
      var rq = indexedDB.open(DB, 1);
      rq.onupgradeneeded = function () { rq.result.createObjectStore(STORE, { keyPath: 'id' }); };
      rq.onsuccess = function () {
        db = rq.result;
        try {
          var all = db.transaction(STORE).objectStore(STORE).getAll();
          all.onsuccess = function () { (all.result || []).forEach(function (d) { cache[d.id] = d; }); fromLS(); fin(); };
          all.onerror = function () { fromLS(); fin(); };
        } catch (e) { fromLS(); fin(); }
      };
      rq.onerror = function () { fromLS(); fin(); };
    } catch (e) { fromLS(); fin(); }
    setTimeout(fin, 2500);
  });
  function put(d, quiet) {
    if (!quiet) d.ts = Date.now();
    cache[d.id] = d;
    if (!quiet) try { if (window.Ink && Ink.onChange) Ink.onChange(d.id); } catch (e) {}
    return idb(function (s) { return s.put(d); }).then(function () { try { localStorage.removeItem(LSK + d.id); } catch (e) {} return true; })
      .catch(function () { try { localStorage.setItem(LSK + d.id, JSON.stringify(d)); return true; } catch (e) { return false; } });
  }
  function del(id, quiet) {
    delete cache[id];
    if (!quiet) try { if (window.Ink && Ink.onChange) Ink.onChange(id); } catch (e) {}
    try { localStorage.removeItem(LSK + id); } catch (e) {}
    return idb(function (s) { return s.delete(id); }).catch(function () {});
  }
  function create(h) { var d = { id: 'ink' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), w: W, h: h == null ? 700 : h, s: [] }; put(d); return d.id; }

  // ---------- drawing ----------
  var COL = { k: null, r: '#b0352b', b: '#2f5f95', g: '#b8860b', y: '#e0b100' };
  function inkCol(c, el) {
    if (c !== 'k') return COL[c] || COL.r;
    var v = ''; try { v = getComputedStyle(el).getPropertyValue('--parchment').trim(); } catch (e) {}
    return v || '#2b2620';
  }
  var SZ = { s: 2.4, m: 3.6, l: 6 };
  function segW(st, pr) { return st.t === 'hl' ? 24 : (SZ[st.z] || 3.6) * (0.45 + (pr / 9) * 1.1); }
  function drawStroke(ctx, st, k, el) {
    var p = st.p, n = p.length / 3; if (!n) return;
    ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    var col = inkCol(st.c, el);
    if (st.t === 'hl') {
      ctx.globalAlpha = 0.32; ctx.strokeStyle = col; ctx.lineWidth = 24 * k;
      ctx.beginPath(); ctx.moveTo(p[0] * k, p[1] * k);
      for (var i = 1; i < n; i++) ctx.lineTo(p[i * 3] * k, p[i * 3 + 1] * k);
      if (n === 1) ctx.lineTo(p[0] * k + 0.1, p[1] * k);
      ctx.stroke(); ctx.restore(); return;
    }
    ctx.strokeStyle = col; ctx.fillStyle = col;
    if (n === 1) { ctx.beginPath(); ctx.arc(p[0] * k, p[1] * k, segW(st, p[2]) * k / 2, 0, 7); ctx.fill(); ctx.restore(); return; }
    var mx = p[0], my = p[1];
    for (var j = 1; j < n; j++) {
      var x = p[j * 3], y = p[j * 3 + 1], nx = j + 1 < n ? (x + p[j * 3 + 3]) / 2 : x, ny = j + 1 < n ? (y + p[j * 3 + 4]) / 2 : y;
      ctx.lineWidth = segW(st, p[j * 3 + 2]) * k;
      ctx.beginPath(); ctx.moveTo(mx * k, my * k); ctx.quadraticCurveTo(x * k, y * k, nx * k, ny * k); ctx.stroke();
      mx = nx; my = ny;
    }
    ctx.restore();
  }
  function scrollParent(el) {
    for (var p = el.parentElement; p; p = p.parentElement) {
      var o = getComputedStyle(p).overflowY;
      if ((o === 'auto' || o === 'scroll') && p.scrollHeight > p.clientHeight) return p;
    }
    return document.scrollingElement;
  }

  var ICONS = {
    pen: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20l4-1 11-11-3-3L5 16z"/><path d="M14 6l3 3"/></svg>',
    hl: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 15l-3 5h6l1-2"/><path d="M9 15l8-11 4 3-8 11z"/></svg>',
    er: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M8 20h12"/><path d="M5 15l9-10 6 6-8 9H9z"/></svg>',
    un: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 010 12h-3"/></svg>',
    tr: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16"/><path d="M9 7V4h6v3"/><path d="M6 7l1 13h10l1-13"/></svg>',
    re: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M15 14l5-5-5-5"/><path d="M20 9H10a6 6 0 000 12h3"/></svg>'
  };
  function barHTML() {
    var t = tool;
    return '<div class="ink-bar" role="toolbar" aria-label="Drawing tools">' +
      '<button type="button" data-it="pen" class="' + (t.t === 'pen' ? 'on' : '') + '" aria-label="Pen">' + ICONS.pen + '</button>' +
      '<button type="button" data-it="hl" class="' + (t.t === 'hl' ? 'on' : '') + '" aria-label="Highlighter">' + ICONS.hl + '</button>' +
      '<button type="button" data-it="er" class="' + (t.t === 'er' ? 'on' : '') + '" aria-label="Eraser">' + ICONS.er + '</button>' +
      '<span class="ink-sep"></span>' +
      ['k', 'r', 'b', 'g', 'y'].map(function (c) { return '<button type="button" class="ink-c' + (t.c === c ? ' on' : '') + '" data-ic="' + c + '" aria-label="' + { k: 'Ink', r: 'Red', b: 'Blue', g: 'Gold', y: 'Yellow' }[c] + '"><i style="background:' + (c === 'k' ? 'var(--parchment)' : COL[c]) + '"></i></button>'; }).join('') +
      '<button type="button" class="ink-z" data-iz aria-label="Pen size">' + '<i class="z-' + t.z + '"></i></button>' +
      '</div>';
  }
  function paintBars() {
    Array.prototype.forEach.call(document.querySelectorAll('.ink-bar'), function (b) { b.outerHTML = barHTML(); });
  }

  function mount(box) {
    var id = box.dataset.ink, d = cache[id];
    if (!d) { box.innerHTML = '<p class="ink-miss">This drawing is not on this device.</p>'; return; }
    box.innerHTML = barHTML() + '<div class="ink-pad"><canvas aria-label="Drawing area. Write or draw with a pen or finger."></canvas></div>' +
      '<div class="ink-foot"><button type="button" class="ic" data-iu aria-label="Undo">' + ICONS.un + '</button><button type="button" class="ic" data-ir aria-label="Redo">' + ICONS.re + '</button>' +
      '<button type="button" data-imore>More room</button><span class="ink-st"></span><button type="button" class="ic del" data-idel aria-label="Remove drawing">' + ICONS.tr + '</button></div>';
    var cv = box.querySelector('canvas'), pad = box.querySelector('.ink-pad'), ctx = cv.getContext('2d');
    var base = document.createElement('canvas'), bctx = base.getContext('2d');
    var k = 1, dpr = 1, live = null, pid = null, undo = [], redo = [], saveT = null, scroller = null, lastY = 0, erased = null;
    function size() {
      var cw = pad.clientWidth || 300; dpr = Math.min(window.devicePixelRatio || 1, 3); k = cw / W;
      var ch = Math.round(d.h * k);
      cv.style.height = ch + 'px';
      cv.width = base.width = Math.round(cw * dpr); cv.height = base.height = Math.round(ch * dpr);
      full();
    }
    function lines() {
      bctx.save(); bctx.strokeStyle = 'rgba(var(--gold-rgb),.16)';
      var gr = ''; try { gr = getComputedStyle(box).getPropertyValue('--gold-rgb').trim(); } catch (e) {}
      bctx.strokeStyle = gr ? 'rgba(' + gr + ',.17)' : 'rgba(184,134,11,.17)';
      bctx.lineWidth = 1;
      for (var y = 60; y < d.h; y += 60) { var py = Math.round(y * k * dpr) + 0.5; bctx.beginPath(); bctx.moveTo(0, py); bctx.lineTo(base.width, py); bctx.stroke(); }
      bctx.restore();
    }
    function full() {
      bctx.setTransform(1, 0, 0, 1, 0, 0); bctx.clearRect(0, 0, base.width, base.height);
      lines(); bctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      d.s.forEach(function (st) { drawStroke(bctx, st, k, box); });
      show();
    }
    function show() {
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height); ctx.drawImage(base, 0, 0);
      if (live && live.t !== 'er') { ctx.setTransform(dpr, 0, 0, dpr, 0, 0); drawStroke(ctx, live, k, box); }
    }
    function status(t) { var s = box.querySelector('.ink-st'); if (s) s.textContent = t; }
    function saveSoon() { status('Saving…'); clearTimeout(saveT); saveT = setTimeout(function () { put(d).then(function (ok) { status(ok ? 'Saved' : 'Not saved: storage is full'); }); }, 350); }
    function pt(e) { var r = cv.getBoundingClientRect(); return [Math.round((e.clientX - r.left) / k), Math.round((e.clientY - r.top) / k), e.pointerType === 'pen' ? Math.max(0, Math.min(9, Math.round((e.pressure || 0.5) * 9))) : 5]; }
    function hit(x, y) {
      var R = 14, hits = [];
      d.s.forEach(function (st, i) { var p = st.p, rr = R + segW(st, 5) / 2; for (var j = 0; j < p.length; j += 3) { var dx = p[j] - x, dy = p[j + 1] - y; if (dx * dx + dy * dy < rr * rr) { hits.push(i); return; } } });
      return hits;
    }
    function eraseAt(x, y) {
      var h = hit(x, y); if (!h.length) return;
      for (var i = h.length - 1; i >= 0; i--) { erased.push([h[i], d.s[h[i]]]); d.s.splice(h[i], 1); }
      full();
    }
    cv.addEventListener('pointerdown', function (e) {
      if (pid !== null) return;
      if (e.pointerType === 'pen' && !penSeen) { penSeen = true; try { localStorage.setItem('vi_ink_pen', '1'); } catch (x) {} }
      if (e.pointerType === 'touch' && penSeen) { pid = e.pointerId; scroller = scrollParent(box); lastY = e.clientY; live = null; try { cv.setPointerCapture(pid); } catch (x) {} return; }   // a finger scrolls once a Pencil has been used
      if (e.button > 0) return;
      e.preventDefault(); pid = e.pointerId; try { cv.setPointerCapture(pid); } catch (x) {}
      var p = pt(e);
      if (tool.t === 'er') { live = { t: 'er' }; erased = []; eraseAt(p[0], p[1]); return; }
      live = { t: tool.t, c: tool.c, z: tool.z, p: p };
      show();
    });
    cv.addEventListener('pointermove', function (e) {
      if (e.pointerId !== pid) return;
      if (!live) { if (scroller) { scroller.scrollTop -= e.clientY - lastY; lastY = e.clientY; } return; }
      e.preventDefault();
      var evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e]; if (!evs.length) evs = [e];
      evs.forEach(function (ev) {
        var p = pt(ev);
        if (live.t === 'er') { eraseAt(p[0], p[1]); return; }
        var L = live.p.length; if (Math.abs(live.p[L - 3] - p[0]) + Math.abs(live.p[L - 2] - p[1]) < 2) return;
        live.p.push(p[0], p[1], p[2]);
      });
      if (live.t !== 'er') show();
    });
    function end(e) {
      if (e.pointerId !== pid) return;
      pid = null; scroller = null;
      if (!live) return;
      if (live.t === 'er') { if (erased.length) { undo.push({ del: erased }); redo = []; saveSoon(); } live = null; erased = null; return; }
      var st = live; live = null;
      d.s.push(st); undo.push({ add: st }); redo = [];
      var maxY = 0; for (var j = 1; j < st.p.length; j += 3) if (st.p[j] > maxY) maxY = st.p[j];
      if (maxY > d.h - 90) { d.h += 300; size(); } else { bctx.setTransform(dpr, 0, 0, dpr, 0, 0); drawStroke(bctx, st, k, box); show(); }
      saveSoon();
    }
    cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
    cv.addEventListener('touchstart', function (e) { if (!penSeen || e.touches.length > 1) return; }, { passive: true });
    box.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      if (b.dataset.it) { tool.t = b.dataset.it; saveTool(); paintBars(); return; }
      if (b.dataset.ic) { tool.c = b.dataset.ic; if (tool.t === 'er') tool.t = 'pen'; saveTool(); paintBars(); return; }
      if (b.hasAttribute('data-iz')) { tool.z = { s: 'm', m: 'l', l: 's' }[tool.z] || 'm'; if (tool.t === 'er') tool.t = 'pen'; saveTool(); paintBars(); return; }
      if (b.hasAttribute('data-iu')) {
        var u = undo.pop(); if (!u) return;
        if (u.add) { var i = d.s.lastIndexOf(u.add); if (i >= 0) d.s.splice(i, 1); }
        else u.del.slice().reverse().forEach(function (x) { d.s.splice(x[0], 0, x[1]); });
        redo.push(u); full(); saveSoon(); return;
      }
      if (b.hasAttribute('data-ir')) {
        var r = redo.pop(); if (!r) return;
        if (r.add) d.s.push(r.add); else r.del.forEach(function (x) { var j = d.s.indexOf(x[1]); if (j >= 0) d.s.splice(j, 1); });
        undo.push(r); full(); saveSoon(); return;
      }
      if (b.hasAttribute('data-imore')) { d.h += 400; size(); saveSoon(); return; }
      if (b.hasAttribute('data-idel')) {
        if (!d.s.length || b.dataset.sure) { box.dispatchEvent(new CustomEvent('ink-remove', { bubbles: true, detail: { id: id } })); return; }
        b.dataset.sure = '1'; b.classList.add('sure'); status('Tap the bin again to remove this drawing');
        setTimeout(function () { if (b.isConnected) { delete b.dataset.sure; b.classList.remove('sure'); status('Saved'); } }, 3000);
      }
    });
    size();
    if (window.ResizeObserver) { var lastW = pad.clientWidth; new ResizeObserver(function () { if (pad.clientWidth && Math.abs(pad.clientWidth - lastW) > 1) { lastW = pad.clientWidth; size(); } }).observe(pad); }
    status(d.s.length ? 'Saved' : (penSeen ? 'Write with your Pencil. A finger scrolls.' : 'Write or draw here.'));
  }

  // ---------- r217: handwriting on the note itself ----------
  // The note's page (.nt-page) gets a see-through canvas over the typed text. Writing mode on: a pen or finger writes
  // anywhere on the note (two fingers scroll; once a Pencil has been used, one finger scrolls) and there is room below
  // the text to keep writing. Writing mode off: the handwriting still shows and the text can be typed as usual.
  function layer(page, id, barBox) {
    var d = cache[id]; if (!d || !page) return null;
    var pad = page.querySelector('.nt-handpad'), cv = pad && pad.querySelector('canvas'); if (!cv) return null;
    var ctx = cv.getContext('2d'), k = 1, dpr = 1, live = null, pid = null, undo = [], redo = [], saveT = null, erased = null, writing = false;
    var touches = {}, two = false, scroller = null, lastY = 0, oneScroll = false;
    function bottom() { var m = 0; d.s.forEach(function (st) { for (var j = 1; j < st.p.length; j += 3) if (st.p[j] > m) m = st.p[j]; }); return m; }
    function room() {        // the page is as tall as the text, the handwriting, and (while writing) some room below
      var bw = page.querySelector('.nt-bw'), th = bw ? bw.offsetHeight : 0, cw = page.clientWidth || 300, kk = cw / W, ib = bottom() * kk;
      var want = writing ? Math.max(th, ib) + Math.max(220, Math.round(window.innerHeight * 0.35)) : (d.s.length ? Math.max(th, ib + 24) : 0);
      page.style.minHeight = want ? want + 'px' : '';
    }
    function size() {
      room();
      var cw = page.clientWidth || 300, ch = page.clientHeight || 100; dpr = Math.min(window.devicePixelRatio || 1, 3); k = cw / W;
      if (cv.width !== Math.round(cw * dpr) || cv.height !== Math.round(ch * dpr)) { cv.width = Math.round(cw * dpr); cv.height = Math.round(ch * dpr); }
      cv.style.width = cw + 'px'; cv.style.height = ch + 'px';
      draw();
    }
    function draw() {
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      d.s.forEach(function (st) { drawStroke(ctx, st, k, page); });
      if (live && live.t !== 'er') drawStroke(ctx, live, k, page);
    }
    function status(t) { var s = barBox && barBox.querySelector('.ink-st'); if (s) s.textContent = t; }
    function saveSoon() { status('Saving…'); clearTimeout(saveT); d.h = bottom(); saveT = setTimeout(function () { put(d).then(function (ok) { status(ok ? 'Saved' : 'Not saved: storage is full'); }); }, 350); }
    function pt(e) { var r = cv.getBoundingClientRect(); return [Math.round((e.clientX - r.left) / k), Math.round((e.clientY - r.top) / k), e.pointerType === 'pen' ? Math.max(0, Math.min(9, Math.round((e.pressure || 0.5) * 9))) : 5]; }
    function hit(x, y) {
      var R = 14, hits = [];
      d.s.forEach(function (st, i) { var p = st.p, rr = R + segW(st, 5) / 2; for (var j = 0; j < p.length; j += 3) { var dx = p[j] - x, dy = p[j + 1] - y; if (dx * dx + dy * dy < rr * rr) { hits.push(i); return; } } });
      return hits;
    }
    function eraseAt(x, y) { var h = hit(x, y); if (!h.length) return; for (var i = h.length - 1; i >= 0; i--) { erased.push([h[i], d.s[h[i]]]); d.s.splice(h[i], 1); } draw(); }
    function avgY() { var t = 0, n = 0; for (var q in touches) { t += touches[q]; n++; } return n ? t / n : 0; }
    cv.addEventListener('pointerdown', function (e) {
      if (!writing) return;
      if (e.pointerType === 'pen' && !penSeen) { penSeen = true; try { localStorage.setItem('vi_ink_pen', '1'); } catch (x) {} }
      if (e.pointerType === 'touch') {
        touches[e.pointerId] = e.clientY;
        if (Object.keys(touches).length >= 2) {            // two fingers scroll; a stroke the first finger started is dropped
          two = true; if (live && live.t !== 'er') { live = null; draw(); } pid = null; scroller = scrollParent(page); lastY = avgY(); return;
        }
        if (penSeen) { oneScroll = true; scroller = scrollParent(page); lastY = e.clientY; try { cv.setPointerCapture(e.pointerId); } catch (x) {} return; }
      }
      if (pid !== null || (e.button > 0)) return;
      e.preventDefault(); pid = e.pointerId; try { cv.setPointerCapture(pid); } catch (x) {}
      var p = pt(e);
      if (tool.t === 'er') { live = { t: 'er' }; erased = []; eraseAt(p[0], p[1]); return; }
      live = { t: tool.t, c: tool.c, z: tool.z, p: p }; draw();
    });
    cv.addEventListener('pointermove', function (e) {
      if (e.pointerType === 'touch' && e.pointerId in touches) {
        touches[e.pointerId] = e.clientY;
        if (two || oneScroll) { var y = two ? avgY() : e.clientY; if (scroller) scroller.scrollTop -= y - lastY; lastY = y; return; }
      }
      if (e.pointerId !== pid || !live) return;
      e.preventDefault();
      var evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e]; if (!evs.length) evs = [e];
      evs.forEach(function (ev) {
        var p = pt(ev);
        if (live.t === 'er') { eraseAt(p[0], p[1]); return; }
        var L = live.p.length; if (Math.abs(live.p[L - 3] - p[0]) + Math.abs(live.p[L - 2] - p[1]) < 2) return;
        live.p.push(p[0], p[1], p[2]);
      });
      if (live.t !== 'er') draw();
    });
    function end(e) {
      if (e.pointerType === 'touch') { delete touches[e.pointerId]; if (!Object.keys(touches).length) { two = false; oneScroll = false; scroller = null; } }
      if (e.pointerId !== pid) return;
      pid = null; if (!live) return;
      if (live.t === 'er') { if (erased.length) { undo.push({ del: erased }); redo = []; saveSoon(); } live = null; erased = null; return; }
      var st = live; live = null;
      d.s.push(st); undo.push({ add: st }); redo = [];
      size(); saveSoon();
    }
    cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
    function bar() {
      if (!barBox) return;
      barBox.innerHTML = barHTML() + '<div class="ink-foot"><button type="button" class="ic" data-iu aria-label="Undo">' + ICONS.un + '</button><button type="button" class="ic" data-ir aria-label="Redo">' + ICONS.re + '</button>' +
        '<span class="ink-st">' + (penSeen ? 'Write with your Pencil. A finger scrolls.' : 'Write anywhere on the note. Two fingers scroll.') + '</span><button type="button" class="ink-done" data-idone>Done</button></div>';
    }
    if (barBox) barBox.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      if (b.dataset.it) { tool.t = b.dataset.it; saveTool(); paintBars(); return; }
      if (b.dataset.ic) { tool.c = b.dataset.ic; if (tool.t === 'er') tool.t = 'pen'; saveTool(); paintBars(); return; }
      if (b.hasAttribute('data-iz')) { tool.z = { s: 'm', m: 'l', l: 's' }[tool.z] || 'm'; if (tool.t === 'er') tool.t = 'pen'; saveTool(); paintBars(); return; }
      if (b.hasAttribute('data-iu')) {
        var u = undo.pop(); if (!u) return;
        if (u.add) { var i = d.s.lastIndexOf(u.add); if (i >= 0) d.s.splice(i, 1); }
        else u.del.slice().reverse().forEach(function (x) { d.s.splice(x[0], 0, x[1]); });
        redo.push(u); size(); saveSoon(); return;
      }
      if (b.hasAttribute('data-ir')) {
        var r = redo.pop(); if (!r) return;
        if (r.add) d.s.push(r.add); else r.del.forEach(function (x) { var j = d.s.indexOf(x[1]); if (j >= 0) d.s.splice(j, 1); });
        undo.push(r); size(); saveSoon(); return;
      }
      if (b.hasAttribute('data-idone')) page.dispatchEvent(new CustomEvent('hand-done', { bubbles: true }));
    });
    function setWriting(on) {
      writing = !!on; page.classList.toggle('writing', writing);
      if (barBox) { barBox.hidden = !writing; if (writing) bar(); }
      var ta = page.querySelector('textarea'); if (ta) { ta.readOnly = writing; if (writing) ta.blur(); }
      size();
    }
    if (window.ResizeObserver) { var lw = 0, lh = 0; new ResizeObserver(function () { var bw = page.querySelector('.nt-bw'); var w = page.clientWidth, h = bw ? bw.offsetHeight : 0; if (Math.abs(w - lw) > 1 || Math.abs(h - lh) > 1) { lw = w; lh = h; size(); } }).observe(page.querySelector('.nt-bw') || page); }
    size();
    return { setWriting: setWriting, empty: function () { return !d.s.length; }, redraw: size };
  }
  function mountAll(root) {
    ready.then(function () { Array.prototype.forEach.call((root || document).querySelectorAll('.ink[data-ink]'), function (b) { if (!b.dataset.on) { b.dataset.on = '1'; mount(b); } }); });
  }
  function count(ids) { return (ids || []).filter(function (i) { return cache[i]; }).length; }
  function dump(ids) { var o = {}; (ids || Object.keys(cache)).forEach(function (i) { if (cache[i]) o[i] = cache[i]; }); return o; }
  function merge(obj) {
    var n = 0; if (!obj || typeof obj !== 'object') return 0;
    Object.keys(obj).forEach(function (i) {
      var x = obj[i]; if (!x || !Array.isArray(x.s) || !/^ink[a-z0-9]+$/.test(String(x.id || ''))) return;
      var clean = { id: String(x.id), w: W, h: Math.max(200, Math.min(40000, Number(x.h) || 700)), ts: Number(x.ts) || Date.now(),
        s: x.s.filter(function (st) { return st && Array.isArray(st.p) && st.p.length % 3 === 0; }).map(function (st) { return { t: st.t === 'hl' ? 'hl' : 'pen', c: COL.hasOwnProperty(st.c) ? st.c : 'k', z: SZ[st.z] ? st.z : 'm', p: st.p.map(function (v) { return Math.round(Number(v) || 0); }) }; }) };
      var h = cache[clean.id]; if (!h || clean.ts > (h.ts || 0)) { put(clean); n++; }
    });
    return n;
  }
  // sync.js: apply a drawing that arrived from another device (null = removed there), without counting it as a local change
  function apply(id, d) { if (d) { d.id = id; return put(d, true); } return del(id, true); }
  window.Ink = { ready: ready, create: create, layer: layer, remove: del, mountAll: mountAll, count: count, dump: dump, merge: merge, apply: apply, onChange: null, has: function (i) { return !!cache[i]; } };
})();
