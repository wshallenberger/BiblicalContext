/* poetryviz.js — Visualize > Hebrew poetry.
 *
 * Two kinds of card:
 *   Shape guide (data/poetry.json): the shape of the poem drawn from its parts, beside the whole poem in color.
 *     chiasm    blocks step in toward the center and back out (A B C B' A')
 *     frame     bookends above and below, the body between them
 *     center    a column of parts with the key line set in the middle
 *     refrain   stanzas, each closed by the refrain (or, with no refrain parts, a count of the repeated response)
 *     acrostic  a grid of the Hebrew letters, right to left
 *     pairs     two columns set against each other (Ecclesiastes 3: the 14 pairs of "times" as a ladder)
 *   Lines and pairs (data/poems.json + data/layout/<book>.json): any other poem, set in the BSB's own poetry lines.
 *     Each first line (q1) starts a pair and the lines indented under it (q2) answer it. Lines that come back in the
 *     chapter are marked as repeats, a pair whose answer starts with "but" is a turn, and a word both lines share is
 *     underlined.
 *
 * On a computer (the wide frame) the shape sits on the left and the text on the right; on a phone they stack.
 * Hover or tap a part to light it in both places; "Step through" walks the parts in reading order with a cue for each.
 * The colours are the poetry guide's (--pg1..--pg6 through RM.colOf), so a part looks the same here and in Read.
 */
