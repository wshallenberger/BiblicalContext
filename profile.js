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

  // ---------- numbers ----------
  function stats() {
    var R = json('vi_reads_v1'), D = json('vi_days_v1'), per = {}, chapters = 0;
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
             saved: saved, notes: notes + vn, plans: plans, top: top };
  }

  // ---------- badges ----------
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
    var s = stats(); last = s;
    var u = null; try { u = Sync.status().user; } catch (e) {}
    var nm = u ? (u.name || u.email || 'You') : 'Your reading', init = (u ? (u.name || u.email || 'Y') : 'Y').charAt(0).toUpperCase();
    var pct = s.total ? s.chapters / s.total : 0;
    var h = '<section class="pf-hero"><div class="pf-av">' + esc(init) + '</div><div class="pf-who"><b>' + esc(nm) + '</b>' +
      '<span class="pf-streak' + (s.streak ? ' on' : '') + '">' + svg('flame') + (s.streak ? s.streak + '-day streak' : 'Read today to start a streak') + '</span>' +
      (s.best > s.streak ? '<i>Best: ' + s.best + ' days</i>' : '') + '</div>' +
      (u ? '' : '<button type="button" class="pf-sign" data-ac-open>Sign in to sync</button>') + '</section>';
    h += '<div class="pf-nums">' + [[s.chapters, 'chapters'], [s.finished.length, s.finished.length === 1 ? 'book' : 'books'], [s.saved, 'saved'], [s.notes, 'notes'], [s.days, 'days read']].map(function (x, i) {
      return '<div class="pf-n n' + i + '"><b>' + x[0].toLocaleString() + '</b><span>' + x[1] + '</span></div>'; }).join('') + '</div>';
    h += '<section class="st-card pf-bible"><div class="pf-bh"><h3>Your Bible</h3><span>' + s.chapters.toLocaleString() + ' of ' + s.total.toLocaleString() + ' chapters</span></div>' +
      '<div class="pf-bar"><i style="width:' + Math.max(pct ? 1.5 : 0, Math.round(pct * 1000) / 10) + '%"></i></div>' +
      '<p class="pf-k">Old Testament</p>' + shelf(s, 'OT') + '<p class="pf-k">New Testament</p>' + shelf(s, 'NT') +
      '<div class="pf-tip" id="pfTip" hidden></div>' +
      '<p class="pf-key"><span class="k0"></span>Not started <span class="k1"></span>Started <span class="k2"></span>Finished</p></section>';
    var B = badges(s), got = B.filter(function (b) { return b.on; }).length;
    h += '<section class="st-card"><div class="pf-bh"><h3>Badges</h3><span>' + got + ' of ' + B.length + '</span></div><div class="pf-badges">' + B.map(function (b) {
      return '<div class="pf-bd' + (b.on ? ' on' : '') + '" style="--c:' + b.c + '" title="' + esc(b.d) + '"><span>' + svg(b.ic) + '</span><b>' + esc(b.n) + '</b><i>' + esc(b.d) + '</i></div>'; }).join('') + '</div></section>';
    if (s.top.length) {
      var mx = s.top[0].n;
      h += '<section class="st-card"><h3>Most viewed</h3><div class="pf-top">' + s.top.map(function (t) {
        var p = t.k.split(':');
        return '<button type="button" class="pf-tr" data-pfr="' + esc(t.k) + '" style="--c:' + colorOf(p[0]) + '"><b>' + esc(label(t.k)) + '</b><span class="pf-tb"><i style="width:' + Math.round(t.n / mx * 100) + '%"></i></span><em>' + t.n + '×</em></button>'; }).join('') + '</div></section>';
    }
    h += '<section class="st-card" id="pfPlans" hidden></section>';
    h += '<section class="st-card pf-soon"><span class="pf-si">' + svg('people') + '</span><div><b>Read together</b><p>Coming later: invite friends, make a reading plan together, and keep each other going by seeing each other\u2019s progress.</p></div></section>';
    w.innerHTML = h;
    plansCard();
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
    var t = e.target.closest && e.target.closest('#screen-profile [data-pfb], #screen-profile [data-pfr], #screen-profile [data-pfp], #screen-profile [data-pfgo]');
    if (!t) return;
    if (t.dataset.pfb) {
      var tip = $('pfTip'), b = books().find(function (x) { return x.slug === t.dataset.pfb; }), s = last || stats(); if (!tip || !b) return;
      var n = s.per[b.slug] || 0, c = nextUnread(b.slug, s);
      Array.prototype.forEach.call(document.querySelectorAll('.pf-sp.sel'), function (x) { x.classList.remove('sel'); }); t.classList.add('sel');
      tip.style.setProperty('--bc', b.color);
      tip.innerHTML = '<b>' + esc(b.name) + '</b><span>' + (n >= b.totalChapters ? 'Finished: all ' + b.totalChapters + ' chapters' : n + ' of ' + b.totalChapters + ' chapters read') + '</span>' +
        '<button type="button" data-pfgo="' + b.slug + ':' + c + '">' + (n ? (n >= b.totalChapters ? 'Read it again' : 'Continue at chapter ' + c) : 'Start ' + esc(b.name)) + ' \u203a</button>';
      tip.hidden = false;
    } else if (t.dataset.pfr || t.dataset.pfgo) {
      var p = (t.dataset.pfr || t.dataset.pfgo).split(':'); if (window.openChapterTop) window.openChapterTop(p[0], Number(p[1]));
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
