// r193: GoldBar — the gold scroll marker used by the book/chapter picker and the version lists.
// It shows where you are in a list, and it can be dragged with a mouse or a finger (or clicked and held) to scroll.
// host given: the marker lives in that non-scrolling box; otherwise it lives inside the list and follows its scroll.
window.GoldBar = (function () {
  function attach(sc, o) {
    o = o || {};
    var host = o.host || null, th = o.thumb || document.createElement('i'), drag = null;
    if (!o.thumb) { th.className = 'gbar'; th.setAttribute('aria-hidden', 'true'); }
    function geo() { return { over: sc.scrollHeight - sc.clientHeight, room: sc.clientHeight - th.offsetHeight - 6 }; }
    function upd() {
      if (host) { if (th.parentNode !== host) host.appendChild(th); }
      else if (th.parentNode !== sc) sc.appendChild(th);
      var g = geo();
      if (g.over <= 4 || g.room < 20) { th.classList.remove('on'); return; }
      var y = 3 + g.room * Math.min(1, Math.max(0, sc.scrollTop / g.over));
      th.style.top = (host ? sc.offsetTop + y : sc.scrollTop + y) + 'px';
      if (host) th.style.right = (host.clientWidth - sc.offsetLeft - sc.offsetWidth + 3) + 'px';
      th.classList.add('on');
    }
    sc.addEventListener('scroll', upd, { passive: true });
    th.addEventListener('pointerdown', function (e) {
      if (e.button > 0) return;
      e.preventDefault(); e.stopPropagation();
      var g = geo(); drag = { y: e.clientY, s: sc.scrollTop, k: g.over / Math.max(1, g.room) };
      try { th.setPointerCapture(e.pointerId); } catch (x) {}
      th.classList.add('drag');
    });
    th.addEventListener('pointermove', function (e) { if (!drag) return; e.preventDefault(); sc.scrollTop = drag.s + (e.clientY - drag.y) * drag.k; });
    function end() { if (!drag) return; drag = null; th.classList.remove('drag'); }
    th.addEventListener('pointerup', end); th.addEventListener('pointercancel', end); th.addEventListener('lostpointercapture', end);
    ['click', 'touchstart', 'mousedown'].forEach(function (t) { th.addEventListener(t, function (e) { e.stopPropagation(); }, { passive: true }); });
    if (window.MutationObserver) new MutationObserver(function () { requestAnimationFrame(upd); }).observe(sc, { childList: true });
    if (window.ResizeObserver) new ResizeObserver(function () { upd(); }).observe(sc);
    upd();
    return { update: upd };
  }
  return { attach: attach };
})();

/* Round 88: one drop-down for choosing a book and a chapter, used everywhere a passage is picked.
   Type to search ("gal", "1 cor", "john 3"), tap a book to see its chapters in the same panel, tap a chapter to go.
   BCPick.open({ anchor, slug, chapter, onPick(slug, chapter), onClose }) ; BCPick.close() ; BCPick.label(slug, chapter) */
