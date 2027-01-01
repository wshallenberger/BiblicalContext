/* rmode.js — Reader's layout and the Hebrew Poetry Guide.
 *
 * Reader's layout (Settings "Layout: Reader's", or the reader's view button): the chapter is set in the BSB's own paragraphs and
 * poetry lines (data/layout/<book>.json, built from the BSB USFM), with no verse numbers. Each piece of text is still a
 * .verse element (data-verse, data-a/data-b = character range of the verse it shows), so tapping opens the verse card,
 * highlights and red letters keep working.
 *
 * Poetry guide (Settings "Poetry guide: On"): for chapters in data/poetry.json, a card at the top explains the structure,
 * each part of the poem gets a colour and a letter (A B C B' A', or the Hebrew letter of an acrostic), and repeated
 * phrases (refrains, bookends) are marked. Works in both layouts.
 *
 * The app calls: RM.prep(book) before drawing a chapter, RM.render(ch) inside renderChapter (true = it drew the chapter),
 * RM.after(book, chap) after drawing, RM.soon() after a verse's text is repainted (another version, back to the BSB).
 */
(function () {
  'use strict';
  var LAY = {}, LAYP = {}, PG = null, PGP = null;
  var COL = { A: 1, B: 2, C: 3, D: 4, E: 5, R: 6 };
  function $(id) { return document.getElementById(id); }
  function st() { try { return window.ViSettings ? ViSettings.get() : {}; } catch (e) { return {}; } }
  function readerOn() { return st().layout === 'reader'; }
  function guideOn() { return st().poetry === 'on'; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function getJ(u) { return fetch(u).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }); }

  function loadLayout(book) {
    if (LAY[book] !== undefined) return Promise.resolve(LAY[book]);
    if (!LAYP[book]) LAYP[book] = getJ('data/layout/' + book + '.json').then(function (d) { LAY[book] = d; return d; }, function () { delete LAYP[book]; return null; });
    return LAYP[book];
  }
  function loadGuide() {
    if (PG) return Promise.resolve(PG);
    if (!PGP) PGP = getJ('data/poetry.json').then(function (d) { PG = d; return d; }, function () { PGP = null; return null; });
    return PGP;
  }
  function prep(book) {
    var w = [];
    if (readerOn()) w.push(loadLayout(book));
    if (guideOn()) w.push(loadGuide());
    return Promise.all(w).catch(function () {});
  }

  // ---------- Reader's layout ----------
  // the verse text from a to b, with the words of Jesus in red where they fall inside that range
  function subFrag(book, chap, num, text, a, b) {
    var f = document.createDocumentFragment(), sp = (typeof rlSpans === 'function' && rlSpans(book, chap, num)) || [], p = a;
    sp.forEach(function (r) {
      var x = Math.max(a, r[0]), y = Math.min(b, r[1]); if (x >= y) return;
      if (x > p) f.appendChild(document.createTextNode(text.slice(p, x)));
      var s = document.createElement('span'); s.className = 'wj'; s.textContent = text.slice(x, y); f.appendChild(s); p = y;
    });
    if (p < b) f.appendChild(document.createTextNode(text.slice(p, b)));
    return f;
  }
  function render(ch) {
    var box = $('verseList');
    if (box) box.classList.remove('rd-flow');
    if (!readerOn() || !ch) return false;
    var book = currentBook, chap = currentChapterNum, L = LAY[book] && LAY[book][String(chap)];
    if (!L) return false;
    var texts = {}; ch.verses.forEach(function (v) { texts[v.num] = v.text; });
    box.innerHTML = ''; box.classList.add('rd-flow');
    if (ch.superscription) { var t = document.createElement('p'); t.className = 'ps-title'; t.textContent = ch.superscription; t.dataset.bsb = ch.superscription; box.appendChild(t); }
    L.forEach(function (blk) {
      var stl = blk[0], segs = blk[1];
      if (stl === 'b') { var g = document.createElement('div'); g.className = 'rd-b'; box.appendChild(g); return; }
      var d = document.createElement('p'); d.className = 'rd-blk rd-' + stl;
      segs.forEach(function (sg) {
        var v = sg[0], a = sg[1], b = sg[2], tx = texts[v]; if (tx == null) return;
        if (d.lastChild && !/\s$/.test(d.lastChild.textContent)) d.appendChild(document.createTextNode(' '));      // two verses side by side in a paragraph
        var s = document.createElement('span'); s.className = 'verse rd-seg'; s.dataset.verse = v; s.dataset.a = a; s.dataset.b = b;
        s.appendChild(subFrag(book, chap, v, tx, a, Math.min(b, tx.length)));
        s.addEventListener('click', function () { openSummary(v); });
        d.appendChild(s);
      });
      box.appendChild(d);
    });
    // r236: the button to the next chapter is added by app.js (addNextChapterBtn) for every layout
    return true;
  }

  // ---------- Poetry guide ----------
  function colOf(k, i, kind) {
    if (!k) return 0;
    if (kind === 'acrostic') return (i % 2) ? 2 : 1;
    if (kind === 'stanzas') return (i % 5) + 1;   // movements in order: each part its own colour
    var ix = k.charCodeAt(0) - 65;
    if (kind === 'frame' && ix > 0 && ix < 26 && k !== 'R') return ((ix - 1) % 4) + 2;   // inside the bookends: never the bookend colour
    if (COL[k.charAt(0)]) return COL[k.charAt(0)];
    return (ix >= 0 && ix < 26) ? (ix % 5) + 1 : 0;   // F, G, H... keep cycling
  }
  function refOf(book, chap, p) { return 'v' + p.v + (p.from ? 'b' : ''); }
  function guideFor(book, chap) { return PG && PG[book + '/' + chap] || null; }
  // elements for verse v, in reading order
  function els(v) { return Array.prototype.slice.call(document.querySelectorAll('#verseList .verse[data-verse="' + v + '"]')); }
  // the text nodes of a verse element, without its number, marks or our own chips
  function textNodes(el) {
    var out = [], w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, { acceptNode: function (n) {
      var p = n.parentNode; while (p && p !== el) { if (p.classList && (p.classList.contains('verse-num') || p.classList.contains('vmk') || p.classList.contains('pg-chip') || p.classList.contains('gk-tag'))) return NodeFilter.FILTER_REJECT; p = p.parentNode; }
      return NodeFilter.FILTER_ACCEPT; } });
    while (w.nextNode()) out.push(w.currentNode);
    return out;
  }
  // put node before the first occurrence of words inside verse v (or at the start of the verse)
  function insertAt(v, words, node) {
    var list = els(v);
    for (var i = 0; i < list.length; i++) {
      var tn = textNodes(list[i]);
      if (!words) {
        if (tn.length) { tn[0].parentNode.insertBefore(node, tn[0]); return list[i]; }
        continue;
      }
      for (var j = 0; j < tn.length; j++) {
        var at = tn[j].nodeValue.indexOf(words);
        if (at >= 0) { var rest = tn[j].splitText(at); rest.parentNode.insertBefore(node, rest); return list[i]; }
      }
    }
    return null;
  }
  function markPhrase(el, ph) {
    textNodes(el).forEach(function (n) {
      var at = n.nodeValue.indexOf(ph);
      while (at >= 0) {
        var mid = n.splitText(at), after = mid.splitText(ph.length);
        var m = document.createElement('mark'); m.className = 'pg-ref'; mid.parentNode.insertBefore(m, mid); m.appendChild(mid);
        n = after; at = n.nodeValue.indexOf(ph);
      }
    });
  }
  function clearGuide() {
    var box = $('verseList'); if (!box) return;
    box.classList.remove('pg-has');
    box.querySelectorAll('.pg-card,.pg-chip').forEach(function (x) { x.remove(); });
    box.querySelectorAll('mark.pg-ref').forEach(function (m) { var p = m.parentNode; while (m.firstChild) p.insertBefore(m.firstChild, m); p.removeChild(m); p.normalize(); });
    box.querySelectorAll('[class*="pg-"]').forEach(function (x) { for (var i = 0; i <= 6; i++) { x.classList.remove('pg-c' + i); x.classList.remove('pg-b' + i); } });
  }
  var KINDN = { chiasm: 'a mirror poem', frame: 'with bookends', center: 'built around its center', refrain: 'with a refrain', acrostic: 'an alphabet poem', pairs: 'in pairs', stanzas: 'in movements' };
  // the verses the poem covers: from its first lettered part to the end of its last one
  function spanOf(g, nv) {
    var ks = [], i;
    for (i = 0; i < g.parts.length; i++) if (g.parts[i].k) ks.push(i);
    if (!ks.length) return null;
    var last = ks[ks.length - 1], nx = g.parts[last + 1];
    return { a: g.parts[ks[0]].v, b: nx ? (nx.from ? nx.v : nx.v - 1) : nv };
  }
  // r181: a closed box at the top. Closed it shows "Poetry Guide (verses x–y)" and the kind of poem; open it shows the rest.
  function card(g, book, chap, nv) {
    var parts = g.parts.filter(function (p) { return p.k; });
    var chips = g.kind === 'acrostic'
      ? '<div class="pg-abc">' + parts.map(function (p, i) { return '<span class="pg-l pg-c' + colOf(p.k, i, g.kind) + '" title="' + esc(p.t) + '">' + esc(p.h || '') + '</span>'; }).join('') + '</div>'
      : '<ol class="pg-parts">' + g.parts.map(function (p, i) { var n = g.parts.slice(0, i).filter(function (q) { return q.k; }).length; return p.k ? '<li><span class="pg-k pg-c' + colOf(p.k, n, g.kind) + '">' + esc(p.k) + '</span><span class="pg-t">' + esc(p.t) + '</span><span class="pg-v">' + esc(refOf(book, chap, p)) + '</span></li>' : ''; }).join('') + '</ol>';
    var sp = spanOf(g, nv), rng = sp ? (sp.a === sp.b ? 'verse ' + sp.a : 'verses ' + sp.a + '–' + sp.b) : '';
    var c = document.createElement('details'); c.className = 'pg-card';
    c.innerHTML = '<summary class="pg-hd"><span class="pg-tag">Poetry Guide' + (rng ? ' <i>(' + rng + ')</i>' : '') + '</span>' +
        '<span class="pg-form">' + esc(g.form) + (KINDN[g.kind] ? ' <i>· ' + KINDN[g.kind] + '</i>' : '') + '</span><span class="pg-chev" aria-hidden="true"></span></summary>' +
      '<div class="pg-body"><p class="pg-sum">' + esc(g.sum) + '</p>' + chips +
      (g.notes && g.notes.length ? '<div class="pg-notes"><b>What to notice</b><ul>' + g.notes.map(function (n) { return '<li>' + esc(n) + '</li>'; }).join('') + '</ul></div>' : '') +
      '<div class="pg-btns"><button type="button" class="pg-how">How Hebrew poetry works</button><button type="button" class="pg-viz">View in Visualizer ›</button></div></div>';
    c.querySelector('.pg-how').addEventListener('click', openHow);
    c.querySelector('.pg-viz').addEventListener('click', function () { if (window.PoetryViz) PoetryViz.open(book + '/' + chap); });
    return c;
  }
  function applyGuide(book, chap) {
    clearGuide();
    if (!guideOn()) return;
    var g = guideFor(book, chap), box = $('verseList'); if (!g || !box) return;
    box.classList.add('pg-has');
    var nv0 = Math.max.apply(null, Array.prototype.map.call(box.querySelectorAll('.verse[data-verse]'), function (e) { return Number(e.dataset.verse); }).concat([0]));
    var pt = box.querySelector(':scope > .ps-title'); box.insertBefore(card(g, book, chap, nv0), pt ? pt.nextSibling : box.firstChild);
    // colour each verse by the part it starts in
    var nums = Array.prototype.map.call(box.querySelectorAll('.verse[data-verse]'), function (e) { return Number(e.dataset.verse); });
    var vmax = Math.max.apply(null, nums.concat([0]));
    for (var v = 1; v <= vmax; v++) {
      var idx = -1;
      g.parts.forEach(function (p, i) { if (p.v < v || (p.v === v && !p.from)) idx = i; });
      if (idx < 0) continue;
      var c = colOf(g.parts[idx].k, g.parts.filter(function (p, j) { return p.k && j < idx; }).length, g.kind);
      if (c) els(v).forEach(function (e) { e.classList.add('pg-c' + c); });
      // a part that starts inside this verse colours the text from there on, to the next such part (reader's layout pieces only)
      var segs = els(v).filter(function (e) { return e.classList.contains('rd-seg'); }), at = {};
      g.parts.forEach(function (p, i) {
        if (p.v !== v || !p.from) return;
        for (var s = 0; s < segs.length; s++) if (segs[s].textContent.indexOf(p.from) === 0) { at[s] = colOf(p.k, g.parts.filter(function (q, j) { return q.k && j < i; }).length, g.kind); break; }
      });
      var cur = null;
      segs.forEach(function (e, s) {
        if (s in at) cur = at[s];
        if (cur === null) return;
        for (var z = 0; z <= 6; z++) e.classList.remove('pg-c' + z);
        if (cur) e.classList.add('pg-c' + cur);
      });
    }
    // in Reader's layout each line or paragraph takes the colour of the part it starts in (a bar down its left side)
    box.querySelectorAll('.rd-blk').forEach(function (bk) {
      var f = bk.querySelector('.rd-seg'); if (!f) return;
      for (var z = 1; z <= 6; z++) if (f.classList.contains('pg-c' + z)) { bk.classList.add('pg-b' + z); break; }
    });
    // a letter chip where each part begins
    var n = 0;
    g.parts.forEach(function (p) {
      if (!p.k) return;
      var chip = document.createElement('span'); chip.className = 'pg-chip pg-c' + colOf(p.k, n, g.kind); n++;
      chip.textContent = g.kind === 'acrostic' ? (p.h || p.k) : p.k;
      chip.title = p.t;
      insertAt(p.v, p.from || null, chip);
    });
    (g.ref || []).forEach(function (ph) { box.querySelectorAll('.verse').forEach(function (e) { markPhrase(e, ph); }); });
  }
  // ---------- r182: kinds of writing (data/genre.json): a colored bar down each passage and a label where a new kind begins ----------
  var GK = null, gkP = null;
  var GKN = { story: 'Story', poetry: 'Poetry', speech: 'Speech', law: 'Law', prophecy: 'Prophecy', wisdom: 'Wisdom', song: 'Prayer & song', list: 'Genealogy & lists', parable: 'Parable', letter: 'Letter', apoc: 'Apocalyptic' };
  var GKD = { story: 'Events told in order: what happened, to whom, and where.', poetry: 'Poems and blessings in paired lines, outside the Psalms.', speech: 'A sermon, teaching or address spoken to listeners.',
    law: 'Commands and rules for worship and daily life.', prophecy: 'God’s message through a prophet: warning, judgment and hope.', wisdom: 'Sayings and reflections on how to live well.',
    song: 'Psalms, hymns and prayers addressed to God.', list: 'Family lines, census counts, borders and names.', parable: 'A short story Jesus told to make a point.',
    letter: 'A letter written to a church or a person.', apoc: 'Visions full of symbols about God’s victory and the end.' };
  function genreOn() { var s = st(); return s.layout === 'study' && (s.lyr || []).indexOf('gn') >= 0; }
  function loadGenre() { return gkP || (gkP = fetch('data/genre.json').then(function (r) { return r.ok ? r.json() : {}; }).catch(function () { gkP = null; return {}; }).then(function (d) { GK = d || {}; return GK; })); }
  function clearGenre() {
    var box = $('verseList'); if (!box) return;
    box.classList.remove('gk-has');
    box.querySelectorAll('.gk-key,.gk-tag').forEach(function (x) { x.remove(); });
    box.querySelectorAll('[data-gk]').forEach(function (x) { x.removeAttribute('data-gk'); x.removeAttribute('data-gkm'); });
  }
  function applyGenre(book, chap) {
    clearGenre();
    var runs = GK && GK[book] && GK[book][String(chap)], box = $('verseList');
    if (!runs || !box) return;
    box.classList.add('gk-has');
    var nums = Array.prototype.map.call(box.querySelectorAll('.verse[data-verse]'), function (e) { return Number(e.dataset.verse); });
    var vmax = Math.max.apply(null, nums.concat([0])), seen = [];
    runs.forEach(function (r, i) {
      var to = i + 1 < runs.length ? runs[i + 1][0] - 1 : vmax;
      if (seen.indexOf(r[1]) < 0) seen.push(r[1]);
      for (var v = r[0]; v <= to; v++) els(v).forEach(function (e) { e.setAttribute('data-gk', r[1]); });
      for (var u = r[0]; u < to; u++) els(u).forEach(function (e) { e.setAttribute('data-gkm', ''); });   // r393: one bar down the whole run
      var tag = document.createElement('span'); tag.className = 'gk-tag'; tag.setAttribute('data-gk', r[1]); tag.textContent = GKN[r[1]] || r[1]; tag.title = GKD[r[1]] || '';
      for (var w = r[0]; w <= to; w++) if (insertAt(w, null, tag)) break;
    });
    // in Reader's layout each line or paragraph takes the kind of the piece it starts with
    box.querySelectorAll('.rd-blk').forEach(function (bk) { var f = bk.querySelector('.rd-seg[data-gk]'); if (f) bk.setAttribute('data-gk', f.getAttribute('data-gk')); });
    var key = document.createElement('details'); key.className = 'gk-key';
    key.innerHTML = '<summary><span class="gk-kt">Kinds of writing</span>' + seen.map(function (k) { return '<span class="gk-tag" data-gk="' + k + '">' + esc(GKN[k] || k) + '</span>'; }).join('') + '<span class="pg-chev" aria-hidden="true"></span></summary>' +
      '<div class="gk-body">' + seen.map(function (k) { return '<p><span class="gk-dot" data-gk="' + k + '"></span><b>' + esc(GKN[k]) + '.</b> ' + esc(GKD[k] || '') + '</p>'; }).join('') +
      '<p class="gk-note">The colors mark the main kind of each passage. You can turn them off under Layers in the Read options.</p></div>';
    var at = box.querySelector(':scope > .pg-card') || box.querySelector(':scope > .ps-title'); box.insertBefore(key, at ? at.nextSibling : box.firstChild);   // after the poetry guide, if there is one
  }
  function after(book, chap) {
    if (!genreOn()) clearGenre();
    else loadGenre().then(function () { if (book === currentBook && chap === currentChapterNum) applyGenre(book, chap); });
    if (!guideOn()) { clearGuide(); return; }
    loadGuide().then(function () { if (book === currentBook && chap === currentChapterNum) applyGuide(book, chap); });
  }
  var soonT = 0;
  function soon() { clearTimeout(soonT); soonT = setTimeout(function () { if (typeof currentBook !== 'undefined') after(currentBook, currentChapterNum); }, 30); }

  // ---------- "How Hebrew poetry works" ----------
  var HOW = [
    ['Parallel lines', 'Hebrew poetry rhymes ideas, not sounds. A second line echoes the first ("He makes me lie down in green pastures; He leads me beside quiet waters"), contrasts it ("the LORD guards the path of the righteous, but the way of the wicked will perish"), or carries it further. In Reader’s layout the second line is indented.'],
    ['Chiasm (mirror pattern)', 'Ideas are laid out A B C B’ A’: the second half mirrors the first. The center usually holds the main point. Matching parts share a color.'],
    ['Bookends (inclusio)', 'The same words open and close a poem or section, framing what is inside and telling you what it is about.'],
    ['Refrain', 'A repeated line closes each stanza, like a chorus. It is often the line to remember.'],
    ['Acrostic', 'Each verse or stanza begins with the next letter of the Hebrew alphabet, aleph to taw (22 letters). It says "complete, A to Z" and made poems easier to memorize.'],
    ['Movements', 'Many poems move through stages without a mirror or refrain: a cry for help, then trust, then praise. The guide gives each stage its own color and letter, in order.'],
    ['Selah', 'A word in 39 psalms and Habakkuk 3, probably a pause or musical break. Its exact meaning is unknown.']
  ];
  function openHow() {
    var m = $('pgHow');
    if (!m) {
      m = document.createElement('div'); m.id = 'pgHow'; m.className = 'pg-how-wrap';
      m.innerHTML = '<div class="pg-how-box" role="dialog" aria-modal="true" aria-label="How Hebrew poetry works"><div class="pg-how-hd"><h3>How Hebrew poetry works</h3><button type="button" class="pg-x" aria-label="Close">×</button></div>' +
        HOW.map(function (h) { return '<div class="pg-how-i"><b>' + esc(h[0]) + '</b><p>' + esc(h[1]) + '</p></div>'; }).join('') +
        '<div class="pg-how-i"><b>Every poetry guide</b><p class="pg-list" id="pgList"></p><button type="button" class="pg-how pg-shapes">See their shapes in Visualize ›</button></div></div>';
      document.body.appendChild(m);
      m.addEventListener('click', function (ev) {
        if (ev.target.closest('.pg-shapes')) { m.classList.remove('open'); var k = null; try { if (guideFor(currentBook, currentChapterNum)) k = currentBook + '/' + currentChapterNum; } catch (e) {} if (window.PoetryViz) PoetryViz.open(k); return; }
        if (ev.target === m || ev.target.closest('.pg-x')) m.classList.remove('open');
      });
    }
    loadGuide().then(function () { var l = $('pgList'); if (l) l.innerHTML = listHtml(); bindList(l, function () { m.classList.remove('open'); }); });
    m.classList.add('open');
  }
  function bookTitle(b) { return b.split('-').map(function (w) { return /^\d/.test(w) ? w : w.charAt(0).toUpperCase() + w.slice(1); }).join(' '); }
  // every guide, grouped by book: the book's name, then its chapter numbers
  function listHtml() {
    if (!PG) return '';
    var by = {}, order = [];
    Object.keys(PG).forEach(function (k) { var b = k.split('/')[0]; if (!by[b]) { by[b] = []; order.push(b); } by[b].push(Number(k.split('/')[1])); });
    return order.map(function (b) {
      return '<span class="pg-lb"><b>' + esc(bookTitle(b)) + '</b>' + by[b].sort(function (x, y) { return x - y; }).map(function (c) { return '<button type="button" data-pg="' + b + '/' + c + '">' + c + '</button>'; }).join('') + '</span>';
    }).join('');
  }
  function bindList(el, done) {
    if (!el || el.dataset.bound) return; el.dataset.bound = '1';
    el.addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-pg]'); if (!b) return;
      var p = b.dataset.pg.split('/');
      if (!guideOn() && window.ViSettings) ViSettings.set('poetry', 'on');
      if (done) done();
      if (typeof openPassage === 'function') openPassage(p[0], Number(p[1]), 1).then(function () { setTimeout(function () { var r = $('reader'); if (r) r.scrollTop = 0; var sc = document.querySelector('#screen-read .scroll'); if (sc) sc.scrollTop = 0; }, 150); });
    });
  }

  // ---------- the view button in the reader ----------
  // Layout, the poetry guide (only on a chapter that has one), and the reading settings, so they can be changed without leaving the chapter.
  var SBK = [['ws', 'Word studies', '#6b4fa0'], ['cm', 'Commentary', '#a07a12'], ['q', 'Quotes', '#b8890b'], ['gp', 'Gospel parallels', '#2b7f8e'], ['mp', 'Maps', '#3d6e57'],
    ['ar', 'Archaeology', '#6b5a2a'], ['pp', 'People', '#a0522d'], ['gl', 'Glossary', '#7a6a3a'], ['th', 'Themes', '#4f6b3a'], ['hs', 'History', '#4d6b7a'],
    ['id', 'Idioms', '#3567a8'], ['nm', 'Names of God', '#b0412e'], ['po', 'Poetry', '#8a4a72'], ['fl', 'The flow', '#7a5a2a']];   // the same kinds as sbible.js
  var SHORT = { literata: 'Literata', lora: 'Lora', source: 'Source', georgia: 'Georgia', plex: 'Plex Sans', atkinson: 'Atkinson' };
  function seg(k, opts) { return '<div class="rv-seg">' + opts.map(function (o) { return '<button type="button" data-rk="' + k + '" data-rv="' + o[0] + '">' + o[1] + '</button>'; }).join('') + '</div>'; }
  function paintMenu() {
    var m = $('rdViewMenu'); if (!m || !m.innerHTML) return;
    var s = st(), V = window.ViSettings || {};
    m.querySelectorAll('[data-rk]').forEach(function (b) { b.classList.toggle('on', String(s[b.dataset.rk]) === b.dataset.rv); });
    m.querySelectorAll('[data-rf]').forEach(function (b) { b.classList.toggle('on', s.font === b.dataset.rf); });
    var marg = s.layout === 'study' && window.SB && SB.can && SB.can();   // r399: on a wide screen Study is the margins, and each kind can be turned off
    var ly = $('rvLy'); if (ly) { ly.hidden = s.layout !== 'study' || !!marg; ly.querySelectorAll('[data-ly]').forEach(function (b) { b.classList.toggle('on', (s.lyr || []).indexOf(b.dataset.ly) >= 0); }); }
    var sb = $('rvSb'); if (sb) { sb.hidden = !marg; var off = s.sbo || []; sb.querySelectorAll('[data-sbo]').forEach(function (b) { b.classList.toggle('on', off.indexOf(b.dataset.sbo) < 0); }); sb.querySelectorAll('[data-ly]').forEach(function (b) { b.classList.toggle('on', (s.lyr || []).indexOf(b.dataset.ly) >= 0); }); }
    var sz = V.sizes || [1], i = typeof s.size === 'number' ? s.size : 1;
    var sv = $('rvSize'); if (sv) sv.textContent = Math.round((sz[i] || 1) * 100) + '%';
    var a = m.querySelector('[data-rz="-1"]'), z = m.querySelector('[data-rz="1"]');
    if (a) a.disabled = i <= 0; if (z) z.disabled = i >= sz.length - 1;
    var g = guideFor(currentBook, currentChapterNum), pg = $('rvPoetry');
    if (pg) { pg.hidden = !g; if (g) $('rvForm').textContent = g.form + ', ' + (KINDN[g.kind] || 'a poem'); }
    var ln = $('rvLines');
    if (ln) {
      ln.hidden = true;
      if (!g && window.PoetryViz) { var bk = currentBook, cn = currentChapterNum; PoetryViz.poemFor(bk, cn).then(function (r) { if (r && bk === currentBook && cn === currentChapterNum) { ln.hidden = false; ln.dataset.k = r.key; $('rvLinesT').textContent = r.name ? r.name + ' is a poem.' : 'This chapter is a poem.'; } }); }
    }
    var hid = s.vtabs || [], VTN = { cm: 'Commentary', gr: 'Greek', cp: 'Versions', gl: 'Glossary' };
    m.querySelectorAll('[data-vt]').forEach(function (b) { b.classList.toggle('on', hid.indexOf(b.dataset.vt) < 0); });
    var vs = $('rvViSum'); if (vs) vs.textContent = hid.length ? ['cm', 'gr', 'cp', 'gl'].filter(function (t) { return hid.indexOf(t) < 0; }).map(function (t) { return VTN[t]; }).join(' · ') : 'All sections';
    var ts = $('rvTextSum'); if (ts) ts.textContent = (SHORT[s.font] || '') + ' · ' + Math.round((sz[i] || 1) * 100) + '% · ' + ({ tight: 'Tight', normal: 'Normal', roomy: 'Roomy' }[s.lh] || '');
  }
  function buildMenu() {
    var btn = $('rdView'), m = $('rdViewMenu'); if (!btn || !m) return;
    function fill() {
      if (m.innerHTML) return;
      try { ViSettings.loadFonts(); } catch (e) {}
      var F = (window.ViSettings && ViSettings.fonts) || [];
      m.innerHTML =
        '<div class="rv-row rv-col"><span>Layout</span>' + seg('layout', [['verses', 'Normal'], ['reader', 'Reader’s'], ['study', 'Study']]) + '</div>' +
        '<p class="rv-hint">Reader’s: no verse numbers, the text in paragraphs and poetry lines. Study: notes in the margins beside the text; turn each kind on or off.</p>' +
        '<div class="rv-ly" id="rvLy" hidden><div class="rv-ly-h">Layers</div><div class="rv-ly-g">' + [['q', 'Quotes', '#b8890b'], ['rt', 'Retellings', '#2b7f8e'], ['nm', 'Names of God', '#b0412e'], ['id', 'Idioms', '#3567a8'], ['rp', 'Repeated words', '#8a5cb0'], ['gn', 'Kinds of writing', '#5f7f3a']].map(function (l) { return '<button type="button" data-ly="' + l[0] + '" style="--c:' + l[2] + '"><s aria-hidden="true"></s>' + l[1] + '</button>'; }).join('') + '</div></div>' +
        '<div class="rv-ly rv-sb" id="rvSb" hidden><div class="rv-ly-h">In the margins<button type="button" class="rv-sball" data-sball="1">All on</button><button type="button" class="rv-sball" data-sball="0">All off</button></div><div class="rv-ly-g">' +
          SBK.map(function (l) { return '<button type="button" data-sbo="' + l[0] + '" style="--c:' + l[2] + '"><s aria-hidden="true"></s>' + l[1] + '</button>'; }).join('') +
          '<button type="button" data-ly="gn" style="--c:#5f7f3a"><s aria-hidden="true"></s>Kinds of writing</button></div></div>' +
        '<div class="rv-pg" id="rvPoetry" hidden><div class="rv-row"><span>Poetry guide</span>' + seg('poetry', [['off', 'Off'], ['on', 'On']]) + '</div>' +
          '<p class="rv-hint"><b id="rvForm"></b>. The guide colors its parts.</p>' +
          '<div class="rv-links"><button type="button" class="rv-shape">See its shape ›</button><button type="button" class="rv-how">How Hebrew poetry works</button></div></div>' +
        '<div class="rv-pg" id="rvLines" hidden><p class="rv-hint"><b id="rvLinesT"></b> See how its lines pair up and answer each other.</p>' +
          '<div class="rv-links"><button type="button" class="rv-lines">See its lines ›</button><button type="button" class="rv-how">How Hebrew poetry works</button></div></div>' +
        '<div class="rv-sep"></div>' +
        '<details class="rv-text" id="rvText"><summary><b>Text</b><i id="rvTextSum"></i></summary><div class="rv-tx">' +
          '<div class="rv-row"><span>Size</span><div class="rv-size"><button type="button" data-rz="-1" aria-label="Smaller text">A&minus;</button><span id="rvSize">100%</span><button type="button" data-rz="1" aria-label="Bigger text">A+</button></div></div>' +
          '<div class="rv-row rv-col"><span>Font</span><div class="rv-fonts">' + F.map(function (f) { return '<button type="button" data-rf="' + f.id + '" style="font-family:' + f.css.replace(/"/g, "'") + '">' + esc(SHORT[f.id] || f.name) + '</button>'; }).join('') + '</div></div>' +
          '<div class="rv-row"><span>Spacing</span>' + seg('lh', [['tight', 'Tight'], ['normal', 'Normal'], ['roomy', 'Roomy']]) + '</div>' +
        '</div></details>' +
        '<div class="rv-row"><span>Style</span>' + seg('theme', [['light', 'Light'], ['dark', 'Dark'], ['auto', 'Auto']]) + '</div>' +
        '<div class="rv-row"><span>Jesus’ words <span class="wj">in red</span></span>' + seg('redletter', [['on', 'On'], ['off', 'Off']]) + '</div>' +
        '<div class="rv-row"><span>Glossary highlights</span>' + seg('gloss', [['always', 'Always on'], ['off', 'Off']]) + '</div>' +
        '<details class="rv-text rv-vi" id="rvVi"><summary><b>Verse inspector</b><i id="rvViSum"></i></summary><div class="rv-tx">' +
          '<div class="rv-vtabs">' + (function () { var N = { cm: 'Commentary', gr: 'Greek / Hebrew', cp: 'Compare versions', gl: 'Glossary' }, o = ['cm', 'gr', 'cp', 'gl']; try { o = ViSettings.get().vorder || o; } catch (e) {} return o.map(function (k) { return [k, N[k]]; }); })().map(function (t) { return '<button type="button" data-vt="' + t[0] + '">' + t[1] + '</button>'; }).join('') + '</div>' +
          '<button type="button" class="rv-golink" data-goto="order">Change their order ›</button>' +
          '<button type="button" class="rv-golink" data-goto="voices">Commentary voices and favorites ›</button>' +
        '</div></details>' +
        '<button type="button" class="rv-all">All settings ›</button>';
    }
    m.addEventListener('click', function (ev) {
      var V = window.ViSettings, b;
      if ((b = ev.target.closest('[data-rk]')) && V) { V.set(b.dataset.rk, b.dataset.rv); paintMenu(); return; }
      if ((b = ev.target.closest('[data-sbo]')) && V) { var o = (V.get().sbo || []).slice(), k = o.indexOf(b.dataset.sbo); if (k >= 0) o.splice(k, 1); else o.push(b.dataset.sbo); V.set('sbo', o); paintMenu(); try { SB.refilter(); } catch (e) {} return; }
      if ((b = ev.target.closest('[data-sball]')) && V) { V.set('sbo', b.dataset.sball === '1' ? [] : SBK.map(function (l) { return l[0]; })); paintMenu(); try { SB.refilter(); } catch (e) {} return; }
      if ((b = ev.target.closest('[data-ly]')) && V) { var l = (V.get().lyr || []).slice(), j = l.indexOf(b.dataset.ly); if (j >= 0) l.splice(j, 1); else l.push(b.dataset.ly); V.set('lyr', l); paintMenu(); return; }
      if ((b = ev.target.closest('[data-rf]')) && V) { V.set('font', b.dataset.rf); paintMenu(); return; }
      if ((b = ev.target.closest('[data-rz]')) && V) { var i = V.get().size + Number(b.dataset.rz); if (i >= 0 && i < V.sizes.length) V.set('size', i); paintMenu(); return; }
      if (ev.target.closest('.rv-how')) { close(); openHow(); return; }
      if ((b = ev.target.closest('.rv-lines'))) { close(); var lk = $('rvLines').dataset.k; if (window.PoetryViz && lk) PoetryViz.open(lk); return; }
      if (ev.target.closest('.rv-shape')) { close(); if (window.PoetryViz) PoetryViz.open(currentBook + '/' + currentChapterNum); return; }   // a song in a story opens as its lines (PoetryViz.open)
      if ((b = ev.target.closest('[data-vt]')) && V) {
        var h = (V.get().vtabs || []).slice(), i = h.indexOf(b.dataset.vt);
        if (i >= 0) h.splice(i, 1); else if (h.length < 3) h.push(b.dataset.vt);
        V.set('vtabs', h); paintMenu(); return;
      }
      if (ev.target.closest('[data-goto="order"]') && V) { close(); V.openAt('stVi'); return; }
      if (ev.target.closest('[data-goto="voices"]') && V) { close(); V.openAt('stVoicesSec', 'fav'); return; }
      if (ev.target.closest('.rv-all')) { close(); if (typeof goToScreen === 'function') goToScreen('settings'); }
    });
    function close() { m.hidden = true; btn.setAttribute('aria-expanded', 'false'); }
    btn.addEventListener('click', function (ev) {
      ev.stopPropagation();
      var open = m.hidden; m.hidden = !open; btn.setAttribute('aria-expanded', String(open));
      if (open) { fill(); paintMenu(); loadGuide().then(paintMenu); try { if (typeof tourNote === 'function') tourNote('rvmenu'); } catch (e) {} }
    });
    document.addEventListener('click', function (ev) { if (!m.hidden && !ev.target.closest('#rdViewMenu') && !ev.target.closest('#rdView')) close(); });
  }

  // r191: the menu's inspector sections follow the order chosen in Settings
  document.addEventListener('vi-vtabs', function () {
    var box = document.querySelector('#rdViewMenu .rv-vtabs'); if (!box) return;
    try { (ViSettings.get().vorder || []).forEach(function (k) { var b = box.querySelector('[data-vt="' + k + '"]'); if (b) box.appendChild(b); }); } catch (e) {}
  });
  // a change of layout or guide redraws the chapter on screen
  document.addEventListener('vi-layout', function () {
    if (typeof currentBook === 'undefined' || !currentBook || typeof currentChapterData === 'undefined' || !currentChapterData) return;
    var y = 0, rd = $('reader'); if (rd) y = rd.scrollTop;
    prep(currentBook).then(function () { if (typeof renderChapter === 'function') renderChapter(); if (rd) rd.scrollTop = y; paintMenu(); });
  });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', buildMenu); else buildMenu();

  window.RM = { prep: prep, render: render, after: after, soon: soon, openHow: openHow, readerOn: readerOn, guides: function () { return loadGuide(); }, colOf: colOf };
})();
