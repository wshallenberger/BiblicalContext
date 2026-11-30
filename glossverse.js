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

  // ---------- highlights in the verse text ----------
  function textNodes(el) {
    var w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), out = [], n;
    while ((n = w.nextNode())) out.push(n);
    return out;
  }
  function mark() {
    var box = $('sheetVerseText'); if (!box || !cur || !cur.hits) return;
    if (box.querySelector('.gx')) return;
    var whole = box.textContent, base = whole.indexOf(cur.text);
    if (base < 0) return;                                   // another version is showing
    var nodes = textNodes(box), pos = 0, map = [];
    nodes.forEach(function (n) { map.push([pos, n]); pos += n.nodeValue.length; });
    function at(i) { for (var k = map.length - 1; k >= 0; k--) if (map[k][0] <= i) return [map[k][1], i - map[k][0]]; return null; }
    cur.hits.filter(function (h) { return h[1] >= 0; }).sort(function (a, b) { return b[1] - a[1]; }).forEach(function (h) {
      var s = at(base + h[1]), e = at(base + h[2] - 1); if (!s || !e || s[0] !== e[0]) return;   // skip a span that crosses red letters
      try {
        var r = document.createRange(); r.setStart(s[0], s[1]); r.setEnd(e[0], e[1] + 1);
        var m = document.createElement('button'); m.type = 'button'; m.className = 'gx'; m.dataset.gx = h[0]; m.dataset.s = (cur.d.e[h[0]] || [])[1] || '';
        r.surroundContents(m);
      } catch (err) {}
    });
  }

  // ---------- the pop-up ----------
  function closePop() { var p = $('gxPop'); if (p) p.hidden = true; var s = $('sheetVerseText'); if (s) s.querySelectorAll('.gx.on').forEach(function (x) { x.classList.remove('on'); }); }
  function openPop(btn) {
    var e = cur && cur.d.e[btn.dataset.gx]; if (!e) return;
    var sh = btn.closest('.sheet') || document.body, p = $('gxPop');
    if (!p) { p = document.createElement('div'); p.id = 'gxPop'; p.className = 'gx-pop'; p.setAttribute('role', 'dialog'); sh.appendChild(p); }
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
      (inC.length ? '<h4 class="gx-h">Also in ' + esc(bookName(cur.b) + ' ' + cur.c) + '</h4><div class="gx-chips">' +
        inC.map(function (id) { var e = cur.d.e[id]; return '<button type="button" class="gx-chip" data-gl="' + esc(id) + '"><i class="gx-dot gx-s-' + e[1] + '"></i>' + esc(title(e)) + '</button>'; }).join('') + '</div>' : '') +
      '<button type="button" class="gx-all">Open the Glossary ›</button>';
  }

  function openGl(id) {
    var back = { label: 'Read', fn: function () { goToScreen('read'); } };
    try { closeSheet(); } catch (e) {}
    try { if (id) Gl.open(id, back); else goToScreen('glossary'); } catch (e) {}
  }

  document.addEventListener('click', function (ev) {
    var t = ev.target; if (!t.closest) return;
    var b;
    if ((b = t.closest('#sheetVerseText .gx'))) { ev.stopPropagation(); openPop(b); return; }
    if ((b = t.closest('[data-gl]'))) { if (t.closest('#gxPop, #glSheet')) { openGl(b.dataset.gl); return; } }
    if ((b = t.closest('#glSheet .gx-all'))) { openGl(null); return; }
    if (!t.closest('#gxPop')) closePop();
  }, true);

  // another version can repaint the verse text; when the BSB comes back, so do the highlights
  function watch() {
    var box = $('sheetVerseText'); if (!box || box._gx) return; box._gx = 1;
    var t = 0;
    new MutationObserver(function () { clearTimeout(t); t = setTimeout(function () { closePop(); mark(); }, 30); }).observe(box, { childList: true, characterData: true, subtree: true });
  }

  window.GV = {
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
    close: closePop
  };
})();