(function () {
  'use strict';
  var GOSPELS = { matthew: 1, mark: 1, luke: 1, john: 1 };
  var ALIAS = { ps: 'psalms', psa: 'psalms', psm: 'psalms', pss: 'psalms', psalm: 'psalms', pr: 'proverbs', prov: 'proverbs', prv: 'proverbs', ecc: 'ecclesiastes', eccl: 'ecclesiastes', qoh: 'ecclesiastes', jn: 'john', mt: 'matthew', matt: 'matthew', mk: 'mark', lk: 'luke', rm: 'romans', rom: 'romans', gal: 'galatians', eph: 'ephesians', php: 'philippians', phil: 'philippians',
    col: 'colossians', heb: 'hebrews', jas: 'james', rev: 'revelation', act: 'acts', tit: 'titus', phm: 'philemon', phlm: 'philemon' };
  var root, panel, input, body, crumb, pos, st = { opts: null, view: 'books', book: null, q: '' };

  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function books() { try { return (typeof manifest !== 'undefined' && manifest && manifest.books) || []; } catch (e) { return []; } }
  function find(slug) { var b = books(); for (var i = 0; i < b.length; i++) if (b[i].slug === slug) return b[i]; return null; }
  function key(s) { return String(s).toLowerCase().replace(/[^a-z0-9]/g, ''); }
  function label(slug, ch) { var b = find(slug); return (b ? b.name : '') + (ch ? ' ' + ch : ''); }

  function group(b) {
    if (window.Bk && Bk.group) return Bk.groupLabel(Bk.group(b.slug));
    if (GOSPELS[b.slug]) return 'Gospels';
    if (b.slug === 'acts') return 'Acts';
    if (b.slug === 'revelation') return 'Revelation';
    return 'Letters';
  }
  // how well a book name fits what was typed: 3 starts with it, 2 a word starts with it, 1 contains it, 0 no
  function score(b, bq) {
    if (!bq) return 3;
    var al = ALIAS[bq]; if (al) return b.slug === al ? 4 : 0;
    var k = key(b.name), s = key(b.slug);
    if (k.indexOf(bq) === 0 || s.indexOf(bq) === 0) return 3;
    var words = b.name.toLowerCase().split(/\s+/);
    for (var i = 0; i < words.length; i++) if (words[i].indexOf(bq) === 0) return 2;
    return k.indexOf(bq) >= 0 ? 1 : 0;
  }
  function parse(q) {     // "john 3" -> { bq:'john', ch:3 }; "1 cor" -> { bq:'1cor' }
    var t = String(q || '').toLowerCase().replace(/\./g, ' ').replace(/\s+/g, ' ').trim();
    var m = t.match(/^(.*?[a-z])\s*(\d{1,3})(?::\d+.*)?$/);
    if (m) return { bq: key(m[1]), ch: +m[2] };
    return { bq: key(t), ch: 0 };
  }
  function matches(q) {
    var p = parse(q), out = [];
    books().forEach(function (b) { var s = score(b, p.bq); if (s) out.push({ b: b, s: s }); });
    out.sort(function (a, b) { return b.s - a.s; });
    return { list: out.map(function (x) { return x.b; }), ch: p.ch };
  }

  var bar = null;
  function mark() { if (bar) bar.update(); }     // the gold marker: where you are in the list, and a handle to drag (GoldBar above)
  function build() {
    if (root) return;
    var phone = document.querySelector('.phone') || document.body;
    root = document.createElement('div'); root.className = 'bcp'; root.id = 'bcp'; root.hidden = true;
    root.innerHTML = '<div class="bcp-scrim"></div><div class="bcp-panel" role="dialog" aria-label="Choose a book and chapter">' +
      '<div class="bcp-top"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/></svg>' +
      '<input class="bcp-q" type="search" placeholder="Search books, or type John 3" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="go" aria-label="Search for a book or a chapter">' +
      '<button type="button" class="bcp-x" aria-label="Close">&times;</button></div>' +
      '<div class="bcp-crumb" hidden><button type="button" class="bcp-back">&lsaquo; Books</button><b></b><span>Choose a chapter</span></div>' +
      '<div class="bcp-wrap"><div class="bcp-body" role="listbox"></div><i class="bcp-pos" aria-hidden="true"></i></div></div>';
    phone.appendChild(root);
    panel = root.querySelector('.bcp-panel'); input = root.querySelector('.bcp-q'); body = root.querySelector('.bcp-body'); crumb = root.querySelector('.bcp-crumb'); pos = root.querySelector('.bcp-pos');
    bar = GoldBar.attach(body, { host: root.querySelector('.bcp-wrap'), thumb: pos });
    root.querySelector('.bcp-scrim').addEventListener('click', close);
    root.querySelector('.bcp-x').addEventListener('click', close);
    root.querySelector('.bcp-back').addEventListener('click', function () { st.view = 'books'; st.book = null; draw(); });
    input.addEventListener('input', function () { st.q = input.value; st.view = 'books'; st.book = null; draw(); });
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') {
        var r = matches(st.q);
        if (r.list.length) { e.preventDefault(); choose(r.list[0], r.ch); }
      }
    });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && root && !root.hidden) close(); });
    body.addEventListener('toggle', function (e) { var d = e.target; if (d && d.classList && d.classList.contains('bcp-dg')) { openG[d.dataset.g] = d.open; mark(); } }, true);
    body.addEventListener('click', function (e) {
      var go = e.target.closest('[data-go]'), bk = e.target.closest('[data-b]'), ch = e.target.closest('[data-c]');
      if (go) { var b = find(go.dataset.go); if (b) pick(b, +go.dataset.n); return; }
      if (ch && !ch.disabled) { pick(find(st.book), +ch.dataset.c); return; }
      if (bk) { var b2 = find(bk.dataset.b); if (b2) { st.view = 'chapters'; st.book = b2.slug; draw(); } }
    });
  }

  function choose(b, ch) {            // from the keyboard: a number goes straight there, otherwise show that book's chapters
    if (ch && b.availableChapters.indexOf(ch) >= 0) { pick(b, ch); return; }
    st.view = 'chapters'; st.book = b.slug; draw();
  }
  function pick(b, n) {
    var cb = st.opts && st.opts.onPick;
    close();
    if (cb) cb(b.slug, n);
  }

  // r374: the books come in their coloured groups, like Read the Word (Law, History, Wisdom & Poetry, ...): each group a
  // tinted panel with its line and count that opens to its books; the current book's group starts open
  function gname(b) { return window.Bk && Bk.group ? Bk.group(b.slug) : group(b); }
  function gcol(n) { try { var g = TL_GROUPS.find(function (x) { return x.n === n; }); if (g) return g.c; } catch (e) {} return '#8a6d0b'; }
  var openG = {};
  function row(b, cur) {
    return '<button type="button" class="bcp-b' + (cur ? ' cur' : '') + '" data-b="' + b.slug + '" role="option" style="--c:' + gcol(gname(b)) + '"><span>' + esc(b.name) + '</span><small>' + b.totalChapters + (b.totalChapters === 1 ? ' chapter' : ' chapters') + '</small></button>';
  }
  function draw() {
    var o = st.opts || {}, cur = o.slug, h = '';
    crumb.hidden = st.view !== 'chapters';
    if (st.view === 'chapters') {
      var b = find(st.book);
      crumb.querySelector('b').textContent = b.name;
      var bc = gcol(gname(b)); crumb.style.setProperty('--c', bc);
      h = '<div class="bcp-grid" style="--c:' + bc + '">';
      for (var n = 1; n <= b.totalChapters; n++) {
        var ok = b.availableChapters.indexOf(n) >= 0;
        h += '<button type="button" class="bcp-c' + (b.slug === cur && n === o.chapter ? ' cur' : '') + '" data-c="' + n + '"' + (ok ? '' : ' disabled') + '>' + n + '</button>';
      }
      body.innerHTML = h + '</div>';
      body.scrollTop = 0;
      return;
    }
    if (st.q.trim()) {
      var r = matches(st.q), one = r.list[0];
      if (!r.list.length) h = '<p class="bcp-none">No book matches “' + esc(st.q.trim()) + '”.</p>';
      else {
        if (r.ch && one && one.availableChapters.indexOf(r.ch) >= 0) h += '<button type="button" class="bcp-go" data-go="' + one.slug + '" data-n="' + r.ch + '"><span>Go to <b>' + esc(one.name) + ' ' + r.ch + '</b></span><i>&rsaquo;</i></button>';
        h += r.list.map(function (x) { return row(x, x.slug === cur); }).join('');
      }
      body.innerHTML = h; body.scrollTop = 0;
      return;
    }
    var tst = '', both = books().some(function (b) { return b.testament === 'Old'; }) && books().some(function (b) { return b.testament !== 'Old'; });
    // r222: on a computer or iPad the two testaments sit side by side (one scroll)
    var cols = both && document.documentElement.classList.contains('tab');
    var curB = find(cur), curG = curB ? gname(curB) : '';
    if (curG && openG[curG] === undefined) openG[curG] = true;
    var GS = (window.Bk && Bk.groups) ? Bk.groups() : [];
    GS.forEach(function (g) {
      var bs = books().filter(function (b) { return gname(b) === g.n; }); if (!bs.length) return;
      var t = g.t === 'Old' ? 'Old Testament' : 'New Testament';
      if (both && t !== tst) { h += (cols ? (tst ? '</div>' : '') + '<div class="bcp-col">' : '') + '<h4 class="bcp-t">' + t + '</h4>'; tst = t; }
      // r387: every group is always open: coloured panels, nothing to collapse
      h += '<div class="dh-g bcp-dg" data-g="' + esc(g.n) + '" style="--c:' + gcol(g.n) + '"><div class="bcp-gh"><b>' + esc(Bk.groupLabel(g.n)) + '</b><span>' + esc(g.b || '') + '</span><em>' + bs.length + '</em></div>' +
        bs.map(function (b) { return row(b, b.slug === cur); }).join('') + '</div>';
    });
    body.innerHTML = cols ? '<div class="bcp-cols">' + h + '</div></div>' : h;
    body.scrollTop = 0;
    // the open group of the current book is scrolled into view, with its header showing
    var cb = body.querySelector('.bcp-b.cur'); if (cb && cb.offsetTop > body.clientHeight * 0.6) body.scrollTop = cb.offsetTop - body.clientHeight * 0.35;
  }

  var drawRaw = draw; draw = function () { drawRaw(); mark(); };
  function place(anchor) {
    if (st.opts && st.opts.full) { panel.style.top = ''; panel.style.maxHeight = ''; return; }
    var phone = root.parentNode, pr = phone.getBoundingClientRect(), top = 56;
    if (anchor && anchor.getBoundingClientRect) { var ar = anchor.getBoundingClientRect(); top = Math.max(8, ar.bottom - pr.top + 6); }
    panel.style.top = top + 'px';
    panel.style.maxHeight = Math.max(240, pr.height - top - 92) + 'px';
  }
  function open(opts) {
    build();
    if (!books().length) return;
    st.opts = opts || {}; st.q = ''; st.view = 'books'; st.book = null; input.value = '';
    if (st.opts.chapters && find(st.opts.slug)) { st.view = 'chapters'; st.book = st.opts.slug; }   // r181: the chapter button opens straight on this book's chapters
    root.classList.toggle('full', !!st.opts.full);
    root.hidden = false;
    place(st.opts.anchor);
    draw();
    if (st.opts.anchor) st.opts.anchor.setAttribute('aria-expanded', 'true');
    // on a phone the keyboard would cover the list, so only focus the search box when asked (desktop) or on a tap of its own
    try { if (window.matchMedia && window.matchMedia('(pointer:fine)').matches) input.focus(); } catch (e) {}
  }
  function close() {
    if (!root || root.hidden) return;
    root.hidden = true;
    try { input.blur(); } catch (e) {}
    var o = st.opts || {};
    if (o.anchor) o.anchor.setAttribute('aria-expanded', 'false');
    if (o.onClose) o.onClose();
    st.opts = null;
  }

  window.BCPick = { open: open, close: close, label: label, matches: matches };
})();
