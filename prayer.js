/* prayer.js — Prayer list (More > Prayer list). r352, William's pick: a simple list; each prayer can be checked in on
 * ("Keep praying", "Thank God", "Didn't go as hoped"), and "Didn't go as hoped" opens comforting scriptures.
 * Kept in localStorage "vi_prayer_v1" (synced when signed in):
 *   { id: { t: title, d: details, c: created, st: 'open'|'thanks'|'hard', every: days between check-ins (0 = none),
 *           nx: next check-in time, log: [ { t: time, a: 'add'|'keep'|'thanks'|'hard', n: note } ], ts } } */
(function () {
  'use strict';
  var KEY = 'vi_prayer_v1', DAY = 864e5;
  var $ = function (id) { return document.getElementById(id); };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function load() { try { var o = JSON.parse(localStorage.getItem(KEY) || '{}'); return o && typeof o === 'object' && !Array.isArray(o) ? o : {}; } catch (e) { return {}; } }
  function put(id, r) { var o = load(); if (r) { r.ts = Date.now(); o[id] = r; } else delete o[id]; try { localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) {} moreRow(); }
  function when(t) { var d = new Date(t); return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) + (d.getFullYear() !== new Date().getFullYear() ? ', ' + d.getFullYear() : ''); }
  function due(r) { return r.st === 'open' && r.every && r.nx && r.nx <= Date.now(); }
  var EVERY = [[3, 'Every 3 days'], [7, 'Every week'], [14, 'Every 2 weeks'], [0, 'No check-ins']];
  var open = null, adding = false, editing = null;

  // Comforting scriptures for when a prayer did not go as hoped (all BSB; the text is loaded from the app's own chapters)
  var COMFORT = [
    ['You can tell God how it really is', [['psalms', 13, 1, 6], ['psalms', 62, 8, 8]]],
    ['He is near when it hurts', [['psalms', 34, 18, 18], ['john', 11, 35, 35], ['hebrews', 4, 15, 16]]],
    ['Jesus and Paul asked for another way too', [['matthew', 26, 39, 39], ['2-corinthians', 12, 8, 9]]],
    ['When you do not know what to pray', [['romans', 8, 26, 28]]],
    ['His ways are higher', [['isaiah', 55, 8, 9]]],
    ['His love and care never fail', [['romans', 8, 38, 39], ['lamentations', 3, 22, 24], ['1-peter', 5, 7, 7]]]
  ];
  function bookName(slug) { try { var b = manifest.books.find(function (x) { return x.slug === slug; }); if (b) return b.name === 'Psalms' ? 'Psalm' : b.name; } catch (e) {} return slug; }
  var chap = {};
  function verses(r) {
    var k = r[0] + '/' + r[1];
    if (!chap[k]) chap[k] = fetch('data/' + k + '.json').then(function (x) { return x.ok ? x.json() : null; }).catch(function () { return null; });
    return chap[k].then(function (d) {
      if (!d || !d.verses) return null;
      var t = d.verses.filter(function (v) { return v.num >= r[2] && v.num <= r[3]; }).map(function (v) { return (r[3] > r[2] ? '<sup>' + v.num + '</sup>' : '') + esc(v.text); }).join(' ');
      return { t: t, ref: bookName(r[0]) + ' ' + r[1] + ':' + r[2] + (r[3] > r[2] ? '\u2013' + r[3] : ''), r: r };
    });
  }
  function comfortHTML(title) {
    return '<div class="pr-cf" id="prCf"><button type="button" class="pr-x" data-pr="cfclose" aria-label="Close">\u00d7</button>' +
      '<span class="pr-ck">When prayer does not go as hoped</span><h3>' + esc(title || 'You are not alone in this') + '</h3>' +
      '<p class="pr-ci">Sometimes the answer is not what we hoped, and the Bible does not hide that. Jesus asked for the cup to pass from Him and still prayed \u201cnot as I will, but as You will\u201d (Matthew 26:39). Paul asked three times for his thorn to be taken away and heard \u201cMy grace is sufficient for you\u201d (2 Corinthians 12:8\u20139).</p>' +
      COMFORT.map(function (g, i) { return '<div class="pr-cg"><h4>' + esc(g[0]) + '</h4><div class="pr-cv" data-cg="' + i + '"><p class="pr-wait">Loading\u2026</p></div></div>'; }).join('') + '</div>';
  }
  function fillComfort() {
    COMFORT.forEach(function (g, i) {
      Promise.all(g[1].map(verses)).then(function (L) {
        var box = document.querySelector('.pr-cv[data-cg="' + i + '"]'); if (!box) return;
        box.innerHTML = L.filter(Boolean).map(function (v) { return '<blockquote><p>' + v.t + '</p><button type="button" data-pr="read" data-b="' + v.r[0] + '" data-c="' + v.r[1] + '">' + esc(v.ref) + ' \u203a</button></blockquote>'; }).join('');
      });
    });
  }

  // ---------- the page ----------
  function card(id, r) {
    var isOpen = open === id, d = due(r), last = r.log && r.log.length ? r.log[r.log.length - 1] : null;
    var sub = r.st === 'thanks' ? 'Thanked God ' + when(last ? last.t : r.ts) : r.st === 'hard' ? 'Didn\u2019t go as hoped \u00b7 ' + when(last ? last.t : r.ts)
      : (d ? 'Check in today' : 'Added ' + when(r.c)) + (r.every ? '' : ' \u00b7 no check-ins');
    var h = '<article class="pr-c pr-' + r.st + (d ? ' due' : '') + (isOpen ? ' open' : '') + '" data-id="' + esc(id) + '">' +
      '<button type="button" class="pr-h" data-pr="toggle"><b>' + esc(r.t) + '</b><span>' + esc(sub) + '</span></button>';
    if (r.st === 'open' && (d || isOpen)) h += '<div class="pr-a"><button type="button" data-pr="keep">Keep praying</button><button type="button" class="g" data-pr="thanks">Thank God</button><button type="button" data-pr="hard">Didn\u2019t go as hoped</button></div>';
    if (isOpen) {
      if (r.d) h += '<p class="pr-d">' + esc(r.d) + '</p>';
      var log = (r.log || []).slice().reverse();
      if (log.length) h += '<ol class="pr-log">' + log.map(function (l) { return '<li><i>' + when(l.t) + '</i> ' + esc({ add: 'Added', keep: 'Kept praying', thanks: 'Thanked God', hard: 'Didn\u2019t go as hoped', back: 'Praying again' }[l.a] || l.a) + (l.n ? ': ' + esc(l.n) : '') + '</li>'; }).join('') + '</ol>';
      h += '<div class="pr-tools">' + (r.st === 'hard' ? '<button type="button" data-pr="comfort">Comforting scriptures</button>' : '') +
        (r.st !== 'open' ? '<button type="button" data-pr="again">Pray for this again</button>' : '') +
        '<button type="button" data-pr="edit">Edit</button><button type="button" class="del" data-pr="del">Delete</button></div>';
    }
    return h + '</article>';
  }
  function form(r) {
    r = r || { t: '', d: '', every: 7 };
    return '<div class="st-card pr-form" id="prForm"><label for="prT">What are you praying for?</label><input id="prT" maxlength="120" value="' + esc(r.t) + '" placeholder="Mom\u2019s surgery, a new job, patience\u2026">' +
      '<label for="prD">Details <i>(optional)</i></label><textarea id="prD" rows="2" maxlength="1000">' + esc(r.d || '') + '</textarea>' +
      '<label for="prE">Check in</label><select id="prE">' + EVERY.map(function (e) { return '<option value="' + e[0] + '"' + (Number(r.every) === e[0] ? ' selected' : '') + '>' + e[1] + '</option>'; }).join('') + '</select>' +
      '<p class="pr-err" id="prErr" aria-live="polite"></p><div class="pr-fa"><button type="button" class="st-btn" data-pr="saveform">' + (editing ? 'Save' : 'Add to my list') + '</button><button type="button" class="pr-cancel" data-pr="cancel">Cancel</button></div></div>';
  }
  function render() {
    var w = $('prBody'); if (!w) return;
    var o = load(), ids = Object.keys(o).sort(function (a, b) { return (o[b].c || 0) - (o[a].c || 0); });
    var L = { open: [], thanks: [], hard: [] };
    ids.forEach(function (id) { (L[o[id].st] || L.open).push(id); });
    L.open.sort(function (a, b) { return (due(o[b]) ? 1 : 0) - (due(o[a]) ? 1 : 0); });
    var h = adding || editing ? form(editing ? o[editing] : null) : '<button type="button" class="pr-add" data-pr="add"><span>+</span> Add a prayer</button>';
    if (!ids.length && !adding) h += '<p class="st-hint pr-empty">Keep the things you are praying for in one place. Check in on them as time goes on, and look back on how God answered.</p>';
    var sec = function (k, t) { return L[k].length ? '<p class="pr-k">' + t + ' \u00b7 ' + L[k].length + '</p>' + L[k].map(function (id) { return card(id, o[id]); }).join('') : ''; };
    h += sec('open', 'Praying for') + sec('thanks', 'Answered') + sec('hard', 'Didn\u2019t go as hoped');
    w.innerHTML = h;
    var t = $('prT'); if (t && (adding || editing)) setTimeout(function () { try { t.focus(); } catch (e) {} }, 30);
  }
  function act(id, a) {
    var r = load()[id]; if (!r) return;
    var now = Date.now(); r.log = r.log || [];
    if (a === 'keep') { r.log.push({ t: now, a: 'keep' }); r.nx = r.every ? now + r.every * DAY : 0; }
    else if (a === 'thanks') { r.log.push({ t: now, a: 'thanks' }); r.st = 'thanks'; }
    else if (a === 'hard') { r.log.push({ t: now, a: 'hard' }); r.st = 'hard'; }
    else if (a === 'again') { r.log.push({ t: now, a: 'back' }); r.st = 'open'; r.nx = r.every ? now + r.every * DAY : 0; }
    put(id, r); render();
    if (a === 'hard') showComfort(r.t);
  }
  function showComfort(title) {
    var w = $('prBody'); if (!w) return;
    var old = $('prCf'); if (old) old.remove();
    w.insertAdjacentHTML('afterbegin', comfortHTML(title)); fillComfort();
    var wrap = $('prWrap'); if (wrap) wrap.scrollTop = 0;
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('#screen-prayer [data-pr]'); if (!b) return;
    var a = b.dataset.pr, c = b.closest('.pr-c'), id = c ? c.dataset.id : null;
    if (a === 'add') { adding = true; editing = null; render(); }
    else if (a === 'cancel') { adding = false; editing = null; render(); }
    else if (a === 'saveform') {
      var t = ($('prT').value || '').trim(), err = $('prErr');
      if (!t) { err.textContent = 'Write a few words first.'; $('prT').focus(); return; }
      var ev = Number($('prE').value), dtl = ($('prD').value || '').trim(), now = Date.now();
      if (editing) { var r = load()[editing]; if (r) { r.t = t; r.d = dtl; r.every = ev; r.nx = ev && r.st === 'open' ? now + ev * DAY : 0; put(editing, r); } }
      else put('p' + now.toString(36), { t: t, d: dtl, c: now, st: 'open', every: ev, nx: ev ? now + ev * DAY : 0, log: [{ t: now, a: 'add' }] });
      adding = false; editing = null; render();
    }
    else if (a === 'toggle') { open = open === id ? null : id; render(); }
    else if (a === 'edit') { editing = id; adding = false; render(); }
    else if (a === 'del') { if (b.dataset.sure) { put(id, null); open = null; render(); } else { b.dataset.sure = '1'; b.textContent = 'Tap again to delete'; } }
    else if (a === 'comfort') { var r2 = load()[id]; showComfort(r2 && r2.t); }
    else if (a === 'cfclose') { var cf = $('prCf'); if (cf) cf.remove(); }
    else if (a === 'read') { if (window.openChapterTop) window.openChapterTop(b.dataset.b, Number(b.dataset.c)); }
    else if (id) act(id, a);
  });
  function moreLine() {
    var o = load(), ids = Object.keys(o), d = ids.filter(function (k) { return due(o[k]); }).length, n = ids.filter(function (k) { return o[k].st === 'open'; }).length;
    return d ? d + ' to check in on today' : n ? 'Praying for ' + n + (n === 1 ? ' thing' : ' things') : 'Keep what you are praying for, and check in as time goes on.';
  }
  function moreRow() { var el = document.querySelector('#screen-more [data-screen="prayer"] .more-t i'); if (el) el.textContent = moreLine(); }
  window.Prayer = { render: render, reload: function () { var s = $('screen-prayer'); if (s && s.classList.contains('active')) render(); moreRow(); }, comfort: showComfort };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', moreRow); else setTimeout(moreRow, 0);
})();
