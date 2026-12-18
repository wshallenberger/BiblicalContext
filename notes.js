/* notes.js (r197) — Notes: sermon notes, study notes and thoughts, each of which can link to verses.
 *
 * Kept in this browser only (localStorage "vi_notebook_v1"): { v: 1, notes: [ { id, title, body, refs: ['john:3:16', 'acts:2:38-41', 'romans:8'], created, ts } ] }
 * The older chapter and verse notes (Chapter Deep Dive > Notes, localStorage "vi_notes_v1") are listed here too.
 * Notes linked to a verse show in the Verse Inspector (Notes.onSheet), with a pencil button there for a new note on that verse.
 * Saved > Download backup includes all notes (Notes.dump / Notes.merge).
 */
(function () {
  'use strict';
  var KEY = 'vi_notebook_v1';
  var mem = null, ok = true, view = 'list', cur = null, q = '', saveT = null, sheetCtx = null, curT = null, born = Date.now();
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  // ---------- storage ----------
  function load() {
    if (mem) return mem;
    try { mem = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { mem = {}; }
    if (!mem || typeof mem !== 'object' || !Array.isArray(mem.notes)) mem = { v: 1, notes: [] };
    return mem;
  }
  function persist() { try { localStorage.setItem(KEY, JSON.stringify(mem)); ok = true; } catch (e) { ok = false; } moreLine(); }
  function newId() { return 'nb' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function byId(id) { var l = load().notes; for (var i = 0; i < l.length; i++) if (l[i].id === id) return l[i]; return null; }
  function isEmpty(n) { return !String(n.title || '').trim() && !String(n.body || '').trim() && !(n.refs || []).length && !(n.ink || []).length && !(n.hand && window.Ink && Ink.has(n.hand) && !handEmpty(n.hand)); }
  function handEmpty(id) { try { var o = Ink.dump([id])[id]; return !o || !o.s || !o.s.length; } catch (e) { return true; } }

  // ---------- references ----------
  function bookName(slug) { try { return Bk.name(slug); } catch (e) { return slug; } }
  function refLabel(r) {
    var p = String(r).split(':'); if (p.length < 2) return r;
    return bookName(p[0]) + ' ' + p[1] + (p[2] ? ':' + p[2].replace('-', '–') : '');
  }
  function refOrder(r) { var p = String(r).split(':'); var v = p[2] ? parseInt(p[2], 10) : 0; return [Bk.order(p[0]), Number(p[1]), v]; }
  function sortRefs(a) { return a.slice().sort(function (x, y) { var a1 = refOrder(x), b1 = refOrder(y); return a1[0] - b1[0] || a1[1] - b1[1] || a1[2] - b1[2]; }); }
  var reCache = null;
  function refRe() {      // 'John 3:16', '1 Cor 13:4-7', 'Ps 23', 'Rom. 8:28'
    var key = Bk.slugs().join(',');
    if (reCache && reCache.k === key) return reCache.re;
    var map = {}, alts = [];
    Bk.list().forEach(function (b) {
      [b.name, b.short].concat(b.abbr || []).forEach(function (n) { if (!n) return; n = String(n); map[n.toLowerCase().replace(/\s+/g, ' ')] = b.slug; alts.push(n); });
    });
    if (Bk.has('psalms')) { map.psalm = 'psalms'; alts.push('Psalm'); }
    if (Bk.has('song-of-solomon')) { map['song of songs'] = 'song-of-solomon'; alts.push('Song of Songs'); }
    alts = alts.filter(function (a, i) { return alts.indexOf(a) === i; }).sort(function (a, b) { return b.length - a.length; });
    var re = new RegExp('(?:^|[^A-Za-z0-9])(' + alts.map(function (a) { return a.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '\\s*'); }).join('|') + ')\\.?\\s*(\\d{1,3})(?:\\s*[:.]\\s*(\\d{1,3})(?:\\s*[-–]\\s*(\\d{1,3}))?)?(?![\\d:])', 'gi');
    reCache = { k: key, re: re, map: map };
    return re;
  }
  function slugFor(name) { refRe(); return reCache.map[String(name).toLowerCase().replace(/\s+/g, ' ')] || Bk.slugOf(name) || ''; }
  function findRefs(text) {     // every reference written in a piece of text, as keys
    var re = refRe(), out = [], m; re.lastIndex = 0;
    while ((m = re.exec(String(text || '')))) {
      var s = slugFor(m[1]); if (!s) continue;
      var c = Number(m[2]); if (!c || c > (Bk.chapters(s) || 150)) continue;
      var k = s + ':' + c + (m[3] ? ':' + Number(m[3]) + (m[4] && Number(m[4]) > Number(m[3]) ? '-' + Number(m[4]) : '') : '');
      if (out.indexOf(k) < 0) out.push(k);
    }
    return out;
  }
  // r210: every reference written in the note is linked. Only ones written with a capital (John 3:16, not 'mark 2')
  // and on one line count, so ordinary words don't turn into links.
  function refSpans(text) {
    var re = refRe(), out = [], m, t = String(text || ''); re.lastIndex = 0;
    while ((m = re.exec(t))) {
      var lead = m[0].search(/[A-Za-z0-9]/), first = m[0].charAt(lead);
      if (/\n/.test(m[0].slice(lead))) { re.lastIndex = m.index + lead + 1; continue; }
      if (!/[A-Z0-9]/.test(first)) continue;
      var sl = slugFor(m[1]); if (!sl) continue;
      var c = Number(m[2]); if (!c || c > (Bk.chapters(sl) || 150)) continue;
      var k = sl + ':' + c + (m[3] ? ':' + Number(m[3]) + (m[4] && Number(m[4]) > Number(m[3]) ? '-' + Number(m[4]) : '') : '');
      out.push({ s: m.index + lead, e: m.index + m[0].length, k: k });
    }
    return out;
  }
  function bodyRefs(text) { var o = []; refSpans(text).forEach(function (x) { if (o.indexOf(x.k) < 0) o.push(x.k); }); return o; }
  function covers(ref, b, c, v) {      // does a link cover this verse? (a whole-chapter link counts too)
    var p = String(ref).split(':'); if (p[0] !== b || Number(p[1]) !== Number(c)) return false;
    if (!p[2]) return true;
    var r = p[2].split('-'), a = Number(r[0]), z = Number(r[1] || r[0]);
    return v >= a && v <= z;
  }
  function openRef(ref) {      // opens Read there; a verse or range stays lightly highlighted until the chapter changes
    var p = String(ref).split(':'), r = p[2] ? p[2].split('-') : null, a = r ? parseInt(r[0], 10) : 1, z = r ? parseInt(r[1] || r[0], 10) : 0;
    try {
      var go = openPassage(p[0], Number(p[1]), a);
      if (r) Promise.resolve(go).then(function () { setTimeout(function () {
        clearHl();
        for (var v = a; v <= z; v++) { var el = document.querySelector('#verseList .verse[data-verse="' + v + '"]'); if (el) el.classList.add('nt-hl'); }
      }, 120); });
    } catch (e) {}
  }
  function clearHl() { Array.prototype.forEach.call(document.querySelectorAll('#verseList .verse.nt-hl'), function (el) { el.classList.remove('nt-hl'); }); }

  // ---------- notes ----------
  function create(refs, title, body, tpl) {
    var n = { id: newId(), title: title || '', body: body || '', refs: refs || [], created: Date.now(), ts: Date.now() };
    if (tpl) n.tpl = tpl;
    load().notes.unshift(n); persist();
    return n;
  }
  function touch(n) { n.ts = Date.now(); }
  function remove(id) { var m = load(), l = m.notes; for (var i = 0; i < l.length; i++) if (l[i].id === id) { (l[i].ink || []).forEach(function (k) { if (window.Ink) Ink.remove(k); }); if (l[i].hand && window.Ink) Ink.remove(l[i].hand); l.splice(i, 1); break; } if (m.pin === id) unpinQuiet(); persist(); pill(); }
  function sorted() {
    var pid = load().pin;
    return load().notes.slice().sort(function (a, b) { return (b.id === pid) - (a.id === pid) || (b.ts || 0) - (a.ts || 0); });
  }
  function dateOf(ts) {
    try {
      var d = new Date(ts), now = new Date();
      var same = d.toDateString() === now.toDateString();
      return same ? d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }) : d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: d.getFullYear() === now.getFullYear() ? undefined : 'numeric' });
    } catch (e) { return ''; }
  }
  function snippet(n, len) { var t = String(n.body || '').replace(/\s+/g, ' ').trim(); return t.length > len ? t.slice(0, len - 1) + '…' : t; }
  function titleOf(n) { var t = String(n.title || '').trim(); if (t) return t;
    var tp = n.tpl && tplById(n.tpl); if (tp) { try { return (tp.name || 'Note') + ' · ' + new Date(n.created).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }); } catch (e) {} } var b = String(n.body || '').trim().split('\n')[0]; return b ? (b.length > 60 ? b.slice(0, 59) + '…' : b) : 'Untitled note'; }

  // ---------- the older chapter and verse notes ----------
  function oldNotes() {
    var all = {}; try { all = (typeof notesLoad === 'function' ? notesLoad() : JSON.parse(localStorage.getItem('vi_notes_v1') || '{}')) || {}; } catch (e) {}
    return Object.keys(all).filter(function (k) { var r = all[k]; return r && ((r.c && r.c.trim()) || (r.v && r.v.length)); })
      .sort(function (a, b) { var x = a.split(':'), y = b.split(':'); return Bk.order(x[0]) - Bk.order(y[0]) || Number(x[1]) - Number(y[1]); })
      .map(function (k) { return { k: k, r: all[k] }; });
  }

  // ---------- templates ----------
  // Built-in templates can be edited or hidden; your own can be added. '{date}' becomes today's date.
  var BUILTIN = [
    { id: 'sermon', name: 'Sermon', title: '', pin: true, body: 'Date: {date}\nLocation: \nSpeaker: \n\n' },
    { id: 'study', name: 'Bible study', title: '', pin: true, body: 'Date: {date}\nPassage: \n\nWhat it says\n\nWhat it means\n\nHow it applies\n\nQuestions\n' }
  ];
  function tplList() {
    var m = load(), own = Array.isArray(m.tpls) ? m.tpls : [], hide = Array.isArray(m.tplHide) ? m.tplHide : [], out = [];
    BUILTIN.forEach(function (b) { if (hide.indexOf(b.id) >= 0) return; var o = null; own.forEach(function (t) { if (t.id === b.id) o = t; }); out.push(Object.assign({}, b, o || {}, { builtin: true, edited: !!o })); });
    own.forEach(function (t) { if (!BUILTIN.some(function (b) { return b.id === t.id; })) out.push(Object.assign({}, t)); });
    return out;
  }
  function tplById(id) { var l = tplList(); for (var i = 0; i < l.length; i++) if (l[i].id === id) return l[i]; return null; }
  function tplSave(t) {     // stores your version of a template (a built-in one too)
    var m = load(); if (!Array.isArray(m.tpls)) m.tpls = [];
    var rec = { id: t.id, name: String(t.name || '').slice(0, 80), title: String(t.title || '').slice(0, 200), body: String(t.body || '').slice(0, 20000), pin: !!t.pin, ts: Date.now() };
    for (var i = 0; i < m.tpls.length; i++) if (m.tpls[i].id === t.id) { m.tpls[i] = rec; persist(); return; }
    m.tpls.push(rec); persist();
  }
  function tplRemove(id) {
    var m = load(); m.tpls = (m.tpls || []).filter(function (t) { return t.id !== id; });
    if (BUILTIN.some(function (b) { return b.id === id; })) { m.tplHide = (m.tplHide || []).filter(function (x) { return x !== id; }); m.tplHide.push(id); }
    persist();
  }
  function tplReset(id) { var m = load(); m.tpls = (m.tpls || []).filter(function (t) { return t.id !== id; }); m.tplHide = (m.tplHide || []).filter(function (x) { return x !== id; }); persist(); }
  function today() { try { return new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }); } catch (e) { return new Date().toDateString(); } }
  function fill(s) { return String(s || '').replace(/\{date\}/g, today()); }
  function fromTpl(id) {
    var t = id && tplById(id), n = t ? create([], fill(t.title), fill(t.body), t.id) : create([]);
    if (t && t.pin) pin(n.id);
    return n;
  }

  // ---------- "Keep open": one note follows you while you read ----------
  // Verses you open in Read show up faded in that note; tap ✓ to link one, × to skip it.
  function pinned() { var m = load(); return m.pin && byId(m.pin) ? byId(m.pin) : null; }
  function pin(id) { var m = load(); m.pin = id; m.sug = []; m.dis = []; m.pinAt = Date.now(); persist(); pill(); }
  function unpinQuiet() { var m = load(); m.pin = null; m.sug = []; m.dis = []; }
  function unpin() { unpinQuiet(); persist(); pill(); }
  function suggest(ref) {
    var n = pinned(); if (!n) return;
    var m = load(); m.sug = m.sug || []; m.dis = m.dis || [];
    if ((n.refs || []).indexOf(ref) >= 0 || m.dis.indexOf(ref) >= 0) return;
    var p = ref.split(':');
    if (p[2] && (n.refs || []).some(function (r) { return covers(r, p[0], p[1], Number(p[2])); })) return;   // already covered by a link
    if (!p[2] && (n.refs || []).some(function (r) { return r.indexOf(ref + ':') === 0; })) return;              // a verse from this chapter is linked
    if (p[2]) m.sug = m.sug.filter(function (r) { return r !== p[0] + ':' + p[1]; });   // a verse replaces its chapter
    else if (m.sug.some(function (r) { return r.indexOf(ref + ':') === 0; })) return;  // already have a verse from it
    m.sug = [ref].concat(m.sug.filter(function (r) { return r !== ref; })).slice(0, 12);
    persist(); pill(); paintPend();
  }
  function pendHTML(n) {
    var m = load(), list = (m.sug || []).filter(function (r) { return (n.refs || []).indexOf(r) < 0; });
    return '<div class="nt-pend" id="ntPend"><p class="nt-ph">From your reading</p>' +
      (list.length ? '<div class="nt-pends">' + list.map(function (r) {
        return '<span class="nt-pc"><button type="button" class="lb" data-open="' + esc(r) + '">' + esc(refLabel(r)) + '</button><button type="button" class="ok" data-ok="' + esc(r) + '" aria-label="Add ' + esc(refLabel(r)) + '">✓</button><button type="button" class="no" data-no="' + esc(r) + '" aria-label="Skip ' + esc(refLabel(r)) + '">×</button></span>';
      }).join('') + '</div>' : '<p class="nt-pe">Chapters and verses you open in Read will show up here. Tap ✓ to add one to this note.</p>') + '</div>';
  }
  function paintPend() { var n = cur && byId(cur); if (n && n.id === load().pin) paintBody(); }
  var ICON_HAND = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 17c3-4 5-9 7-9s-1 8 1 8 3-5 5-5-1 5 1 5 2-2 4-3"/></svg>';
  var ICON_GEAR = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>';
  var ICON_PIN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 4h6l-1 6 4 3v2H6v-2l4-3z"/><path d="M12 15v6"/></svg>';
  function notesShowing() {
    var el = $('screen-notes'); if (!el) return false;
    try { if (window.NDock && NDock.visible()) return true; } catch (e) {}
    try { if (window.Split && Split.on()) { var S = Split.state(); if (S.l === 'notes' || S.r === 'notes') return true; } } catch (e) {}
    return typeof currentScreen !== 'undefined' && currentScreen === 'notes';
  }
  function pill() {
    var b = $('ntPill'), n = pinned(); if (!b) return;
    if (!n || notesShowing()) { b.hidden = true; return; }
    var k = (load().sug || []).filter(function (r) { return (n.refs || []).indexOf(r) < 0; }).length;
    b.querySelector('.t').textContent = titleOf(n);
    var c = b.querySelector('.n'); c.textContent = k ? '+' + k : ''; c.hidden = !k;
    b.setAttribute('aria-label', 'Open your note ' + titleOf(n) + (k ? ', ' + k + ' verses to add' : ''));
    b.hidden = false; placePill();
  }
  function placePill() {
    var b = $('ntPill'), ph = document.querySelector('.phone'), nav = document.querySelector('.bottom-nav .nav-btn') || document.querySelector('.bottom-nav');
    if (!b || !ph || !nav) return;
    var pr = ph.getBoundingClientRect(), nr = nav.getBoundingClientRect();
    b.style.bottom = Math.max(70, Math.round(pr.bottom - nr.top + 10)) + 'px';
  }
  function makePill() {
    if ($('ntPill')) return;
    var ph = document.querySelector('.phone'); if (!ph) return;
    var b = document.createElement('div'); b.id = 'ntPill'; b.className = 'nt-pill'; b.hidden = true;
    b.innerHTML = '<button type="button" class="go">' + ICON.note + '<span class="t"></span><b class="n" hidden></b></button><button type="button" class="x" aria-label="Stop keeping this note open">×</button>';
    ph.appendChild(b);
    b.querySelector('.go').addEventListener('click', function () { var n = pinned(); if (n) goNotes(n.id); });
    b.querySelector('.x').addEventListener('click', function () { unpin(); });
    window.addEventListener('resize', function () { if (!b.hidden) placePill(); });
    var sc = $('screen-notes');
    if (sc && window.MutationObserver) new MutationObserver(function () { pill(); }).observe(sc, { attributes: true, attributeFilter: ['class'] });
    document.addEventListener('click', function (e) { if (e.target.closest('.nav-btn, .split-menu, .more-row, [data-screen]')) setTimeout(pill, 60); }, true);
  }
  document.addEventListener('vi-chapter', function () {
    clearHl();
    if (Date.now() - born < 2500) return;     // the chapter the app reopens at start-up is not something you just looked up
    try { if (currentBook && currentChapterNum) suggest(currentBook + ':' + currentChapterNum); } catch (e) {}
  });

  // ---------- the Notes screen ----------
  var ICON = {
    plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
    link: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/></svg>',
    search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/></svg>',
    note: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M5 4h10l4 4v12H5z"/><path d="M15 4v4h4M8 12h8M8 16h6"/></svg>'
  };
  function chips(refs, x) {
    return sortRefs(refs || []).map(function (r) { return '<span class="nt-chip" data-ref="' + esc(r) + '"><button type="button" data-open="' + esc(r) + '">' + esc(refLabel(r)) + '</button>' + (x ? '<button type="button" class="nt-x" data-unlink="' + esc(r) + '" aria-label="Unlink ' + esc(refLabel(r)) + '">×</button>' : '') + '</span>'; }).join('');
  }
  function listHTML() {
    var all = sorted(), ql = q.trim().toLowerCase();
    var list = ql ? all.filter(function (n) { return (n.title + ' ' + n.body + ' ' + (n.refs || []).map(refLabel).join(' ')).toLowerCase().indexOf(ql) >= 0; }) : all;
    var old = oldNotes();
    return '<h2 class="st-title">Notes</h2>' +
      '<p class="nt-lead">Sermon notes, study notes and your own thoughts. Link a note to verses and it shows up when you tap those verses.</p>' +
      '<div class="nt-bar"><button type="button" class="nt-new" data-new>' + ICON.plus + 'New note</button>' +
      (all.length > 3 ? '<label class="nt-search">' + ICON.search + '<input type="search" id="ntQ" placeholder="Search your notes" value="' + esc(q) + '"></label>' : '') + '</div>' +
      (list.length ? '<div class="nt-list">' + list.map(function (n) {
        var tp = n.tpl && tplById(n.tpl), pn = n.id === load().pin;
        return '<button type="button" class="nt-card' + (pn ? ' pinned' : '') + '" data-id="' + n.id + '"><b>' + esc(titleOf(n)) + '</b><i>' + (pn ? '<em class="nt-kept">' + ICON_PIN + 'Kept open</em>' : '') + esc((tp ? tp.name + ' · ' : '') + dateOf(n.ts)) + '</i>' +
          (snippet(n, 140) && String(n.title || '').trim() ? '<span class="nt-snip">' + esc(snippet(n, 140)) + '</span>' : '') +
          (inkCount(n) ? '<span class="nt-inkt">' + ICON_INK + (inkCount(n) === 1 ? '1 drawing' : inkCount(n) + ' drawings') + '</span>' : '') +
          ((n.refs || []).length ? '<span class="nt-refs">' + ICON.link + esc(sortRefs(n.refs).slice(0, 4).map(refLabel).join(' · ') + (n.refs.length > 4 ? ' +' + (n.refs.length - 4) : '')) + '</span>' : '') + '</button>';
      }).join('') + '</div>'
        : '<div class="nt-empty">' + ICON.note + '<p>' + (ql ? 'No notes match “' + esc(q) + '”.' : 'No notes yet. Tap <b>New note</b> to start one, or tap the pencil on any verse to write a note about it.') + '</p></div>') +
      (old.length ? '<p class="nt-sec">On chapters and verses</p><p class="nt-lead sm">Notes written in a Chapter Deep Dive. Tap one to open it there.</p><div class="nt-list">' + old.map(function (o) {
        var r = o.r, nv = (r.v || []).length, bits = [];
        if (r.c && r.c.trim()) bits.push('chapter note'); if (nv) bits.push(nv + (nv === 1 ? ' verse note' : ' verse notes'));
        var p = o.k.split(':'), snip = (r.c && r.c.trim()) || (r.v && r.v[0] && r.v[0].t) || '';
        return '<button type="button" class="nt-card old" data-old="' + esc(o.k) + '"><b>' + esc(bookName(p[0]) + ' ' + p[1]) + '</b><i>' + esc(bits.join(', ')) + '</i><span class="nt-snip">' + esc(snip.length > 120 ? snip.slice(0, 119) + '…' : snip) + '</span></button>';
      }).join('') + '</div>' : '') +
      (ok ? '' : '<p class="nt-warn">This browser is not letting the app save right now, so new notes may be lost. Download a backup from Saved.</p>') +
      '<button type="button" class="nt-tplink" data-tpls>Note templates ›</button>' +
      '<p class="nt-foot">Notes stay on this device. To keep them safe or move them, use More › Backup and restore.</p>';
  }
  var ICON_INK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20l4-1 11-11-3-3L5 16z"/><path d="M14 6l3 3"/><path d="M13 20h7"/></svg>';
  function inkCount(n) { return (n.ink || []).length; }
  function editHTML(n) {
    var pn = n.id === load().pin;
    return '<div class="nt-ehead"><button type="button" class="nt-back" data-back>‹ Notes</button><span class="nt-st" id="ntSt">' + (ok ? 'Saved' : 'Not saved') + '</span>' +
      '<button type="button" class="nt-pin' + (pn ? ' on' : '') + '" data-pin aria-pressed="' + pn + '">' + ICON_PIN + (pn ? 'Kept open' : 'Keep open') + '</button>' +
      '<button type="button" class="nt-handbtn' + (writeId === n.id ? ' on' : '') + '" data-hand aria-pressed="' + (writeId === n.id) + '" aria-label="Write by hand" title="Write by hand">' + ICON_HAND + '</button>' +
      '<button type="button" class="nt-gear" data-ntstyle aria-label="Note font, size and color" title="Note font, size and color">' + ICON_GEAR + '</button>' +
      '<button type="button" class="nt-del" data-del>Delete</button></div>' +
      '<input class="nt-title" id="ntTitle" placeholder="Title" value="' + esc(n.title) + '" aria-label="Title">' +
      '<p class="nt-meta">' + esc('Started ' + dateOf(n.created) + (n.ts !== n.created ? ' · edited ' + dateOf(n.ts) : '')) + '</p>' +
      '<div class="nt-handbar" id="ntHandBar" hidden></div>' +
      '<div class="nt-page' + (writeId === n.id ? ' writing' : '') + '" id="ntPage">' +
      '<div class="nt-bw" id="ntBw"><div class="nt-mir" id="ntMir" aria-hidden="true"></div>' +
        '<textarea class="nt-body" id="ntBody" placeholder="Write here, or tap the pen to write by hand. Any verse you write, like Romans 2:4, is linked to this note." aria-label="Note">' + esc(n.body) + '</textarea>' +
        '<div class="nt-ghost" id="ntGhost" hidden></div></div>' +
      '<div class="nt-handpad"><canvas aria-label="Handwriting on this note"></canvas></div></div>' +
      (n.ink || []).map(function (id) { return '<div class="ink" data-ink="' + esc(id) + '"></div>'; }).join('') +
      '<button type="button" class="nt-newbtm" data-new>' + ICON.plus + 'New note</button>' +
      '<div class="nt-tools"><button type="button" data-copy>Copy as text</button><button type="button" data-astpl>Save as a template</button></div>' +
      (pn ? '' : '<p class="nt-pinhelp">Tap <b>Keep open</b> while you follow along in a sermon or study. A button to get back here stays on screen, and verses you open in Read show up faded in it. Tap one to add it.</p>');
  }

  // template chooser and editor
  function newHTML() {
    var l = tplList();
    return '<div class="nt-ehead"><button type="button" class="nt-back" data-back>‹ Notes</button></div><h2 class="st-title">New note</h2>' +
      '<div class="nt-list"><button type="button" class="nt-card" data-from=""><b>Blank note</b></button>' +
      l.map(function (t) { return '<button type="button" class="nt-card" data-from="' + esc(t.id) + '"><b>' + esc(t.name || 'Untitled template') + '</b>' + (t.pin ? '<i><em class="nt-kept">' + ICON_PIN + 'Kept open</em></i>' : '') + '<span class="nt-snip">' + esc(fill(t.body).replace(/\s*\n\s*/g, ' · ').replace(/ · $/, '').slice(0, 140)) + '</span></button>'; }).join('') +
      '</div><button type="button" class="nt-tplink" data-tpls>Edit templates ›</button>';
  }
  function tplsHTML() {
    var l = tplList(), hid = (load().tplHide || []).length;
    return '<div class="nt-ehead"><button type="button" class="nt-back" data-back>‹ Notes</button></div><h2 class="st-title">Note templates</h2>' +
      '<p class="nt-lead">A template is a ready-made start for a note. Write <b>{date}</b> where today\u2019s date should go.</p>' +
      '<div class="nt-bar"><button type="button" class="nt-new" data-newtpl>' + ICON.plus + 'New template</button></div>' +
      '<div class="nt-list">' + l.map(function (t) { return '<button type="button" class="nt-card" data-tpl="' + esc(t.id) + '"><b>' + esc(t.name || 'Untitled template') + '</b><i>' + (t.builtin ? (t.edited ? 'Built in · edited' : 'Built in') : 'Yours') + '</i><span class="nt-snip">' + esc(String(t.body).replace(/\s*\n\s*/g, ' · ').slice(0, 120)) + '</span></button>'; }).join('') + '</div>' +
      (hid ? '<button type="button" class="nt-tplink" data-unhide>Bring back the built-in templates</button>' : '');
  }
  function tplHTML(t) {
    return '<div class="nt-ehead"><button type="button" class="nt-back" data-back>‹ Templates</button><span class="nt-st" id="ntSt">Saved</span>' +
      (t.builtin && t.edited ? '<button type="button" class="nt-del" data-treset>Reset</button>' : '') + '<button type="button" class="nt-del" data-tdel>' + (t.builtin ? 'Hide' : 'Delete') + '</button></div>' +
      '<input class="nt-title" id="tpName" placeholder="Template name" value="' + esc(t.name) + '" aria-label="Template name">' +
      '<label class="nt-fl">Note title <input id="tpTitle" placeholder="Leave blank to type one each time" value="' + esc(t.title) + '"></label>' +
      '<label class="nt-chk"><input type="checkbox" id="tpPin"' + (t.pin ? ' checked' : '') + '> Keep new notes from this template open, so verses you read show up in them</label>' +
      '<textarea class="nt-body" id="tpBody" aria-label="Template text">' + esc(t.body) + '</textarea>' +
      '<p class="nt-pinhelp"><b>{date}</b> becomes the date the note is started, like ' + esc(today()) + '.</p>';
  }
  function hereRefs() {     // what the reader has open right now
    var out = [];
    try {
      if (sheetCtx) out.push(sheetCtx.b + ':' + sheetCtx.c + ':' + sheetCtx.v);
      if (typeof currentBook !== 'undefined' && currentBook && currentChapterNum) out.push(currentBook + ':' + currentChapterNum);
    } catch (e) {}
    return out.filter(function (r, i) { return out.indexOf(r) === i; });
  }
  function render() {
    var w = $('ntWrap'); if (!w) return;
    if (view === 'edit' && cur && byId(cur)) { if (writeId && writeId !== cur) writeId = null; migrate(byId(cur)); w.innerHTML = editHTML(byId(cur)); grow(); paintBody(); if (window.Ink) { Ink.mountAll(w); mountHand(byId(cur)); } }
    else if (view === 'new') w.innerHTML = newHTML();
    else if (view === 'tpls') w.innerHTML = tplsHTML();
    else if (view === 'tpl' && curT && tplById(curT)) { w.innerHTML = tplHTML(tplById(curT)); grow('tpBody'); }
    else { view = 'list'; cur = null; w.innerHTML = listHTML(); }
    pill();
  }
  // ---------- r210: verses live in the note text ----------
  // Links made before r210 that the text doesn't mention are written at the end of the note once, so nothing is lost.
  function migrate(n) {
    var inText = bodyRefs(n.body), miss = (n.refs || []).filter(function (r) { return inText.indexOf(r) < 0; });
    if (!miss.length) return;
    var b = String(n.body || '');
    n.body = (b.trim() ? b.replace(/\s*$/, '') + '\n\n' : '') + sortRefs(miss).map(refLabel).join(' · ') + '\n';
    n.refs = bodyRefs(n.body); persist();
  }
  function syncRefs(n) {
    var r = bodyRefs(n.body), same = r.length === (n.refs || []).length && r.every(function (x) { return n.refs.indexOf(x) >= 0; });
    n.refs = r;
    if (n.id === load().pin) { var m = load(); m.sug = (m.sug || []).filter(function (x) { return r.indexOf(x) < 0; }); }
    if (!same) { try { paintSheet(); } catch (e) {} pill(); }
  }
  var skip = [], lastPos = null;
  function ghostRefs(n) {     // faded verses to add: what you read while the note is kept open, otherwise what Read has open now
    var have = bodyRefs(n.body), m = load();
    var src = n.id === m.pin ? (m.sug || []) : hereRefs();
    return src.filter(function (r) {
      if (have.indexOf(r) >= 0 || skip.indexOf(r) >= 0) return false;
      var p = r.split(':');
      return !have.some(function (h) { return p[2] ? covers(h, p[0], p[1], Number(p[2])) : h.indexOf(r + ':') === 0; });
    }).slice(0, 3);
  }
  function paintBody(typing) {     // while you type, only the highlights update; the faded verses come back when you pause
    if (typing && typing.type) typing = false;
    var t = $('ntBody'), mir = $('ntMir'), gh = $('ntGhost'), n = cur && byId(cur); if (!t || !mir || !n) return;
    var txt = t.value, focused = document.activeElement === t;
    var pos = focused ? t.selectionEnd : (lastPos == null ? txt.length : Math.min(lastPos, txt.length)); if (focused) lastPos = pos;
    var sp = refSpans(txt), h = '', at = 0, inRef = null, near = nearRef(txt, pos, sp);
    sp.forEach(function (x) {
      if (focused && pos >= x.s && pos <= x.e) inRef = x;
      h += piece(at, x.s) + '<mark>' + piece(x.s, x.e) + '</mark>'; at = x.e;
    });
    h += piece(at, txt.length) + '\u200b';
    function piece(a, b) {      // escaped text from a to b, with the caret marker dropped in where the cursor is
      if (pos >= a && pos < b) return esc(txt.slice(a, pos)) + '<i class="nt-cm"></i>' + esc(txt.slice(pos, b));
      if (pos === b && b === txt.length && a <= b) return esc(txt.slice(a, b)) + '<i class="nt-cm"></i>';
      return esc(txt.slice(a, b));
    }
    mir.innerHTML = h;
    var list = ghostRefs(n), bits = '';
    if (inRef) bits += '<button type="button" class="ng-open" data-open="' + esc(inRef.k) + '">Open ' + esc(refLabel(inRef.k)) + ' \u203a</button>';
    if (near && vtextOk(near, txt)) bits += '<button type="button" class="ng-open ng-vt" data-vtext="' + esc(near.k) + '" data-at="' + near.e + '">+ Verse text</button>';
    bits += list.map(function (r) { return '<span class="ng-s"><button type="button" class="ng-add" data-ins="' + esc(r) + '">+ ' + esc(refLabel(r)) + '</button>' + (String(r).split(':')[2] ? '<button type="button" class="ng-add ng-wt" data-inst="' + esc(r) + '" title="Add it with the words of the verse">+ text</button>' : '') + '<button type="button" class="ng-x" data-no="' + esc(r) + '" aria-label="Not this one">\u00d7</button></span>'; }).join('');
    if (!bits || typing === true) { gh.hidden = true; gh.innerHTML = ''; gh._bits = ''; return; }
    if (gh._bits !== bits) { gh.innerHTML = bits; gh._bits = bits; }      // r237: the same buttons stay, so a click that is being pressed still lands
    gh.hidden = false;
    var cm = mir.querySelector('.nt-cm'), lh = parseFloat(getComputedStyle(t).lineHeight) || 26;
    var top = (cm ? cm.offsetTop : t.offsetHeight - 50) + lh + 2, w = $('ntBw').clientWidth, gw = gh.offsetWidth;
    var left = Math.max(10, Math.min((cm ? cm.offsetLeft : 15) - 4, w - gw - 10));
    gh.style.top = top + 'px'; gh.style.left = left + 'px';
  }
  // r236/r237: the words of a verse go into a note from "+ Verse text" (cursor in a reference, just after it on the same line,
  // or on the empty line under it) or from "+ text" on a faded verse. A verse added just after another one from the same
  // chapter joins it as a range (Romans 9:5 then 9:6 makes Romans 9:5-6); one added on a line of its own is written in full.
  var vcache = {};
  function chapterVerses(k, cb) {      // the BSB verses of a chapter, fetched once
    var p = String(k).split(':'), ck = p[0] + ':' + p[1];
    if (vcache[ck]) { cb(vcache[ck]); return; }
    fetch('data/' + p[0] + '/' + p[1] + '.json').then(function (r) { return r.json(); }).then(function (d) { vcache[ck] = d.verses || []; cb(vcache[ck]); })
      .catch(function () { status('Could not load that verse'); });
  }
  function rangeOf(k) { var p = String(k).split(':'); if (!p[2]) return null; var ab = p[2].split('-'); return [Number(ab[0]), Number(ab[1] || ab[0])]; }
  function wordsFor(k, vs) {
    var r = rangeOf(k); if (!r) return '';
    return vs.filter(function (v) { return v.num >= r[0] && v.num <= r[1]; })
      .map(function (v) { return (r[1] > r[0] ? v.num + ' ' : '') + String(v.text).trim(); }).join(' ');
  }
  function nearRef(txt, pos, sp) {     // the reference the cursor is in, just after (same line), or on the empty line under
    var i, x;
    for (i = 0; i < sp.length; i++) { x = sp[i]; if (pos >= x.s && pos <= x.e) return x; }
    for (i = sp.length - 1; i >= 0; i--) { x = sp[i]; if (x.e <= pos) { if (/^[ \t,;]*$/.test(txt.slice(x.e, pos))) return x; break; } }
    var ls = txt.lastIndexOf('\n', pos - 1) + 1, le = txt.indexOf('\n', pos); if (le < 0) le = txt.length;
    if (ls === 0 || /\S/.test(txt.slice(ls, le))) return null;
    for (i = sp.length - 1; i >= 0; i--) { x = sp[i]; if (x.e <= ls - 1) return /^[ \t,;]*$/.test(txt.slice(x.e, ls - 1)) ? x : null; }
    return null;
  }
  function vtextOk(x, txt) {
    var r = rangeOf(x.k); if (!r || r[1] - r[0] > 11) return false;     // a whole chapter, or a long passage, is too much
    var p = String(x.k).split(':'), vs = vcache[p[0] + ':' + p[1]];
    if (!vs) { chapterVerses(x.k, function () {}); return true; }
    var w = wordsFor(x.k, vs); if (!w) return false;
    return txt.slice(x.e).replace(/^[ \t]*\n/, '').indexOf(w.slice(0, 40)) !== 0;   // not again once the words are under it
  }
  function addVerseText(k, at) {
    chapterVerses(k, function (vs) {
      var words = wordsFor(k, vs); if (!words) return;
      var t = $('ntBody'), n = cur && byId(cur); if (!t || !n) return;
      var val = t.value; at = Math.min(Number(at), val.length);
      var after = val.slice(at).replace(/^[ \t,;]+(?=\n|$)/, ''), add = '\n' + words + (/^\n/.test(after) ? '' : '\n');
      after = after.replace(/^[ \t]+/, ''); t.value = val.slice(0, at) + add + after; lastPos = at + add.length + (/^\n/.test(after) ? 1 : 0);   // the cursor goes to the line under the words
      try { t.focus({ preventScroll: true }); t.setSelectionRange(lastPos, lastPos); } catch (e) {}
      grow(); saveNow(); paintBody();
    });
  }
  function insertRef(r, withText) {
    var t = $('ntBody'), n = cur && byId(cur); if (!t || !n) return;
    var v = t.value, p = lastPos == null ? v.length : Math.min(lastPos, v.length);
    var sp = refSpans(v), prev = null, i;
    for (i = sp.length - 1; i >= 0; i--) if (sp[i].e <= p) { if (/^[ \t,;]*$/.test(v.slice(sp[i].e, p))) prev = sp[i]; break; }
    var a = rangeOf(r), pk = prev && String(prev.k).split(':'), rk = String(r).split(':'), b = prev && rangeOf(prev.k);
    if (!withText && prev && a && b && pk[0] === rk[0] && pk[1] === rk[1] && a[0] <= b[1] + 1 && a[1] >= b[0] - 1) {
      // just after a verse from the same chapter, and next to it: one range (Romans 9:5 + 9:6 = Romans 9:5-6)
      var lo = Math.min(a[0], b[0]), hi = Math.max(a[1], b[1]), old = v.slice(prev.s, prev.e);
      var m = old.match(/^([\s\S]*?\d+\s*[:.]\s*)\d+(?:\s*[-–]\s*\d+)?$/);
      var rep = (m ? m[1] : refLabel(rk[0] + ':' + rk[1]) + ':') + lo + (hi > lo ? '-' + hi : '');
      t.value = v.slice(0, prev.s) + rep + v.slice(prev.e); lastPos = p + rep.length - old.length;
    } else {
      var lab = refLabel(r), add, cut = prev && !withText ? prev.e : p;      // next to a reference: '; ' between them
      var before = v.slice(0, cut), rest = v.slice(p);
      if (withText) add = (before && !/\n\s*$/.test(before) ? '\n' : '') + lab;                  // a line of its own, words under it
      else add = (prev ? '; ' : (before && !/\s$/.test(before) ? ' ' : '')) + lab + (/^\s/.test(rest) ? '' : ' ');
      t.value = before + add + rest; lastPos = cut + add.length;
      if (withText) { var e2 = lastPos; try { t.focus({ preventScroll: true }); } catch (x) {} grow(); saveNow(); addVerseText(r, e2); return; }
    }
    try { t.focus({ preventScroll: true }); t.setSelectionRange(lastPos, lastPos); } catch (e) {}
    grow(); saveNow(); paintBody();
  }
  function grow(id) { var t = $(id || 'ntBody'); if (!t) return; t.style.height = 'auto'; t.style.height = Math.max(260, t.scrollHeight + 4) + 'px'; }
  function open(id) { if (writeId && writeId !== id) handOff(); view = 'edit'; cur = id; render(); var w = $('ntWrap'); if (w) w.scrollTop = 0; }
  function closeEdit() {
    if (writeId) handOff();
    var n = cur && byId(cur); if (n && isEmpty(n)) remove(n.id);
    view = 'list'; cur = null; render();
  }
  function go(v) { view = v; render(); var w = $('ntWrap'); if (w) w.scrollTop = 0; }
  var tplT = null;
  function tplSaveSoon() {
    status('Saving…'); clearTimeout(tplT);
    tplT = setTimeout(tplSaveNow, 400);
  }
  function tplSaveNow() {
    clearTimeout(tplT); tplT = null; if (!curT) return;
    var nm = $('tpName'), ti = $('tpTitle'), bo = $('tpBody'), pi = $('tpPin'); if (!nm) return;
    tplSave({ id: curT, name: nm.value, title: ti.value, body: bo.value, pin: pi.checked }); status(ok ? 'Saved' : 'Not saved');
  }
  function status(t) { var s = $('ntSt'); if (s) s.textContent = t; }
  function saveSoon() {
    status('Saving…'); clearTimeout(saveT);
    saveT = setTimeout(saveNow, 450);
  }
  function saveNow() {
    clearTimeout(saveT); saveT = null;
    var n = cur && byId(cur); if (!n) return;
    var t = $('ntTitle'), b = $('ntBody');
    if (t) n.title = t.value; if (b) n.body = b.value;
    syncRefs(n); touch(n); persist(); status(ok ? 'Saved' : 'Not saved');
  }
  function refreshSugg(n) {    // keep the "In your note" suggestions up to date without redrawing the text box
    var box = document.querySelector('#ntWrap .nt-links'); if (!box) return;
    var found = findRefs(n.body).filter(function (r) { return (n.refs || []).indexOf(r) < 0; });
    var old = box.querySelector('.nt-sugg.found'); if (old) old.remove();
    if (found.length) {
      var d = document.createElement('div'); d.className = 'nt-sugg found';
      d.innerHTML = '<span>In your note:</span>' + found.map(function (r) { return '<button type="button" data-link="' + esc(r) + '">+ ' + esc(refLabel(r)) + '</button>'; }).join('') + (found.length > 1 ? '<button type="button" class="all" data-linkall>Link all</button>' : '');
      box.appendChild(d);
    }
  }
  function link(n, refs) {
    refs.forEach(function (r) { if ((n.refs || (n.refs = [])).indexOf(r) < 0) n.refs.push(r); });
    if (n.id === load().pin) { var m = load(); m.sug = (m.sug || []).filter(function (r) { return refs.indexOf(r) < 0; }); setTimeout(function () { paintPend(); pill(); }, 0); }
    touch(n); persist();
    var c = $('ntChips'); if (c) c.innerHTML = chips(n.refs, true) || '<span class="nt-none">None yet</span>';
    Array.prototype.forEach.call(document.querySelectorAll('#ntWrap [data-link]'), function (b) { if (n.refs.indexOf(b.dataset.link) >= 0) b.remove(); });
    var f = document.querySelector('#ntWrap .nt-sugg.found'); if (f && !f.querySelector('[data-link]')) f.remove();
    var la = document.querySelector('#ntWrap [data-linkall]'); if (la && document.querySelectorAll('#ntWrap .nt-sugg.found [data-link]').length < 2) la.remove();
    paintSheet();
  }
  function asText(n) { return titleOf(n) + ((n.refs || []).length ? '\n' + sortRefs(n.refs).map(refLabel).join(', ') : '') + '\n\n' + String(n.body || '').trim() + (inkCount(n) ? '\n\n(' + (inkCount(n) === 1 ? '1 drawing' : inkCount(n) + ' drawings') + ' in the app)' : ''); }
  function copy(t) {
    try { if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(t); } catch (e) {}
    var ta = document.createElement('textarea'); ta.value = t; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); } catch (e) {} ta.remove(); return Promise.resolve();
  }

  function wire() {
    var w = $('ntWrap'); if (!w || w._w) return; w._w = true;
    w.addEventListener('mousedown', function (e) { if (e.target.closest && e.target.closest('.nt-ghost')) e.preventDefault(); });   // r237: keep the cursor in the note
    w.addEventListener('click', function (e) {
      var b;
      if (e.target.closest('[data-new]')) { if (view === 'edit') { if (writeId) handOff(); var ne = cur && byId(cur); if (ne && isEmpty(ne)) remove(ne.id); } go('new'); return; }
      if ((b = e.target.closest('[data-from]'))) { var nn = fromTpl(b.dataset.from); open(nn.id); setTimeout(function () { var t = $('ntTitle'); if (t && !t.value) t.focus(); }, 50); return; }
      if (e.target.closest('[data-tpls]')) { go('tpls'); return; }
      if (e.target.closest('[data-newtpl]')) { curT = 'tp' + Date.now().toString(36); tplSave({ id: curT, name: '', title: '', body: 'Date: {date}\n\n', pin: false }); go('tpl'); setTimeout(function () { var t = $('tpName'); if (t) t.focus(); }, 50); return; }
      if ((b = e.target.closest('[data-tpl]'))) { curT = b.dataset.tpl; go('tpl'); return; }
      if (e.target.closest('[data-unhide]')) { load().tplHide = []; persist(); render(); return; }
      if (view === 'tpl') {
        if (e.target.closest('[data-back]')) { if (tplT) tplSaveNow(); var tt = tplById(curT); if (tt && !String(tt.name).trim() && !tt.builtin) tplRemove(curT); curT = null; go('tpls'); return; }
        if (e.target.closest('[data-treset]')) { tplReset(curT); render(); return; }
        if ((b = e.target.closest('[data-tdel]'))) {
          if (!b.dataset.sure) { b.dataset.sure = '1'; b.textContent = 'Tap again'; setTimeout(function () { if (b.isConnected) { delete b.dataset.sure; b.textContent = tplById(curT) && tplById(curT).builtin ? 'Hide' : 'Delete'; } }, 3000); return; }
          clearTimeout(tplT); tplT = null; tplRemove(curT); curT = null; go('tpls'); return;
        }
        return;
      }
      if ((view === 'new' || view === 'tpls') && e.target.closest('[data-back]')) { go('list'); return; }
      if ((b = e.target.closest('.nt-card[data-id]'))) { open(b.dataset.id); return; }
      if ((b = e.target.closest('.nt-card[data-old]'))) { var p = b.dataset.old.split(':'); try { openChapterTab(p[0], Number(p[1]), 'notes'); } catch (x) {} return; }
      if (e.target.closest('[data-back]')) { if (saveT) saveNow(); closeEdit(); return; }
      if ((b = e.target.closest('[data-del]'))) {
        if (!b.dataset.sure) { b.dataset.sure = '1'; b.textContent = 'Tap again to delete'; setTimeout(function () { if (b.isConnected) { delete b.dataset.sure; b.textContent = 'Delete'; } }, 3000); return; }
        clearTimeout(saveT); saveT = null; remove(cur); view = 'list'; cur = null; render(); paintSheet(); return;
      }
      if (e.target.closest('[data-hand]')) { addInk(); return; }
      if (e.target.closest('[data-pin]')) { var pn2 = cur && byId(cur); if (!pn2) return; if (load().pin === pn2.id) unpin(); else pin(pn2.id); render(); return; }
      var n2 = cur && byId(cur);
      if ((b = e.target.closest('[data-open]'))) { if (saveT) saveNow(); openRef(b.dataset.open); return; }
      if (!n2) return;
      if ((b = e.target.closest('[data-vtext]'))) { addVerseText(b.dataset.vtext, b.dataset.at); return; }
      if ((b = e.target.closest('[data-inst]'))) { insertRef(b.dataset.inst, true); return; }
      if ((b = e.target.closest('[data-ins]'))) { insertRef(b.dataset.ins); return; }
      if ((b = e.target.closest('.nt-ghost [data-no]'))) {
        var rn = b.dataset.no;
        if (n2.id === load().pin) { var m5 = load(); m5.sug = (m5.sug || []).filter(function (r) { return r !== rn; }); (m5.dis = m5.dis || []).push(rn); persist(); pill(); } else skip.push(rn);
        paintBody(); var tb = $('ntBody'); if (tb && lastPos != null && document.activeElement !== tb) { try { tb.focus({ preventScroll: true }); tb.setSelectionRange(lastPos, lastPos); } catch (x) {} }
        return;
      }
      if ((b = e.target.closest('[data-unlink]'))) { n2.refs = (n2.refs || []).filter(function (r) { return r !== b.dataset.unlink; }); touch(n2); persist(); var c = $('ntChips'); if (c) c.innerHTML = chips(n2.refs, true) || '<span class="nt-none">None yet</span>'; refreshSugg(n2); paintSheet(); return; }
      if ((b = e.target.closest('[data-link]'))) { link(n2, [b.dataset.link]); return; }
      if (e.target.closest('[data-linkall]')) { link(n2, findRefs(n2.body)); return; }
      if (e.target.closest('[data-addref]')) { addTyped(n2); return; }
      if ((b = e.target.closest('[data-ok]'))) { link(n2, [b.dataset.ok]); var m3 = load(); m3.sug = (m3.sug || []).filter(function (r) { return r !== b.dataset.ok; }); persist(); paintPend(); return; }
      if ((b = e.target.closest('[data-no]'))) { var m4 = load(); m4.sug = (m4.sug || []).filter(function (r) { return r !== b.dataset.no; }); (m4.dis = m4.dis || []).push(b.dataset.no); persist(); paintPend(); return; }
      if (e.target.closest('[data-astpl]')) {
        if (saveT) saveNow();
        curT = 'tp' + Date.now().toString(36);
        tplSave({ id: curT, name: titleOf(n2) === 'Untitled note' ? 'My template' : titleOf(n2), title: '', body: String(n2.body || '').replace(new RegExp(today().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g'), '{date}'), pin: load().pin === n2.id });
        cur = null; go('tpl'); return;
      }
      if ((b = e.target.closest('[data-copy]'))) { if (saveT) saveNow(); copy(asText(n2)).then(function () { b.textContent = 'Copied'; setTimeout(function () { b.textContent = 'Copy as text'; }, 1600); }); return; }
    });
    w.addEventListener('input', function (e) {
      if (e.target.id === 'ntQ') { q = e.target.value; var pos = e.target.selectionStart; render(); var i = $('ntQ'); if (i) { i.focus(); try { i.setSelectionRange(pos, pos); } catch (x) {} } return; }
      if (e.target.id === 'ntBody') { grow(); paintBody(true); clearTimeout(paintBody._t); paintBody._t = setTimeout(function () { paintBody._t = null; paintBody(); }, 700); }
      if (e.target.id === 'ntBody' || e.target.id === 'ntTitle') saveSoon();
      if (e.target.id === 'tpBody') grow('tpBody');
      if (/^tp(Name|Title|Body|Pin)$/.test(e.target.id)) tplSaveSoon();
      if (e.target.id === 'ntRef') e.target.classList.remove('bad');
    });
    w.addEventListener('change', function (e) { if (e.target.id === 'tpPin') tplSaveSoon(); });
    // the faded verses follow the cursor; tapping one must not take the cursor out of the note
    w.addEventListener('mousedown', function (e) { if (e.target.closest('.nt-ghost')) e.preventDefault(); });
    w.addEventListener('focusin', function (e) { if (e.target.id === 'ntBody') paintBody(); });
    w.addEventListener('focusout', function (e) { if (e.target.id === 'ntBody') setTimeout(function () { if (document.activeElement !== $('ntBody')) paintBody(); }, 180); });
    document.addEventListener('selectionchange', function () { var t = $('ntBody'); if (t && document.activeElement === t && !paintBody._t) paintBody._t = setTimeout(function () { paintBody._t = null; paintBody(); }, 40); });
    window.addEventListener('resize', function () { if ($('ntBody')) paintBody(); });
    w.addEventListener('hand-done', function () { handOff(); });
    w.addEventListener('ink-remove', function (e) {
      var nr = cur && byId(cur), id = e.detail && e.detail.id; if (!nr || !id) return;
      if (saveT) saveNow();
      nr.ink = (nr.ink || []).filter(function (x) { return x !== id; }); nr.ts = Date.now(); persist(); if (window.Ink) Ink.remove(id);
      var sy = $('ntWrap') ? $('ntWrap').scrollTop : 0; render(); if ($('ntWrap')) $('ntWrap').scrollTop = sy;
    });
    w.addEventListener('keydown', function (e) { if (e.target.id === 'ntRef' && e.key === 'Enter') { e.preventDefault(); var n = cur && byId(cur); if (n) addTyped(n); } });
  }
  // r217: handwriting goes on the note itself. The pen turns writing on and off; it never adds a new section.
  var writeId = null, handCtl = null;
  function mountHand(n) {
    handCtl = null; if (!n || !window.Ink) return;
    var page = $('ntPage'); if (!page) return;
    if (!n.hand || !Ink.has(n.hand)) { if (writeId !== n.id) return; n.hand = Ink.create(0); persist(); }
    Ink.ready.then(function () {
      if ($('ntPage') !== page) return;
      handCtl = Ink.layer(page, n.hand, $('ntHandBar'));
      if (handCtl) handCtl.setWriting(writeId === n.id);
    });
  }
  function handButtons() {
    var on = !!(writeId && writeId === cur);
    Array.prototype.forEach.call(document.querySelectorAll('[data-hand], #ndInk'), function (b) { b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
  }
  function handOff() {
    var n = writeId && byId(writeId); writeId = null;
    if (handCtl) handCtl.setWriting(false);
    if (n && n.hand && handEmpty(n.hand)) { Ink.remove(n.hand); delete n.hand; persist(); }
    handButtons();
  }
  function addInk() {          // the pen: writing by hand on the note open now, on or off
    if (!window.Ink) return;
    if (writeId && writeId === cur && view === 'edit') { handOff(); return; }
    var na = view === 'edit' && cur && byId(cur);
    if (!na) { na = create([], '', ''); view = 'edit'; cur = na.id; }
    if (saveT) saveNow();
    writeId = na.id;
    if (!na.hand || !Ink.has(na.hand)) { na.hand = Ink.create(0); persist(); }
    if ($('ntPage') && handCtl) { handCtl.setWriting(true); }
    else { var sy = $('ntWrap') ? $('ntWrap').scrollTop : 0; render(); if ($('ntWrap')) $('ntWrap').scrollTop = sy; }
    handButtons();
  }
  // r215: the notes panel opens on the note you were working on, or the one you edited last
  function dockOpen() {
    if (!(view === 'edit' && cur && byId(cur))) { var l = sorted(); if (l.length) { view = 'edit'; cur = l[0].id; } else if (view === 'edit') view = 'list'; }
    render();
  }
  function addTyped(n) {
    var i = $('ntRef'); if (!i) return;
    var refs = findRefs(i.value);
    if (!refs.length) { i.classList.add('bad'); i.focus(); return; }
    link(n, refs); i.value = '';
  }
  window.addEventListener('pagehide', function () { if (saveT) saveNow(); if (tplT) tplSaveNow(); });

  // ---------- the Verse Inspector ----------
  function onSheet(b, c, v) { sheetCtx = { b: b, c: Number(c), v: Number(v) }; paintSheet(); suggest(b + ':' + Number(c) + ':' + Number(v)); }
  function paintSheet() {
    var box = $('sxNotes'); if (box) box.hidden = true; return;      // r217: notes are no longer shown in the Verse Inspector
    if (!box || !sheetCtx) return;
    var s = sheetCtx, mine = sorted().filter(function (n) { return (n.refs || []).some(function (r) { return covers(r, s.b, s.c, s.v); }); });
    var old = []; try { var rec = (typeof noteRec === 'function') ? noteRec(s.b + ':' + s.c, false) : null; if (rec && rec.v) old = rec.v.filter(function (x) { return Number(x.n) === s.v; }); } catch (e) {}
    var btn = $('sxNoteBtn'); if (btn) btn.classList.toggle('has', !!(mine.length || old.length));
    if (!mine.length && !old.length) { box.hidden = true; box.innerHTML = ''; return; }
    box.hidden = false;
    box.innerHTML = '<p class="sxn-h">Your notes · ' + (mine.length + old.length) + '</p>' +
      mine.slice(0, 3).map(function (n) { return '<button type="button" class="sxn-card" data-nid="' + n.id + '"><b>' + esc(titleOf(n)) + '</b><span>' + esc(snippet(n, 110) && String(n.title || '').trim() ? snippet(n, 110) : (n.refs || []).map(refLabel).join(' · ')) + '</span></button>'; }).join('') +
      old.slice(0, 2).map(function (x) { return '<button type="button" class="sxn-card" data-oldv="1"><b>Verse note</b><span>' + esc(String(x.t).slice(0, 110)) + '</span></button>'; }).join('') +
      (mine.length > 3 ? '<button type="button" class="sxn-more" data-allnotes>All ' + mine.length + ' notes on this verse ›</button>' : '');
  }
  function newForVerse() {
    if (!sheetCtx) return;
    var s = sheetCtx, k = s.b + ':' + s.c + ':' + s.v, n = create([k], '', refLabel(k) + '\n');
    goNotes(n.id, true);
  }
  function goNotes(id, fresh) {
    var dock = false; try { dock = !!(window.NDock && NDock.usable() && currentScreen !== 'notes'); } catch (e) {}
    if (dock) { if (saveT) saveNow(); NDock.show(); } else { try { goToScreen('notes'); } catch (e) {} }
    if (id) open(id); else { view = 'list'; render(); }
    if (id) setTimeout(function () { var t = $('ntBody'); if (t && (fresh || !String((byId(id) || {}).body || '').trim())) { t.focus(); try { t.setSelectionRange(t.value.length, t.value.length); } catch (e) {} } }, 80);
  }
  document.addEventListener('click', function (e) {
    var b;
    if (e.target.closest('#sxNoteBtn')) { e.stopPropagation(); newForVerse(); return; }
    if ((b = e.target.closest('#sxNotes [data-nid]'))) { goNotes(b.dataset.nid); return; }
    if (e.target.closest('#sxNotes [data-allnotes]')) { q = sheetCtx ? refLabel(sheetCtx.b + ':' + sheetCtx.c + ':' + sheetCtx.v) : ''; goNotes(null); return; }
    if (e.target.closest('#sxNotes [data-oldv]')) { try { openChapterTab(sheetCtx.b, sheetCtx.c, 'notes'); } catch (x) {} return; }
  });

  // ---------- More row, backup ----------
  function moreLine() {
    var el = document.querySelector('#screen-more [data-screen="notes"] .more-t i'); if (!el) return;
    var n = load().notes.length;
    el.textContent = n ? n + (n === 1 ? ' note' : ' notes') + '. Sermon notes, study notes and notes on verses.' : 'Sermon notes, study notes and notes on verses.';
  }
  function dump() { var m = Object.assign({}, load()); try { if (window.Ink) m.inkData = Ink.dump(); } catch (e) {} return m; }
  function merge(src) {      // adds notes from a backup; a note already here (same id) keeps whichever was edited last
    if (!src || !Array.isArray(src.notes)) return 0;
    var l = load().notes, n = 0;
    try { if (src.inkData && window.Ink) Ink.merge(src.inkData); } catch (e) {}
    src.notes.forEach(function (x) {
      if (!x || typeof x !== 'object' || !x.id) return;
      var h = byId(String(x.id)), clean = { id: String(x.id), title: String(x.title || '').slice(0, 300), body: String(x.body || '').slice(0, 200000), refs: Array.isArray(x.refs) ? x.refs.filter(function (r) { return /^[a-z0-9-]+:\d+(:\d+(-\d+)?)?$/.test(r); }) : [], created: Number(x.created) || Date.now(), ts: Number(x.ts) || Date.now() };
      if (x.hand && /^ink[a-z0-9]+$/.test(String(x.hand))) clean.hand = String(x.hand);
      if (Array.isArray(x.ink)) clean.ink = x.ink.filter(function (k) { return /^ink[a-z0-9]+$/.test(String(k)); }).map(String);
      if (x.tpl) clean.tpl = String(x.tpl).slice(0, 40);
      if (!h) { l.push(clean); n++; } else if (clean.ts > (h.ts || 0)) { Object.assign(h, clean); n++; }
    });
    if (Array.isArray(src.tpls)) {
      var m = load(); if (!Array.isArray(m.tpls)) m.tpls = [];
      src.tpls.forEach(function (t) { if (t && t.id && !m.tpls.some(function (x) { return x.id === String(t.id); })) { m.tpls.push({ id: String(t.id), name: String(t.name || '').slice(0, 80), title: String(t.title || '').slice(0, 200), body: String(t.body || '').slice(0, 20000), pin: !!t.pin, ts: Number(t.ts) || Date.now() }); n++; } });
    }
    persist(); return n;
  }

  function init() { wire(); moreLine(); makePill(); setTimeout(pill, 900); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
  // sync.js: notes changed on another device. Read them again; redraw unless someone is typing here.
  function reload() {
    mem = null;
    var w = $('ntWrap'), a = document.activeElement, typing = w && a && w.contains(a) && /^(INPUT|TEXTAREA)$/.test(a.tagName);
    try { var s = $('screen-notes'); if (s && (s.classList.contains('active') || (window.NDock && NDock.visible())) && !typing) { if (view === 'edit' && cur && !byId(cur)) { view = 'list'; cur = null; } render(); } } catch (e) {}
    try { pill(); } catch (e) {} try { paintSheet(); } catch (e) {}
  }
  window.Notes = { pill: pill, reload: reload, render: function () { wire(); render(); }, dockOpen: function () { wire(); dockOpen(); }, addInk: function () { wire(); addInk(); }, writing: function () { return !!(writeId && writeId === cur && view === 'edit'); }, onSheet: onSheet, open: goNotes, dump: dump, merge: merge, findRefs: findRefs, count: function () { return load().notes.length; } };
})();
