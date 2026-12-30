/* Study > Glossary: a library of the Gospel world.
 *   home    a bookshelf (one book per subject), a search field and an A-Z index button
 *   shelf   one book: filter, group chips, letter bar, the entries
 *   entry   one entry: text, facts, where it appears, related entries, map / Deep Dive / Commentary
 *   az      every entry in the glossary, alphabetical
 * Data (r371): data/gloss/index.json (names, summaries: about 400 KB instead of the whole 2 MB glossary), the full entries in
 *   32 pieces (data/gloss/d/NN.json, fetched when an entry opens or when a search looks inside the text), and one small file
 *   per book for the Deep Dive tab (data/gloss/ch/BOOK.json). All made from data/glossary.json by build/gloss_split.py.
 *   Gl.render()  Gl.home()  Gl.open(id)
 */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  var DATA = null, loadP = null, BY = {}, SH = {}, LIST = {}, SORT = {};
  var st = { view: 'home', shelf: '', grp: '', q: '', f: '', id: '' };   // current page
  var stack = [];                                                       // pages to go back to
  var SPINE = { greek: 'Words', names: 'Names', archaeology: 'Archaeology' };

  // ---------- data ----------
  function fold(s) { return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(); }
  function sortKey(e) { return fold(e.n).replace(/^(the|a|an) /, '').replace(/^[^a-z0-9]+/, ''); }
  function letter(e) { var c = sortKey(e).charAt(0).toUpperCase(); return /[A-Z]/.test(c) ? c : '#'; }
  function load() {
    if (loadP) return loadP;
    loadP = fetch('data/gloss/index.json').then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }).then(function (d) {
      if (!d) { loadP = null; return null; }
      DATA = d;
      d.s.forEach(function (s) { SH[s.k] = s; });
      d.e.forEach(function (e) { BY[e.i] = e; });
      addVoices();
      d.s.forEach(function (s) { LIST[s.k] = []; });
      d.e.forEach(function (e) { e._k = sortKey(e); e._ix = fold(e.n + ' ' + (e.a || []).join(' ')); e._tx = fold((e.u || '') + ' ' + (e.x || '') + ' ' + (e.t || []).join(' ')); if (e.t) e._full = true; LIST[e.s].push(e); });
      d.s.forEach(function (s) {
        if (s.k === 'events') return;                      // the events stay in the order they happened
        LIST[s.k].sort(function (a, b) { return a._k < b._k ? -1 : a._k > b._k ? 1 : 0; });
      });
      return d;
    });
    return loadP;
  }
  // r371: the full entry (text, facts, verses, related, sources) comes in one of 32 pieces, fetched the first time it is needed
  var PIECE = {}, allTextP = null, allText = false;
  function piece(k) {
    if (!PIECE[k]) PIECE[k] = fetch('data/gloss/d/' + (k < 10 ? '0' : '') + k + '.json').then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }).then(function (list) {
      if (!list) { delete PIECE[k]; return false; }
      list.forEach(function (x) { var e = BY[x.i]; if (!e) return; for (var f in x) e[f] = x[f]; e._full = true; e._tx = fold((e.u || '') + ' ' + (e.t || []).join(' ')); });
      return true;
    });
    return PIECE[k];
  }
  function loadFull(e) { return !e || e._full || e.k == null ? Promise.resolve(true) : piece(e.k); }
  // a search that looks inside the entries' text needs every piece: fetched four at a time, once, only when someone searches
  function loadAllText() {
    if (allTextP) return allTextP;
    var ks = []; for (var k = 0; k < (DATA.n || 0); k++) ks.push(k);
    allTextP = new Promise(function (done) {
      var next = 0, busy = 0, ok = true;
      function go() {
        if (next >= ks.length && !busy) { allText = ok; if (!ok) allTextP = null; done(ok); return; }
        while (busy < 4 && next < ks.length) { busy++; piece(ks[next++]).then(function (r) { if (!r) ok = false; busy--; go(); }); }
      }
      go();
    });
    return allTextP;
  }
  function textNote(again) {   // while the text is still on its way, say so, and run the search again when it arrives
    if (allText || !DATA) return '';
    loadAllText().then(function (ok) { if (ok) again(); });
    return '<p class="gl-count gl-wait">Also looking inside every entry…</p>';
  }
  // the commentary voices are taken from the Commentary library itself
  function addVoices() {
    var vs = []; try { vs = Cm.voices(); } catch (e) {}
    var sh = SH.commentary; if (!sh) return;
    vs.forEach(function (v) {
      var id = 'voice-' + v.k; if (BY[id]) return;
      var rel = []; ['commentary', 'church-fathers', 'catena-aurea'].forEach(function (k) { if (BY[k] && (k === 'commentary' || v.k === 'early')) rel.push(k); });
      var e = { i: id, s: 'commentary', n: v.n, u: v.r, t: [v.bio], g: 'Voices', l: rel, v: v.k, _full: true };
      DATA.e.push(e); BY[id] = e;
    });
    if (sh.g.indexOf('Voices') < 0) sh.g.unshift('Voices');
  }

  // ---------- helpers ----------
  function snippet(e, n) {
    var t = (e.t && e.t[0]) || e.x || e.u || ''; n = n || 110;   // x: the list line from the index (r371), until the full entry arrives
    if (t.length <= n) return t;
    var cut = t.slice(0, n), i = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf(', '), cut.lastIndexOf(' '));
    return cut.slice(0, i > 40 ? i : n).replace(/[,;:\s]+$/, '') + '…';
  }
  function kstyle(shelf) { var s = SH[shelf]; return s ? ' style="--k:' + s.c + '"' : ''; }
  function parseRef(r) { return Bk.parse(r); }
  function chLabel(k) { var p = k.split(':'); return Bk.name(p[0]) + ' ' + p[1]; }
  function firstChapter(e) {
    var i, p;
    for (i = 0; i < (e.r || []).length; i++) { p = parseRef(e.r[i]); if (p) return p; }
    if (e.c && e.c.length) { var q = e.c[0].split(':'); return { b: q[0], c: Number(q[1]), v: 0 }; }
    return null;
  }
  function top() { var w = $('glWrap'); if (w) { w.scrollTop = 0; } }
  function here() { var w = $('glWrap'); return { v: st.view, shelf: st.shelf, grp: st.grp, q: st.q, f: st.f, id: st.id, y: w ? w.scrollTop : 0 }; }
  function labelOf(s) {
    if (s.v === 'origin') return s.label;
    if (s.v === 'home') return 'Glossary';
    if (s.v === 'shelf') return (SH[s.shelf] || {}).n || 'Glossary';
    if (s.v === 'az') return 'A–Z';
    if (s.v === 'entry') { var e = BY[s.id]; return e ? (e.n.length > 22 ? e.n.slice(0, 21) + '…' : e.n) : 'Back'; }
    return 'Glossary';
  }
  function go(next) {          // go forward to a new page, remembering this one
    stack.push(here());
    st = { view: next.view, shelf: next.shelf || '', grp: next.grp || '', q: '', f: '', id: next.id || '' };
    render(); top();
  }
  function back() {
    var p = stack.pop(); if (!p) { st = { view: 'home', shelf: '', grp: '', q: '', f: '', id: '' }; render(); top(); return; }
    if (p.v === 'origin') { st = { view: 'home', shelf: '', grp: '', q: '', f: '', id: '' }; try { p.fn(); } catch (x) { goToScreen('glossary'); } return; }
    st = { view: p.v, shelf: p.shelf, grp: p.grp, q: p.q, f: p.f, id: p.id };
    render(); var w = $('glWrap'); if (w) { w.scrollTop = p.y; requestAnimationFrame(function () { w.scrollTop = p.y; }); }
  }
  function backBtn() {
    var p = stack[stack.length - 1];
    return '<button type="button" class="mu-back gl-back" data-gl="back">‹ ' + esc(p ? labelOf(p) : 'Glossary') + '</button>';
  }

  // ---------- landing: the bookshelf ----------
  var OFFS = [[0, 6], [5, 0], [2, 3], [6, 1], [0, 5], [4, 2], [1, 6], [5, 0], [0, 4]];     // small left/right nudges so each pile looks hand-stacked
  function stackCount() { return 2; }     // always two piles, however wide the window is
  // r307: the shelf is a grid of small book tiles: each book faces you, slightly tilted, with its full name on the cover
  function shelfHtml() {
    var out = '<div class="gl-tiles">';
    DATA.s.forEach(function (s) {
      var n = s.n, wl = Math.max.apply(null, n.split(/\s+/).map(function (w) { return w.length; })), sz = wl >= 10 ? 'xs' : wl >= 8 || n.length > 16 ? 's' : '';   // size by the longest word, so no word is ever split
      out += '<button type="button" class="gl-tile" role="listitem" data-gl="shelf" data-k="' + s.k + '" style="--bk:' + s.c + '" aria-label="' + esc(n) + ', ' + LIST[s.k].length + ' entries">' +
        '<span class="gl-cov' + (sz ? ' ' + sz : '') + '" aria-hidden="true"><span class="gl-cvt">' + esc(n) + '</span></span>' +
        '<span class="gl-tn">' + LIST[s.k].length.toLocaleString() + (LIST[s.k].length === 1 ? ' entry' : ' entries') + '</span></button>';
    });
    return out + '</div>';
  }
  var TRY = ['sin', 'passover', 'pharisees', 'the-sower', 'agape', 'love'];
  function renderHome() {
    var total = DATA.e.length;
    var h = '<p class="cmx-kick">Study</p><h2 class="cmx-h lead">Glossary</h2><p class="gl-sub">' + total.toLocaleString() + ' entries about the people, places, teachings and words of ' + esc(typeof booksHeld === 'function' ? booksHeld() : 'the New Testament') + '. Pick a book, search, or browse A–Z.</p>' +
      '<div class="gl-bar"><label class="gl-search"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/></svg><input id="glQ" type="search" placeholder="Search the glossary" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Search the glossary" value="' + esc(st.q) + '"></label>' +
      '<button type="button" class="gl-az" data-gl="az">A–Z</button></div><div id="glBody"></div>';
    $('glMain').innerHTML = h;
    paintBody();
  }
  function paintBody() {
    var b = $('glBody'); if (!b) return;
    var q = st.q.trim();
    if (q.length < 1) {
      var tries = TRY.filter(function (k) { return BY[k]; });
      b.innerHTML = '<div class="gl-shelf" role="list">' + shelfHtml() + '</div>' +
        (tries.length ? '<p class="gl-try">Try <span>' + tries.map(function (k) { return '<button type="button" data-gl="entry" data-id="' + k + '">' + esc(BY[k].n) + '</button>'; }).join('') + '</span></p>' : '');
      return;
    }
    var res = search(q), again = function () { if (st.view === 'home' && st.q.trim() === q && $('glBody') === b) paintBody(); };
    var wait = q.length > 2 ? textNote(again) : '';
    if (!res.length) { b.innerHTML = wait || '<p class="gl-none">Nothing found for “' + esc(q) + '”. Try a shorter word, or browse a book.</p>'; return; }
    b.innerHTML = wait + '<p class="gl-count">' + (res.length >= 80 ? 'Top 80 matches' : res.length + (res.length === 1 ? ' match' : ' matches')) + '</p><div class="gl-list">' + res.map(function (e) { return itemHtml(e, true); }).join('') + '</div>';
  }
  function search(q) {
    var s = fold(q).trim(), words = s.split(/\s+/).filter(Boolean), out = [];
    DATA.e.forEach(function (e) {
      var nm = fold(e.n), score = 99;
      if (nm === s) score = 0;
      else if (nm.indexOf(s) === 0 || nm.replace(/^(the|a) /, '').indexOf(s) === 0) score = 1;
      else if (nm.indexOf(' ' + s) >= 0) score = 2;
      else if (nm.indexOf(s) >= 0) score = 3;
      else if (e._ix.indexOf(s) >= 0) score = 4;
      else if (words.length > 1 && words.every(function (w) { return e._ix.indexOf(w) >= 0 || e._tx.indexOf(w) >= 0; })) score = 6;
      else if (s.length > 2 && e._tx.indexOf(s) >= 0) score = 7;
      if (score < 99) out.push([score, e]);
    });
    out.sort(function (a, b) { return a[0] - b[0] || (a[1]._k < b[1]._k ? -1 : 1); });
    return out.slice(0, 80).map(function (x) { return x[1]; });
  }
  function itemHtml(e, showShelf) {
    var sh = SH[e.s] || {};
    return '<button type="button" class="gl-item" data-gl="entry" data-id="' + esc(e.i) + '"' + kstyle(e.s) + '><span class="gl-it"><b>' + esc(e.n) + '</b>' +
      (showShelf ? '<em>' + esc(sh.n || '') + '</em>' : '') + '<span class="gl-is">' + esc(e.u ? e.u : snippet(e, 96)) + '</span></span><i aria-hidden="true">›</i></button>';
  }

  // ---------- one book ----------
  function renderShelf() {
    var s = SH[st.shelf]; if (!s) { st.view = 'home'; return renderHome(); }
    var all = LIST[s.k], alpha = s.k !== 'events';
    var h = backBtn() + '<div class="gl-cover" style="--bk:' + s.c + '"><span class="gl-cv-k">Glossary book</span><h2>' + esc(s.n) + '</h2><p>' + esc(s.b) + '</p><span class="gl-cv-n">' + all.length + ' entries</span></div>';
    h += '<div class="gl-bar"><label class="gl-search"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/></svg><input id="glF" type="search" placeholder="Filter this book" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Filter this book" value="' + esc(st.f) + '"></label></div>';
    if (s.g.length > 1) {
      h += '<div class="gl-chips" role="tablist" aria-label="Groups">' + chip('', 'All', !st.grp) + s.g.map(function (g) { return chip(g, g, st.grp === g); }).join('') + '</div>';
    }
    h += '<div id="glBody"' + kstyle(s.k) + '></div>';
    $('glMain').innerHTML = h;
    paintShelf();
  }
  function chip(g, label, on) { return '<button type="button" class="gl-chip' + (on ? ' on' : '') + '" data-gl="grp" data-g="' + esc(g) + '" role="tab" aria-selected="' + (on ? 'true' : 'false') + '">' + esc(label) + '</button>'; }
  function paintShelf() {
    var s = SH[st.shelf], b = $('glBody'); if (!s || !b) return;
    var f = fold(st.f).trim(), list = LIST[s.k].filter(function (e) {
      if (st.grp && e.g !== st.grp) return false;
      return !f || e._ix.indexOf(f) >= 0 || e._tx.indexOf(f) >= 0;
    });
    var f0 = st.f, wait = f.length > 2 ? textNote(function () { if (st.view === 'shelf' && st.f === f0 && $('glBody') === b) paintShelf(); }) : '';
    if (!list.length) { b.innerHTML = wait || '<p class="gl-none">Nothing matches.</p>'; return; }
    b.innerHTML = wait + listHtml(list, s.k !== 'events' && list.length > 24, false);
  }
  function listHtml(list, lettered, showShelf) {
    if (!lettered) return '<div class="gl-list">' + list.map(function (e) { return itemHtml(e, showShelf); }).join('') + '</div>';
    var groups = {}, order = [];
    list.forEach(function (e) { var L = letter(e); if (!groups[L]) { groups[L] = []; order.push(L); } groups[L].push(e); });
    order.sort(function (a, b) { return a === '#' ? 1 : b === '#' ? -1 : a < b ? -1 : 1; });
    var bar = '<div class="gl-letters" role="navigation" aria-label="Jump to letter">' + order.map(function (L) { return '<button type="button" data-gl="jump" data-l="' + L + '">' + L + '</button>'; }).join('') + '</div>';
    return bar + order.map(function (L) {
      return '<section class="gl-lt" id="gl-L' + (L === '#' ? 'x' : L) + '"><h3>' + L + '</h3><div class="gl-list">' + groups[L].map(function (e) { return itemHtml(e, showShelf); }).join('') + '</div></section>';
    }).join('');
  }

  // ---------- A-Z ----------
  function renderAz() {
    var h = backBtn() + '<p class="cmx-kick">Glossary</p><h2 class="cmx-h sm">A–Z index</h2><p class="gl-sub">Every entry in the glossary, in alphabetical order.</p>' +
      '<div class="gl-bar"><label class="gl-search"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/></svg><input id="glF" type="search" placeholder="Filter the list" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Filter the list" value="' + esc(st.f) + '"></label></div><div id="glBody"></div>';
    $('glMain').innerHTML = h; paintAz();
  }
  function paintAz() {
    var b = $('glBody'); if (!b) return;
    var f = fold(st.f).trim(), list = DATA.e.slice().sort(function (a, c) { return a._k < c._k ? -1 : a._k > c._k ? 1 : 0; }).filter(function (e) { return !f || e._ix.indexOf(f) >= 0; });
    if (!list.length) { b.innerHTML = '<p class="gl-none">Nothing matches.</p>'; return; }
    b.innerHTML = '<p class="gl-count">' + list.length.toLocaleString() + ' entries</p>' + listHtml(list, true, true);
  }

  // ---------- one entry ----------
  var REFMAX = 9;                     // the first few verses show; the rest sit behind "+N more" so the block stays small
  function refChips(e) {
    var out = '', n = 0;
    (e.r || []).forEach(function (r) {
      var p = parseRef(r), x = n++ >= REFMAX ? ' gl-x' : '';
      if (p) out += '<button type="button" class="gl-ref' + x + '" data-gl="verse" data-b="' + p.b + '" data-c="' + p.c + '" data-v="' + p.v + '">' + esc(r) + '</button>';
      else out += '<span class="gl-ref ot' + x + '">' + esc(r) + '</span>';
    });
    return out + (n > REFMAX ? '<button type="button" class="gl-ref gl-more" data-gl="refsmore">+' + (n - REFMAX) + ' more</button>' : '');
  }
  function chapChips(e) {
    var n = 0, out = e.c.map(function (k) { var p = k.split(':'), x = n++ >= REFMAX ? ' gl-x' : ''; return '<button type="button" class="gl-ref' + x + '" data-gl="verse" data-b="' + p[0] + '" data-c="' + p[1] + '" data-v="0">' + esc(chLabel(k)) + '</button>'; }).join('');
    return out + (n > REFMAX ? '<button type="button" class="gl-ref gl-more" data-gl="refsmore">+' + (n - REFMAX) + ' more</button>' : '');
  }
  function renderEntry() {
    var e = BY[st.id]; if (!e) { st.view = 'home'; return renderHome(); }
    if (!e._full) {   // r371: the name and summary show at once; the rest of the entry follows from its piece
      $('glMain').innerHTML = backBtn() + '<article class="gl-entry"' + kstyle(e.s) + '><h2 class="gl-h">' + esc(e.n) + '</h2>' + (e.u ? '<p class="gl-u">' + esc(e.u) + '</p>' : '') + '<p class="gl-sub gl-wait">Opening…</p></article>';
      var id = e.i;
      loadFull(e).then(function (ok) {
        if (st.view !== 'entry' || st.id !== id) return;
        if (ok && e._full) renderEntry();
        else { var w = document.querySelector('#glMain .gl-wait'); if (w) w.textContent = 'This entry could not be loaded. Check your connection and open it again.'; }
      });
      return;
    }
    var s = SH[e.s] || {}, h = backBtn();
    h += '<article class="gl-entry"' + kstyle(e.s) + '><p class="gl-kick"><button type="button" data-gl="shelf" data-k="' + e.s + '">' + esc(s.n) + '</button>' + (e.g ? ' <span>· ' + esc(e.g) + '</span>' : '') + '</p>' +
      '<h2 class="gl-h">' + esc(e.n) + '</h2>' + (e.u ? '<p class="gl-u">' + esc(e.u) + '</p>' : '');
    if (e.a && e.a.length) h += '<p class="gl-al">Also: ' + e.a.map(esc).join(' · ') + '</p>';
    // the definition comes first; the small "Where it appears" block and the buttons sit under it
    var body = '<div class="gl-body">';
    if (e.s === 'church') body += '<p class="gl-ext"><b>Outside the Bible</b>This comes from early church history written after the New Testament, not from Scripture.</p>';   // r350
    (e.t || []).forEach(function (p) { body += '<p class="gl-p">' + esc(p) + '</p>'; });
    if (e.f && e.f.length) body += '<dl class="gl-facts">' + e.f.map(function (x) { return '<div><dt>' + esc(x[0]) + '</dt><dd>' + esc(x[1]) + '</dd></div>'; }).join('') + '</dl>';
    if (e.src && window.Src) body += Src.line(e.src);
    body += '</div>';
    if (e.s === 'wstudy') body += '<div class="ws" id="wsBox"><p class="gl-sub">Opening the word study…</p></div>';
    else if (e.w && BY['ws-' + e.w]) { var wx = BY['ws-' + e.w]; body += '<button type="button" class="ws-card" data-gl="entry" data-id="' + esc(wx.i) + '"><span class="ws-ck">Word study</span><b>' + esc(wx.n) + '</b><span class="ws-cu">' + esc(wx.u) + '</span><i aria-hidden="true">›</i></button>'; }
    var meta = '<div class="gl-meta">';
    if (e.r && e.r.length) meta += '<h3 class="gl-sec first">Where it appears</h3><div class="gl-refs">' + refChips(e) + '</div>';
    else if (e.c && e.c.length) meta += '<h3 class="gl-sec first">Appears in</h3><div class="gl-refs">' + chapChips(e) + '</div>';
    var fc = firstChapter(e), acts = '';
    if (e.la != null) acts += '<button type="button" class="gl-act" data-gl="map" data-la="' + e.la + '" data-ln="' + e.ln + '" data-name="' + esc(e.n) + '">Show on the map</button>';
    if (fc) {
      acts += '<button type="button" class="gl-act" data-gl="deep" data-b="' + fc.b + '" data-c="' + fc.c + '">Deep Dive: ' + Bk.name(fc.b) + ' ' + fc.c + '</button>';
      acts += '<button type="button" class="gl-act" data-gl="cm" data-b="' + fc.b + '" data-c="' + fc.c + '">Commentary: ' + Bk.name(fc.b) + ' ' + fc.c + '</button>';
    }
    if (e.v) acts += '<button type="button" class="gl-act" data-gl="voice" data-k="' + e.v + '">Read this voice in Commentary</button>';
    if (acts) meta += '<div class="gl-acts">' + acts + '</div>';
    meta += '</div>';
    if (meta === '<div class="gl-meta"></div>') meta = '';
    h += body + meta;
    var rel = (e.l || []).map(function (i) { return BY[i]; }).filter(Boolean);
    if (rel.length) h += '<h3 class="gl-sec">Related</h3><div class="gl-rel">' + rel.map(function (x) {
      return '<button type="button" class="gl-rc" data-gl="entry" data-id="' + esc(x.i) + '"' + kstyle(x.s) + '><i></i><b>' + esc(x.n) + '</b><em>' + esc((SH[x.s] || {}).n || '') + '</em></button>';
    }).join('') + '</div>';
    h += '<div class="gl-foot"><button type="button" class="gl-act alt" data-gl="shelf" data-k="' + e.s + '">More in ' + esc(s.n) + '</button>' +
      (e.g ? '<button type="button" class="gl-act alt" data-gl="shelfgrp" data-k="' + e.s + '" data-g="' + esc(e.g) + '">More: ' + esc(e.g) + '</button>' : '') + '</div></article>';
    $('glMain').innerHTML = h;
    if (e.src && window.Src) { try { Src.fill($('glMain')); } catch (x) { /* optional */ } }
    if (e.s === 'wstudy') wsFill(e.i.slice(3));
  }

  // ---------- word studies: every Hebrew and Greek word behind one English word ----------
  var WS = {}, wsNow = null;
  function wsLoad(id) {
    if (!WS[id]) WS[id] = fetch('data/wordstudy/' + id + '.json').then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; });
    return WS[id];
  }
  function fmtN(x) { return Number(x).toLocaleString('en-US'); }
  function strongs(s) { return s.charAt(0) + String(parseInt(s.slice(1), 10)); }
  function wsDefs(w) {
    var out = '', inSub = false;
    w.d.forEach(function (line) {
      var m = /^(\d+)([a-z]?)\)\s*(.*)$/.exec(line), sub = !!(m && m[2]), t = m ? m[3] : line;
      t = t.replace(/^\((Qal|Niphal|Piel|Pual|Hiphil|Hophal|Hithpael|Polel|Pilel|Hithpolel|Poel|Pulal|Hishtaphel|Polal|Pilpel|Hithpalpel)\)\s*/, '').trim();
      if (!t) return;
      out += '<li' + (sub ? ' class="sub"' : '') + '>' + esc(t) + '</li>';
    });
    return out ? '<ul class="ws-d">' + out + '</ul>' : '';
  }
  function wsWord(w, i) {
    var he = w.lang === 'he', top = w.top.map(function (x) { return Bk.name(x[0]) + ' ' + x[1]; }).join(' · ');
    var h = '<div class="ws-w"><div class="ws-hd"><span class="ws-l" lang="' + (he ? 'he' : 'grc') + '"' + (he ? ' dir="rtl"' : '') + '>' + esc(w.l) + '</span>' +
      '<span class="ws-t">' + esc(w.t) + '</span><span class="ws-g">' + esc(w.g) + '</span></div>' +
      '<p class="ws-m">' + esc(w.p) + ' · Strong\u2019s ' + strongs(w.s) + ' · used ' + fmtN(w.n) + (w.n === 1 ? ' time' : ' times') + ' in ' + w.nb + (w.nb === 1 ? ' book' : ' books') + '</p>' + wsDefs(w);
    if (w.sn && w.sn.length) h += '<p class="ws-k">Senses</p><div class="ws-sn">' + w.sn.slice(0, 8).map(function (x) { return '<span>' + esc(x[0]) + ' <b>' + fmtN(x[1]) + '</b></span>'; }).join('') + '</div>';
    h += '<details class="ws-where" data-i="' + i + '"><summary><span>Where it appears</span><em>' + esc(top) + '</em></summary><div class="ws-bks"></div></details></div>';
    return h;
  }
  function wsFill(id) {
    wsLoad(id).then(function (d) {
      var box = $('wsBox'); if (!box || st.id !== 'ws-' + id) return;
      if (!d) { box.innerHTML = '<p class="gl-none">This word study could not be loaded. Check your connection and open it again.</p>'; return; }
      wsNow = d;
      var h = '';
      [['he', 'Old Testament', 'Hebrew'], ['gr', 'New Testament', 'Greek']].forEach(function (L) {
        var ws = []; d.words.forEach(function (w, i) { if (w.lang === L[0]) ws.push([w, i]); });
        if (!ws.length) return;
        h += '<h3 class="ws-lang"><b>' + L[2] + '</b> · ' + L[1] + '<span>' + ws.length + (ws.length === 1 ? ' word' : ' words') + '</span></h3>' + ws.map(function (x) { return wsWord(x[0], x[1]); }).join('');
      });
      box.innerHTML = h + '<p class="ws-src">' + esc(d.src) + '</p>';
    });
  }
  document.addEventListener('toggle', function (ev) {
    var dt = ev.target; if (!dt || !dt.classList || !dt.classList.contains('ws-where') || !dt.open || !wsNow) return;
    var bx = dt.querySelector('.ws-bks'); if (!bx || bx.childNodes.length) return;
    var w = wsNow.words[Number(dt.dataset.i)];
    bx.innerHTML = Object.keys(w.r).map(function (b) {
      return '<div class="ws-bk"><button type="button" data-gl="wsbk" data-i="' + dt.dataset.i + '" data-b="' + b + '"><span>' + esc(Bk.name(b)) + '</span><b>' + w.r[b].length + '</b></button><div class="ws-vs"></div></div>';
    }).join('');
  }, true);

  // ---------- render ----------
  function render() {
    var main = $('glMain'); if (!main) return;
    main.innerHTML = '';
    if (!DATA) {
      main.innerHTML = '<p class="cmx-kick">Study</p><h2 class="cmx-h lead">Glossary</h2><p class="gl-sub">Opening the shelf…</p>';
      var want = st;
      load().then(function (d) {
        if (!d) { main.innerHTML = '<p class="cmx-kick">Study</p><h2 class="cmx-h lead">Glossary</h2><p class="gl-none">The glossary could not be loaded. Check your connection and open it again.</p>'; return; }
        if (st === want) render();
      });
      return;
    }
    if (st.view === 'shelf') renderShelf();
    else if (st.view === 'entry') renderEntry();
    else if (st.view === 'az') renderAz();
    else renderHome();
  }
  function home() { stack = []; st = { view: 'home', shelf: '', grp: '', q: '', f: '', id: '' }; }
  function open(id, from) {          // from: { label, fn } when the entry is opened from another page, so Back returns there
    stack = []; home();
    var show = function () { if (BY[id]) { stack = [from && from.fn ? { v: 'origin', label: from.label, fn: from.fn } : here()]; st = { view: 'entry', shelf: '', grp: '', q: '', f: '', id: id }; } goToScreen('glossary'); };
    load().then(function () { try { if (window.Track && BY[id]) Track('g', id, BY[id].n); } catch (x) {} show(); });   // r354: glossary entries, for Your profile > Study
  }

  // ---------- the Deep Dive "Glossary" tab: everything in the glossary that belongs to this chapter ----------
  // r371: each book has its own small file (data/gloss/ch/BOOK.json) with the shelves and, per chapter, [id, shelf, name, list line],
  // so this tab no longer needs the glossary itself
  var CHB = {}, dgMore = {}, DG_CAP = 6, dgNow = null;
  function bookIdx(b) {
    if (!CHB[b]) CHB[b] = fetch('data/gloss/ch/' + b + '.json').then(function (r) { return r.ok ? r.json() : (r.status === 404 ? { s: [], c: {} } : null); }).catch(function () { return null; }).then(function (d) { if (!d) delete CHB[b]; return d; });
    return CHB[b];
  }
  function chapterNow() { try { return { b: currentBook, c: currentChapterNum }; } catch (e) { return { b: '', c: 0 }; } }
  function tabHtml(d, ch) {
    var mine = (d.c && d.c[String(ch.c)]) || [], by = {};
    mine.forEach(function (x) { (by[x[1]] || (by[x[1]] = [])).push(x); });
    var shelves = d.s.filter(function (s) { return by[s[0]]; }).sort(function (a, b) { return (a[0] === 'greek') - (b[0] === 'greek'); });      // the many Hebrew and Greek words go last
    var h = '<p class="panel-eyebrow">GLOSSARY</p>';
    if (!shelves.length) return h + '<div class="tpl-card"><p class="panel-text dim" style="margin:0;">Nothing in the Glossary is tied to this chapter yet.</p></div><button type="button" class="dg-open" data-dg="home">Open the Glossary</button>';
    var bits = shelves.map(function (s) { return by[s[0]].length + ' ' + s[1].toLowerCase(); });
    h += '<p class="lib-intro">In ' + esc(Bk.name(ch.b)) + ' ' + ch.c + ': ' + bits.slice(0, 6).join(', ') + (bits.length > 6 ? ' and more' : '') + '. Tap any card to open it in the Glossary.</p>';
    shelves.forEach(function (s) {
      var list = by[s[0]], all = !!dgMore[s[0]] || list.length <= DG_CAP + 1, shown = all ? list : list.slice(0, DG_CAP), ks = ' style="--k:' + s[2] + '"';
      h += '<section class="dg-sec"' + ks + '><h3 class="dg-h"><i></i>' + esc(s[1]) + '<span>' + list.length + '</span></h3><div class="gl-list">' + shown.map(function (x) {
        return '<button type="button" class="gl-item" data-dg="entry" data-id="' + esc(x[0]) + '"' + ks + '><span class="gl-it"><b>' + esc(x[2]) + '</b><span class="gl-is">' + esc(x[3]) + '</span></span><i aria-hidden="true">›</i></button>';
      }).join('') + '</div>' + (all ? '' : '<button type="button" class="dg-more" data-dg="more" data-k="' + s[0] + '">Show all ' + list.length + '</button>') + '</section>';
    });
    return h + '<button type="button" class="dg-open" data-dg="home">Open the Glossary</button>';
  }
  function fillTab(panel) {          // returns a promise that rejects if the tab's file cannot be loaded
    var ch = chapterNow();
    return bookIdx(ch.b).then(function (d) {
      if (!d) throw new Error('glossary');
      dgNow = { d: d, ch: ch }; panel.innerHTML = tabHtml(d, ch);
    });
  }
  function fromDeepDive() { var ch = chapterNow(); return { label: 'Deep Dive', fn: function () { openChapterTab(ch.b, ch.c, 'people'); } }; }
  document.addEventListener('click', function (ev) {
    var b = ev.target && ev.target.closest ? ev.target.closest('[data-dg]') : null; if (!b) return;
    var a = b.dataset.dg;
    if (a === 'entry') open(b.dataset.id, fromDeepDive());
    else if (a === 'home') { load().then(function () { stack = [{ v: 'origin', label: 'Deep Dive', fn: fromDeepDive().fn }]; st = { view: 'home', shelf: '', grp: '', q: '', f: '', id: '' }; goToScreen('glossary'); }); }
    else if (a === 'more') { dgMore[b.dataset.k] = 1; var p = document.querySelector('[data-panel="people"]'); if (p && dgNow) { p.innerHTML = tabHtml(dgNow.d, dgNow.ch); } }
  });

  // ---------- events ----------
  document.addEventListener('input', function (ev) {
    var t = ev.target; if (!t || !t.id) return;
    if (t.id === 'glQ') { st.q = t.value; paintBody(); }
    else if (t.id === 'glF') { st.f = t.value; if (st.view === 'az') paintAz(); else paintShelf(); }
  });
  document.addEventListener('click', function (ev) {
    var b = ev.target && ev.target.closest ? ev.target.closest('#screen-glossary [data-gl]') : null; if (!b) return;
    var a = b.dataset.gl;
    if (a === 'back') back();
    else if (a === 'wsbk') {
      var vs = b.nextElementSibling, wd = wsNow && wsNow.words[Number(b.dataset.i)], bk = b.dataset.b;
      if (!vs || !wd) return;
      if (vs.childNodes.length) { vs.innerHTML = ''; b.classList.remove('on'); return; }
      b.classList.add('on');
      vs.innerHTML = wd.r[bk].map(function (cv) { var p = cv.split(':'); return '<button type="button" class="gl-ref" data-gl="verse" data-b="' + bk + '" data-c="' + p[0] + '" data-v="' + p[1] + '">' + cv + '</button>'; }).join('');
    }
    else if (a === 'refsmore') { var rf = b.closest('.gl-refs'); if (rf) rf.classList.add('all'); b.remove(); }
    else if (a === 'shelf') go({ view: 'shelf', shelf: b.dataset.k });
    else if (a === 'shelfgrp') go({ view: 'shelf', shelf: b.dataset.k, grp: b.dataset.g });
    else if (a === 'entry') go({ view: 'entry', id: b.dataset.id });
    else if (a === 'az') go({ view: 'az' });
    else if (a === 'grp') { st.grp = b.dataset.g; Array.prototype.forEach.call(document.querySelectorAll('.gl-chip'), function (c) { var on = c.dataset.g === st.grp; c.classList.toggle('on', on); c.setAttribute('aria-selected', on ? 'true' : 'false'); }); paintShelf(); }
    else if (a === 'jump') { var el = $('gl-L' + (b.dataset.l === '#' ? 'x' : b.dataset.l)); if (el) el.scrollIntoView({ block: 'start' }); }
    else if (a === 'verse') { try { openPassage(b.dataset.b, Number(b.dataset.c), Number(b.dataset.v), false); } catch (x) {} }
    else if (a === 'deep') { try { openPassage(b.dataset.b, Number(b.dataset.c), 0, true); } catch (x) {} }
    else if (a === 'cm') { try { Cm.open(b.dataset.b, Number(b.dataset.c)); } catch (x) { goToScreen('commentary'); } }
    else if (a === 'map') { try { focusMapAt(Number(b.dataset.la), Number(b.dataset.ln), b.dataset.name || '', 13); } catch (x) { goToScreen('map'); } }
    else if (a === 'voice') { try { Cm.openVoice(b.dataset.k); } catch (x) { goToScreen('commentary'); } }
  });

  window.Gl = { render: render, home: home, open: open, fillTab: fillTab };
})();
