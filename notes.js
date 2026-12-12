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
  var mem = null, ok = true, view = 'list', cur = null, q = '', saveT = null, sheetCtx = null;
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
  function isEmpty(n) { return !String(n.title || '').trim() && !String(n.body || '').trim() && !(n.refs || []).length; }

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
  function covers(ref, b, c, v) {      // does a link cover this verse? (a whole-chapter link counts too)
    var p = String(ref).split(':'); if (p[0] !== b || Number(p[1]) !== Number(c)) return false;
    if (!p[2]) return true;
    var r = p[2].split('-'), a = Number(r[0]), z = Number(r[1] || r[0]);
    return v >= a && v <= z;
  }
  function openRef(ref) {
    var p = String(ref).split(':'), v = p[2] ? parseInt(p[2], 10) : 1;
    try { openPassage(p[0], Number(p[1]), v); } catch (e) {}
  }

  // ---------- notes ----------
  function create(refs, title) {
    var n = { id: newId(), title: title || '', body: '', refs: refs || [], created: Date.now(), ts: Date.now() };
    load().notes.unshift(n); persist();
    return n;
  }
  function touch(n) { n.ts = Date.now(); }
  function remove(id) { var l = load().notes; for (var i = 0; i < l.length; i++) if (l[i].id === id) { l.splice(i, 1); break; } persist(); }
  function sorted() {
    return load().notes.slice().sort(function (a, b) { return (b.ts || 0) - (a.ts || 0); });
  }
  function dateOf(ts) {
    try {
      var d = new Date(ts), now = new Date();
      var same = d.toDateString() === now.toDateString();
      return same ? d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }) : d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: d.getFullYear() === now.getFullYear() ? undefined : 'numeric' });
    } catch (e) { return ''; }
  }
  function snippet(n, len) { var t = String(n.body || '').replace(/\s+/g, ' ').trim(); return t.length > len ? t.slice(0, len - 1) + '…' : t; }
  function titleOf(n) { var t = String(n.title || '').trim(); if (t) return t; var b = String(n.body || '').trim().split('\n')[0]; return b ? (b.length > 60 ? b.slice(0, 59) + '…' : b) : 'Untitled note'; }

  // ---------- the older chapter and verse notes ----------
  function oldNotes() {
    var all = {}; try { all = (typeof notesLoad === 'function' ? notesLoad() : JSON.parse(localStorage.getItem('vi_notes_v1') || '{}')) || {}; } catch (e) {}
    return Object.keys(all).filter(function (k) { var r = all[k]; return r && ((r.c && r.c.trim()) || (r.v && r.v.length)); })
      .sort(function (a, b) { var x = a.split(':'), y = b.split(':'); return Bk.order(x[0]) - Bk.order(y[0]) || Number(x[1]) - Number(y[1]); })
      .map(function (k) { return { k: k, r: all[k] }; });
  }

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
        return '<button type="button" class="nt-card" data-id="' + n.id + '"><b>' + esc(titleOf(n)) + '</b><i>' + esc(dateOf(n.ts)) + '</i>' +
          (snippet(n, 140) && String(n.title || '').trim() ? '<span class="nt-snip">' + esc(snippet(n, 140)) + '</span>' : '') +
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
      '<p class="nt-foot">Notes stay on this device. To keep them safe or move them, use More › Backup and restore.</p>';
  }
  function editHTML(n) {
    var found = findRefs(n.body).filter(function (r) { return (n.refs || []).indexOf(r) < 0; });
    var here = hereRefs().filter(function (r) { return (n.refs || []).indexOf(r) < 0; });
    return '<div class="nt-ehead"><button type="button" class="nt-back" data-back>‹ Notes</button><span class="nt-st" id="ntSt">' + (ok ? 'Saved' : 'Not saved') + '</span>' +
      '<button type="button" class="nt-del" data-del>Delete</button></div>' +
      '<input class="nt-title" id="ntTitle" placeholder="Title" value="' + esc(n.title) + '" aria-label="Title">' +
      '<p class="nt-meta">' + esc('Started ' + dateOf(n.created) + (n.ts !== n.created ? ' · edited ' + dateOf(n.ts) : '')) + '</p>' +
      '<div class="nt-links"><p class="nt-lh">' + ICON.link + 'Linked verses</p><div class="nt-chips" id="ntChips">' + (chips(n.refs, true) || '<span class="nt-none">None yet</span>') + '</div>' +
        '<div class="nt-add"><input id="ntRef" placeholder="Add a verse, e.g. John 3:16 or Acts 2:38-41" aria-label="Add a verse" autocomplete="off"><button type="button" data-addref>Link</button></div>' +
        (here.length ? '<div class="nt-sugg">' + here.map(function (r) { return '<button type="button" data-link="' + esc(r) + '">+ ' + esc(refLabel(r)) + '</button>'; }).join('') + '</div>' : '') +
        (found.length ? '<div class="nt-sugg found"><span>In your note:</span>' + found.map(function (r) { return '<button type="button" data-link="' + esc(r) + '">+ ' + esc(refLabel(r)) + '</button>'; }).join('') + (found.length > 1 ? '<button type="button" class="all" data-linkall>Link all</button>' : '') + '</div>' : '') +
      '</div>' +
      '<textarea class="nt-body" id="ntBody" placeholder="Write here. Verse references you type, like Romans 2:4, can be linked with one tap." aria-label="Note">' + esc(n.body) + '</textarea>' +
      '<div class="nt-tools"><button type="button" data-copy>Copy as text</button></div>';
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
    if (view === 'edit' && cur && byId(cur)) { w.innerHTML = editHTML(byId(cur)); grow(); }
    else { view = 'list'; cur = null; w.innerHTML = listHTML(); }
  }
  function grow() { var t = $('ntBody'); if (!t) return; t.style.height = 'auto'; t.style.height = Math.max(260, t.scrollHeight + 4) + 'px'; }
  function open(id) { view = 'edit'; cur = id; render(); var w = $('ntWrap'); if (w) w.scrollTop = 0; }
  function closeEdit() {
    var n = cur && byId(cur); if (n && isEmpty(n)) remove(n.id);
    view = 'list'; cur = null; render();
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
    touch(n); persist(); status(ok ? 'Saved' : 'Not saved');
    refreshSugg(n);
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
    touch(n); persist();
    var c = $('ntChips'); if (c) c.innerHTML = chips(n.refs, true) || '<span class="nt-none">None yet</span>';
    Array.prototype.forEach.call(document.querySelectorAll('#ntWrap [data-link]'), function (b) { if (n.refs.indexOf(b.dataset.link) >= 0) b.remove(); });
    var f = document.querySelector('#ntWrap .nt-sugg.found'); if (f && !f.querySelector('[data-link]')) f.remove();
    var la = document.querySelector('#ntWrap [data-linkall]'); if (la && document.querySelectorAll('#ntWrap .nt-sugg.found [data-link]').length < 2) la.remove();
    paintSheet();
  }
  function asText(n) { return titleOf(n) + ((n.refs || []).length ? '\n' + sortRefs(n.refs).map(refLabel).join(', ') : '') + '\n\n' + String(n.body || '').trim(); }
  function copy(t) {
    try { if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(t); } catch (e) {}
    var ta = document.createElement('textarea'); ta.value = t; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); } catch (e) {} ta.remove(); return Promise.resolve();
  }

  function wire() {
    var w = $('ntWrap'); if (!w || w._w) return; w._w = true;
    w.addEventListener('click', function (e) {
      var b;
      if (e.target.closest('[data-new]')) { var n = create([]); open(n.id); setTimeout(function () { var t = $('ntTitle'); if (t) t.focus(); }, 50); return; }
      if ((b = e.target.closest('.nt-card[data-id]'))) { open(b.dataset.id); return; }
      if ((b = e.target.closest('.nt-card[data-old]'))) { var p = b.dataset.old.split(':'); try { openChapterTab(p[0], Number(p[1]), 'notes'); } catch (x) {} return; }
      if (e.target.closest('[data-back]')) { if (saveT) saveNow(); closeEdit(); return; }
      if ((b = e.target.closest('[data-del]'))) {
        if (!b.dataset.sure) { b.dataset.sure = '1'; b.textContent = 'Tap again to delete'; setTimeout(function () { if (b.isConnected) { delete b.dataset.sure; b.textContent = 'Delete'; } }, 3000); return; }
        clearTimeout(saveT); saveT = null; remove(cur); view = 'list'; cur = null; render(); paintSheet(); return;
      }
      var n2 = cur && byId(cur);
      if ((b = e.target.closest('[data-open]'))) { if (saveT) saveNow(); openRef(b.dataset.open); return; }
      if (!n2) return;
      if ((b = e.target.closest('[data-unlink]'))) { n2.refs = (n2.refs || []).filter(function (r) { return r !== b.dataset.unlink; }); touch(n2); persist(); var c = $('ntChips'); if (c) c.innerHTML = chips(n2.refs, true) || '<span class="nt-none">None yet</span>'; refreshSugg(n2); paintSheet(); return; }
      if ((b = e.target.closest('[data-link]'))) { link(n2, [b.dataset.link]); return; }
      if (e.target.closest('[data-linkall]')) { link(n2, findRefs(n2.body)); return; }
      if (e.target.closest('[data-addref]')) { addTyped(n2); return; }
      if ((b = e.target.closest('[data-copy]'))) { if (saveT) saveNow(); copy(asText(n2)).then(function () { b.textContent = 'Copied'; setTimeout(function () { b.textContent = 'Copy as text'; }, 1600); }); return; }
    });
    w.addEventListener('input', function (e) {
      if (e.target.id === 'ntQ') { q = e.target.value; var pos = e.target.selectionStart; render(); var i = $('ntQ'); if (i) { i.focus(); try { i.setSelectionRange(pos, pos); } catch (x) {} } return; }
      if (e.target.id === 'ntBody') grow();
      if (e.target.id === 'ntBody' || e.target.id === 'ntTitle') saveSoon();
      if (e.target.id === 'ntRef') e.target.classList.remove('bad');
    });
    w.addEventListener('keydown', function (e) { if (e.target.id === 'ntRef' && e.key === 'Enter') { e.preventDefault(); var n = cur && byId(cur); if (n) addTyped(n); } });
  }
  function addTyped(n) {
    var i = $('ntRef'); if (!i) return;
    var refs = findRefs(i.value);
    if (!refs.length) { i.classList.add('bad'); i.focus(); return; }
    link(n, refs); i.value = '';
  }
  window.addEventListener('pagehide', function () { if (saveT) saveNow(); });

  // ---------- the Verse Inspector ----------
  function onSheet(b, c, v) { sheetCtx = { b: b, c: Number(c), v: Number(v) }; paintSheet(); }
  function paintSheet() {
    var box = $('sxNotes'); if (!box || !sheetCtx) return;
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
    var s = sheetCtx, n = create([s.b + ':' + s.c + ':' + s.v]);
    goNotes(n.id);
  }
  function goNotes(id) {
    try { goToScreen('notes'); } catch (e) {}
    if (id) open(id); else { view = 'list'; render(); }
    if (id) setTimeout(function () { var t = $('ntBody'); if (t && !String((byId(id) || {}).body || '').trim()) t.focus(); }, 80);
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
  function dump() { return load(); }
  function merge(src) {      // adds notes from a backup; a note already here (same id) keeps whichever was edited last
    if (!src || !Array.isArray(src.notes)) return 0;
    var l = load().notes, n = 0;
    src.notes.forEach(function (x) {
      if (!x || typeof x !== 'object' || !x.id) return;
      var h = byId(String(x.id)), clean = { id: String(x.id), title: String(x.title || '').slice(0, 300), body: String(x.body || '').slice(0, 200000), refs: Array.isArray(x.refs) ? x.refs.filter(function (r) { return /^[a-z0-9-]+:\d+(:\d+(-\d+)?)?$/.test(r); }) : [], created: Number(x.created) || Date.now(), ts: Number(x.ts) || Date.now() };
      if (!h) { l.push(clean); n++; } else if (clean.ts > (h.ts || 0)) { Object.assign(h, clean); n++; }
    });
    persist(); return n;
  }

  function init() { wire(); moreLine(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
  window.Notes = { render: function () { wire(); render(); }, onSheet: onSheet, open: goNotes, dump: dump, merge: merge, findRefs: findRefs, count: function () { return load().notes.length; } };
})();
