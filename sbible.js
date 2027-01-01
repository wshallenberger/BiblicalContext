/* sbible.js — r386: the Study Bible margins. In the Study layout on a wide screen (a computer or a large tablet), chapters that
 * have notes (data/sb/index.json; Romans first) get a margin on each side of the text: word studies, repeated words, quotes,
 * people, places and finds with pictures, history and themes. Each note sits beside the words it is about; repeated words are
 * tied to every place they occur by a dotted rail in the gutter, and pointing at a note (or at its words) draws a line between
 * the two. Loaded by app.js only in Study on a wide screen; data loads per chapter. Phones keep the plain Study layout. */
(function () {
  'use strict';
  var K = { fl: ['The flow', '#7a5a2a'], rp: ['Word study', '#6b4fa0'], q: ['Quote', '#b8890b'], ar: ['Archaeology', '#6b5a2a'], wd: ['Word study', '#6b4fa0'], cm: ['Commentary', '#a07a12'],
    th: ['Theme', '#4f6b3a'], hs: ['History', '#4d6b7a'], pp: ['People', '#a0522d'], gl: ['Glossary', '#7a6a3a'],
    gp: ['Gospel parallel', '#2b7f8e'], rt: ['Told again', '#2b7f8e'], mp: ['Map', '#3d6e57'], id: ['Idiom', '#3567a8'], nm: ['Name of God', '#b0412e'], ws: ['Word study', '#6b4fa0'], po: ['Poetry', '#8a4a72'] };
  var SUMN = { ws: ['word study', 'word studies'], q: ['quote', 'quotes'], cm: ['commentary', 'commentary'], ar: ['archaeology', 'archaeology'], pp: ['person', 'people'], th: ['theme', 'themes'], hs: ['history', 'history'], gl: ['glossary', 'glossary'], gp: ['Gospel parallel', 'Gospel parallels'], rt: ['retelling', 'retellings'], mp: ['map', 'maps'], id: ['idiom', 'idioms'], nm: ['name of God', 'names of God'], po: ['poetry note', 'poetry'] };
  var GRP = { wd: 'ws', rp: 'ws' };   // r398: Greek/Hebrew words and repeated words are word studies too
  function grp(k) { return GRP[k] || k; }
  // r399: every kind of margin note can be turned off in the Read options (settings 'sbo': the kinds turned off)
  var TG = [['ws', 'Word studies', '#6b4fa0'], ['cm', 'Commentary', '#a07a12'], ['q', 'Quotes', '#b8890b'], ['gp', 'Gospel parallels', '#2b7f8e'], ['mp', 'Maps', '#3d6e57'],
    ['ar', 'Archaeology', '#6b5a2a'], ['pp', 'People', '#a0522d'], ['gl', 'Glossary', '#7a6a3a'], ['th', 'Themes', '#4f6b3a'], ['hs', 'History', '#4d6b7a'],
    ['id', 'Idioms', '#3567a8'], ['nm', 'Names of God', '#b0412e'], ['po', 'Poetry', '#8a4a72'], ['fl', 'The flow', '#7a5a2a']];
  function tg(k) { return k === 'wd' || k === 'rp' ? 'ws' : k === 'rt' ? 'gp' : k; }
  function vis(n) { var o = st().sbo || []; return o.indexOf(tg(n.k)) < 0; }
  var IDX = null, P = {}, gen = 0, on = false, cur = null, items = [], layer = null, svg = null, hot = -1, ro = null, rt = 0;
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function getJ(u) { return P[u] || (P[u] = fetch(u).then(function (r) { if (!r.ok) throw 0; return r.json(); }).catch(function () { delete P[u]; return null; })); }
  function st() { try { return ViSettings.get(); } catch (e) { return {}; } }
  function wideOK() {
    var h = document.documentElement;
    return window.innerWidth >= 1100 && (h.classList.contains('tab') || h.classList.contains('desk')) && !document.querySelector('.phone.split');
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
  function gTip(n, v) {   // r394: the Greek under this use of a repeated word, shown on hover
    if (n.gx) { for (var j = 0; j < n.gx.length; j++) if (n.gx[j][0] && n.gx[j][3].indexOf(v) >= 0) return n.gx[j][0] + ' ' + n.gx[j][1] + ' — ' + n.gx[j][2]; return ''; }
    if (n.g) return n.g.split(' · ')[0] + ' ' + (n.g.split(' · ')[1] || '') + (n.gd ? ' — ' + n.gd : '');
    return '';
  }
  function mark(i) {   // returns groups: one array of spans for each place the note points at
    var n = cur.n[i], groups = [];
    if (n.rep) {
      var re = typeof n.rep[0] === 'string' ? new RegExp(n.rep[0], 'g') : new RegExp('\\b(' + n.rep[0].map(function (w) { return w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }).join('|') + ')\\b', 'g');
      n.rep[1].forEach(function (v) {
        var el = vEl(v); if (!el) return;
        var t = vText(el), m, hits = []; re.lastIndex = 0;
        while ((m = re.exec(t))) hits.push([m.index, m.index + m[0].length]);
        var gt = gTip(n, v);
        hits.reverse().forEach(function (h) { var g = wrap(el, h[0], h[1], i); g.forEach(function (x) { x.classList.add('sbr'); if (gt) x.setAttribute('data-gt', gt); }); if (g.length) groups.unshift(g); });
      });
    }
    (n.at || []).forEach(function (a) {
      var el = vEl(a[0]); if (!el) return;
      var t = vText(el), at = nth(t, a[1], a[2] || 0), r = at >= 0 ? [at, at + a[1].length] : loose(t, a[1]);
      if (r) { var g = wrap(el, r[0], r[1], i); if (g.length) groups.push(g);
        if ((n.k === 'ws' || n.k === 'wd') && n.g) { var gt2 = gTip(n, a[0]); if (gt2) g.forEach(function (x) { x.classList.add('sbr'); x.setAttribute('data-gt', gt2); }); } }   // r400: the Greek/Hebrew line on word studies too
    });
    return groups;
  }
  // ---------- the cards ----------
  function imgUrl(f) { var u = 'https://commons.wikimedia.org/wiki/Special:FilePath/' + encodeURIComponent(f) + '?width=500'; try { return wmSnap(u); } catch (e) { return u; } }
  function card(n, i) {
    var k = K[n.k] || K.th, h = '<div class="sbn" tabindex="0" data-sbi="' + i + '" style="--c:' + k[1] + '">';
    if (n.k === 'mp') h += '<div class="sbn-map" data-sbmap="' + i + '"></div>';
    if (n.img) h += '<div class="sbn-pic" title="' + esc(n.img[1]) + '"><img alt="" loading="lazy" src="' + esc(imgUrl(n.img[0])) + '"></div>';   // r394: no caption over the picture
    var vr = n.rep ? n.rep[1][0] + (n.rep[1].length > 1 ? '–' + n.rep[1][n.rep[1].length - 1] : '') : n.list ? n.at[0][0] + '–' + n.at[n.at.length - 1][0] : n.v;
    if (n.vs && !n.rep && !n.list && n.vs[1] !== n.vs[0]) vr = n.vs[0] + '–' + n.vs[1];
    if (n.k === 'cm') return h.replace('class="sbn"', 'class="sbn sbn-cm"') + '<div class="sbn-k">' + k[0] + '<em>v. ' + vr + '</em></div><blockquote>“' + esc(n.b) + '”</blockquote><cite>— ' + esc(n.t) + (n.w ? ', <i>' + esc(n.w) + '</i>' : '') + '</cite></div>';
    h += '<div class="sbn-k">' + k[0] + '<em>v. ' + vr + '</em></div><h4>' + esc(n.t) + '</h4>';
    if (n.gx && (n.gx.length > 1 || !n.g)) h += n.gx.map(function (x) {
      return x[0] ? '<div class="sbn-g sbn-gx"><b>' + esc(x[0]) + '</b><span>' + esc(x[1]) + ' — ' + esc(x[2]) + '</span><em>v. ' + x[3].join(', ') + '</em></div>'
        : '<div class="sbn-gm">v. ' + x[3].join(', ') + ': worded differently in ' + (cur && cur.h ? 'Hebrew' : 'Greek') + '</div>';
    }).join('');
    else if (n.g) h += '<div class="sbn-g"><b>' + esc(n.g.split(' · ')[0]) + '</b><span>' + esc(n.g.split(' · ')[1] || '') + (n.gd ? ' — ' + esc(n.gd) : '') + '</span></div>';
    if (n.k === 'mp') h += '<p class="sbn-pl">' + n.pl.map(function (p) { return esc(p[0].replace(/\s*\(.*\)$/, '').split(',')[0]); }).join(' · ') + '</p>';
    if (n.b) h += '<p>' + esc(n.b) + '</p>';
    if (n.rc) h += '<p class="sbn-rc">Repeated ' + n.rc[0] + ' times · v. ' + n.rc[1].join(', ') + '</p>';
    if (n.also) h += '<p class="sbn-also"><b>' + (n.k === 'gp' ? 'Also in' : 'Also told in') + '</b> ' + esc(n.also) + '</p>';
    if (n.k === 'gp' && n.par) h += '<button type="button" class="sbn-go" data-sbpar="' + esc(n.par) + '">Compare side by side ›</button>';
    if (n.k === 'mp') h += '<button type="button" class="sbn-go" data-sbmapgo="1">Open the map ›</button>';
    if (n.ws) h += '<button type="button" class="sbn-go" data-sbws="' + esc(n.ws) + '">Open the word study ›</button>';
    if (n.by) h += '<ul class="sbn-l">' + n.by.map(function (x) { return '<li><b>' + esc(x[0]) + '</b>' + esc(x[1]) + '</li>'; }).join('') + '</ul>' + (n.by.length > 3 ? '<span class="sbn-more">+ ' + (n.by.length - 3) + ' more</span>' : '');
    if (n.list) h += '<ul class="sbn-l">' + n.list.map(function (x) { return '<li><b>' + esc(x[0]) + '</b>' + esc(x[1]) + '</li>'; }).join('') + '</ul>';
    if (n.img && n.img[2]) h += '<small class="sbn-cr" title="' + esc(n.img[2]) + '">' + esc(n.img[2]) + '</small>';
    return h + '</div>';
  }

  // ---------- laying out ----------
  function clear() {
    if (layer) { try { if (window.sbMiniMap && sbMiniMap.clear) sbMiniMap.clear(); } catch (e) {} layer.remove(); layer = null; svg = null; }
    document.querySelectorAll('#verseList .sbx').forEach(function (s) { var p = s.parentNode; while (s.firstChild) p.insertBefore(s.firstChild, s); p.removeChild(s); p.normalize(); });
    var sm = document.querySelector('#verseList .sb-sum'); if (sm) sm.remove();
    items = []; hot = -1;
  }
  function summary() {   // r398: one line of pills; point at a pill for its notes, or open the whole list from the arrow
    var list = $('verseList'); if (!list || !cur) return;
    var by = {}; cur.n.forEach(function (n, i) { var g = grp(n.k); if (SUMN[g] && vis(n)) (by[g] = by[g] || []).push(i); });
    var gk = list.querySelector(':scope > .gk-key'), kinds = gk ? Array.prototype.map.call(gk.querySelectorAll('summary .gk-tag'), function (t) { return t.textContent; }) : [];
    var chips = Object.keys(SUMN).filter(function (k) { return by[k]; }).map(function (k) {
      var n = by[k].length, c = (K[k] || K[k === 'ws' ? 'ws' : 'th'])[1];
      return '<button type="button" class="ly-n sb-chip" data-sbk="' + k + '" style="--c:' + c + '"><i aria-hidden="true"></i><b>' + n + '</b> ' + SUMN[k][n === 1 ? 0 : 1] + '</button>';
    });
    if (kinds.length) chips.push('<button type="button" class="ly-n sb-chip" data-sbk="gn" style="--c:#5f7f3a"><i aria-hidden="true"></i>' + esc(kinds.join(' · ')) + '</button>');
    var el = list.querySelector(':scope > .sb-sum') || document.createElement('div');
    el.className = 'ly-bar ly-sum sb-sum'; el.setAttribute('role', 'group'); el.setAttribute('aria-label', 'In this chapter');
    el.innerHTML = '<span class="ly-st">In this chapter</span><div class="sb-pills">' + chips.join('') + '</div><button type="button" class="sb-all" aria-expanded="false" aria-label="Everything in this chapter" title="Everything in this chapter"><s aria-hidden="true"></s></button><div class="sb-drop" hidden></div>';
    var old = list.querySelector(':scope > .ly-sum:not(.sb-sum)'); if (old) old.remove();
    if (!el.parentNode) list.insertBefore(el, list.firstChild);
  }
  var pinned = null, dropT = 0;
  function rowsFor(k) {
    return cur.n.map(function (n, i) { return [n, i]; }).filter(function (x) { return grp(x[0].k) === k && vis(x[0]); }).map(function (x) {
      var n = x[0], gl = n.g ? n.g.split(' · ')[0] : (n.gx && n.gx[0][0]) || '';
      return '<button type="button" class="sb-di" data-sbgo="' + x[1] + '" style="--c:' + K[n.k][1] + '"><em>' + (n.rep ? n.rep[1][0] : n.vs ? n.vs[0] : n.v) + '</em><b>' + esc(n.t) + '</b>' + (gl ? '<span>' + esc(gl) + '</span>' : n.k === 'cm' ? '<span>' + esc(n.b.slice(0, 70)) + '…</span>' : '') + '</button>';
    }).join('');
  }
  function gnBody() {
    var gk = document.querySelector('#verseList > .gk-key'), body = gk ? gk.cloneNode(true) : null;
    if (body) { var sm = body.querySelector('summary'); if (sm) sm.remove(); }
    return body ? '<div class="sb-gk">' + body.innerHTML + '</div>' : '';
  }
  function drop(k, pin) {
    var box = document.querySelector('#verseList .sb-sum .sb-drop'); if (!box) return;
    clearTimeout(dropT);
    if (pin && pinned === k) { closeDrop(); return; }
    if (!pin && pinned) return;            // a pinned list stays until it is closed
    if (pin) pinned = k;
    document.querySelectorAll('#verseList .sb-chip, #verseList .sb-all').forEach(function (b) { var o = b.dataset.sbk === k || (k === 'all' && b.classList.contains('sb-all')); b.classList.toggle('on', o); if (b.classList.contains('sb-all')) b.setAttribute('aria-expanded', String(k === 'all' && !!pin)); });
    if (k === 'gn') box.innerHTML = gnBody();
    else if (k === 'all') box.innerHTML = Object.keys(SUMN).filter(function (g) { return cur.n.some(function (n) { return grp(n.k) === g && vis(n); }); }).map(function (g) {
      return '<div class="sb-grp"><h5 style="--c:' + (K[g] || K.th)[1] + '">' + SUMN[g][1] + '</h5><div>' + rowsFor(g) + '</div></div>'; }).join('') + (document.querySelector('#verseList > .gk-key') ? '<div class="sb-grp"><h5 style="--c:#5f7f3a">Kinds of writing</h5>' + gnBody() + '</div>' : '');
    else box.innerHTML = rowsFor(k);
    box.style.setProperty('--c', k === 'gn' ? '#5f7f3a' : k === 'all' ? '#8a7a5a' : (K[k] || K.th)[1]);
    box.classList.toggle('sb-pin', !!pin);
    box.hidden = false;
  }
  function closeDrop() {
    pinned = null;
    var box = document.querySelector('#verseList .sb-sum .sb-drop'); if (box) box.hidden = true;
    document.querySelectorAll('#verseList .sb-chip, #verseList .sb-all').forEach(function (b) { b.classList.remove('on'); if (b.classList.contains('sb-all')) b.setAttribute('aria-expanded', 'false'); });
  }
  function go(i) {
    var el = layer && layer.querySelector('.sbn[data-sbi="' + i + '"]'), rd = $('reader'); if (!el || !rd) return;
    rd.scrollTo({ top: Math.max(0, parseFloat(el.style.top) - 140), behavior: 'smooth' });
    hot = -2; point(i); el.classList.add('flash'); setTimeout(function () { el.classList.remove('flash'); }, 1200);
  }
  function layout() {
    if (!on || !cur) return;
    var rd = $('reader'), list = $('verseList'); if (!rd || !list) return;
    if (!layer) {
      layer = document.createElement('div'); layer.id = 'sbLayer'; layer.className = 'sb-layer';
      layer.innerHTML = '<svg class="sb-svg" aria-hidden="true"></svg>';
      rd.appendChild(layer); svg = layer.firstChild;
      cur.n.forEach(function (n, i) { var d = document.createElement('div'); d.innerHTML = card(n, i); layer.appendChild(d.firstChild); });
      // r395: the small map draws only when its card scrolls into view (the map library loads then, not before)
      var mp = layer.querySelector('.sbn-map');
      if (mp && window.sbMiniMap && 'IntersectionObserver' in window) {
        var io = new IntersectionObserver(function (es) { es.forEach(function (x) { if (x.isIntersecting) { io.disconnect(); var n = cur.n[Number(mp.dataset.sbmap)]; if (n) sbMiniMap(mp, n.pl); } }); }, { root: rd, rootMargin: '200px' });
        io.observe(mp);
      }
    }
    var R = rd.getBoundingClientRect(), L = list.getBoundingClientRect(), top0 = R.top - rd.scrollTop;
    var gap = 28, edge = 16, lw = L.left - R.left - gap - edge, rx = L.right - R.left + gap, rw = rd.clientWidth - (L.right - R.left) - gap - edge;
    var w = Math.max(170, Math.min(300, Math.min(lw, rw)));
    var lx = L.left - R.left - gap - w;
    // where each note wants to sit: beside the first word it points at, or its verse
    cur.n.forEach(function (n, i) {   // turned-off kinds fade out where they are
      var el = layer.querySelector('.sbn[data-sbi="' + i + '"]'), v = vis(n);
      if (el) el.classList.toggle('sbn-gone', !v);
      if (items[i]) items[i].groups.forEach(function (g) { g.forEach(function (sp) { sp.classList.toggle('sbx-off', !v); }); });
    });
    var order = cur.n.map(function (n, i) {
      var sp = items[i] && items[i].groups[0] && items[i].groups[0][0], ref = sp || vEl(n.vs ? n.vs[0] : n.v), y = ref ? ref.getBoundingClientRect().top - top0 : 0;
      return { i: i, y: y };
    }).filter(function (o) { return items[o.i] && vis(cur.n[o.i]); }).sort(function (a, b) { return a.y - b.y || a.i - b.i; });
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
    if (!layer.classList.contains('sb-anim')) requestAnimationFrame(function () { requestAnimationFrame(function () { if (layer) layer.classList.add('sb-anim'); }); });   // moves animate after the first placing
  }
  function rails() { if (svg) svg.innerHTML = '<g class="sb-hot"></g>'; }
  function verses(n) {   // the verses a note is about, when it has no exact words (at most ten)
    if (n.k === 'fl') return [];
    var a = n.vs ? n.vs[0] : n.v, b = n.vs ? n.vs[1] : n.v;
    if (b - a > 9) b = a;
    var out = []; for (var v = a; v <= b; v++) { var el = vEl(v); if (el) out.push(el); }
    return out;
  }
  // pointing at a note or its words: its words (or verses) light up, and a line runs from the note to each place
  function point(i) {
    if (hot === i || !layer) return;
    unpoint(); hot = i; if (i < 0) return;
    if (!vis(cur.n[i])) { hot = -1; return; }
    var it = items[i], n = cur.n[i], el = layer.querySelector('.sbn[data-sbi="' + i + '"]'); if (!it || !el) return;
    el.classList.add('hot');
    it.groups.forEach(function (g) { g.forEach(function (s) { s.classList.add('hot'); }); });
    var vs = (n.vs || !it.groups.length) ? verses(n) : [];
    vs.forEach(function (p) { p.classList.add('sb-vh'); p.style.setProperty('--c', K[n.k][1]); });
    var rd = $('reader'), R = rd.getBoundingClientRect(), top0 = R.top - rd.scrollTop, left = it.side === 'l', c = K[n.k][1];
    var cx = left ? parseFloat(el.style.left) + el.offsetWidth : parseFloat(el.style.left), cy = parseFloat(el.style.top) + 20, out = '';
    var targets = it.groups.map(function (g) { return g[0]; });
    if (!targets.length && vs.length) targets = [vs[0]];
    targets.forEach(function (sp) {
      var r = sp.getClientRects()[0]; if (!r) return;
      var tx, ty;
      if (sp.tagName === 'P') { tx = (left ? r.left - 4 : r.right + 4) - R.left; ty = r.top + 14 - top0; }
      else { tx = (left ? r.left - 2 : r.right + 2) - R.left; ty = r.top + r.height / 2 - top0; }
      var mx = (cx + tx) / 2;
      out += '<path d="M' + cx + ',' + cy + ' C' + mx + ',' + cy + ' ' + mx + ',' + ty + ' ' + tx + ',' + ty + '" stroke="' + c + '"/>';
    });
    var gq = svg && svg.querySelector('.sb-hot'); if (gq) gq.innerHTML = out;
  }
  function unpoint() {
    if (hot < 0 || !layer) { hot = -1; return; }
    var el = layer.querySelector('.sbn.hot'); if (el) el.classList.remove('hot');
    document.querySelectorAll('#verseList .sbx.hot').forEach(function (s) { s.classList.remove('hot'); });
    document.querySelectorAll('#verseList .sb-vh').forEach(function (p) { p.classList.remove('sb-vh'); });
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
    try { if (window.NDock) NDock.sync(); } catch (e) {}   // the notes panel covers the margin in Study, and sits beside the text otherwise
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
        requestAnimationFrame(function () { requestAnimationFrame(function () {   // let the wider page settle first
          if (my !== gen) return;
          items = cur.n.map(function (n, i) { return { groups: mark(i) }; });
          summary(); layout(); setTimeout(function () { if (my === gen && on) { summary(); layout(); } }, 700);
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
  document.addEventListener('click', function (e) {
    if (!on || !e.target.closest) return;
    var c = e.target.closest('#verseList .sb-chip'); if (c) { drop(c.dataset.sbk, true); return; }
    if (e.target.closest('#verseList .sb-all')) { drop('all', true); return; }
    if (pinned && !e.target.closest('#verseList .sb-sum')) closeDrop();
    var d = e.target.closest('#verseList .sb-di'); if (d) { closeDrop(); go(Number(d.dataset.sbgo)); return; }
    var b = e.target.closest('#sbLayer .sbn-go'); if (!b) return;
    if (b.dataset.sbpar) { try { Par.open(b.dataset.sbpar, 'read'); } catch (x) {} return; }
    if (b.dataset.sbws) { try { Gl.open('ws-' + b.dataset.sbws, { label: 'Read', fn: function () { goToScreen('read'); } }); } catch (x) {} return; }
    if (b.dataset.sbmapgo) { try { if (window.sbOpenMap) sbOpenMap(currentBook, currentChapterNum); } catch (x) {} return; }
  });
  document.addEventListener('mouseover', function (e) {   // pointing at a pill shows its notes
    if (!on || !e.target.closest) return;
    var c = e.target.closest('#verseList .sb-chip'); if (c) { drop(c.dataset.sbk, false); return; }
    if (!pinned && !e.target.closest('#verseList .sb-sum')) { clearTimeout(dropT); dropT = setTimeout(function () { if (!pinned) closeDrop(); }, 250); }
    else if (e.target.closest('#verseList .sb-sum')) clearTimeout(dropT);
  });
  // r400: iPad and other touch screens have no hover. The first tap on a marked word shows its Greek/Hebrew line and points to
  // its note (instead of opening the Verse Inspector); a second tap on it, or any other tap, carries on as usual.
  var ptype = 'mouse', tapped = null;
  document.addEventListener('pointerdown', function (e) { ptype = e.pointerType || 'mouse'; }, true);
  function untap() { if (!tapped) return; document.querySelectorAll('#verseList .sbt').forEach(function (x) { x.classList.remove('sbt'); }); tapped = null; }
  window.addEventListener('click', function (e) {
    if (!on || ptype === 'mouse' || !e.target.closest) return;
    var x = e.target.closest('#verseList .sbx');
    if (!x || x.classList.contains('sbx-off')) { untap(); return; }
    var i = Number(x.dataset.sb);
    if (tapped === x) { untap(); return; }   // second tap: let the verse open as normal
    untap(); tapped = x;
    var v = x.closest('.verse');
    (v || document).querySelectorAll('.sbx[data-sb="' + i + '"]').forEach(function (y) { y.classList.add('sbt'); });
    point(i);
    e.stopPropagation(); e.preventDefault();
  }, true);   // on window, so it runs before the layer marks' own tap handler
  document.addEventListener('focusin', function (e) { if (on && e.target.closest && e.target.closest('#sbLayer .sbn')) point(Number(e.target.dataset.sbi)); });
  var rz = 0;
  window.addEventListener('resize', function () {
    if (wanted() !== on) { clearTimeout(rz); rz = setTimeout(function () { apply(currentBook, currentChapterNum); }, 60); return; }   // crossing the width line: turn on or off
    clearTimeout(rz); rz = setTimeout(layout, 200);
  });
  document.addEventListener('vi-layout', function () { setTimeout(function () { apply(currentBook, currentChapterNum); }, 60); });
  function refilter() { if (!on || !cur) return; untap(); unpoint(); closeDrop(); summary(); layout(); }
  window.SB = { apply: apply, on: function () { return on; }, layout: layout, refilter: refilter, kinds: TG, tg: tg,
    can: function () { return wideOK() && (!window.VT || VT.current() === 'bsb'); } };
})();
