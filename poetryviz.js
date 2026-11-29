/* poetryviz.js — Visualize > Poetry: the shape of each poem in data/poetry.json, drawn from its parts.
 *
 *   chiasm    blocks step in toward the center and back out (A B C B' A')
 *   frame     bookends above and below, the body between them
 *   center    a column of parts with the key line set in the middle
 *   refrain   stanzas, each closed by the refrain (or, with no refrain parts, a count of the repeated response)
 *   acrostic  a grid of the Hebrew letters, right to left
 *   pairs     two columns set against each other (Ecclesiastes 3: the 14 pairs of "times" as a ladder)
 *
 * Tapping a part opens its verses right under it; "Read it in the chapter" goes to Read with the guide on.
 * The colours are the poetry guide's (--pg1..--pg6 through RM.colOf), so a part looks the same here and in Read.
 */
(function () {
  'use strict';
  var PG = null, cur = null, prev = 'vizmore', chap = {}, openKey = null;
  var SHAPE = { chiasm: 'Mirror', frame: 'Bookends', center: 'Center', refrain: 'Refrain', acrostic: 'A to Z', pairs: 'Pairs' };
  var HOWTO = {
    chiasm: 'Read from the outside in. Matching letters (B and B′) say the same thing, and the middle carries the point.',
    frame: 'The same words open and close the poem. Everything between them is what the bookends are about.',
    center: 'Read top to bottom. The line in the middle is the heart of the poem.',
    refrain: 'Each stanza ends on the same line, like a chorus. The refrain is the line to carry away.',
    acrostic: 'Hebrew reads right to left. Each letter of the alphabet, aleph to taw, starts the next verse or stanza.',
    pairs: 'Read across. Each side is set against its opposite.'
  };
  var OWN = {
    'psalms/23': 'Follow the shepherd: before you, beside you, then behind you. In the middle, “He” becomes “You.”',
    'psalms/1': 'Two ways, side by side. The last verse sets them against each other one final time.',
    'ecclesiastes/3': 'One line states the theme, then each rung of the ladder sets a time against its opposite.',
    'psalms/136': 'Every verse ends with the same response. The count shows how many times it comes in each part.',
    'psalms/42': 'Two stanzas here, each closed by the refrain. Psalm 43 adds the third.',
    'psalms/43': 'The third stanza of Psalm 42, closed by the same refrain.'
  };
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function nameOf(k) { var p = k.split('/'); return (p[0] === 'psalms' ? 'Psalm' : p[0].charAt(0).toUpperCase() + p[0].slice(1)) + ' ' + p[1]; }
  function load() {
    if (PG) return Promise.resolve(PG);
    return fetch('data/poetry.json').then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (j) { PG = j; return j; });
  }
  function loadChap(k) {
    if (chap[k]) return Promise.resolve(chap[k]);
    var p = k.split('/');
    return fetch('data/' + p[0] + '/' + p[1] + '.json').then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (j) { chap[k] = j; return j; }).catch(function () { return null; });
  }
  function colOf(k, i, kind) { try { return RM.colOf(k, i, kind); } catch (e) { return 0; } }

  // verse span of each part: [startVerse, endVerse, startFrom, endBefore]
  function spans(g, nv) {
    return g.parts.map(function (p, i) {
      var nx = g.parts[i + 1], end = nx ? (nx.from ? nx.v : nx.v - 1) : nv;
      return { a: p.v, b: Math.max(p.v, end), from: p.from || '', upto: nx && nx.from && nx.v === Math.max(p.v, end) ? nx.from : '' };
    });
  }
  function vLabel(s) {
    if (s.a === s.b) return 'v ' + s.a + (s.from && !s.upto ? 'b' : !s.from && s.upto ? 'a' : '');
    return 'vv ' + s.a + (s.from ? 'b' : '') + '–' + s.b + (s.upto ? 'a' : '');
  }
  function textOf(s) {
    var c = cur && chap[cur]; if (!c) return '';
    var out = [];
    c.verses.forEach(function (v) {
      if (v.num < s.a || v.num > s.b) return;
      var t = v.text;
      if (v.num === s.a && s.from) { var i = t.indexOf(s.from); if (i > 0) t = t.slice(i); }
      if (v.num === s.b && s.upto) { var j = t.indexOf(s.upto); if (j > 0) t = t.slice(0, j); }
      out.push('<sup>' + v.num + '</sup>' + esc(t.trim()));
    });
    return out.join(' ');
  }
  // a tappable part. extra: more classes; st: inline style
  function blk(g, i, sp, extra, st, inner) {
    var p = g.parts[i], n = g.parts.slice(0, i).filter(function (q) { return q.k; }).length, c = colOf(p.k, n, g.kind);
    return '<button type="button" class="pz-b pz-t' + c + (extra ? ' ' + extra : '') + '" data-i="' + i + '"' + (st ? ' style="' + st + '"' : '') + '>' +
      (inner || ((p.k ? '<span class="pz-k pg-c' + c + '">' + esc(p.k) + '</span>' : '') + '<span class="pz-bt">' + esc(p.t) + '</span><span class="pz-bv">' + vLabel(sp[i]) + '</span>')) + '</button>';
  }
  function depth(k) { return k ? k.charCodeAt(0) - 65 : 0; }

  function shape(k, g, sp) {
    var idx = g.parts.map(function (p, i) { return i; });
    if (g.kind === 'chiasm') {
      var mx = Math.max.apply(null, g.parts.map(function (p) { return depth(p.k); }));
      return '<div class="pz-chi"><i class="pz-axis"></i>' + idx.map(function (i) {
        var d = depth(g.parts[i].k), m = d * 9;
        return blk(g, i, sp, d === mx ? 'pz-mid' : '', 'margin-left:' + m + '%;margin-right:' + m + '%');
      }).join('') + '</div>';
    }
    if (g.kind === 'frame') {
      var p0 = g.parts[0], pl = g.parts[g.parts.length - 1], own = p0.k === 'A' && pl.k === "A'";
      var inner = own ? idx.slice(1, -1) : idx;
      var ph = (g.ref && g.ref[0]) || '';
      var q = '<q>' + esc(ph.charAt(0).toUpperCase() + ph.slice(1)) + '</q>';
      var end = function (i) { var c = colOf(g.parts[i].k, 0, g.kind); return blk(g, i, sp, 'pz-end', '', '<span class="pz-k pg-c' + c + '">' + esc(g.parts[i].k) + '</span><span class="pz-bt">' + q + '</span><span class="pz-bv">' + vLabel(sp[i]) + '</span>'); };
      var bar = function (v) { return '<button type="button" class="pz-b pz-end pz-t6" data-v="' + v + '"><span class="pz-bt">' + q + '</span><span class="pz-bv">v ' + v + '</span></button>'; };
      var nv = sp[sp.length - 1].b;
      return '<div class="pz-frame">' + (own ? end(0) : bar(p0.v)) +
        '<div class="pz-body">' + inner.map(function (i) { return blk(g, i, sp); }).join('') + '</div>' +
        (own ? end(g.parts.length - 1) : bar(nv)) + '</div>';
    }
    if (g.kind === 'center') {
      var half = Math.ceil(g.parts.length / 2);
      var ph2 = (g.ref && g.ref[0]) || '';
      return '<div class="pz-cen"><i class="pz-thread"></i>' + idx.map(function (i) {
        return blk(g, i, sp) + (i === half - 1 && ph2 ? '<div class="pz-heart"><span>“' + esc(ph2.charAt(0).toUpperCase() + ph2.slice(1)) + '”</span></div>' : '');
      }).join('') + '</div>';
    }
    if (g.kind === 'refrain') {
      var hasR = g.parts.some(function (p) { return p.k === 'R'; }), rf = (g.ref && g.ref[0]) || '';
      return '<div class="pz-ref">' + idx.map(function (i) {
        var p = g.parts[i];
        if (p.k === 'R') return blk(g, i, sp, 'pz-rf', '', '<span class="pz-k pg-c6">R</span><span class="pz-bt"><q>' + esc(rf) + '</q></span><span class="pz-bv">' + vLabel(sp[i]) + '</span>');
        if (hasR) return blk(g, i, sp, 'pz-stz');
        var n = sp[i].b - sp[i].a + 1;
        return '<div class="pz-stzw">' + blk(g, i, sp, 'pz-stz') + '<div class="pz-echo"><span class="pz-ticks">' + new Array(n + 1).join('<i></i>') + '</span><q>' + esc(rf) + '</q><b>×' + n + '</b></div></div>';
      }).join('') + '</div>';
    }
    if (g.kind === 'acrostic') {
      var lead = idx.filter(function (i) { return !g.parts[i].k; }), tiles = idx.filter(function (i) { return g.parts[i].k; });
      return '<div class="pz-acr">' + lead.map(function (i) { return blk(g, i, sp, 'pz-lead'); }).join('') +
        '<div class="pz-grid">' + tiles.map(function (i) {
          var p = g.parts[i], extra = p.t !== p.k;
          return blk(g, i, sp, 'pz-tile' + (extra ? ' pz-odd' : ''), '', '<span class="pz-h" lang="he">' + esc(p.h || '') + '</span><span class="pz-hn">' + esc(p.k) + '</span><span class="pz-bv">' + vLabel(sp[i]).replace(/^vv? /, '') + '</span>');
        }).join('') + '</div></div>';
    }
    if (g.kind === 'pairs') {
      if (k === 'ecclesiastes/3') return eccl(g, sp);
      var rows = [], i0 = 0;
      while (i0 < g.parts.length) { rows.push(idx.slice(i0, i0 + 2)); i0 += 2; }
      return '<div class="pz-pairs">' + rows.map(function (r) { return '<div class="pz-row">' + r.map(function (i) { return blk(g, i, sp); }).join('<i class="pz-vs">vs</i>') + '</div>'; }).join('') + '</div>';
    }
    return '<div class="pz-ref">' + idx.map(function (i) { return blk(g, i, sp); }).join('') + '</div>';
  }
  // Ecclesiastes 3:2-8, each "a time to X and a time to Y" as one rung
  function eccl(g, sp) {
    var c = chap[cur], rungs = [];
    if (c) c.verses.forEach(function (v) {
      if (v.num < 2 || v.num > 8) return;
      var re = /a time (?:to|for) ([^,;.]+?) and a time (?:to|for) ([^,;.]+)/g, m;
      while ((m = re.exec(v.text))) rungs.push({ v: v.num, l: m[1], r: m[2] });
    });
    var head = blk(g, 0, sp, 'pz-lead');
    var lad = '<div class="pz-ladder" data-i="1">' + rungs.map(function (x, n) {
      return '<button type="button" class="pz-rung" data-v="' + x.v + '"><span class="pz-l">' + esc(x.l) + '</span><i>' + (n + 1) + '</i><span class="pz-r">' + esc(x.r) + '</span></button>';
    }).join('') + '</div>';
    var rest = g.parts.slice(2).map(function (p, j) { return blk(g, j + 2, sp, 'pz-plain'); }).join('');
    return '<div class="pz-ecc">' + head + '<div class="pz-lhd"><span>a time to…</span><span>…and a time to</span></div>' + lad + rest + '</div>';
  }

  function chips() {
    var b = $('pzChips'); if (!b) return;
    b.innerHTML = Object.keys(PG).map(function (k) { return '<button type="button" class="vz-chip' + (k === cur ? ' on' : '') + '" data-pz="' + k + '">' + esc(nameOf(k)) + '</button>'; }).join('');
    var on = b.querySelector('.on'); if (on && on.scrollIntoView) { try { b.scrollLeft = on.offsetLeft - 16; } catch (e) {} }
  }
  function draw() {
    var m = $('pzMain'); if (!m || !PG) return;
    var g = PG[cur]; if (!g) return;
    chips();
    m.innerHTML = '<p class="se-none">Loading…</p>';
    var k = cur;
    loadChap(k).then(function (c) {
      if (k !== cur) return;
      var nv = c ? c.verses[c.verses.length - 1].num : g.parts[g.parts.length - 1].v;
      var sp = spans(g, nv);
      m.innerHTML = '<article class="pz-card">' +
        '<header class="pz-hd"><div><span class="pz-nm">' + esc(nameOf(k)) + '</span><h3>' + esc(g.form) + '</h3></div><span class="pz-kind">' + esc(SHAPE[g.kind] || '') + '</span></header>' +
        '<p class="pz-how">' + esc(OWN[k] || HOWTO[g.kind] || '') + '</p>' +
        '<div class="pz-shape">' + shape(k, g, sp) + '</div>' +
        '<p class="pz-tap">Tap a part to read it.</p>' +
        '<p class="pz-sum">' + esc(g.sum) + '</p>' +
        (g.notes && g.notes.length ? '<details class="pg-notes pz-notes"><summary>What to notice</summary><ul>' + g.notes.map(function (n) { return '<li>' + esc(n) + '</li>'; }).join('') + '</ul></details>' : '') +
        '<div class="pz-acts"><button type="button" class="pz-go" data-go="1">Read with colors ›</button><button type="button" class="pz-hw">How it works</button></div>' +
        '</article>';
      m._sp = sp;
    });
  }
  function readAt(v) {
    var p = cur.split('/');
    try { if (window.ViSettings && ViSettings.get().poetry !== 'on') ViSettings.set('poetry', 'on'); } catch (e) {}
    if (typeof openPassage !== 'function') return;
    openPassage(p[0], Number(p[1]), v).then(function () {
      if (v > 1) return;
      setTimeout(function () { var r = $('reader'); if (r) r.scrollTop = 0; var sc = document.querySelector('#screen-read .scroll'); if (sc) sc.scrollTop = 0; }, 150);
    });
  }
  // show the verses of a part under it (a second tap closes them)
  function reveal(el, s, key) {
    var m = $('pzMain'), old = m.querySelector('.pz-txt');
    m.querySelectorAll('.pz-sel').forEach(function (x) { x.classList.remove('pz-sel'); });
    if (old) old.remove();
    if (openKey === key) { openKey = null; return; }
    openKey = key; el.classList.add('pz-sel');
    var d = document.createElement('div'); d.className = 'pz-txt';
    d.innerHTML = '<p>' + (textOf(s) || '') + '</p><button type="button" class="pz-go" data-v="' + s.a + '">Read it in ' + esc(nameOf(cur)) + ' ›</button>';
    var host = el.closest('.pz-grid, .pz-ladder') || el.closest('.pz-stzw') || el;
    host.parentNode.insertBefore(d, host.nextSibling);
  }

  document.addEventListener('click', function (ev) {
    var t = ev.target; if (!t.closest || !t.closest('#screen-poetry')) return;
    var b;
    if ((b = t.closest('#pzBack'))) { try { goToScreen(prev && prev !== 'poetry' ? prev : 'vizmore'); } catch (e) {} return; }
    if ((b = t.closest('[data-pz]'))) { cur = b.dataset.pz; openKey = null; try { localStorage.setItem('vi_pz', cur); } catch (e) {} draw(); return; }
    if ((b = t.closest('.pz-hw'))) { try { RM.openHow(); } catch (e) {} return; }
    if ((b = t.closest('.pz-go'))) { readAt(b.dataset.v ? Number(b.dataset.v) : PG[cur].parts[0].v); return; }
    var sp = ($('pzMain') || {})._sp; if (!sp) return;
    if ((b = t.closest('.pz-rung'))) { var v = Number(b.dataset.v); reveal(b, { a: v, b: v }, 'r' + Array.prototype.indexOf.call(b.parentNode.children, b)); return; }
    if ((b = t.closest('.pz-b[data-v]'))) { var w = Number(b.dataset.v); reveal(b, { a: w, b: w }, 'v' + w + b.className); return; }
    if ((b = t.closest('.pz-b[data-i]'))) { reveal(b, sp[Number(b.dataset.i)], 'i' + b.dataset.i); return; }
  });

  window.PoetryViz = {
    open: function (key) {
      var c = null; try { c = currentScreen; } catch (e) {}
      if (c && c !== 'poetry') prev = c;
      if (key) { cur = key; try { localStorage.setItem('vi_pz', key); } catch (e) {} }
      openKey = null;
      goToScreen('poetry');
    },
    render: function () {
      var bk = $('pzBack'), LB = { vizmore: 'More', read: 'Read', home: 'Home', deepdive: 'Deep Dive' };
      if (bk) bk.textContent = '‹ ' + (LB[prev] || 'Back');
      load().then(function () {
        if (!cur) { try { cur = localStorage.getItem('vi_pz'); } catch (e) {} }
        if (!cur || !PG[cur]) cur = 'psalms/67';
        draw();
      }).catch(function () { var m = $('pzMain'); if (m) m.innerHTML = '<p class="se-none">The poetry guides could not load. Check your connection and try again.</p>'; });
    }
  };
})();
