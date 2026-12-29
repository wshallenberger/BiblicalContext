/* profile.js — Your profile (More > Your profile): your name and streak, your Bible as a bookshelf that fills in, badges,
 * most-viewed chapters and plans in progress. Everything comes from what is already kept on this device (and synced when signed in):
 *   vi_reads_v1  { "john:3": { n: visits, f: first time, t: last time, ts } }   (app.js countRead)
 *   vi_days_v1   { "2026-12-28": { n: chapters opened that day, ts } }          (app.js countRead)
 *   vi_saved_v1, vi_notebook_v1, vi_plans_v1 (saved verses, notes, plans)
 * r352 (William's pick: the bookshelf, with the name, streak and smaller numbers on top, and A's badges). */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function json(k) { try { var o = JSON.parse(localStorage.getItem(k) || '{}'); return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; } }
  function books() { try { return manifest.books; } catch (e) { return []; } }
  function dayKey(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  var GOSPELS = ['matthew', 'mark', 'luke', 'john'];
  var SKEY = 'vi_study_v1';   // r354: study activity { 'd:john:3': Deep Dive, 'c:Matthew Henry': a commentary voice, 'g:<id>': a glossary entry, 'day:2026-12-28' }
  window.Track = function (kind, key, label) {
    if (!key) return;
    try {
      var o = json(SKEY), now = Date.now(), k = kind + ':' + key, r = o[k] || { n: 0 };
      if (r.t && now - r.t < 4000) return;              // the same thing opened twice in a moment is one visit
      r.n++; r.t = now; r.ts = now; if (label) r.l = label; o[k] = r;
      var dk = 'day:' + dayKey(new Date()), d = o[dk] || { n: 0 }; d.n++; d.ts = now; o[dk] = d;
      localStorage.setItem(SKEY, JSON.stringify(o));
    } catch (e) {}
  };
  var mode = (function () { try { return localStorage.getItem('vi_profile_mode') === 'study' ? 'study' : 'read'; } catch (e) { return 'read'; } })();

  // ---------- numbers ----------
  function stats(m) {
    var R = json('vi_reads_v1'), D = json('vi_days_v1'), per = {}, chapters = 0, voices = [], gloss = [];
    if (m === 'study') {
      var T = json(SKEY); R = {}; D = {};
      Object.keys(T).forEach(function (k) {
        var r = T[k], i = k.indexOf(':'), kind = k.slice(0, i), key = k.slice(i + 1);
        if (kind === 'd') R[key] = r; else if (kind === 'day') D[key] = r;
        else if (kind === 'c') voices.push({ k: key, n: r.n, t: r.t }); else if (kind === 'g') gloss.push({ k: key, l: r.l || key, n: r.n, t: r.t });
      });
      voices.sort(function (a, b) { return b.n - a.n || b.t - a.t; }); gloss.sort(function (a, b) { return b.t - a.t; });
    }
    Object.keys(R).forEach(function (k) { var b = k.split(':')[0]; per[b] = (per[b] || 0) + 1; chapters++; });
    var bs = books(), finished = [], started = 0, total = 0;
    bs.forEach(function (b) { total += b.totalChapters; var n = per[b.slug] || 0; if (n) started++; if (n >= b.totalChapters) finished.push(b.slug); });
    // streak: days in a row with a chapter opened, ending today (or yesterday, if today has not started yet)
    var streak = 0, best = 0, d = new Date();
    if (!D[dayKey(d)]) d.setDate(d.getDate() - 1);
    while (D[dayKey(d)]) { streak++; d.setDate(d.getDate() - 1); }
    var days = Object.keys(D).sort(), run = 0, prev = null;
    days.forEach(function (k) { var t = new Date(k + 'T12:00:00'); run = prev && Math.round((t - prev) / 864e5) === 1 ? run + 1 : 1; prev = t; if (run > best) best = run; });
    var S = json('vi_saved_v1'), saved = 0; Object.keys(S).forEach(function (k) { var r = S[k]; if (r && (r.f || r.c)) saved++; });
    var nb = json('vi_notebook_v1'), notes = Array.isArray(nb.notes) ? nb.notes.length : 0;
    var vn = Object.keys(json('vi_notes_v1')).length;
    var P = json('vi_plans_v1'), plans = Object.keys(P).length;
    var top = Object.keys(R).map(function (k) { return { k: k, n: R[k].n || 1, t: R[k].t || 0 }; }).sort(function (a, b) { return b.n - a.n || b.t - a.t; }).slice(0, 5);
    return { R: R, per: per, chapters: chapters, total: total, finished: finished, started: started, streak: streak, best: best, days: days.length,
             saved: saved, notes: notes + vn, plans: plans, top: top, voices: voices, gloss: gloss };
  }

  // ---------- badges ----------
  function studyBadges(s) {
    var fin = s.finished, has = function (b) { return fin.indexOf(b) >= 0; };
    return [
      { ic: 'stack', c: '#3f5f9a', n: 'First Deep Dive', d: 'Opened your first chapter Deep Dive', on: s.chapters >= 1 },
      { ic: 'stack', c: '#3f7f6a', n: '25 Deep Dives', d: 'Deep Dives on 25 different chapters', on: s.chapters >= 25 },
      { ic: 'check', c: '#8a6d0b', n: 'Dived a whole book', d: fin.length ? 'Done: ' + fin.slice(0, 3).map(name).join(', ') : 'A Deep Dive on every chapter of one book', on: fin.length >= 1 },
      { ic: 'cross', c: '#8c3f5a', n: 'Four Gospels, deep', d: 'Every chapter of all four Gospels', on: GOSPELS.every(has) },
      { ic: 'people', c: '#a0466a', n: 'Five voices', d: 'Read 5 different commentators', on: s.voices.length >= 5 },
      { ic: 'people', c: '#6a4a7a', n: 'A full table', d: 'Read 12 different commentators', on: s.voices.length >= 12 },
      { ic: 'book', c: '#9b6a3c', n: 'Word collector', d: 'Looked up 25 glossary entries', on: s.gloss.length >= 25 },
      { ic: 'flame', c: '#c0612b', n: '7 days of study', d: 'Studied every day for a week', on: s.best >= 7 }
    ];
  }
  function badges(s) {
    var fin = s.finished, has = function (b) { return fin.indexOf(b) >= 0; }, nt = books().filter(function (b) { return b.testament !== 'Old'; });
    var ntDone = nt.filter(function (b) { return has(b.slug); }).length;
    return [
      { ic: 'book', c: '#3f7f6a', n: 'First chapter', d: 'Opened your first chapter', on: s.chapters >= 1 },
      { ic: 'flame', c: '#c0612b', n: '7 days in a row', d: 'A chapter every day for a week', on: s.best >= 7 },
      { ic: 'flame', c: '#b8452e', n: '30 days in a row', d: 'A chapter every day for a month', on: s.best >= 30 },
      { ic: 'check', c: '#8a6d0b', n: 'Finished a book', d: fin.length ? 'Done: ' + fin.slice(0, 3).map(name).join(', ') + (fin.length > 3 ? ' and ' + (fin.length - 3) + ' more' : '') : 'Read every chapter of one book', on: fin.length >= 1 },
      { ic: 'cross', c: '#8c3f5a', n: 'All four Gospels', d: 'Matthew, Mark, Luke and John', on: GOSPELS.every(has) },
      { ic: 'scroll', c: '#3f5f9a', n: 'Half the New Testament', d: '14 of its 27 books', on: ntDone >= 14 },
      { ic: 'heart', c: '#a0466a', n: 'Ten saved verses', d: 'Saved or highlighted 10 verses', on: s.saved >= 10 },
      { ic: 'stack', c: '#5a6a7a', n: '100 chapters', d: 'Opened 100 different chapters', on: s.chapters >= 100 }
    ];
  }
  var ICON = {
    book: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5z"/>',
    flame: '<path d="M12 3c1 3 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3.5 2-4.5 0 2 1 3 2 3 0-3-1-5 1-8.5z"/>',
    check: '<circle cx="12" cy="12" r="9"/><path d="M8 12.5l2.6 2.5L16 9.5"/>',
    cross: '<path d="M12 3v18M7 8h10"/>',
    scroll: '<path d="M7 4h11v13a3 3 0 0 1-3 3H6a2 2 0 0 1-2-2v-1h11"/><path d="M7 4a2 2 0 0 0-2 2v11"/>',
    heart: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>',
    stack: '<path d="M4 8l8-4 8 4-8 4z"/><path d="M4 12l8 4 8-4M4 16l8 4 8-4"/>',
    people: '<circle cx="9" cy="8" r="3.2"/><circle cx="17" cy="9" r="2.4"/><path d="M3.5 19c.6-3.4 2.8-5.2 5.5-5.2s4.9 1.8 5.5 5.2M15 14.2c2.6-.3 4.6 1.3 5.3 4.4"/>'
  };
  function svg(k) { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICON[k] || '') + '</svg>'; }
  function name(slug) { var b = books().find(function (x) { return x.slug === slug; }); return b ? b.name : slug; }
  function label(k) { var p = k.split(':'); var n = name(p[0]); return (n === 'Psalms' ? 'Psalm' : n) + ' ' + p[1]; }
  var VC = ['#3f5f9a', '#a0466a', '#3f7f6a', '#c0612b', '#6a4a7a', '#8a6d0b', '#2f7f8f', '#8c4646'];
  function initials(n) { return String(n).replace(/[^A-Za-z ]/g, '').split(/\s+/).filter(Boolean).map(function (w) { return w.charAt(0); }).slice(0, 2).join('').toUpperCase() || '?'; }
  function colorOf(slug) { var b = books().find(function (x) { return x.slug === slug; }); return (b && b.color) || '#8a6d0b'; }

  // ---------- the bookshelf ----------
  function shelf(s, test) {
    var bs = books().filter(function (b) { return (b.testament === 'Old') === (test === 'OT'); });
    return '<div class="pf-shelf">' + bs.map(function (b) {
      var n = s.per[b.slug] || 0, pct = Math.min(1, n / b.totalChapters), h = Math.round(30 + Math.sqrt(b.totalChapters) * 6.2);
      var cls = 'pf-sp' + (pct >= 1 ? ' done' : n ? ' part' : '') + (pct >= 0.45 ? ' hi' : '');
      return '<button type="button" class="' + cls + '" data-pfb="' + b.slug + '" style="--bc:' + b.color + ';--h:' + Math.min(h, 72) + 'px;--p:' + Math.round(pct * 100) + '%" aria-label="' +
        esc(b.name + ': ' + n + ' of ' + b.totalChapters + ' chapters') + '"><i></i><span>' + esc(b.short || b.shortName || b.name) + '</span></button>';
    }).join('') + '</div>';
  }
  function nextUnread(slug, s) {
    var b = books().find(function (x) { return x.slug === slug; }); if (!b) return 1;
    for (var c = 1; c <= b.totalChapters; c++) if (!s.R[slug + ':' + c]) return c;
    return 1;
  }

  // ---------- the page ----------
  var last = null;
  function render() {
    var w = $('pfBody'); if (!w) return;
    var st = mode === 'study', s = stats(mode); last = s;
    var u = null; try { u = Sync.status().user; } catch (e) {}
    var nm = u ? (u.name || u.email || 'You') : (st ? 'Your study' : 'Your reading'), init = (u ? (u.name || u.email || 'Y') : 'Y').charAt(0).toUpperCase();
    var pct = s.total ? s.chapters / s.total : 0;
    var h = '<section class="pf-hero' + (st ? ' study' : '') + '"><div class="pf-av">' + esc(init) + '</div><div class="pf-who"><b>' + esc(nm) + '</b>' +
      '<span class="pf-streak' + (s.streak ? ' on' : '') + '">' + svg('flame') + (s.streak ? s.streak + '-day ' + (st ? 'study ' : '') + 'streak' : st ? 'Study today to start a streak' : 'Read today to start a streak') + '</span>' +
      (s.best > s.streak ? '<i>Best: ' + s.best + ' days</i>' : '') + '</div>' +
      (u ? '' : '<button type="button" class="pf-sign" data-ac-open>Sign in to sync</button>') + '</section>';
    h += '<div class="pf-mode" role="tablist"><button type="button" role="tab" data-pfm="read" aria-selected="' + !st + '"' + (st ? '' : ' class="on"') + '>' + svg('book') + 'Reading</button>' +
      '<button type="button" role="tab" data-pfm="study" aria-selected="' + st + '"' + (st ? ' class="on"' : '') + '>' + svg('stack') + 'Study</button></div>';
    var NUMS = st ? [[s.chapters, 'Deep Dives'], [s.started, s.started === 1 ? 'book' : 'books'], [s.voices.length, 'voices'], [s.gloss.length, 'glossary'], [s.days, 'study days']]
      : [[s.chapters, 'chapters'], [s.finished.length, s.finished.length === 1 ? 'book' : 'books'], [s.saved, 'saved'], [s.notes, 'notes'], [s.days, 'days read']];
    h += '<div class="pf-nums">' + NUMS.map(function (x, i) {
      return '<div class="pf-n n' + i + '"><b>' + x[0].toLocaleString() + '</b><span>' + x[1] + '</span></div>'; }).join('') + '</div>';
    h += '<section class="st-card pf-bible"><div class="pf-bh"><h3>' + (st ? 'Your Deep Dives' : 'Your Bible') + '</h3><span>' + s.chapters.toLocaleString() + ' of ' + s.total.toLocaleString() + ' chapters</span></div>' +
      '<div class="pf-bar"><i style="width:' + Math.max(pct ? 1.5 : 0, Math.round(pct * 1000) / 10) + '%"></i></div>' +
      '<p class="pf-k">Old Testament</p>' + shelf(s, 'OT') + '<p class="pf-k">New Testament</p>' + shelf(s, 'NT') +
      '<div class="pf-tip" id="pfTip" hidden></div>' +
      '<p class="pf-key"><span class="k0"></span>Not started <span class="k1"></span>Started <span class="k2"></span>Finished</p></section>';
    if (st) {
      var V = s.voices.slice(0, 8), vm = V.length ? V[0].n : 1;
      h += '<section class="st-card"><div class="pf-bh"><h3>Voices you\u2019ve read</h3><span>' + s.voices.length + ' commentator' + (s.voices.length === 1 ? '' : 's') + '</span></div>' +
        (V.length ? '<div class="pf-top">' + V.map(function (v, i) {
          return '<div class="pf-tr pf-vo" style="--c:' + VC[i % VC.length] + '"><b><span class="pf-vi">' + esc(initials(v.k)) + '</span>' + esc(v.k) + '</b><span class="pf-tb"><i style="width:' + Math.round(v.n / vm * 100) + '%"></i></span><em>' + v.n + '\u00d7</em></div>'; }).join('') + '</div>'
          : '<p class="st-hint">Tap a commentator in the Verse Inspector, or open one in Study \u203a Commentary, and they show up here.</p>') + '</section>';
    }
    var B = st ? studyBadges(s) : badges(s), got = B.filter(function (b) { return b.on; }).length;
    h += '<section class="st-card"><div class="pf-bh"><h3>Badges</h3><span>' + got + ' of ' + B.length + '</span></div><div class="pf-badges">' + B.map(function (b) {
      return '<div class="pf-bd' + (b.on ? ' on' : '') + '" style="--c:' + b.c + '" title="' + esc(b.d) + '"><span>' + svg(b.ic) + '</span><b>' + esc(b.n) + '</b><i>' + esc(b.d) + '</i></div>'; }).join('') + '</div></section>';
    if (st) {
      if (s.gloss.length) h += '<section class="st-card pf-gl"><div class="pf-bh"><h3>Glossary</h3><span>' + s.gloss.length + ' looked up</span></div><div class="pf-chips">' +
        s.gloss.slice(0, 12).map(function (g) { return '<button type="button" data-pfg="' + esc(g.k) + '">' + esc(g.l) + '</button>'; }).join('') + '</div></section>';
    } else if (s.top.length) {
      var mx = s.top[0].n;
      h += '<section class="st-card"><h3>Most viewed</h3><div class="pf-top">' + s.top.map(function (t) {
        var p = t.k.split(':');
        return '<button type="button" class="pf-tr" data-pfr="' + esc(t.k) + '" style="--c:' + colorOf(p[0]) + '"><b>' + esc(label(t.k)) + '</b><span class="pf-tb"><i style="width:' + Math.round(t.n / mx * 100) + '%"></i></span><em>' + t.n + '×</em></button>'; }).join('') + '</div></section>';
    }
    if (!st) h += '<section class="st-card" id="pfPlans" hidden></section>';
    h += '<section class="st-card pf-soon"><span class="pf-si">' + svg('people') + '</span><div><b>Read together</b><p>Coming later: invite friends, make a reading plan together, and keep each other going by seeing each other\u2019s progress.</p></div></section>';
    w.innerHTML = h;
    if (!st) plansCard();
  }
  function plansCard() {
    var box = $('pfPlans'); if (!box) return;
    var P = json('vi_plans_v1'), ids = Object.keys(P); if (!ids.length) return;
    fetch('data/plans.json').then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }).then(function (d) {
      var list = (d && d.plans) || [], rows = [];
      ids.forEach(function (id) {
        var p = list.find(function (x) { return x.id === id; }); if (!p) return;
        var done = 0; for (var i = 1; i <= p.days.length; i++) if (P[id].d && P[id].d[i]) done++;
        rows.push('<button type="button" class="pf-pl" data-pfp="' + esc(id) + '"><b>' + esc(p.title) + '</b><span class="pf-tb"><i style="width:' + Math.round(done / p.days.length * 100) + '%"></i></span><em>' + (done >= p.days.length ? 'Done' : 'Day ' + Math.min(p.days.length, done + 1) + ' of ' + p.days.length) + '</em></button>');
      });
      if (!rows.length) return;
      box.innerHTML = '<h3>Reading plans</h3>' + rows.join(''); box.hidden = false;
    });
  }
  document.addEventListener('click', function (e) {
    var t = e.target.closest && e.target.closest('#screen-profile [data-pfb], #screen-profile [data-pfr], #screen-profile [data-pfp], #screen-profile [data-pfgo], #screen-profile [data-pfm], #screen-profile [data-pfg]');
    if (!t) return;
    if (t.dataset.pfm) { mode = t.dataset.pfm; try { localStorage.setItem('vi_profile_mode', mode); } catch (x) {} render(); return; }
    if (t.dataset.pfg) { goToScreen('glossary'); try { Gl.open(t.dataset.pfg); } catch (x) {} return; }
    if (t.dataset.pfb) {
      var tip = $('pfTip'), b = books().find(function (x) { return x.slug === t.dataset.pfb; }), s = last || stats(mode); if (!tip || !b) return;
      var n = s.per[b.slug] || 0, c = nextUnread(b.slug, s);
      Array.prototype.forEach.call(document.querySelectorAll('.pf-sp.sel'), function (x) { x.classList.remove('sel'); }); t.classList.add('sel');
      tip.style.setProperty('--bc', b.color);
      tip.innerHTML = '<b>' + esc(b.name) + '</b><span>' + (n >= b.totalChapters ? 'Finished: all ' + b.totalChapters + ' chapters' : n + ' of ' + b.totalChapters + ' chapters ' + (mode === 'study' ? 'dived' : 'read')) + '</span>' +
        '<button type="button" data-pfgo="' + b.slug + ':' + c + '">' + (mode === 'study' ? (n ? 'Deep Dive chapter ' + c : 'Deep Dive ' + esc(b.name) + ' 1') : n ? (n >= b.totalChapters ? 'Read it again' : 'Continue at chapter ' + c) : 'Start ' + esc(b.name)) + ' \u203a</button>';
      tip.hidden = false;
    } else if (t.dataset.pfr || t.dataset.pfgo) {
      var p = (t.dataset.pfr || t.dataset.pfgo).split(':');
      if (mode === 'study' && t.dataset.pfgo) { try { openPassage(p[0], Number(p[1]), 1, true); } catch (x) { if (window.openChapterTop) window.openChapterTop(p[0], Number(p[1])); } }
      else if (window.openChapterTop) window.openChapterTop(p[0], Number(p[1]));
    } else if (t.dataset.pfp) { goToScreen('plans'); try { Plans.go(t.dataset.pfp); } catch (x) {} }
  });
  function moreLine() {
    var s = stats();
    return s.streak ? s.streak + '-day streak \u00b7 ' + s.chapters + ' chapters read' : s.chapters ? s.chapters + ' chapters read \u00b7 ' + s.finished.length + ' books finished' : 'Your streak, your Bible filling in, and badges.';
  }
  function moreRow() { var el = document.querySelector('#screen-more [data-screen="profile"] .more-t i'); if (el) el.textContent = moreLine(); }
  window.Profile = { render: render, moreRow: moreRow, reload: function () { var s = $('screen-profile'); if (s && s.classList.contains('active')) render(); moreRow(); } };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', moreRow); else setTimeout(moreRow, 0);
})();
