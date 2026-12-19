/* sources.js — r244: where Deep Dive facts come from.
 * data/sources.json lists every source Claude found (a dictionary article, a Wikipedia page, a Bible chapter, a lexicon).
 * Each Deep Dive card names one source in a short line ("Source: ... · All sources ›").
 * The Sources screen in More lists them all, with search, filters and a private "your check" mark kept on this device. */
(function () {
  'use strict';
  var REG = null, regP = null, PICS = null, picsP = null, BOOK = {}, bookP = {};
  var CHK_KEY = 'db_srccheck_v1';
  var SHORT = { 'Tyndale Open Bible Dictionary': 'Tyndale Bible Dictionary', 'International Standard Bible Encyclopedia (1915)': 'Bible Encyclopedia (ISBE, 1915)', 'The Bible (Berean Standard Bible)': 'The Bible', 'STEPBible (TBESG lexicon)': 'Abbott-Smith lexicon' };
  var CATS = ['Archaeology', 'History', 'Customs', 'Background', 'Setting', 'Scripture', 'Words', 'Pictures'];
  var state = { q: '', cat: 'All', shown: 40 };

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function load() {
    return regP || (regP = fetch('data/sources.json').then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }).then(function (j) { REG = j && j.s ? j.s : {}; return REG; }));
  }
  // pictures (data/sources-pictures.json) load only when the Sources screen opens
  function loadPics() {
    return picsP || (picsP = fetch('data/sources-pictures.json').then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }).then(function (j) { PICS = j && j.s ? j.s : {}; return PICS; }));
  }
  // the sources one book names (data/srcbook/<slug>.json): all a Deep Dive line needs
  function loadBook(slug) {
    if (!slug) return Promise.resolve({});
    return bookP[slug] || (bookP[slug] = fetch('data/srcbook/' + slug + '.json').then(function (r) { return r.ok ? r.json() : {}; }).catch(function () { return {}; }).then(function (j) { BOOK[slug] = j || {}; return BOOK[slug]; }));
  }
  function cur() { try { return currentBook; } catch (e) { return ''; } }
  function short(id) { if (REG && REG[id]) return REG[id]; for (var b in BOOK) if (BOOK[b][id]) return BOOK[b][id]; return null; }
  function get(id) { return (REG && REG[id]) || (PICS && PICS[id]) || null; }
  function allIds() { return Object.keys(REG || {}).concat(Object.keys(PICS || {})); }
  function ordered(b) { try { return (b || []).slice().sort(function (x, y) { var a = x.split('/'), c = y.split('/'); return (Bk.order(a[0]) - Bk.order(c[0])) || (a[1] - c[1]); }); } catch (e) { return b || []; } }
  function checks() { try { return JSON.parse(localStorage.getItem(CHK_KEY) || '{}') || {}; } catch (e) { return {}; } }
  function setCheck(id, v) { var c = checks(); if (v) c[id] = { v: v, t: Date.now() }; else delete c[id]; try { localStorage.setItem(CHK_KEY, JSON.stringify(c)); } catch (e) { /* storage full or blocked */ } }
  function pub(s) { return SHORT[s.p] || s.p; }
  function bookName(slug) { try { return (typeof LIB_BOOK !== 'undefined' && LIB_BOOK[slug]) || Bk.name(slug); } catch (e) { return slug; } }
  function backLabel(k) { var p = k.split('/'); return bookName(p[0]) + ' ' + p[1]; }
  function status(id) {
    var c = checks()[id];
    if (c && c.v === 'ok') return '<span class="src-pill ok">Checked</span>';
    if (c && c.v === 'fix') return '<span class="src-pill fix">Needs fix</span>';
    return '<span class="src-pill">Found by Claude</span>';
  }

  // ---- the one-line source under a Deep Dive card ----
  function lineInner(id) {
    var s = short(id); if (!s) return '';
    return '<span>Source: <button type="button" class="src-name" data-srcopen="' + esc(id) + '">' + esc(pub(s)) + (s.p === 'The Bible (Berean Standard Bible)' ? ', ' : ' \u00b7 ') + esc(s.t) + '</button></span>' +
      '<button type="button" class="src-all" data-screen="sources">All sources \u203a</button>';
  }
  function line(id) { return id ? '<p class="src-line" data-srcid="' + esc(id) + '">' + lineInner(id) + '</p>' : ''; }
  function fill(root) {
    Promise.all([loadBook(cur()), loadBook('_lib')]).then(function () {
      (root || document).querySelectorAll('.src-line[data-srcid]').forEach(function (el) { if (!el.innerHTML) el.innerHTML = lineInner(el.dataset.srcid); });
    });
  }

  // ---- one source, opened ----
  function detailHTML(id) {
    var s = get(id); if (!s) return '';
    var bl = ordered(s.b);
    var backs = bl.slice(0, 40).map(function (k) { var p = k.split('/'); return '<button type="button" class="lib-chip" data-srcgo="1" data-b="' + esc(p[0]) + '" data-c="' + esc(p[1]) + '">' + esc(backLabel(k)) + '</button>'; }).join('');
    var more = bl.length > 40 ? '<span class="lib-chiplbl">and ' + (bl.length - 40) + ' more</span>' : (bl.length ? '' : '<span class="lib-chiplbl">Used on the Map and Timeline</span>');
    var c = checks()[id] || {};
    return '<div class="src-det"><p class="src-cat">' + esc((s.c || '').toUpperCase()) + ' ' + status(id) + '</p>' +
      '<h3 class="src-title">' + esc(s.t) + '</h3>' +
      '<p class="src-pub">' + esc(s.p) + (s.l ? ' \u00b7 ' + esc(s.l) : '') + '</p>' +
      '<a class="src-open" href="' + esc(s.u) + '" target="_blank" rel="noopener">' + (s.c === 'Pictures' ? 'Open on Wikimedia Commons' : 'Open the source') + ' \u2197</a>' +
      '<p class="ctx-subhead lib-sec">WHAT IT BACKS IN THE APP</p><div class="lib-chips">' + backs + more + '</div>' +
      '<div class="src-check"><p><b>Your check</b> (only on this device)</p><p class="src-hint">Open the source, then confirm it says what the cards above say.</p>' +
      '<div class="src-btns"><button type="button" class="src-b ok' + (c.v === 'ok' ? ' on' : '') + '" data-srcchk="ok" data-id="' + esc(id) + '">Checked</button>' +
      '<button type="button" class="src-b fix' + (c.v === 'fix' ? ' on' : '') + '" data-srcchk="fix" data-id="' + esc(id) + '">Needs fix</button></div></div></div>';
  }
  function openDetail(id) { Promise.all([load(), /^pic-/.test(id) ? loadPics() : null]).then(function () { if (get(id) && window.openLibModal) openLibModal(detailHTML(id)); }); }

  // ---- the Sources screen ----
  function matches(id, s) {
    if (state.cat !== 'All' && s.c !== state.cat) return false;
    if (!state.q) return true;
    var q = state.q.toLowerCase();
    return (s.t + ' ' + s.p).toLowerCase().indexOf(q) >= 0 || (s.b || []).some(function (k) { return backLabel(k).toLowerCase().indexOf(q) === 0; });
  }
  function cardHTML(id, s) {
    var b = ordered(s.b);
    return '<button type="button" class="src-card" data-srcopen="' + esc(id) + '"><span class="src-top"><span class="src-cat">' + esc((s.c || '').toUpperCase()) + '</span>' + status(id) + '</span>' +
      '<b class="src-title">' + esc(s.t) + '</b><span class="src-pub">' + esc(s.p) + '</span>' +
      '<span class="src-backs">' + (b.length ? (s.c === 'Pictures' ? 'Shown in: ' : 'Backs: ') + esc(b.slice(0, 3).map(backLabel).join(' \u00b7 ')) + (b.length > 3 ? ' and ' + (b.length - 3) + ' more' : '') : 'Map and Timeline') + '</span></button>';
  }
  function render() {
    var w = document.getElementById('srcWrap'); if (!w) return;
    if (!REG || !PICS) { w.innerHTML = '<button type="button" class="mu-back" data-screen="more">\u2039 More</button><h2 class="st-title">Sources</h2><p class="st-hint">Loading\u2026</p>'; Promise.all([load(), loadPics()]).then(render); return; }
    var ids = allIds(), ch = checks();
    var nChecked = ids.filter(function (id) { return ch[id] && ch[id].v === 'ok'; }).length;
    var cats = CATS.filter(function (c) { return ids.some(function (id) { return get(id).c === c; }); });
    w.innerHTML = '<button type="button" class="mu-back" data-screen="more">\u2039 More</button><h2 class="st-title">Sources</h2>' +
      '<p class="st-hint mu-intro">Where the facts in Deep Dive, the library cards and the Glossary come from. Tap a source to see what it backs and open the original.</p>' +
      '<input type="search" class="wc-in src-q" id="srcQ" placeholder="Search sources, books or chapters" autocomplete="off" value="' + esc(state.q) + '">' +
      '<div class="lib-chips src-cats">' + ['All'].concat(cats).map(function (c) { return '<button type="button" class="lib-chip' + (c === state.cat ? ' here' : '') + '" data-srccat="' + c + '">' + c + '</button>'; }).join('') + '</div>' +
      '<p class="src-count"><span>' + ids.length.toLocaleString('en-US') + ' sources</span><span>' + nChecked + ' checked by you</span></p><div class="src-bar"><i style="width:' + (ids.length ? Math.max(nChecked ? 1 : 0, Math.round(nChecked / ids.length * 100)) : 0) + '%"></i></div>' +
      '<div id="srcList"></div>';
    list();
    var q = w.querySelector('#srcQ'), tm = null;
    q.addEventListener('input', function () { clearTimeout(tm); tm = setTimeout(function () { state.q = q.value.trim(); state.shown = 40; list(); }, 200); });
  }
  function list() {
    var el = document.getElementById('srcList'); if (!el) return;
    var ids = allIds().filter(function (id) { return matches(id, get(id)); });
    ids.sort(function (a, b) { var A = get(a), B = get(b); return (A.c === 'Pictures') - (B.c === 'Pictures') || (B.b || []).length - (A.b || []).length || A.t.localeCompare(B.t); });
    el.innerHTML = ids.length ? ids.slice(0, state.shown).map(function (id) { return cardHTML(id, get(id)); }).join('') +
      (ids.length > state.shown ? '<button type="button" class="lib-showmore" data-srcmore>Show ' + Math.min(40, ids.length - state.shown) + ' more of ' + (ids.length - state.shown) + '</button>' : '')
      : '<p class="st-hint">No sources match.</p>';
  }

  document.addEventListener('click', function (ev) {
    var nav = ev.target.closest('.src-all, #srcWrap .mu-back');
    if (nav) { if (window.closeLibModal) closeLibModal(); goToScreen(nav.dataset.screen); return; }
    var t = ev.target.closest('[data-srcopen],[data-srccat],[data-srcmore],[data-srcchk],[data-srcgo]'); if (!t) return;
    if (t.dataset.srcgo) { if (window.closeLibModal) closeLibModal(); openChapterTab(t.dataset.b, Number(t.dataset.c), 'context'); return; }
    if (t.dataset.srcopen) { ev.preventDefault(); openDetail(t.dataset.srcopen); }
    else if (t.dataset.srccat) { state.cat = t.dataset.srccat; state.shown = 40; render(); }
    else if (t.hasAttribute('data-srcmore')) { state.shown += 40; list(); }
    else if (t.dataset.srcchk) {
      var id = t.dataset.id, v = t.dataset.srcchk, cur = (checks()[id] || {}).v;
      setCheck(id, cur === v ? null : v);
      if (window.openLibModal) openLibModal(detailHTML(id));
      if (document.getElementById('srcList')) render();
    }
  });

  window.Src = { load: load, line: line, fill: fill, render: render, open: openDetail };
})();