(function () {
  'use strict';
  var PG = null, IDX = null, cur = null, prev = 'vizmore', chap = {}, lay = {}, tab = 'guides', book = 'psalms';
  var sel = -1, step = -1, view = null;      // view: what is drawn now (guide or lines), for the handlers
  var SHAPE = { chiasm: 'Mirror', frame: 'Bookends', center: 'Center', refrain: 'Refrain', acrostic: 'A to Z', pairs: 'Pairs', stanzas: 'Movements' };
  var HOWTO = {
    chiasm: 'Read from the outside in. Matching letters (B and B′) say the same thing, and the middle carries the point.',
    frame: 'The same words open and close the poem. Everything between them is what the bookends are about.',
    center: 'Read top to bottom. The line in the middle is the heart of the poem.',
    refrain: 'Each stanza ends on the same line, like a chorus. The refrain is the line to carry away.',
    acrostic: 'Hebrew reads right to left. Each letter of the alphabet, aleph to taw, starts the next verse or stanza.',
    pairs: 'Read across. Each side is set against its opposite.',
    stanzas: 'Read top to bottom. Each color is one stage of the poem; notice where the mood turns.'
  };
  // the shapes, in the order they are offered: name, its usual term, and what is happening in it
  var SHAPES = [
    ['chiasm', 'Mirror', 'chiasm', 'The poem walks in to a center and back out again: A, B, C, then B′, A′. The second half answers the first in reverse order, so the line in the middle carries the main point. Hebrew writers often put the heart of a poem in the middle, not at the end.'],
    ['frame', 'Bookends', 'inclusio', 'The poem opens and closes with the same words. Like bookends on a shelf, the matching lines hold everything between them together and name what the whole poem is about.'],
    ['center', 'Center', 'pivot', 'The poem climbs toward one key line in the middle and then comes down the other side. Everything before leads up to it, and everything after flows from it.'],
    ['refrain', 'Refrain', 'chorus', 'A line comes back again and again, like a chorus. The refrain marks off the stanzas, and it is the line the writer wants you to carry away.'],
    ['acrostic', 'A to Z', 'acrostic', 'Each verse or stanza starts with the next letter of the Hebrew alphabet, from aleph to taw (22 letters). It helped people learn the poem by heart, and it says the subject is covered completely, from A to Z.'],
    ['pairs', 'Pairs', 'contrast', 'Two sides are set against each other: the righteous and the wicked, a time to plant and a time to uproot. Read across: each line is answered by its opposite.'],
    ['stanzas', 'Movements', 'stanzas', 'The poem moves through stages, one after another: a cry for help, then trust, then praise; or a call to worship, the reason, and a second call. Each stage has its own color. Watch for the turn, the place where the mood changes.']
  ];
  function shapeInfo(kind) { return SHAPES.filter(function (x) { return x[0] === kind; })[0] || [kind, SHAPE[kind] || kind, '', HOWTO[kind] || '']; }
  // guides of one shape (a song inside a story is shown by its lines, not as a whole-chapter guide)
  function examplesOf(kind) { return Object.keys(PG || {}).filter(function (k) { return PG[k].kind === kind && !PG[k].story; }); }
  // the examples offered in a guide's bar: the first-made guides of that shape, the one shown, and its neighbours, at most 12
  var FEAT = ['psalms/1', 'psalms/8', 'psalms/23', 'psalms/34', 'psalms/42', 'psalms/43', 'psalms/46', 'psalms/67', 'psalms/119', 'psalms/136', 'psalms/145', 'psalms/150', 'proverbs/31', 'ecclesiastes/3', 'psalms/19', 'psalms/51', 'psalms/103', 'psalms/107', 'psalms/121', 'psalms/139'];
  function barOf(kind, k) {
    var ex = examplesOf(kind); if (ex.length <= 12) return ex;
    var i = ex.indexOf(k), near = ex.slice(Math.max(0, i - 3), i + 4);
    var out = ex.filter(function (x) { return FEAT.indexOf(x) >= 0 || near.indexOf(x) >= 0; });
    return out.length > 12 ? out.filter(function (x) { return near.indexOf(x) >= 0 || FEAT.indexOf(x) < 8; }).slice(0, 12) : out;
  }
  var lastOf = {};                                     // the example last seen for each shape
  var OWN = {
    'psalms/23': 'Follow the shepherd: before you, beside you, then behind you. In the middle, “He” becomes “You.”',
    'psalms/1': 'Two ways, side by side. The last verse sets them against each other one final time.',
    'ecclesiastes/3': 'One line states the theme, then each rung of the ladder sets a time against its opposite.',
    'psalms/136': 'Every verse ends with the same response. The count shows how many times it comes in each part.',
    'psalms/42': 'Two stanzas here, each closed by the refrain. Psalm 43 adds the third.',
    'psalms/43': 'The third stanza of Psalm 42, closed by the same refrain.'
  };
  var LEG = { acrostic: [[1, 'one letter'], [2, 'the next letter']] };
  var BOOKS = [['psalms', 'Psalms'], ['proverbs', 'Proverbs'], ['ecclesiastes', 'Ecclesiastes'], ['isaiah', 'Isaiah'], ['songs', 'Songs in the stories']];
  var STOP = {};
  ('the a an and or but of to in on at by for with from as is are was were be been his her him he she it its they them their ' +
   'you your yours i me my mine we us our who whom whose that this these those which what when where not no nor so all will ' +
   'shall have has had do does did up out into over under upon than then there let may o oh like one').split(' ').forEach(function (w) { STOP[w] = 1; });

  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function bookName(b) { return b === 'psalms' ? 'Psalm' : b.split('-').map(function (w, i) { return /^\d/.test(w) ? w : w.charAt(0).toUpperCase() + w.slice(1); }).join(' '); }
  function nameOf(k) { var p = k.split('/'); return bookName(p[0]) + ' ' + p[1]; }
  function wide() { try { return isWideNow(); } catch (e) { var ph = document.querySelector('.phone'); return !!(ph && ph.classList.contains('wide')); } }
  function getJ(u) { return fetch(u).then(function (r) { if (!r.ok) throw 0; return r.json(); }); }
  function load() {
    var w = [];
    if (!PG) w.push(getJ('data/poetry.json').then(function (j) { PG = j; }));
    if (!IDX) w.push(getJ('data/poems.json').then(function (j) { IDX = j; }));
    return Promise.all(w);
  }
  function loadChap(k) {
    if (chap[k]) return Promise.resolve(chap[k]);
    var p = k.split('/');
    return getJ('data/' + p[0] + '/' + p[1] + '.json').then(function (j) { chap[k] = j; return j; }).catch(function () { return null; });
  }
  function loadLay(b) {
    if (lay[b]) return Promise.resolve(lay[b]);
    return getJ('data/layout/' + b + '.json').then(function (j) { lay[b] = j; return j; }).catch(function () { return null; });
  }
  function colOf(k, i, kind) { try { return RM.colOf(k, i, kind); } catch (e) { return 0; } }
  // a picked item: 'psalms/67' or a song 'luke/1@46'
  function songOf(id) { var m = /@(\d+)$/.exec(id || ''); if (!m || !IDX) return null; var k = id.split('@')[0]; return IDX.songs.filter(function (s) { return s.key === k && s.a === Number(m[1]); })[0] || null; }
  function keyOf(id) { return String(id || '').split('@')[0]; }
  function titleOf(id) { var s = songOf(id); return s ? s.name : nameOf(id); }
  function refOf(id) { var s = songOf(id); return nameOf(keyOf(id)) + (s ? ':' + s.a + (s.b > s.a ? '–' + s.b : '') : ''); }

  // ---------- shape guides ----------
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
  function textOf(k, s) {
    var c = chap[k]; if (!c) return '';
    var out = [];
    c.verses.forEach(function (v) {
      if (v.num < s.a || v.num > s.b) return;
      var t = v.text;
      if (v.num === s.a && s.from) { var i = t.indexOf(s.from); if (i > 0) t = t.slice(i); }
      if (v.num === s.b && s.upto) { var j = t.indexOf(s.upto); if (j > 0) t = t.slice(0, j); }
      var he = heb[k] && PG[k] && PG[k].kind === 'acrostic' ? heLine(heb[k][String(v.num)]) : '';
      out.push(he ? '<span class="pz-vv"><sup>' + v.num + '</sup>' + esc(t.trim()) + he + '</span>' : '<sup>' + v.num + '</sup>' + esc(t.trim()));
    });
    return out.join(' ');
  }
  // A to Z poems: the Hebrew of each verse, small, under the English, its first letter (the acrostic letter) in gold
  var heb = {};
  function loadHeb(k) {
    if (heb[k] !== undefined) return Promise.resolve(heb[k]);
    var p = k.split('/');
    return getJ('data/words/' + p[0] + '/' + p[1] + '.json').then(function (j) { heb[k] = j; return j; }).catch(function () { heb[k] = null; return null; });
  }
  function heLine(ws) {
    if (!ws || !ws.length) return '';
    var t = ws.map(function (w) { return w[0]; }).join(' ');
    var m = /^([\u05d0-\u05ea][\u0591-\u05c7]*)/.exec(t), first = m ? m[1] : '';
    // the sound of the first word sits to the right of the line, just past that word, with an arrow pointing back to it
    var ph = ws[0][1] ? '<span class="pz-ph" title="How the first word sounds">← <i>' + esc(ws[0][1]) + '</i></span>' : '';
    return '<span class="pz-hel"><span class="pz-he" lang="he" dir="rtl">' + (first ? '<b>' + esc(first) + '</b>' : '') + esc(t.slice(first.length)) + '</span>' + ph + '</span>';
  }
  function cOf(g, i) { var p = g.parts[i], n = g.parts.slice(0, i).filter(function (q) { return q.k; }).length; return colOf(p.k, n, g.kind); }
  // a tappable part. extra: more classes; st: inline style
  function blk(g, i, sp, extra, st, inner) {
    var p = g.parts[i], c = cOf(g, i);
    return '<button type="button" class="pz-b pz-t' + c + (extra ? ' ' + extra : '') + '" data-i="' + i + '"' + (st ? ' style="' + st + '"' : '') + '>' +
      (inner || ((p.k ? '<span class="pz-k pg-c' + c + '">' + esc(p.k) + '</span>' : '') + '<span class="pz-bt">' + esc(p.t) + '</span><span class="pz-bv">' + vLabel(sp[i]) + '</span>')) + '</button>';
  }
  function depth(k) { return k ? k.charCodeAt(0) - 65 : 0; }
  function base(k) { return String(k || '').replace(/[′']/g, ''); }
  function primed(k) { return /[′']$/.test(k || ''); }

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
        if (p.k === 'R') return blk(g, i, sp, 'pz-rf', '', '<span class="pz-k pg-c6">R</span><span class="pz-bt"><q>' + esc(p.q || rf) + '</q></span><span class="pz-bv">' + vLabel(sp[i]) + '</span>');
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
      if (k === 'ecclesiastes/3') return eccl(k, g, sp);
      var rows = [], i0 = 0;
      while (i0 < g.parts.length) { rows.push(idx.slice(i0, i0 + 2)); i0 += 2; }
      return '<div class="pz-pairs">' + rows.map(function (r) { return '<div class="pz-row">' + r.map(function (i) { return blk(g, i, sp); }).join('<i class="pz-vs">vs</i>') + '</div>'; }).join('') + '</div>';
    }
    return '<div class="pz-ref">' + idx.map(function (i) { return blk(g, i, sp); }).join('') + '</div>';
  }
  // Ecclesiastes 3:2-8, each "a time to X and a time to Y" as one rung
  function rungsOf(k) {
    var c = chap[k], rungs = [];
    if (c) c.verses.forEach(function (v) {
      if (v.num < 2 || v.num > 8) return;
      var re = /a time (?:to|for) ([^,;.]+?) and a time (?:to|for) ([^,;.]+)/g, m;
      while ((m = re.exec(v.text))) rungs.push({ v: v.num, l: m[1], r: m[2] });
    });
    return rungs;
  }
  function eccl(k, g, sp) {
    var rungs = rungsOf(k);
    var head = blk(g, 0, sp, 'pz-lead');
    var lad = '<div class="pz-ladder" data-i="1">' + rungs.map(function (x, n) {
      return '<button type="button" class="pz-rung" data-i="1" data-r="' + n + '" data-v="' + x.v + '"><span class="pz-l">' + esc(x.l) + '</span><i>' + (n + 1) + '</i><span class="pz-r">' + esc(x.r) + '</span></button>';
    }).join('') + '</div>';
    var rest = g.parts.slice(2).map(function (p, j) { return blk(g, j + 2, sp, 'pz-plain'); }).join('');
    return '<div class="pz-ecc">' + head + '<div class="pz-lhd"><span>a time to…</span><span>…and a time to</span></div>' + lad + rest + '</div>';
  }
  // the parts that light up with part i: itself, and its mirror (B with B′), or every refrain with a refrain
  function linked(g, i) {
    var p = g.parts[i], b = base(p.k), out = [i];
    if (!p.k || g.kind === 'acrostic' || g.kind === 'pairs') return out;
    g.parts.forEach(function (q, j) { if (j !== i && q.k && base(q.k) === b && (g.kind !== 'refrain' || p.k === 'R')) out.push(j); });
    return out;
  }
  // a learning cue for each part, worked out from the shape
  function cueOf(k, g, sp, i) {
    var p = g.parts[i], n = g.parts.length, b = base(p.k), mate = -1;
    g.parts.forEach(function (q, j) { if (j !== i && q.k && base(q.k) === b) mate = j; });
    if (g.kind === 'chiasm') {
      var mx = Math.max.apply(null, g.parts.map(function (q) { return depth(q.k); }));
      if (depth(p.k) === mx) return 'The center. The poem folds around this line, so this is its point.';
      if (primed(p.k) && mate >= 0) return 'The mirror of ' + b + ' (' + vLabel(sp[mate]) + '). The same idea comes back on the way out.';
      if (mate >= 0) return 'Notice: this comes back as ' + b + '′ in ' + vLabel(sp[mate]) + '. Hold it in mind.';
      return 'Read on toward the middle.';
    }
    if (g.kind === 'frame') {
      if (i === 0 || i === n - 1) return 'A bookend. The poem opens and closes with these words, so the whole poem is about them.';
      return 'Inside the bookends. Ask how this part fills out the opening words.';
    }
    if (g.kind === 'center') {
      var half = Math.ceil(n / 2);
      if (i === half - 1) return 'The heart of the poem sits right after this part: “' + ((g.ref && g.ref[0]) || '') + '.”';
      return i < half ? 'Leading in toward the heart of the poem.' : 'Leading out from the heart. Does it sound different now?';
    }
    if (g.kind === 'refrain') {
      if (p.k === 'R') return 'The refrain. The same line comes back, so it is the line to carry away.';
      var st = g.parts.slice(0, i + 1).filter(function (q) { return q.k !== 'R'; }).length, all = g.parts.filter(function (q) { return q.k !== 'R'; }).length;
      var hasR = g.parts.some(function (q) { return q.k === 'R'; });
      if (!hasR) { var c = sp[i].b - sp[i].a + 1; return 'Part ' + st + ' of ' + all + '. Every verse here ends with the same response, ' + c + ' time' + (c > 1 ? 's' : '') + '.'; }
      return 'Stanza ' + st + ' of ' + all + '. Listen for the refrain that closes it.';
    }
    if (g.kind === 'acrostic') {
      if (!p.k) return 'Outside the alphabet: ' + p.t + '.';
      var L = g.parts.slice(0, i + 1).filter(function (q) { return q.k; }).length, T = g.parts.filter(function (q) { return q.k; }).length;
      return 'Letter ' + L + ' of ' + T + ': ' + p.k + ' (' + (p.h || '') + '). In Hebrew this part starts with it.' + (p.t !== p.k ? ' ' + p.t + '.' : '');
    }
    if (g.kind === 'stanzas') {
      var sn = g.parts.slice(0, i + 1).filter(function (q) { return q.k; }).length, sa = g.parts.filter(function (q) { return q.k; }).length;
      if (!p.k) return 'Outside the poem: ' + p.t + '.';
      return 'Movement ' + sn + ' of ' + sa + '.' + (sn === 1 ? ' Where does the poem start?' : sn === sa ? ' Where has the poem arrived?' : ' What has changed since the last part?');
    }
    if (g.kind === 'pairs') {
      if (k === 'ecclesiastes/3' && i === 1) return 'Fourteen pairs of opposites. Read each rung across: one time, then its other side.';
      var o = i % 2 ? i - 1 : i + 1;
      return g.parts[o] ? 'Set against its partner: ' + g.parts[o].t + '.' : 'The last word on both sides.';
    }
    return '';
  }

  // what the colours mean: the matching pairs (A and A′), the refrain, the bookends, or the letters of an acrostic
  function legendFor(g) {
    if (g.kind === 'acrostic') return LEG.acrostic;
    var out = [], seen = {};
    g.parts.forEach(function (p, i) {
      if (!p.k) return;
      var b = base(p.k); if (seen[b]) return; seen[b] = 1;
      var n = g.parts.filter(function (q) { return q.k && base(q.k) === b; }).length, c = cOf(g, i);
      if (p.k === 'R') out.push([6, 'the refrain']);
      else if (n > 1) out.push([c, b + ' and ' + b + '′ match']);
    });
    if (g.kind === 'frame' && !(g.parts[0].k === 'A' && /[′']/.test(g.parts[g.parts.length - 1].k || ''))) out.unshift([6, 'the bookends']);
    if (g.kind === 'chiasm') { var mx = Math.max.apply(null, g.parts.map(function (q) { return depth(q.k); })); g.parts.forEach(function (q, i) { if (depth(q.k) === mx) out.push([cOf(g, i), 'the center']); }); }
    return out;
  }
  function legend(items) {
    if (!items.length) return '';
    return '<div class="pz-leg">' + items.map(function (x) { return '<span><i class="pz-sw pz-sw' + x[0] + '"></i>' + esc(x[1]) + '</span>'; }).join('') + '</div>';
  }
  function stepBar(n) {
    return '<div class="pz-steps"><button type="button" class="pz-st"><span class="pz-play" aria-hidden="true">▶</span> <span class="pz-stl">Step through</span></button>' +
      '<span class="pz-stn"></span><button type="button" class="pz-rs" hidden>Start over</button></div>';
  }
  function cueBox(first) {
    return '<div class="pz-cue" aria-live="polite"><span class="pz-cue-i" aria-hidden="true">✦</span><div class="pz-cue-b"><p class="pz-cue-t">' + first + '</p><div class="pz-cx"></div></div></div>';
  }

  function drawGuide(m, k, g, c) {
    var nv = c ? c.verses[c.verses.length - 1].num : g.parts[g.parts.length - 1].v;
    var sp = spans(g, nv);
    var sec = g.parts.map(function (p, i) {
      if (k === 'ecclesiastes/3' && i === 1) {
        return '<section class="pz-sec pz-s' + cOf(g, i) + '" data-i="1"><span class="pz-sl">The fourteen times · ' + vLabel(sp[i]) + '</span><p>' + textOf(k, sp[i]) + '</p></section>';
      }
      var cc = cOf(g, i);
      return '<section class="pz-sec pz-s' + cc + '" data-i="' + i + '"><span class="pz-sl">' + (p.k ? '<b class="pz-k pg-c' + cc + '">' + esc(g.kind === 'acrostic' ? (p.h || p.k) : p.k) + '</b>' : '') + esc(g.kind === 'acrostic' ? p.k : p.t) + ' · ' + vLabel(sp[i]) + '</span><p>' + textOf(k, sp[i]) + '</p></section>';
    }).join('');
    var si = shapeInfo(g.kind), ex = barOf(g.kind, k);
    m.innerHTML = '<article class="pz-card pz-gd pz-' + g.kind + '">' +
      '<header class="pz-shd"><span class="pz-nm">The shape</span><h3>' + esc(si[1]) + (si[2] ? ' <small>' + esc(si[2]) + '</small>' : '') + '</h3></header>' +
      '<p class="pz-sdesc">' + esc(si[3]) + '</p>' +
      '<p class="pz-hint">' + esc(HOWTO[g.kind] || '') + '</p>' +
      (g.notes && g.notes.length ? '<div class="pz-notice"><h4>What to notice</h4><ul>' + g.notes.map(function (n) { return '<li>' + esc(n) + '</li>'; }).join('') + '</ul></div>' : '') +
      '<div class="pz-exbar"><span class="pz-exl">The example</span>' + (ex.length > 1 ? '<span class="pz-exs">' + ex.map(function (x) { return '<button type="button" class="' + (x === k ? 'on' : '') + '" data-pz="' + x + '">' + esc(nameOf(x)) + '</button>'; }).join('') + '</span>' : '') + '</div>' +
      '<p class="pz-poem"><b>' + esc(nameOf(k)) + '</b> · ' + esc(g.form) + (OWN[k] ? '<span>' + esc(OWN[k]) + '</span>' : '') + '</p>' +
      '<div class="pz-cols"><div class="pz-left">' +
        '<div class="pz-shape">' + shape(k, g, sp) + '</div>' +
        legend(legendFor(g)) + cueBox('Tap a part, or step through the poem in order.') + stepBar() +
      '</div><div class="pz-right"><h4 class="pz-rh">The whole poem</h4>' + sec + '</div></div>' +
      '<p class="pz-sum">' + esc(g.sum) + '</p>' +
      '<div class="pz-acts"><button type="button" class="pz-go" data-go="1">Read with colors ›</button><button type="button" class="pz-hw">How Hebrew poetry works</button></div>' +
      '</article>';
    var order = g.parts.map(function (p, i) { return i; });
    view = {
      type: 'guide', k: k, n: order.length, order: order,
      link: function (i) { return linked(g, i); },
      cue: function (i) { var p = g.parts[i]; return '<b>' + esc(p.k ? (g.kind === 'acrostic' ? p.k : p.k + ' · ' + p.t) : p.t) + '</b> ' + esc(cueOf(k, g, sp, i)); },
      text: function (i) { return textOf(k, sp[i]); },
      verse: function (i) { return sp[i].a; },
      partOfVerse: function (v) { for (var i = sp.length - 1; i >= 0; i--) if (sp[i].a <= v) return i; return 0; }
    };
  }

  // ---------- lines and pairs, for any poem ----------
  function norm(s) { return s.toLowerCase().replace(/[“”‘’"'.,;:!?()\-—–]/g, ' ').replace(/\s+/g, ' ').trim(); }
  function stem(w) { w = w.replace(/’s$|'s$/, ''); return w.length > 4 ? w.replace(/(es|s)$/, '') : w; }
  function words(s) { return norm(s).split(' ').filter(function (w) { return w.length > 2 && !STOP[w]; }).map(stem); }
  // the chapter's poetry lines in [a, b]: [{t, v (first verse number shown), brk}] grouped into pairs
  function linesOf(L, c, a, b) {
    var vt = {}; c.verses.forEach(function (v) { vt[v.num] = v.text; });
    var out = [], brk = false, lastV = 0;
    L.forEach(function (l) {
      if (l[0] === 'b') { brk = true; return; }
      if (!/^q/.test(l[0])) { if (out.length) brk = true; return; }
      var segs = l[1].filter(function (s) { return s[0] >= a && s[0] <= b; }); if (!segs.length) return;
      var t = '', num = 0;
      segs.forEach(function (s, si) { var x = (vt[s[0]] || '').slice(s[1], s[2]); if ((s[1] === 0 || (!out.length && !si)) && s[0] !== lastV) { num = num || s[0]; t += '\u0001' + s[0] + '\u0002'; } t += x; lastV = s[0]; });
      out.push({ q: l[0], t: t.trim(), v: segs[0][0], brk: brk && out.length > 0 }); brk = false;
    });
    var units = [];
    out.forEach(function (ln) {
      var u = units[units.length - 1];
      if (!u || ln.q === 'q1' || ln.brk || (ln.q !== 'q1' && u.lines.length >= 3)) { u = { lines: [], brk: ln.brk, v: ln.v }; units.push(u); }
      u.lines.push(ln);
    });
    return units;
  }
  function plain(t) { return t.replace(/\u0001\d+\u0002/g, ''); }
  function analyse(units) {
    var seen = {};
    units.forEach(function (u) { u.lines.forEach(function (l) { var n = norm(plain(l.t)); if (n.length > 8) seen[n] = (seen[n] || 0) + 1; }); });
    units.forEach(function (u) {
      u.lines.forEach(function (l) { l.rep = seen[norm(plain(l.t))] > 1 ? seen[norm(plain(l.t))] : 0; });
      var l2 = u.lines[1];
      u.turn = !!(l2 && /^(but|yet)\b/i.test(norm(plain(l2.t))));
      var w1 = words(plain(u.lines[0].t)), echo = {};
      u.lines.slice(1).forEach(function (l) { words(plain(l.t)).forEach(function (w) { if (w1.indexOf(w) >= 0) echo[w] = 1; }); });
      u.echo = Object.keys(echo);
    });
    return units;
  }
  function lineHtml(l, echo) {
    var h = esc(l.t).replace(/\u0001(\d+)\u0002/g, '<sup>$1</sup>');
    if (echo.length) h = h.replace(/([A-Za-z’']+)/g, function (w) { return echo.indexOf(stem(w.toLowerCase())) >= 0 && !STOP[w.toLowerCase()] && w.length > 2 ? '<u>' + w + '</u>' : w; });
    return h;
  }
  function unitCue(u) {
    var rep = u.lines.filter(function (l) { return l.rep; })[0];
    if (rep) return 'This line comes back ' + rep.rep + ' times in the poem. A line that repeats is a refrain: the one to carry away.';
    if (u.turn) return 'The answer turns on “' + norm(plain(u.lines[1].t)).split(' ')[0] + '”. Line two shows the other side, and the contrast makes the point.';
    if (u.lines.length === 1) return 'A single line standing alone. Lines on their own often open, close, or sum up a stanza.';
    if (u.echo.length) return 'Both lines use “' + u.echo[0] + '”. Line two picks up line one’s word. Does it say the same thing, or go further?';
    if (u.lines.length > 2) return 'Three lines in one breath. The last line often lands the point.';
    return 'Line two answers line one in new words. Is it the same thought again, or does it take it further?';
  }

  function drawLines(m, id, L, c) {
    var s = songOf(id), k = keyOf(id), a = s ? s.a : 1, b = s ? s.b : 999;
    var units = analyse(linesOf(L, c, a, b));
    var turns = units.filter(function (u) { return u.turn; }).length, pairs = units.filter(function (u) { return u.lines.length > 1; }).length;
    var reps = {}; units.forEach(function (u) { u.lines.forEach(function (l) { if (l.rep) reps[norm(plain(l.t))] = 1; }); });
    var nrep = Object.keys(reps).length, hasG = PG && PG[k] && !s;
    var ex = units.filter(function (u) { return u.turn; })[0] || units.filter(function (u) { return u.echo.length && u.lines.length > 1; })[0] || units.filter(function (u) { return u.lines.length > 1; })[0];
    var body = units.map(function (u, i) {
      return (u.brk ? '<div class="pz-gap" aria-hidden="true"></div>' : '') +
        '<div class="pz-u' + (u.turn ? ' pz-turn' : '') + (u.lines.length > 1 ? '' : ' pz-solo') + '" data-i="' + i + '">' +
        u.lines.map(function (l, j) { return '<p class="pz-ln pz-l' + (j ? 2 : 1) + (l.rep ? ' pz-rep' : '') + '">' + lineHtml(l, u.echo) + '</p>'; }).join('') +
        (u.turn ? '<span class="pz-tag">turn</span>' : '') + '</div>';
    }).join('');
    var stats = [[pairs, pairs === 1 ? 'pair of lines' : 'pairs of lines']];
    if (turns) stats.push([turns, turns === 1 ? 'turn on “but”' : 'turns on “but”']);
    if (nrep) stats.push([nrep, nrep === 1 ? 'line that repeats' : 'lines that repeat']);
    m.innerHTML = '<article class="pz-card pz-lc">' +
      '<header class="pz-hd"><div><span class="pz-nm">' + esc(refOf(id)) + '</span><h3>' + esc(s ? s.name : 'Lines and pairs') + '</h3></div><span class="pz-kind">Lines</span></header>' +
      '<p class="pz-how">Hebrew poetry rhymes ideas, not sounds. Each first line is answered by the line under it: it says it again, turns it around, or takes it further.</p>' +
      '<div class="pz-cols"><div class="pz-left">' +
        '<div class="pz-stats">' + stats.map(function (x) { return '<span><b>' + x[0] + '</b>' + esc(x[1]) + '</span>'; }).join('') + '</div>' +
        '<div class="pz-kinds">' +
          '<div class="pz-kd"><b>Again</b><span>Line two says the same thing in new words.</span></div>' +
          '<div class="pz-kd"><b>Turn</b><span>Line two gives the opposite side, often with “but.”</span></div>' +
          '<div class="pz-kd"><b>Further</b><span>Line two builds on line one or finishes it.</span></div>' +
        '</div>' +
        (ex ? '<button type="button" class="pz-ex" data-i="' + units.indexOf(ex) + '"><span class="pz-exl">An example from this poem</span>' + ex.lines.slice(0, 2).map(function (l, j) { return '<span class="pz-ln pz-l' + (j ? 2 : 1) + '">' + lineHtml(l, ex.echo) + '</span>'; }).join('') + '</button>' : '') +
        '<div class="pz-leg"><span><i class="pz-bar pz-bar1"></i>first line</span><span><i class="pz-bar pz-bar2"></i>the answer</span>' + (nrep ? '<span><i class="pz-sw pz-sw6"></i>repeats</span>' : '') + '<span><u>word</u> both lines use</span></div>' +
        cueBox('Tap a pair, or step through the poem pair by pair.') + stepBar() +
        (hasG ? '<button type="button" class="pz-shp" data-pz="' + k + '">See its shape ›</button>' : '') +
      '</div><div class="pz-right"><h4 class="pz-rh">' + esc(s ? refOf(id) : nameOf(k)) + '</h4><div class="pz-lines">' + body + '</div></div></div>' +
      '<div class="pz-acts"><button type="button" class="pz-go" data-v="' + (units[0] ? units[0].v : a) + '">Read it in ' + esc(nameOf(k)) + ' ›</button><button type="button" class="pz-hw">How Hebrew poetry works</button></div>' +
      '</article>';
    var order = units.map(function (u, i) { return i; });
    view = {
      type: 'lines', k: k, n: order.length, order: order,
      link: function (i) { return [i]; },
      cue: function (i) { return '<b>Pair ' + (i + 1) + ' of ' + units.length + '</b> ' + esc(unitCue(units[i])); },
      text: function () { return ''; },
      verse: function (i) { return units[i].v; },
      partOfVerse: function (v) { for (var i = units.length - 1; i >= 0; i--) if (units[i].v <= v) return i; return 0; }
    };
  }

  // ---------- picking a poem ----------
  function pickers() {
    var t = $('pzTabs'), b = $('pzChips'), nums = $('pzNums'); if (!t || !b) return;
    t.innerHTML = '<button type="button" data-tab="guides" class="' + (tab === 'guides' ? 'on' : '') + '">Shape guides</button><button type="button" data-tab="all" class="' + (tab === 'all' ? 'on' : '') + '">Every poem</button>';
    if (tab === 'guides') {
      var kind = PG[keyOf(cur)] && !songOf(cur) ? PG[keyOf(cur)].kind : '';
      b.innerHTML = SHAPES.filter(function (x) { return examplesOf(x[0]).length; }).map(function (x) { return '<button type="button" class="vz-chip' + (x[0] === kind ? ' on' : '') + '" data-shape="' + x[0] + '">' + esc(x[1]) + '</button>'; }).join('');
      nums.innerHTML = ''; nums.hidden = true;
    } else {
      b.innerHTML = BOOKS.map(function (x) { return '<button type="button" class="vz-chip' + (x[0] === book ? ' on' : '') + '" data-bk="' + x[0] + '">' + esc(x[1]) + '</button>'; }).join('');
      nums.hidden = false;
      if (book === 'songs') {
        nums.className = 'pz-songs';
        nums.innerHTML = IDX.songs.map(function (s) { var id = s.key + '@' + s.a; return '<button type="button" class="' + (id === cur ? 'on' : '') + '" data-pz="' + id + '"><b>' + esc(s.name) + '</b><span>' + esc(refOf(id)) + '</span></button>'; }).join('');
      } else {
        nums.className = 'pz-nums';
        nums.innerHTML = (IDX.books[book] || []).map(function (n) { var k = book + '/' + n; return '<button type="button" class="' + (k === cur ? 'on' : '') + (PG[k] ? ' pz-hasg' : '') + '" data-pz="' + k + '"' + (PG[k] ? ' title="Has a shape guide"' : '') + '>' + n + '</button>'; }).join('') +
          '<p class="pz-nkey"><i></i> has a shape guide</p>';
      }
    }
    var on = b.querySelector('.on'); if (on) { try { b.scrollLeft = on.offsetLeft - 16; } catch (e) {} }
  }
  function draw(force, scrollTo) {
    var m = $('pzMain'); if (!m || !PG || !IDX) return;
    pickers();
    var id = cur, k = keyOf(id), g = !songOf(id) && PG[k];
    sel = -1; step = -1;
    if (!force && view && view.id === id && m.firstChild) { paint(); return; }
    m.innerHTML = '<p class="se-none">Loading…</p>';
    var w = [loadChap(k)]; if (!g) w.push(loadLay(k.split('/')[0])); else if (g.kind === 'acrostic') w.push(null, loadHeb(k));
    Promise.all(w).then(function (r) {
      if (id !== cur) return;
      var c = r[0];
      if (g) drawGuide(m, k, g, c);
      else if (c && r[1] && r[1][k.split('/')[1]]) drawLines(m, id, r[1][k.split('/')[1]], c);
      else { m.innerHTML = '<p class="se-none">This poem could not load. Check your connection and try again.</p>'; view = null; return; }
      view.id = id; paint();
      if (scrollTo) { var cd = m.querySelector('.pz-card'); if (cd) { try { cd.scrollIntoView({ block: 'start', behavior: 'smooth' }); } catch (e) {} } }
    });
  }
  // light the selected part (and its mirror) in the shape and in the text, and set the cue
  function paint(scroll) {
    var m = $('pzMain'); if (!m || !view) return;
    var on = sel >= 0 ? view.link(sel) : [];
    var card = m.querySelector('.pz-card'); if (!card) return;
    card.classList.toggle('pz-focus', sel >= 0);
    card.querySelectorAll('[data-i]').forEach(function (e) {
      var i = Number(e.dataset.i), hit = on.indexOf(i) >= 0;
      e.classList.toggle('pz-on', hit); e.classList.toggle('pz-main', i === sel);
    });
    var t = card.querySelector('.pz-cue-t'), x = card.querySelector('.pz-cx');
    if (t) t.innerHTML = sel >= 0 ? view.cue(sel) : (view.type === 'lines' ? 'Tap a pair, or step through the poem pair by pair.' : 'Tap a part, or step through the poem in order.');
    if (x) {
      var tx = sel >= 0 ? view.text(sel) : '';
      x.innerHTML = sel >= 0 ? (tx ? '<p class="pz-cxt">' + tx + '</p>' : '') + '<button type="button" class="pz-go pz-go-s" data-v="' + view.verse(sel) + '">Read it in ' + esc(nameOf(view.k)) + ' ›</button>' : '';
    }
    var stl = card.querySelector('.pz-stl'), stn = card.querySelector('.pz-stn'), rs = card.querySelector('.pz-rs');
    if (stl) stl.textContent = step < 0 ? 'Step through' : step >= view.n - 1 ? 'From the top' : 'Next';
    if (stn) stn.textContent = step >= 0 ? (step + 1) + ' of ' + view.n : '';
    if (rs) rs.hidden = step < 0;
    if (scroll && sel >= 0) {
      var r = card.querySelector('.pz-right [data-i="' + sel + '"]');
      if (r && wide()) { try { r.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } catch (e) { r.scrollIntoView(); } }
      else if (r && view.type === 'lines' && !wide()) { try { r.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e) {} }
    }
  }
  function choose(i, scroll) { sel = i; paint(scroll); }

  function readAt(v) {
    var p = keyOf(cur).split('/');
    try { if (view && view.type === 'guide' && window.ViSettings && ViSettings.get().poetry !== 'on') ViSettings.set('poetry', 'on'); } catch (e) {}
    if (typeof openPassage !== 'function') return;
    openPassage(p[0], Number(p[1]), v).then(function () {
      if (v > 1) return;
      setTimeout(function () { var r = $('reader'); if (r) r.scrollTop = 0; var sc = document.querySelector('#screen-read .scroll'); if (sc) sc.scrollTop = 0; }, 150);
    });
  }
  function pick(id) { if (PG[id]) lastOf[PG[id].kind] = id; cur = id; try { localStorage.setItem('vi_pz', cur); } catch (e) {} draw(true, tab === 'all'); }

  document.addEventListener('click', function (ev) {
    var t = ev.target; if (!t.closest || !t.closest('#screen-poetry')) return;
    var b;
    if ((b = t.closest('#pzBack'))) { try { goToScreen(prev && prev !== 'poetry' ? prev : 'vizmore'); } catch (e) {} return; }
    if ((b = t.closest('[data-tab]'))) {
      tab = b.dataset.tab; try { localStorage.setItem('vi_pzt', tab); } catch (e) {}
      if (tab === 'guides' && !(PG[cur] && !songOf(cur))) { pick(Object.keys(PG)[0]); return; }
      if (tab === 'all') { var kb = keyOf(cur).split('/')[0]; book = songOf(cur) ? 'songs' : (IDX.books[kb] ? kb : 'psalms'); }
      pickers(); return;
    }
    if ((b = t.closest('[data-bk]'))) { book = b.dataset.bk; pickers(); return; }
    if ((b = t.closest('[data-shape]'))) { var ex = examplesOf(b.dataset.shape); if (ex.length) pick(lastOf[b.dataset.shape] && ex.indexOf(lastOf[b.dataset.shape]) >= 0 ? lastOf[b.dataset.shape] : ex[0]); return; }
    if ((b = t.closest('[data-pz]'))) { if (b.classList.contains('pz-shp')) { tab = 'guides'; } pick(b.dataset.pz); return; }
    if ((b = t.closest('.pz-hw'))) { try { RM.openHow(); } catch (e) {} return; }
    if ((b = t.closest('.pz-go'))) { readAt(b.dataset.v ? Number(b.dataset.v) : (PG[keyOf(cur)] ? PG[keyOf(cur)].parts[0].v : 1)); return; }
    if (!view) return;
    if ((b = t.closest('.pz-st'))) { step = step >= view.n - 1 ? 0 : step + 1; choose(view.order[step], true); return; }
    if ((b = t.closest('.pz-rs'))) { step = -1; choose(-1); return; }
    if ((b = t.closest('.pz-b[data-v]:not([data-i])'))) { step = -1; choose(view.partOfVerse(Number(b.dataset.v)), true); return; }
    if ((b = t.closest('#pzMain [data-i]'))) { var i = Number(b.dataset.i); step = view.order.indexOf(i); choose(sel === i && !b.classList.contains('pz-rung') ? -1 : i, !b.closest('.pz-right')); return; }
  });
  // hover previews on a computer: light the part under the pointer, then go back to the picked one
  var hov = -2;
  document.addEventListener('mouseover', function (ev) {
    if (!view || !ev.target.closest) return;
    var b = ev.target.closest('#pzMain .pz-card [data-i]');
    var i = b ? Number(b.dataset.i) : -2;
    if (i === hov) return;
    hov = i;
    var keep = sel;
    if (i >= 0) { sel = i; paint(false); sel = keep; }
    else paint(false);
  });

  window.PoetryViz = {
    open: function (key) {
      var c = null; try { c = currentScreen; } catch (e) {}
      // a song inside a story chapter (a guide marked story) opens as the song's lines
      if (key && PG && PG[key] && PG[key].story && IDX) { var sg = IDX.songs.filter(function (x) { return x.key === key; })[0]; if (sg) key = key + '@' + sg.a; }
      if (c && c !== 'poetry') prev = c;
      if (key) { cur = key; try { localStorage.setItem('vi_pz', key); } catch (e) {} tab = null; }
      view = null;
      goToScreen('poetry');
    },
    render: function () {
      var bk = $('pzBack'), LB = { vizmore: 'More', read: 'Read', home: 'Home', deepdive: 'Deep Dive' };
      if (bk) bk.textContent = '‹ ' + (LB[prev] || 'Back');
      load().then(function () {
        if (!cur) { try { cur = localStorage.getItem('vi_pz'); } catch (e) {} }
        var k = keyOf(cur), ok = cur && (songOf(cur) || (IDX.books[k.split('/')[0]] && IDX.books[k.split('/')[0]].indexOf(Number(k.split('/')[1])) >= 0) || PG[k]);
        if (!ok) cur = 'psalms/67';
        if (!tab) { try { tab = localStorage.getItem('vi_pzt'); } catch (e) {} }
        if (PG[keyOf(cur)] && !songOf(cur)) { if (tab !== 'all') tab = 'guides'; } else tab = 'all';
        if (tab === 'all') { var kb = keyOf(cur).split('/')[0]; book = songOf(cur) ? 'songs' : (IDX.books[kb] ? kb : 'psalms'); }
        draw(true);
      }).catch(function () { var m = $('pzMain'); if (m) m.innerHTML = '<p class="se-none">The poetry guides could not load. Check your connection and try again.</p>'; });
    },
    // for Read: does this chapter have a poem to show? (guide key, or a lines key)
    // v (optional): for a song inside a story chapter, only its own verses count
    poemFor: function (b, c, v) {
      return load().then(function () {
        var k = b + '/' + c;
        if (PG[k] && !PG[k].story) return { key: k, guide: true };
        if (IDX.books[b] && IDX.books[b].indexOf(Number(c)) >= 0) return { key: k, guide: false };
        var s = IDX.songs.filter(function (x) { return x.key === k && (!v || (v >= x.a && v <= x.b)); })[0];
        return s ? { key: k + '@' + s.a, guide: false, name: s.name } : null;
      }).catch(function () { return null; });
    }
  };
})();
