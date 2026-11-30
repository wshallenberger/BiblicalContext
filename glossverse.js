/* glossverse.js — the Glossary in the verse card.
 *
 * data/glossverse/<book>.json (built by build/gloss_verses.py) lists, for each verse, the glossary entries it mentions:
 * people, places, customs, items, big ideas, and Hebrew and Greek words (matched by Strong's number, not by English).
 *   - In the verse card, the words that have an entry are highlighted. Tapping one opens a small pop-up with a one-line
 *     definition and "Open in Glossary".
 *   - A Glossary tab lists everything in the verse, then other entries tied to the chapter.
 * Highlights are only drawn on the BSB text (another version's words do not line up); the tab works for every version.
 *
 * The app calls GV.onSheet(book, chapter, verse) when the verse card opens.
 */
(function () {
  'use strict';
  var DATA = {}, LOAD = {}, cur = null, seq = 0;
  var SEC = {
    people: 'Person', places: 'Place', parables: 'Parable', miracles: 'Miracle', prophecy: 'Prophecy', events: 'Event',
    greek: 'Word', ideas: 'Big idea', names: 'Name', holydays: 'Holy day', covenants: 'Covenant', groups: 'Group', items: 'Item',
    archaeology: 'Archaeology', customs: 'Custom', background: 'History', commentary: 'Term', translations: 'Translation'
  };
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function load(b) {
    if (DATA[b]) return Promise.resolve(DATA[b]);
    if (!LOAD[b]) LOAD[b] = fetch('data/glossverse/' + b + '.json').then(function (r) { if (!r.ok) throw 0; return r.json(); })
      .then(function (j) { DATA[b] = j; return j; }, function () { delete LOAD[b]; return null; });
    return LOAD[b];
  }
  function bookName(b) { try { return (currentChapterData && currentChapterData.book) || b; } catch (e) { return b; } }
  // "Word" entries say which language from their own script
  function kind(e) {
    if (e[1] !== 'greek') return SEC[e[1]] || 'Glossary';
    if (/[֐-׿]/.test(e[2])) return 'Hebrew';
    if (/[Ͱ-Ͽἀ-῿]/.test(e[2])) return 'Greek';
    return 'Word';
  }
  function def(e) {
    if (e[1] === 'greek') {
      var parts = String(e[2] || '').split(' ¶ '), p = parts[0].split(' · ');
      var head = p.length > 1 ? '<span class="gx-og">' + esc(p[0]) + '</span> “' + esc(p.slice(1).join(' · ')) + '”' : esc(parts[0]);
      return head + (parts[1] ? '<span class="gx-more">' + esc(parts[1]) + '</span>' : '');
    }
    return esc(e[2]);
  }
  function title(e) { return e[1] === 'greek' ? e[0] : e[0].replace(/\s*\((.*?)\)\s*$/, ''); }

  // ---------- highlights ----------
  // text nodes of a verse, leaving out its verse number
  function textNodes(el) {
    var w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, { acceptNode: function (n) { return n.parentNode.closest && n.parentNode.closest('.verse-num') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT; } }), out = [], n;
    while ((n = w.nextNode())) out.push(n);
    return out;
  }
  // wrap the hits that fall inside text[a, b) of a verse; el shows exactly that slice (or the whole BSB verse)
  function markEl(el, text, a, b, hits, d) {
    if (!el || !hits || !hits.length || el.querySelector('.gx')) return;
    var nodes = textNodes(el), pos = 0, map = [], plain = '';
    nodes.forEach(function (n) { map.push([pos, n]); pos += n.nodeValue.length; plain += n.nodeValue; });
    var slice = text.slice(a, b), base = slice ? plain.indexOf(slice) : -1;
    if (base < 0) return;                                   // another version is showing
    function at(i) { for (var k = map.length - 1; k >= 0; k--) if (map[k][0] <= i) return [map[k][1], i - map[k][0]]; return null; }
    hits.filter(function (h) { return h[1] >= a && h[2] <= b; }).sort(function (x, y) { return y[1] - x[1]; }).forEach(function (h) {
      var s0 = at(base + h[1] - a), e0 = at(base + h[2] - a - 1); if (!s0 || !e0 || s0[0] !== e0[0]) return;   // skip a span that crosses red letters
      try {
        var r = document.createRange(); r.setStart(s0[0], s0[1]); r.setEnd(e0[0], e0[1] + 1);
        var m = document.createElement('span'); m.setAttribute('role', 'button'); m.tabIndex = 0; m.className = 'gx'; m.dataset.gx = h[0]; m.dataset.s = (d.e[h[0]] || [])[1] || '';
        r.surroundContents(m);
      } catch (err) {}
    });
  }
  function mark() {
    if (!cur || !cur.hits) return;
    markEl($('sheetVerseText'), cur.text, 0, cur.text.length, cur.hits, cur.d);
  }
  // the reading page (setting: Always)
  var page = { b: null, c: null, n: 0 };
  function mode() { try { return ViSettings.get().gloss || 'on'; } catch (e) { return 'on'; } }
  function unmarkPage() {
    document.querySelectorAll('#verseList .gx').forEach(function (m) { var p = m.parentNode; while (m.firstChild) p.insertBefore(m.firstChild, m); p.removeChild(m); p.normalize(); });
  }
  function markPage(book, chap) {
    var n = ++page.n; page.b = book; page.c = chap;
    if (mode() !== 'always') { unmarkPage(); return; }
    load(book).then(function (d) {
      if (!d || n !== page.n) return;
      var texts = {}; try { currentChapterData.verses.forEach(function (v) { texts[v.num] = v.text; }); } catch (e) { return; }
      document.querySelectorAll('#verseList .verse[data-verse]').forEach(function (el) {
        var v = Number(el.dataset.verse), t = texts[v]; if (t == null) return;
        var hits = d.v[chap + ':' + v]; if (!hits) return;
        var a = el.dataset.a != null ? Number(el.dataset.a) : 0, b = el.dataset.b != null ? Math.min(Number(el.dataset.b), t.length) : t.length;
        markEl(el, t, a, b, hits, d);
      });
    });
  }

  // ---------- the pop-up ----------
  function closePop() { var p = $('gxPop'); if (p) p.hidden = true; document.querySelectorAll('.gx.on').forEach(function (x) { x.classList.remove('on'); }); }
  function openPop(btn) {
    var inPage = !!btn.closest('#verseList'), d = inPage ? DATA[page.b] : (cur && cur.d);
    var e = d && d.e[btn.dataset.gx]; if (!e) return;
    var sh = btn.closest('.sheet') || $('reader') || document.body, p = $('gxPop');
    if (!p) { p = document.createElement('div'); p.id = 'gxPop'; p.className = 'gx-pop'; p.setAttribute('role', 'dialog'); }
    if (p.parentNode !== sh) sh.appendChild(p);
    var wasOn = btn.classList.contains('on'); closePop(); if (wasOn) return;
    btn.classList.add('on');
    p.innerHTML = '<div class="gx-ph"><b>' + esc(title(e)) + '</b><span class="gx-k gx-s-' + e[1] + '">' + esc(kind(e)) + '</span></div>' +
      '<p>' + def(e) + '</p><button type="button" class="gx-open" data-gl="' + esc(btn.dataset.gx) + '">Open in Glossary ›</button>';
    p.hidden = false;
    var sr = sh.getBoundingClientRect(), br = btn.getBoundingClientRect(), w = Math.min(300, sr.width - 24);
    p.style.width = w + 'px';
    var left = Math.max(12, Math.min(sr.width - w - 12, br.left - sr.left + br.width / 2 - w / 2));
    p.style.left = left + 'px';
    p.style.top = (br.bottom - sr.top + sh.scrollTop + 8) + 'px';
    p.style.setProperty('--ax', Math.max(14, Math.min(w - 14, br.left - sr.left + br.width / 2 - left)) + 'px');
  }

  // ---------- the Glossary tab ----------
  function row(id, e) {
    return '<button type="button" class="gx-row" data-gl="' + esc(id) + '"><span class="gx-k gx-s-' + e[1] + '">' + esc(kind(e)) + '</span>' +
      '<span class="gx-rt"><b>' + esc(title(e)) + '</b><span>' + def(e) + '</span></span><em>›</em></button>';
  }
  function tab() {
    var box = $('glSheet'), btn = document.querySelector('#sxMain .sx-tabs [data-p="gl"]');
    if (!box || !btn) return;
    if (!cur || !cur.d) { box.innerHTML = '<p class="gx-none">Loading…</p>'; return; }
    var inV = (cur.hits || []).map(function (h) { return h[0]; }).filter(function (id, i, a) { return a.indexOf(id) === i && cur.d.e[id]; });
    var inC = ((cur.d.c || {})[cur.c] || []).filter(function (id) { return cur.d.e[id] && inV.indexOf(id) < 0; });
    var cnt = btn.querySelector('.gx-n'); if (cnt) cnt.textContent = inV.length ? String(inV.length) : '';
    if (!inV.length && !inC.length) { box.innerHTML = '<p class="gx-none">Nothing in the Glossary for this verse yet.</p>'; return; }
    box.innerHTML = (inV.length ? '<h4 class="gx-h">In this verse</h4>' + inV.map(function (id) { return row(id, cur.d.e[id]); }).join('') : '') +
      (inC.length ? '<details class="gx-more"><summary>Also in ' + esc(bookName(cur.b) + ' ' + cur.c) + ' (' + inC.length + ')</summary><div class="gx-chips">' +
        inC.map(function (id) { var e = cur.d.e[id]; return '<button type="button" class="gx-chip" data-gl="' + esc(id) + '"><i class="gx-dot gx-s-' + e[1] + '"></i>' + esc(title(e)) + '</button>'; }).join('') + '</div></details>' : '') +
      '<button type="button" class="gx-all">Open the Glossary ›</button>';
  }

  function openGl(id) {
    var back = { label: 'Read', fn: function () { goToScreen('read'); } };
    try { if (document.getElementById('sheet').classList.contains('open')) closeSheet(); } catch (e) {}
    try { if (id) Gl.open(id, back); else goToScreen('glossary'); } catch (e) {}
  }

  document.addEventListener('click', function (ev) {
    var t = ev.target; if (!t.closest) return;
    var b;
    if ((b = t.closest('#sheetVerseText .gx, #verseList .gx'))) { ev.stopPropagation(); ev.preventDefault(); openPop(b); return; }
    if ((b = t.closest('[data-gl]'))) { if (t.closest('#gxPop, #glSheet')) { openGl(b.dataset.gl); return; } }
    if ((b = t.closest('#glSheet .gx-all'))) { openGl(null); return; }
    if (!t.closest('#gxPop')) closePop();
  }, true);

  document.addEventListener('keydown', function (ev) {
    if ((ev.key === 'Enter' || ev.key === ' ') && ev.target.classList && ev.target.classList.contains('gx')) { ev.preventDefault(); ev.stopPropagation(); openPop(ev.target); }
    if (ev.key === 'Escape') closePop();
  }, true);

  // another version can repaint the verse text; when the BSB comes back, so do the highlights
  function watch() {
    var box = $('sheetVerseText'); if (!box || box._gx) return; box._gx = 1;
    var t = 0;
    new MutationObserver(function () { clearTimeout(t); t = setTimeout(function () { closePop(); mark(); }, 30); }).observe(box, { childList: true, characterData: true, subtree: true });
  }

  document.addEventListener('vi-gloss', function () { try { markPage(currentBook, currentChapterNum); } catch (e) {} closePop(); });

  window.GV = {
    onChapter: function (book, chap) { closePop(); markPage(book, chap); },
    onSheet: function (book, chap, v) {
      watch(); closePop();
      var n = ++seq, text = '';
      try { var ve = currentChapterData.verses.filter(function (x) { return x.num === v; })[0]; text = ve ? ve.text : ''; } catch (e) {}
      cur = { b: book, c: String(chap), v: v, text: text, d: DATA[book] || null, hits: null };
      if (cur.d) cur.hits = cur.d.v[chap + ':' + v] || [];
      tab(); if (cur.d) mark();
      if (!cur.d) load(book).then(function (d) {
        if (n !== seq || !d) { if (n === seq) { var bx = $('glSheet'); if (bx) bx.innerHTML = '<p class="gx-none">The Glossary could not load. Check your connection.</p>'; } return; }
        cur.d = d; cur.hits = d.v[chap + ':' + v] || []; tab(); mark();
      });
    },
    close: closePop,
    // resolves when this verse's Glossary data is in hand
    whenReady: function () { var c = cur; return c ? load(c.b).then(function () { return c === cur; }) : Promise.resolve(false); },
    // the Strong's numbers of the Hebrew and Greek words this verse has Glossary entries for, in verse order
    keyStrongs: function () {
      if (!cur || !cur.d || !cur.hits) return [];
      return cur.hits.map(function (h) { var e = cur.d.e[h[0]]; return e && e[1] === 'greek' && e[3] ? e[3] : null; }).filter(Boolean);
    }
  };
})();
