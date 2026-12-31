/* sbible.js — r386: the Study Bible margins. In the Study layout on a wide screen (a computer or a large tablet), chapters that
 * have notes (data/sb/index.json; Romans first) get a margin on each side of the text: word studies, repeated words, quotes,
 * people, places and finds with pictures, history and themes. Each note sits beside the words it is about; repeated words are
 * tied to every place they occur by a dotted rail in the gutter, and pointing at a note (or at its words) draws a line between
 * the two. Loaded by app.js only in Study on a wide screen; data loads per chapter. Phones keep the plain Study layout. */
(function () {
  'use strict';
  var K = { fl: ['The flow', '#7a5a2a'], rp: ['Repeated word', '#8a5cb0'], q: ['Quote', '#b8890b'], ar: ['Picture & find', '#6b5a2a'], wd: ['Greek word', '#6b4fa0'],
    th: ['Theme', '#4f6b3a'], hs: ['History', '#4d6b7a'], pp: ['People', '#a0522d'], gl: ['Glossary', '#7a6a3a'] };
  var SUMN = { rp: ['repeated word', 'repeated words'], q: ['quote', 'quotes'], wd: ['Greek word', 'Greek words'], ar: ['picture & find', 'pictures & finds'], pp: ['person', 'people'], th: ['theme', 'themes'], hs: ['history note', 'history notes'], gl: ['glossary note', 'glossary notes'] };
  var IDX = null, P = {}, gen = 0, on = false, cur = null, items = [], layer = null, svg = null, hot = -1, ro = null, rt = 0;
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function getJ(u) { return P[u] || (P[u] = fetch(u).then(function (r) { if (!r.ok) throw 0; return r.json(); }).catch(function () { delete P[u]; return null; })); }
  function st() { try { return ViSettings.get(); } catch (e) { return {}; } }
  function wideOK() {
    var h = document.documentElement;
    return window.innerWidth >= 1340 && (h.classList.contains('tab') || h.classList.contains('desk')) && !document.querySelector('.phone.split');
  }
  function wanted() { return st().layout === 'study' && wideOK() && (!window.VT || VT.current() === 'bsb'); }
  function phone() { var s = $('screen-read'); return s && s.closest('.phone'); }

  // ---------- finding and marking the words a note is about ----------
  function textNodes(el) {
    var out = [], w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, { acceptNode: function (n) {
      var p = n.parentNode; while (p && p !== el) { if (p.classList && (p.classList.contains('verse-num') || p.classList.contains('vmk') || p.classList.contains('pg-chip') || p.classList.contains('gk-tag') || p.classList.contains('ly-tags'))) return NodeFilter.FILTER_REJECT; p = p.parentNode; }
      return NodeFilter.FILTER_ACCEPT; } });
    while (w.nextNode()) out.push(w.currentNode);
    return out;
  }
  function wrap(el, a, b, i) {
    var tn = textNodes(el), pos = 0, spans = [];
    for (var k = 0; k < tn.length && pos < b; k++) {
      var n = tn[k], len = n.nodeValue.length, s = Math.max(a, pos) - pos, e = Math.min(b, pos + len) - pos;
      pos += len;
      if (e <= s) continue;
      var mid = s > 0 ? n.splitText(s) : n; if (e - s < mid.nodeValue.length) mid.splitText(e - s);
      var sp = document.createElement('span'); sp.className = 'sbx'; sp.dataset.sb = i; sp.style.setProperty('--c', K[cur.n[i].k][1]);
      mid.parentNode.insertBefore(sp, mid); sp.appendChild(mid); spans.push(sp);
    }
    return spans;
  }
  function vText(el) { return textNodes(el).map(function (n) { return n.nodeValue; }).join(''); }
  function vEl(v) { return document.querySelector('#verseList p.verse[data-verse="' + v + '"]'); }
  function nth(t, ph, o) { var i = t.indexOf(ph); while (i >= 0 && o > 0) { i = t.indexOf(ph, i + 1); o--; } return i; }
  function loose(t, ph) {
    var words = ph.match(/[A-Za-z0-9]+/g); if (!words) return null;
    var m = new RegExp(words.map(function (w) { return w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }).join('[^A-Za-z0-9]+')).exec(t);
    return m ? [m.index, m.index + m[0].length] : null;
  }
  function mark(i) {
    var n = cur.n[i], spans = [];
    if (n.rep) {
      var re = typeof n.rep[0] === 'string' ? new RegExp(n.rep[0], 'g') : new RegExp('\\b(' + n.rep[0].map(function (w) { return w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }).join('|') + ')\\b', 'g');
      n.rep[1].forEach(function (v) {
        var el = vEl(v); if (!el) return;
        var t = vText(el), m, hits = []; re.lastIndex = 0;
        while ((m = re.exec(t))) hits.push([m.index, m.index + m[0].length]);
        hits.reverse().forEach(function (h) { spans = spans.concat(wrap(el, h[0], h[1], i)); });
      });
      spans.forEach(function (s) { s.classList.add('sbr'); });
    }
    (n.at || []).forEach(function (a) {
      var el = vEl(a[0]); if (!el) return;
      var t = vText(el), at = nth(t, a[1], a[2] || 0), r = at >= 0 ? [at, at + a[1].length] : loose(t, a[1]);
      if (r) spans = spans.concat(wrap(el, r[0], r[1], i));
    });
    return spans;
  }

  // ---------- the cards ----------
  function imgUrl(f) { var u = 'https://commons.wikimedia.org/wiki/Special:FilePath/' + encodeURIComponent(f) + '?width=500'; try { return wmSnap(u); } catch (e) { return u; } }
  function card(n, i) {
    var k = K[n.k] || K.th, h = '<div class="sbn" tabindex="0" data-sbi="' + i + '" style="--c:' + k[1] + '">';
    if (n.img) h += '<div class="sbn-pic"><img alt="" loading="lazy" src="' + esc(imgUrl(n.img[0])) + '"><span>' + esc(n.img[1]) + '</span></div>';
    var vr = n.rep ? n.rep[1][0] + (n.rep[1].length > 1 ? '–' + n.rep[1][n.rep[1].length - 1] : '') : n.list ? n.at[0][0] + '–' + n.at[n.at.length - 1][0] : n.v;
    h += '<div class="sbn-k">' + k[0] + '<em>v. ' + vr + '</em></div><h4>' + esc(n.t) + '</h4>';
    if (n.g) h += '<div class="sbn-g"><b>' + esc(n.g.split(' · ')[0]) + '</b><span>' + esc(n.g.split(' · ')[1] || '') + (n.gd ? ' — ' + esc(n.gd) : '') + '</span></div>';
    if (n.b) h += '<p>' + esc(n.b) + '</p>';
    if (n.list) h += '<ul class="sbn-l">' + n.list.map(function (x) { return '<li><b>' + esc(x[0]) + '</b>' + esc(x[1]) + '</li>'; }).join('') + '</ul>';
    if (n.img && n.img[2]) h += '<small class="sbn-cr">' + esc(n.img[2]) + '</small>';
    return h + '</div>';
  }

  // ---------- laying out ----------
  function clear() {
    if (layer) { layer.remove(); layer = null; svg = null; }
    document.querySelectorAll('#verseList .sbx').forEach(function (s) { var p = s.parentNode; while (s.firstChild) p.insertBefore(s.firstChild, s); p.removeChild(s); p.normalize(); });
    var sm = document.querySelector('#verseList .sb-sum'); if (sm) sm.remove();
    items = []; hot = -1;
  }
  function summary() {
    var list = $('verseList'); if (!list || !cur) return;
    var c = {}; cur.n.forEach(function (n) { if (SUMN[n.k]) c[n.k] = (c[n.k] || 0) + 1; });
    var parts = Object.keys(SUMN).filter(function (k) { return c[k]; }).map(function (k) { return '<span class="ly-n" style="--c:' + K[k][1] + '"><i aria-hidden="true"></i><b>' + c[k] + '</b> ' + SUMN[k][c[k] === 1 ? 0 : 1] + '</span>'; });
    var el = document.createElement('div'); el.className = 'ly-bar ly-sum sb-sum'; el.setAttribute('role', 'note');
    el.innerHTML = '<span class="ly-st">In this chapter</span>' + parts.join('');
    var old = list.querySelector(':scope > .ly-sum'); if (old) old.remove();
    var at = list.querySelector(':scope > .gk-key') || list.firstChild; list.insertBefore(el, at);
  }
  function layout() {
    if (!on || !cur) return;
    var rd = $('reader'), list = $('verseList'); if (!rd || !list) return;
    if (!layer) {
      layer = document.createElement('div'); layer.id = 'sbLayer'; layer.className = 'sb-layer';
      layer.innerHTML = '<svg class="sb-svg" aria-hidden="true"></svg>';
      rd.appendChild(layer); svg = layer.firstChild;
      cur.n.forEach(function (n, i) { var d = document.createElement('div'); d.innerHTML = card(n, i); layer.appendChild(d.firstChild); });
    }
    var R = rd.getBoundingClientRect(), L = list.getBoundingClientRect(), top0 = R.top - rd.scrollTop;
    var gap = 28, edge = 16, lw = L.left - R.left - gap - edge, rx = L.right - R.left + gap, rw = rd.clientWidth - (L.right - R.left) - gap - edge;
    var w = Math.max(170, Math.min(300, Math.min(lw, rw)));
    var lx = L.left - R.left - gap - w;
    // where each note wants to sit: beside the first word it points at, or its verse
    var order = cur.n.map(function (n, i) {
      var sp = items[i] && items[i].spans[0], ref = sp || vEl(n.v), y = ref ? ref.getBoundingClientRect().top - top0 : 0;
      return { i: i, y: y };
    }).sort(function (a, b) { return a.y - b.y || a.i - b.i; });
    var last = { l: L.top - top0 - 4, r: L.top - top0 - 4 }, alt = 0, repAlt = 1;
    order.forEach(function (o) {
      var n = cur.n[o.i], el = layer.querySelector('.sbn[data-sbi="' + o.i + '"]');
      el.style.width = w + 'px';
      var want = o.y - 12, yl = Math.max(want, last.l), yr = Math.max(want, last.r), side;
      if (n.k === 'rp' && Math.abs(yl - yr) < 140) { side = repAlt++ % 2 ? 'r' : 'l'; }   // repeated words take turns, so their rails never bunch up
      else if (yl < yr - 6) side = 'l'; else if (yr < yl - 6) side = 'r'; else side = alt++ % 2 ? 'r' : 'l';
      var y = side === 'l' ? yl : yr;
      el.style.left = (side === 'l' ? lx : rx) + 'px'; el.style.top = y + 'px';
      el.dataset.side = side;
      last[side] = y + el.offsetHeight + 12;
      items[o.i].side = side; items[o.i].y = y;
    });
    var H = Math.max(last.l, last.r, rd.scrollHeight - 40);
    layer.style.height = H + 'px';
    svg.setAttribute('width', rd.clientWidth); svg.setAttribute('height', H);
    rails();
  }
  // the dotted rails: a repeated word's every occurrence gets a dot in the gutter, all joined to its note
  function rails() {
    var rd = $('reader'), list = $('verseList'), R = rd.getBoundingClientRect(), L = list.getBoundingClientRect(), top0 = R.top - rd.scrollTop, out = '';
    var nL = 0, nR = 0;
    cur.n.forEach(function (n, i) {
      if (!n.rep || !items[i] || !items[i].spans.length) return;
      var el = layer.querySelector('.sbn[data-sbi="' + i + '"]'), left = items[i].side === 'l', c = K.rp[1];
      var x = left ? L.left - R.left - 12 - (nL++ % 3) * 7 : L.right - R.left + 12 + (nR++ % 3) * 7;
      var cy = parseFloat(el.style.top) + 20, cx = left ? parseFloat(el.style.left) + el.offsetWidth : parseFloat(el.style.left), ys = [cy];
      items[i].spans.forEach(function (sp) {
        var r = sp.getClientRects()[0]; if (!r) return;
        var y = r.top + r.height / 2 - top0; ys.push(y);
        out += '<circle cx="' + x + '" cy="' + y + '" r="3" fill="' + c + '"/>';
      });
      out += '<path class="sb-rail" data-sbi="' + i + '" d="M' + x + ',' + Math.min.apply(null, ys) + 'V' + Math.max.apply(null, ys) + 'M' + x + ',' + cy + 'H' + cx + '" stroke="' + c + '"/><circle cx="' + cx + '" cy="' + cy + '" r="3" fill="' + c + '"/>';
    });
    svg.innerHTML = '<g class="sb-rails">' + out + '</g><g class="sb-hot"></g>';
  }
  // pointing at a note or its words: a line from the note to each place it is about
  function point(i) {
    if (hot === i || !layer) return;
    unpoint(); hot = i; if (i < 0) return;
    var it = items[i], el = layer.querySelector('.sbn[data-sbi="' + i + '"]'); if (!it || !el) return;
    el.classList.add('hot'); it.spans.forEach(function (s) { s.classList.add('hot'); });
    var rd = $('reader'), R = rd.getBoundingClientRect(), top0 = R.top - rd.scrollTop, left = it.side === 'l', c = K[cur.n[i].k][1];
    var cx = left ? parseFloat(el.style.left) + el.offsetWidth : parseFloat(el.style.left), cy = parseFloat(el.style.top) + 20, out = '';
    var targets = it.spans.length ? it.spans : [vEl(cur.n[i].v)];
    targets.forEach(function (sp) {
      if (!sp) return;
      var r = sp.getClientRects()[0]; if (!r) return;
      var tx = (left ? r.left : r.right) - R.left, ty = r.top + r.height / 2 - top0;
      if (sp.tagName === 'P') { tx = (left ? r.left + 4 : r.right - 4) - R.left; ty = r.top + 12 - top0; }
      var mx = (cx + tx) / 2;
      out += '<path d="M' + cx + ',' + cy + ' C' + mx + ',' + cy + ' ' + mx + ',' + ty + ' ' + tx + ',' + ty + '" stroke="' + c + '"/><circle cx="' + tx + '" cy="' + ty + '" r="3.2" fill="' + c + '"/>';
    });
    var g = svg && svg.querySelector('.sb-hot'); if (g) g.innerHTML = out;
  }
  function unpoint() {
    if (hot < 0 || !layer) { hot = -1; return; }
    var el = layer.querySelector('.sbn.hot'); if (el) el.classList.remove('hot');
    document.querySelectorAll('#verseList .sbx.hot').forEach(function (s) { s.classList.remove('hot'); });
    var g = svg && svg.querySelector('.sb-hot'); if (g) g.innerHTML = '';
    hot = -1;
  }

  // ---------- on and off ----------
  function setOn(v) {
    var s = $('screen-read'), ph = phone();
    on = v;
    if (s) s.classList.toggle('sb-on', v);
    if (ph) ph.classList.toggle('sbw', v);
    if (!v) clear();
  }
  function apply(b, c) {
    var my = ++gen;
    if (!wanted()) { setOn(false); return; }
    (IDX ? Promise.resolve(IDX) : getJ('data/sb/index.json').then(function (d) { IDX = d || {}; return IDX; })).then(function (idx) {
      if (my !== gen) return;
      if (!idx[b] || idx[b].indexOf(c) < 0) { setOn(false); return; }
      return getJ('data/sb/' + b + '/' + c + '.json').then(function (d) {
        if (my !== gen || !d || b !== currentBook || c !== currentChapterNum) return;
        clear(); cur = d; setOn(true);
        try { if (window.MN) MN.apply(); } catch (e) {}   // the notes column takes its wide form in the wider page
        requestAnimationFrame(function () { requestAnimationFrame(function () {   // let the wider page settle first
          if (my !== gen) return;
          items = cur.n.map(function (n, i) { return { spans: mark(i) }; });
          summary(); layout();
          if (!ro && window.ResizeObserver) { ro = new ResizeObserver(function () { clearTimeout(rt); rt = setTimeout(layout, 120); }); }
          if (ro) { ro.disconnect(); ro.observe($('verseList')); }
        }); });
      });
    });
  }
  document.addEventListener('mouseover', function (e) {
    if (!on || !e.target.closest) return;
    var c = e.target.closest('#sbLayer .sbn, #verseList .sbx');
    if (c) point(Number(c.dataset.sbi != null ? c.dataset.sbi : c.dataset.sb)); else if (hot >= 0) unpoint();
  });
  document.addEventListener('focusin', function (e) { if (on && e.target.closest && e.target.closest('#sbLayer .sbn')) point(Number(e.target.dataset.sbi)); });
  var rz = 0;
  window.addEventListener('resize', function () {
    if (wanted() !== on) { clearTimeout(rz); rz = setTimeout(function () { apply(currentBook, currentChapterNum); }, 60); return; }   // crossing the width line: turn on or off
    clearTimeout(rz); rz = setTimeout(layout, 200);
  });
  document.addEventListener('vi-layout', function () { setTimeout(function () { apply(currentBook, currentChapterNum); }, 60); });
  window.SB = { apply: apply, on: function () { return on; }, layout: layout };
})();
