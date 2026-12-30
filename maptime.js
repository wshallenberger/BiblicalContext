/* maptime.js — Map > Through time.
 *
 * A switch on the Map tab between "Places" (the photo pins) and "Through time": one fixed map of the Bible lands,
 * with a bar of periods along the bottom. Picking a period shades the empires of the day, draws that period's
 * journey, pins the kings, prophets and people, and shows five things beside the map:
 * the status of Israel, the world power, kings, prophets and places (plus what was being written).
 *
 * data/map-periods.json (built by tools/build_map_periods.py, outside the repo). Borders come from Cliopatria
 * (Seshat Global History Databank) for one sample year per period; places from OpenBible.info and Pleiades.
 * Each period also says how sure its route is (rq), notes debated dates (dn), and gives its border year (bn).
 * Uses the main map (mapMain) from app.js; adds its own sources and layers (mtt-*) and hides the photo pins while on.
 */
(function () {
  'use strict';
  var data = null, loading = null, on = false, cur = 0, marks = [], hidden = {}, built = false, open = false;
  var KEY_MODE = 'vi_map_mode', KEY_P = 'vi_mtt_p';
  var ROWS = [['israel', 'Status of Israel', '#3f5f9a'], ['power', 'World power', '#8c4646'], ['kings', 'Kings', '#8a6d0b'], ['prophets', 'Prophets', '#6a4a7a'], ['places', 'Places', '#6b5a3c'], ['writing', 'Being written', '#4a5a8a'], ['journey', 'Journey', '#9b4a3c']];
  var HIDE = ['reg-fill', 'reg-line', 'reg-label', 'reg-label-s', 'reg-city', 'reg-citylab', 'story-casing', 'story-line', 'story-arrows', 'jr-casing', 'jr-line'];
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function yr(y) { return y < 0 ? (-y) + ' BC' : 'AD ' + y; }
  function save(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function load() {
    if (data) return Promise.resolve(data);
    if (!loading) loading = fetch('data/map-periods.json').then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (j) { data = j; return j; }).catch(function () { loading = null; return null; });
    return loading;
  }
  function wide() { var w = document.querySelector('#screen-map .map-wrap'); return !!w && w.clientWidth >= 760; }

  // ----- the switch, the era scrubber and the panel, added once into the Map screen -----
  // r346: the eras sit in one strip right across the bottom of the map (like the Timeline's "You are here" bar):
  // the current era is lit and boxed, the others are faded. Tap or drag along it to move through time.
  var SHORT = { patriarchs: 'Patr.', egypt: 'Egypt', exodus: 'Exod.', judges: 'Judg.', united: 'United', twokingdoms: 'Two', judah: 'Judah', exile: 'Exile', 'return': 'Return', greeks: 'Greek', maccabees: 'Macc.', rome: 'Rome', jesus: 'Jesus', acts: 'Acts', last: 'AD 70', fathers: 'After' };
  var ERA_C = ['#8a6d0b', '#b8913f', '#9b6a3c', '#6a8a4a', '#3f5f9a', '#5a6fa0', '#9b4a3c', '#8c3f5a', '#3f6f8f', '#3f7f6a', '#5a7f3f', '#7d3a3a', '#5a6a7a'];
  var ERA_ID_C = { jesus: '#a0522d', acts: '#8a5a7a', last: '#6b4a3a', fathers: '#5a6a7a' };   // r352: the New Testament eras
  var sel = null;   // the thing picked: { t: 'ter' | 'rt' | 'pin', i: index }
  // r377: Moments inside an era (data/map-moments/<era>.json, fetched when needed): mo = the moment shown, or -1 for the whole era
  var mo = -1, MOM = {}, momP = {}, selAuto = false;   // selAuto: the pick was made by the moment, not by a tap
  function momLoad(id) {
    if (MOM[id]) return Promise.resolve(MOM[id]);
    if (!momP[id]) momP[id] = fetch('data/map-moments/' + id + '.json').then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (j) { MOM[id] = j.m; return j.m; }).catch(function () { delete momP[id]; return null; });
    return momP[id];
  }
  function curTer() { var p = data.periods[cur], m = mo >= 0 && MOM[p.id] && MOM[p.id][mo]; return (m && m.ter) || p.ter; }
  function build() {
    if (built) return true;
    var bar = document.querySelector('#screen-map .map-bar'), dock = $('mapDock'), wrap = document.querySelector('#screen-map .map-wrap');
    if (!bar || !dock || !wrap) return false;
    var sw = document.createElement('div');
    sw.className = 'map-seg mtt-mode'; sw.id = 'mttMode'; sw.setAttribute('role', 'group'); sw.setAttribute('aria-label', 'Map view');
    sw.innerHTML = '<button type="button" data-mm="places" class="on">Places</button><button type="button" data-mm="time"><span class="mtt-lg">Through time</span><span class="mtt-sm">Time</span></button>';
    bar.insertBefore(sw, bar.firstChild);
    var sc = document.createElement('div');
    sc.className = 'mtt-scrub'; sc.id = 'mttBar'; sc.hidden = true;
    sc.innerHTML = '<div class="mtt-st"><span class="mtt-sl">You are here</span><b id="mttAt"></b><span id="mttAtD"></span></div><div class="mtt-sbar" id="mttSBar" role="tablist" aria-label="Eras: tap or drag to move through time"></div>';
    wrap.appendChild(sc);
    var pn = document.createElement('div');
    pn.className = 'mtt-panel'; pn.id = 'mttPanel'; pn.hidden = true;
    wrap.appendChild(pn);
    var sb = sc.querySelector('#mttSBar'), drag = false;
    var at = function (ev) { var r = sb.getBoundingClientRect(); return Math.max(0, Math.min(data.periods.length - 1, Math.floor((ev.clientX - r.left) / r.width * data.periods.length))); };
    sb.addEventListener('pointerdown', function (ev) { if (!data) return; drag = true; try { sb.setPointerCapture(ev.pointerId); } catch (e) {} var i = at(ev); if (i !== cur) show(i); ev.preventDefault(); });
    sb.addEventListener('pointermove', function (ev) { if (!drag || !data) return; var i = at(ev); if (i !== cur) show(i); });
    ['pointerup', 'pointercancel'].forEach(function (t) { sb.addEventListener(t, function () { drag = false; }); });
    built = true;
    try { if (localStorage.getItem(KEY_MODE) === 'time') setTimeout(function () { set(true); }, 0); } catch (e) {}
    try { var p = Number(localStorage.getItem(KEY_P)); if (p >= 0) cur = p; } catch (e) {}
    return true;
  }
  function drawChips() {
    var sb = $('mttSBar'); if (!sb || !data) return;
    var N = data.periods.length;
    if (sb.childElementCount !== N) {
      sb.innerHTML = data.periods.map(function (p, i) {
        return '<button type="button" role="tab" class="mtt-seg" data-p="' + i + '" style="--c:' + (ERA_ID_C[p.id] || ERA_C[i % ERA_C.length]) + '" title="' + esc(p.n + ', ' + yr(p.a)) + '"><em></em></button>';
      }).join('');
      requestAnimationFrame(segLabels);
    }
    Array.prototype.forEach.call(sb.children, function (b, i) { b.classList.toggle('on', i === cur); b.setAttribute('aria-selected', String(i === cur)); });
    requestAnimationFrame(segLabels);
    var p = data.periods[cur];
    $('mttAt').textContent = mo >= 0 && MOM[p.id] && MOM[p.id][mo] ? p.n + ' · ' + MOM[p.id][mo].t : p.n; $('mttAtD').textContent = mo >= 0 && MOM[p.id] && MOM[p.id][mo] ? MOM[p.id][mo].dl : yr(p.a) + ' to ' + yr(p.b);
    sb.querySelectorAll('.mtt-tk').forEach(function (x) { x.remove(); });
    var seg = sb.children[cur];
    if (seg && p.my) p.my.forEach(function (y, k) { var t = document.createElement('i'); t.className = 'mtt-tk' + (k === mo ? ' on' : ''); t.style.left = (6 + 88 * Math.max(0, Math.min(1, (y - p.a) / Math.max(1, p.b - p.a)))) + '%'; seg.appendChild(t); });
  }
  // each era's name sits on its piece of the strip: the full name if it fits, a short one if not
  function segLabels() {
    var sb = $('mttSBar'); if (!sb || !data) return;
    Array.prototype.forEach.call(sb.children, function (b, i) {
      var em = b.querySelector('em'), p = data.periods[i], room = b.clientWidth - 6;
      var sh = SHORT[p.id] || p.n, opts = [[p.n, ''], [sh, ''], [sh, '8px'], [sh, '7px']];
      em.style.visibility = 'hidden';
      for (var k = 0; k < opts.length; k++) { em.textContent = opts[k][0]; em.style.fontSize = opts[k][1]; if (em.scrollWidth <= room + (b.classList.contains('on') ? 4 : 0)) { em.style.visibility = ''; return; } }
      em.textContent = '';
    });
  }
  var KIND = { person: 'Person', king: 'King', prophet: 'Prophet', place: 'Place', battle: 'Battle' };
  function title(n) {
    if (n !== n.toUpperCase()) return n;
    return n.toLowerCase().split(' ').map(function (w, k) { return (k && /^(of|the|and)$/.test(w)) ? w : /^(i|ii|iii|iv)$/.test(w) ? w.toUpperCase() : w.charAt(0).toUpperCase() + w.slice(1); }).join(' ');
  }
  function refBtn(r) {
    if (!r) return '';
    return '<span class="mtt-ref">' + esc(r) + '</span>';
  }
  function item(t, i, o) {
    var on = sel && sel.t === t && sel.i === i;
    var sw = t === 'ter' ? '<i class="mtt-sw" style="background:' + o.c + '"></i>' : t === 'rt' ? '<i class="mtt-sw mtt-swl" style="--c:' + o.c + '"></i>' : '<i class="mtt-sw mtt-swd k-' + esc(o.k) + '"></i>';
    var nm = t === 'ter' ? title(o.n) : o.n;
    return '<button type="button" class="mtt-it' + (on ? ' on' : '') + '" data-t="' + t + '" data-i="' + i + '">' + sw + '<span><b>' + esc(nm) + '</b>' + (o.s ? '<small>' + esc(o.s) + '</small>' : '') + '</span></button>';
  }
  function selText() {
    var p = data.periods[cur]; if (!sel) return '';
    var o = sel.t === 'ter' ? curTer()[sel.i] : sel.t === 'rt' ? p.routes[sel.i] : p.pins[sel.i]; if (!o) return '';
    var lab = sel.t === 'ter' ? 'World power' : sel.t === 'rt' ? 'Journey' : (KIND[o.k] || 'Place');
    var nm = sel.t === 'ter' ? title(o.n) : o.n;
    return '<div class="mtt-sel" style="--c:' + (o.c || '#6b5a3c') + '"><div class="mtt-selh"><p class="mtt-rl">' + lab + '</p><button type="button" class="mtt-x" id="mttX" aria-label="Clear">&times;</button></div>' +
      '<p class="mtt-rh">' + esc(nm) + '</p>' + (o.s && sel.t !== 'pin' ? '<p class="mtt-rs">' + esc(o.s) + '</p>' : '') +
      (o.d ? '<p class="mtt-rd">' + esc(o.d) + '</p>' : (sel.t === 'pin' && o.s ? '<p class="mtt-rd">' + esc(o.s) + '</p>' : '')) +
      (o.rq ? '<p class="mtt-rq">' + esc(o.rq) + '</p>' : '') + (o.r ? refBtn(o.r) : '') +
      (o.src && o.src.t ? '<p class="mtt-src"><span>Source outside the Bible:</span> ' + esc(o.src.t) + (o.src.u ? ' <a href="' + esc(o.src.u) + '" target="_blank" rel="noopener">Read ›</a>' : '') + '</p>' : '') + '</div>';
  }
  function momBlock(p) {
    var n = (p.my || []).length; if (!n) return '';
    var ms = MOM[p.id], big = wide() || open;
    if (mo < 0) {
      var list = ms && big ? '<div class="mtt-mol">' + ms.map(function (m, k) { return '<button type="button" class="mtt-moi" data-mo="' + k + '"><em>' + esc(m.dl) + '</em><b>' + esc(m.t) + '</b></button>'; }).join('') + '</div>' : '';
      return '<div class="mtt-mo"><div class="mtt-moh"><p class="mtt-gl">Moments in this era</p><button type="button" class="mtt-mogo" data-mo="0">Step through ' + n + ' ›</button></div>' + list + '</div>';
    }
    var m = ms && ms[mo]; if (!m) return '';
    var dots = ms.map(function (x, k) { return '<i class="' + (k === mo ? 'on' : '') + '"></i>'; }).join('');
    if (!big) return '<div class="mtt-mo mtt-mos"><button type="button" class="mtt-mob" data-mo="' + (mo - 1) + '"' + (mo ? '' : ' disabled') + ' aria-label="Previous moment">‹</button>' +
      '<div class="mtt-mosc"><em>' + esc(m.dl) + '</em><b>' + esc(m.t) + '</b></div><span class="mtt-mon">' + (mo + 1) + ' / ' + ms.length + '</span>' +
      '<button type="button" class="mtt-mob" data-mo="' + (mo + 1) + '"' + (mo < ms.length - 1 ? '' : ' disabled') + ' aria-label="Next moment">›</button><button type="button" class="mtt-mox" data-mo="-1" aria-label="Back to the whole era">×</button></div>' +
      (selAuto || !sel ? '<p class="mtt-mod">' + esc(m.d) + (m.r ? ' <span class="mtt-ref">' + esc(m.r) + '</span>' : '') + '</p>' : '');
    return '<div class="mtt-mo"><div class="mtt-moh"><p class="mtt-gl">Moments in this era</p><span class="mtt-mon">' + (mo + 1) + ' of ' + ms.length + '</span></div>' +
      '<div class="mtt-mor"><button type="button" class="mtt-mob" data-mo="' + (mo - 1) + '"' + (mo ? '' : ' disabled') + ' aria-label="Previous moment">‹</button>' +
      '<div class="mtt-moc"><em>' + esc(m.dl) + '</em><b>' + esc(m.t) + '</b><p>' + esc(m.d) + (m.r ? ' <span class="mtt-ref">' + esc(m.r) + '</span>' : '') + '</p>' + (m.bn ? '<small>' + esc(m.bn) + '</small>' : '') + '</div>' +
      '<button type="button" class="mtt-mob" data-mo="' + (mo + 1) + '"' + (mo < ms.length - 1 ? '' : ' disabled') + ' aria-label="Next moment">›</button></div>' +
      '<div class="mtt-modots">' + dots + '</div><button type="button" class="mtt-moback" data-mo="-1">‹ The whole era</button></div>';
  }
  function goMoment(k) {
    var p = data.periods[cur];
    if (k < 0) { mo = -1; sel = null; selAuto = false; redrawTer(); drawPanel(); paintSel(); drawChips(); frame(p); return; }
    momLoad(p.id).then(function (ms) {
      if (!ms || data.periods[cur] !== p) return;
      mo = Math.max(0, Math.min(ms.length - 1, k));
      var m = ms[mo], pi = m.pin ? p.pins.findIndex(function (q) { return q.n === m.pin; }) : -1, ri = m.rt ? p.routes.findIndex(function (r) { return r.n === m.rt; }) : -1;
      redrawTer();
      sel = ri >= 0 ? { t: 'rt', i: ri } : pi >= 0 ? { t: 'pin', i: pi } : null; selAuto = !!sel;
      paintSel(); drawChips();
      var pn = $('mttPanel'); drawPanel(); if (pn) pn.scrollTop = 0;
      if (pi >= 0 && ri >= 0) marks.forEach(function (mk) { if (mk._pin === pi) { mk.getElement().classList.add('sel'); mk.getElement().classList.remove('dim'); } });
      try {
        var pad = pads();
        if (ri >= 0) { var b = [180, 90, -180, -90]; p.routes[ri].pts.forEach(function (q) { b[0] = Math.min(b[0], q[0]); b[1] = Math.min(b[1], q[1]); b[2] = Math.max(b[2], q[0]); b[3] = Math.max(b[3], q[1]); }); fitBox(b, pad, 7.5); }
        else { var c = pi >= 0 ? p.pins[pi].ll : m.at; if (c) mapMain.easeTo({ center: c, zoom: Math.max(6.2, Math.min(mapMain.getZoom(), 8)), padding: pad, duration: 800 }); }
      } catch (e) {}
      requestAnimationFrame(declutter);
    });
  }
  function drawPanel() {
    var pn = $('mttPanel'), p = data.periods[cur]; if (!pn || !p) return;
    var g = function (lab, html) { return html ? '<div class="mtt-g"><p class="mtt-gl">' + lab + '</p><div class="mtt-its">' + html + '</div></div>' : ''; };
    var ters = curTer().map(function (t, i) { return t.nolab && !t.d ? '' : item('ter', i, t); }).join('');
    var rts = p.routes.map(function (r, i) { return item('rt', i, r); }).join('');
    var pins = p.pins.map(function (q, i) { return item('pin', i, q); }).join('');
    var isr = p.israel ? '<p class="mtt-is"><b>' + esc(p.israel[0]) + '</b> ' + esc(p.israel[1]) + '</p>' : '';
    isr += momBlock(p);
    var wr = p.writing ? '<div class="mtt-g mtt-wr"><p class="mtt-gl">' + (p.ext ? 'Christian writings (not Scripture)' : 'Being written') + '</p><p class="mtt-rd"><b>' + esc(p.writing[0]) + '</b>. ' + esc(p.writing[1]) + '</p></div>' : '';
    var notes = (p.dn ? '<p class="mtt-dn">' + esc(p.dn) + '</p>' : '') +
      '<p class="mtt-note">' + esc(p.bn || 'Borders are estimates.') + (data.credit ? ' <span class="mtt-cr">' + esc(data.credit) + '</span>' : '') + '</p>';
    pn.innerHTML = '<div class="mtt-ph"><div><p class="mtt-pd">' + yr(p.a) + ' to ' + yr(p.b) + '</p><h3>' + esc(p.n) + '</h3></div>' +
      '<button type="button" class="mtt-more" id="mttMore" aria-expanded="' + open + '">' + (open ? 'Less' : 'More') + '</button></div>' +
      (p.ext ? '<p class="mtt-ext"><b>Outside the Bible</b>' + esc(p.ext) + '</p>' : '') + isr +
      '<div id="mttSelBox">' + (sel && !(selAuto && mo >= 0) ? selText() : mo >= 0 ? '' : '<p class="mtt-hint">Tap a power, a journey or a pin to read about it.</p>') + '</div>' +
      '<div class="mtt-gs">' + g('World powers', ters) + g(p.routes.length > 1 ? 'Journeys' : 'Journey', rts) + g('People and places', pins) + '</div>' + wr + notes;
    pn.classList.toggle('open', open);
    var on1 = pn.querySelector('.mtt-it.on'), row = pn.querySelector('.mtt-gs');
    if (on1 && row && !wide() && !open) row.scrollLeft = Math.max(0, on1.offsetLeft - row.offsetLeft - (row.clientWidth - on1.offsetWidth) / 2);
  }

  // ----- the map layers for one period -----
  function geo(p, TL) {
    var ter = { type: 'FeatureCollection', features: (TL || p.ter).map(function (t, i) {
      if (t.g) return { type: 'Feature', properties: { c: t.c, i: i }, geometry: { type: 'MultiPolygon', coordinates: t.g } };
      var ring = t.poly.slice(); ring.push(ring[0]); return { type: 'Feature', properties: { c: t.c, i: i }, geometry: { type: 'Polygon', coordinates: [ring] } };
    }) };
    var rt = { type: 'FeatureCollection', features: p.routes.map(function (r, i) {
      var pts = r.pts, line = [pts[0]];
      for (var k = 1; k < pts.length; k++) {
        var seg = (typeof mapCurve === 'function') ? mapCurve(pts[k - 1], pts[k]) : [pts[k - 1], pts[k]];
        seg.shift(); seg.forEach(function (q) { line.push(q); });
      }
      return { type: 'Feature', properties: { c: r.c, i: i }, geometry: { type: 'LineString', coordinates: line } };
    }) };
    return { ter: ter, rt: rt };
  }
  var LAYERS = ['mtt-fill', 'mtt-edge', 'mtt-rt-casing', 'mtt-rt-line', 'mtt-rt-arrows', 'mtt-rt-hit'];
  function ensureLayers() {
    var m = mapMain; if (!m || m.getSource('mtt-ter')) return;
    var ls = m.getStyle().layers || [], firstSym = (ls.find(function (l) { return l.type === 'symbol' && !/^reg-/.test(l.id); }) || {}).id;
    var empty = { type: 'FeatureCollection', features: [] };
    m.addSource('mtt-ter', { type: 'geojson', data: empty });
    m.addSource('mtt-rt', { type: 'geojson', data: empty });
    m.addLayer({ id: 'mtt-fill', type: 'fill', source: 'mtt-ter', paint: { 'fill-color': ['get', 'c'], 'fill-opacity': 0.2, 'fill-opacity-transition': { duration: 300 } } }, firstSym);
    m.addLayer({ id: 'mtt-edge', type: 'line', source: 'mtt-ter', layout: { 'line-join': 'round' }, paint: { 'line-color': ['get', 'c'], 'line-width': 2, 'line-opacity': 0.75, 'line-dasharray': [3, 2], 'line-opacity-transition': { duration: 300 } } }, firstSym);
    if (!m.hasImage('story-arrow') && typeof mapArrowImage === 'function') { try { m.addImage('story-arrow', mapArrowImage()); } catch (e) {} }
    m.addLayer({ id: 'mtt-rt-casing', type: 'line', source: 'mtt-rt', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#fffaf0', 'line-width': 6, 'line-opacity': 0.8 } }, firstSym);
    m.addLayer({ id: 'mtt-rt-line', type: 'line', source: 'mtt-rt', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': ['get', 'c'], 'line-width': 3, 'line-dasharray': [2, 1.4] } }, firstSym);
    m.addLayer({ id: 'mtt-rt-arrows', type: 'symbol', source: 'mtt-rt', layout: { 'symbol-placement': 'line', 'symbol-spacing': 90, 'icon-image': 'story-arrow', 'icon-size': 0.6, 'icon-allow-overlap': true, 'icon-ignore-placement': true } }, firstSym);
    m.addLayer({ id: 'mtt-rt-hit', type: 'line', source: 'mtt-rt', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#000', 'line-width': 18, 'line-opacity': 0 } }, firstSym);
    m.on('moveend', declutter);
    m.on('click', mapClick);
    m.on('mouseenter', 'mtt-rt-hit', function () { if (on) m.getCanvas().style.cursor = 'pointer'; });
    m.on('mouseleave', 'mtt-rt-hit', function () { m.getCanvas().style.cursor = ''; });
  }
  // a tap on the map: a journey line first, then the smallest power under the finger; empty ground clears the pick
  function mapClick(e) {
    if (!on || !mapMain) return;
    var pt = e.point, box = [[pt.x - 6, pt.y - 6], [pt.x + 6, pt.y + 6]];
    var r = mapMain.queryRenderedFeatures(box, { layers: ['mtt-rt-hit'] });
    if (r.length && !((data.periods[cur] || {}).id === 'jesus' && !(sel && sel.t === 'rt'))) { pick('rt', r[0].properties.i, false); return; }   // r364: hidden journeys can't be tapped
    var t = mapMain.queryRenderedFeatures(pt, { layers: ['mtt-fill'] });
    if (t.length) {
      var p = data.periods[cur], best = null, area = 1e9;
      var CT = curTer(); t.forEach(function (f) { var o = CT[f.properties.i]; if (!o) return; var b = bbox(o.g || [[o.poly]]); var a = (b[2] - b[0]) * (b[3] - b[1]); if (a < area) { area = a; best = f.properties.i; } });
      if (best != null) { pick('ter', best, false); return; }
    }
    if (sel) pick(null);
  }
  function bbox(g) {
    var b = [180, 90, -180, -90];
    g.forEach(function (poly) { (poly[0] || []).forEach(function (q) { if (q[0] < b[0]) b[0] = q[0]; if (q[1] < b[1]) b[1] = q[1]; if (q[0] > b[2]) b[2] = q[0]; if (q[1] > b[3]) b[3] = q[1]; }); });
    return b;
  }
  // light the picked thing on the map and fade the rest
  function paintSel() {
    var m = mapMain; if (!m || !m.getLayer('mtt-fill')) return;
    var st = sel && sel.t === 'ter' ? sel.i : -1, sr = sel && sel.t === 'rt' ? sel.i : -1, any = !!sel;
    // r364: in the Life of Jesus the journeys stay hidden until one is picked (all at once made the map hard to read)
    var hideR = (data.periods[cur] || {}).id === 'jesus', rOff = hideR ? 0 : null;
    m.setPaintProperty('mtt-fill', 'fill-opacity', st >= 0 ? ['case', ['==', ['get', 'i'], st], 0.4, 0.06] : (any ? 0.1 : 0.2));
    m.setPaintProperty('mtt-edge', 'line-opacity', st >= 0 ? ['case', ['==', ['get', 'i'], st], 1, 0.25] : (any ? 0.4 : 0.75));
    m.setPaintProperty('mtt-edge', 'line-width', st >= 0 ? ['case', ['==', ['get', 'i'], st], 3, 1.5] : 2);
    m.setPaintProperty('mtt-rt-line', 'line-width', sr >= 0 ? ['case', ['==', ['get', 'i'], sr], 5, 2.5] : 3);
    m.setPaintProperty('mtt-rt-line', 'line-opacity', sr >= 0 ? ['case', ['==', ['get', 'i'], sr], 1, rOff != null ? rOff : 0.3] : (rOff != null ? rOff : any ? 0.45 : 1));
    m.setPaintProperty('mtt-rt-casing', 'line-opacity', sr >= 0 ? ['case', ['==', ['get', 'i'], sr], 0.95, rOff != null ? rOff : 0.25] : (rOff != null ? rOff : any ? 0.4 : 0.8));
    m.setPaintProperty('mtt-rt-casing', 'line-width', sr >= 0 ? ['case', ['==', ['get', 'i'], sr], 9, 5] : 6);
    m.setPaintProperty('mtt-rt-arrows', 'icon-opacity', sr >= 0 ? ['case', ['==', ['get', 'i'], sr], 1, rOff != null ? rOff : 0.25] : (rOff != null ? rOff : any ? 0.45 : 1));
    var p = data.periods[cur], rtStops = sr >= 0 ? p.routes[sr].pts : null;
    marks.forEach(function (mk) {
      var el = mk.getElement();
      if (mk._pin != null) {
        var isSel = sel && sel.t === 'pin' && sel.i === mk._pin;
        var near = rtStops && rtStops.some(function (q) { var ll = p.pins[mk._pin].ll; return Math.abs(q[0] - ll[0]) < 0.05 && Math.abs(q[1] - ll[1]) < 0.05; });
        el.classList.toggle('sel', !!isSel);
        el.classList.toggle('dim', any && !isSel && !near);
      } else if (mk._ter != null) {
        el.classList.toggle('sel', st === mk._ter);
        el.classList.toggle('dim', any && st !== mk._ter);
      }
    });
  }
  function pick(t, i, fromPanel) {
    if (t == null || (sel && sel.t === t && sel.i === i && fromPanel)) sel = null;
    else sel = { t: t, i: Number(i) };
    selAuto = false;
    paintSel();
    var pn = $('mttPanel'), keep = pn ? pn.scrollTop : 0;
    drawPanel();
    if (pn) pn.scrollTop = fromPanel ? keep : 0;
    if (!sel) return;
    var p = data.periods[cur], m = mapMain, pad = pads();
    try {
      if (sel.t === 'pin') {
        var ll = p.pins[sel.i].ll, q = m.project(ll), cv = m.getCanvas(), W = cv.clientWidth, H = cv.clientHeight;
        if (q.x < pad.left || q.x > W - pad.right || q.y < pad.top || q.y > H - pad.bottom) m.easeTo({ center: ll, padding: pad, duration: 600 });
      } else if (sel.t === 'rt') {
        var b = [180, 90, -180, -90]; p.routes[sel.i].pts.forEach(function (q) { b[0] = Math.min(b[0], q[0]); b[1] = Math.min(b[1], q[1]); b[2] = Math.max(b[2], q[0]); b[3] = Math.max(b[3], q[1]); });
        fitBox(b, pad, 7.5);
      }
    } catch (e) {}
  }
  function fitBox(b, pad, mz) {
    var cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2, hw = Math.max(1.2, (b[2] - b[0]) / 2 * 1.12), hh = Math.max(1.0, (b[3] - b[1]) / 2 * 1.12);
    mapMain.fitBounds([[cx - hw, cy - hh], [cx + hw, cy + hh]], { padding: pad, duration: 800, maxZoom: mz || 8 });
  }
  function setVis(show) {
    var m = mapMain; if (!m) return;
    LAYERS.forEach(function (id) { if (m.getLayer(id)) m.setLayoutProperty(id, 'visibility', show ? 'visible' : 'none'); });
    HIDE.forEach(function (id) {
      if (!m.getLayer(id)) return;
      if (show) { hidden[id] = m.getLayoutProperty(id, 'visibility') || 'visible'; m.setLayoutProperty(id, 'visibility', 'none'); }
      else if (hidden[id]) { m.setLayoutProperty(id, 'visibility', hidden[id]); }
    });
    if (!show) hidden = {};
  }
  function clearMarks() { marks.forEach(function (mk) { mk.remove(); }); marks = []; }
  function addMark(el, ll, anchor) { var mk = new maplibregl.Marker({ element: el, anchor: anchor || 'center' }).setLngLat(ll).addTo(mapMain); marks.push(mk); return mk; }
  // r314: keep pin names from sitting on top of each other. Names sit to the right of their dots; going down the map,
  // any name that would overlap one above it is nudged down just below it. The dots stay where the places are.
  // r346: with more pins, a name that would still collide (or run off the map) is hidden until there is room; the dot stays.
  function declutter() {
    if (!on || !mapMain) return;
    var cv = mapMain.getCanvas(), W = cv.clientWidth;
    var items = marks.filter(function (mk) { return mk._pin != null; }).map(function (mk) {
      var sp = mk.getElement().querySelector('span'), pt = mapMain.project(mk.getLngLat());
      sp.style.transform = ''; sp.style.visibility = '';
      var el = mk.getElement(), pri = el.classList.contains('sel') ? 0 : (el.classList.contains('dim') ? 2 : 1);
      return { sp: sp, x: pt.x + 8, y: pt.y - sp.offsetHeight / 2, w: sp.offsetWidth, h: sp.offsetHeight, dy: 0, pri: pri, hide: false };
    });
    items.sort(function (a, b) { return a.pri - b.pri || a.y - b.y || a.x - b.x; });
    // the empire names are fixed obstacles: pin names keep off them
    var done = marks.filter(function (mk) { return mk._ter != null; }).map(function (mk) {
      var r = mk.getElement().getBoundingClientRect(), c = mapMain.getCanvas().getBoundingClientRect();
      return { x: r.left - c.left, y: r.top - c.top, w: r.width, h: r.height, dy: 0 };
    });
    items.forEach(function (it) {
      for (var pass = 0; pass < 8; pass++) {
        var hit = null;
        for (var k = 0; k < done.length; k++) {
          var o = done[k], top = it.y + it.dy;
          if (it.x < o.x + o.w + 6 && it.x + it.w + 6 > o.x && top < o.y + o.dy + o.h && top + it.h > o.y + o.dy) { hit = o; break; }
        }
        if (!hit) break;
        it.dy = hit.y + hit.dy + hit.h + 2 - it.y;
      }
      if (it.pri > 0 && (it.dy > 18 || it.x + it.w > W + 40)) { it.hide = true; it.sp.style.visibility = 'hidden'; return; }
      if (it.dy) it.sp.style.transform = 'translateY(' + Math.round(it.dy) + 'px)';
      done.push(it);
    });
  }
  function show(i, fly) {
    if (!data || !mapMain) return;
    var was = cur;
    cur = Math.max(0, Math.min(data.periods.length - 1, i)); save(KEY_P, String(cur));
    if (was !== cur) { sel = null; mo = -1; }
    var p = data.periods[cur], g = geo(p);
    ensureLayers();
    mapMain.getSource('mtt-rt').setData(g.rt);
    clearMarks();
    redrawTer();
    if ((p.my || []).length) setTimeout(function () { if (on && data.periods[cur] === p) momLoad(p.id).then(function () { if (on && data.periods[cur] === p && mo < 0) drawPanel(); }); }, 700);   // the moment titles, after the era is drawn
    p.pins.forEach(function (q, k) {
      var el = document.createElement('button'); el.type = 'button'; el.className = 'mtt-mk mtt-pin k-' + q.k; el.dataset.pin = k;
      el.setAttribute('aria-label', q.n + (q.s ? ', ' + q.s : ''));
      el.innerHTML = '<i></i><span><b>' + esc(q.n) + '</b>' + (q.s ? '<small>' + esc(q.s) + '</small>' : '') + '</span>';
      el.addEventListener('click', function (ev) { ev.stopPropagation(); pick('pin', k, false); });
      addMark(el, q.ll, 'left')._pin = k;
    });
    drawChips(); drawPanel(); paintSel();
    if (was !== cur && $('mttPanel')) $('mttPanel').scrollTop = 0;
    if (fly !== false) frame(p);
    requestAnimationFrame(declutter);
  }
  // the powers for the era, or for the moment being shown (r377), and their names on the map
  function redrawTer() {
    var TL = curTer();
    mapMain.getSource('mtt-ter').setData(geo(data.periods[cur], TL).ter);
    marks = marks.filter(function (mk) { if (mk._ter != null) { mk.remove(); return false; } return true; });
    TL.forEach(function (t, k) {
      if (t.nolab || !t.lab || t.lab.length < 2) return;
      var el = document.createElement('div'); el.className = 'mtt-mk mtt-tl'; el.style.setProperty('--c', t.c);
      el.innerHTML = '<b>' + esc(t.n) + '</b>' + (t.s ? '<small>' + esc(t.s) + '</small>' : '');
      if (t.al === 'right') el.classList.add('mtt-tr');
      addMark(el, t.lab, t.al === 'right' ? 'right' : 'center')._ter = k;
    });
  }
  // room around the map that the panel, the era strip and the switch cover
  function pads() {
    var wrap = document.querySelector('#screen-map .map-wrap'), dock = $('mapDock'), pn = $('mttPanel'), sc = $('mttBar');
    var W = wide(), H = wrap ? wrap.clientHeight : 600;
    var below = (sc && !sc.hidden ? sc.offsetHeight : 52) + (dock ? dock.offsetHeight + 10 : 50) + 16;
    if (W) return { top: 28, left: 28, bottom: Math.min(below, H * 0.4), right: (pn && !pn.hidden ? pn.offsetWidth + 24 : 0) + 50 };
    var ph = pn && !pn.hidden ? pn.offsetHeight + 10 : 0;
    return { top: 16, left: 14, bottom: Math.min(below + ph, H * 0.66), right: 56 };
  }
  // r346: frame each era on what it shows (its pins and journeys), not on the whole of the empires around it
  function frame(p) {
    // the far-off few (Rome, Media...) are left just off screen so the heart of the story fills the map; they are in the list
    // the era's main journey is always shown whole; other journeys and pins count unless they are far off
    var pts = p.pins.map(function (q) { return q.ll; });
    p.routes.forEach(function (r, k) { if (k && !r.nf) r.pts.forEach(function (q) { pts.push(q); }); });
    var b = [180, 90, -180, -90];
    if (p.routes[0]) p.routes[0].pts.forEach(function (q) { b[0] = Math.min(b[0], q[0]); b[1] = Math.min(b[1], q[1]); b[2] = Math.max(b[2], q[0]); b[3] = Math.max(b[3], q[1]); });
    if (pts.length) {
      var med = function (a) { var s = a.slice().sort(function (x, y) { return x - y; }); return s[Math.floor(s.length / 2)]; };
      var mx = med(pts.map(function (q) { return q[0]; })), my = med(pts.map(function (q) { return q[1]; }));
      var dist = pts.map(function (q) { var dx = (q[0] - mx) * Math.cos(my * Math.PI / 180), dy = q[1] - my; return Math.sqrt(dx * dx + dy * dy); });
      var lim = p.id === 'acts' ? 1e9 : Math.max(3.5, med(dist) * 3);   // r364: Acts is framed whole, Jerusalem to Rome
      pts.forEach(function (q, k) { if (dist[k] > lim) return; b[0] = Math.min(b[0], q[0]); b[1] = Math.min(b[1], q[1]); b[2] = Math.max(b[2], q[0]); b[3] = Math.max(b[3], q[1]); });
    }
    if (b[0] > b[2]) { var v = p.view; b = [v[0], v[1], v[2], v[3]]; }
    try { fitBox(b, pads(), 8); } catch (e) { try { var v2 = p.view; mapMain.fitBounds([[v2[0], v2[1]], [v2[2], v2[3]]], { duration: 0 }); } catch (x) {} }
  }

  // ----- turning it on and off -----
  function set(want) {
    if (!build()) return;
    on = !!want; save(KEY_MODE, on ? 'time' : 'places');
    var wrap = document.querySelector('#screen-map .map-wrap');
    wrap.classList.toggle('mtt-on', on);
    Array.prototype.forEach.call(document.querySelectorAll('#mttMode button'), function (b) { b.classList.toggle('on', (b.dataset.mm === 'time') === on); });
    $('mttBar').hidden = !on; $('mttPanel').hidden = !on; if (!on) sel = null;
    if (on) { var c = $('mapCard'); if (c) c.hidden = true; var l = $('mapList'); if (l) l.hidden = true; try { mapFiltOpen(false); } catch (e) {} }
    try { mapInset(); } catch (e) {}
    if (!on) { clearMarks(); setVis(false); try { applyEra(); } catch (e) {} try { if (typeof updateStoryPath === 'function') updateStoryPath(); } catch (e) {} try { renderMarkers(); } catch (e) {} return; }
    load().then(function (d) {
      if (!d || !on) { if (!d) { var m = $('mapMsg'); if (m) { m.textContent = 'The periods could not load. Check your connection and try again.'; m.hidden = false; } } return; }
      whenMap(function () { ensureLayers(); setVis(true); show(cur); requestAnimationFrame(segLabels); });
    });
  }
  function whenMap(fn) {
    var n = 0;
    (function tick() {
      if (typeof mapMain !== 'undefined' && mapMain && typeof mapMainReady !== 'undefined' && mapMainReady) { fn(); return; }
      if (++n > 200) return;
      setTimeout(tick, 100);
    })();
  }

  document.addEventListener('click', function (e) {
    var t = e.target; if (!t.closest || !t.closest('#screen-map')) return;
    var b;
    if ((b = t.closest('#mttMode [data-mm]'))) { set(b.dataset.mm === 'time'); return; }
    if ((b = t.closest('#mttPanel .mtt-it'))) { pick(b.dataset.t, +b.dataset.i, true); return; }
    if ((b = t.closest('#mttX'))) { pick(null); return; }
    if ((b = t.closest('#mttMore'))) { open = !open; drawPanel(); return; }
    if ((b = t.closest('#mttPanel [data-mo]'))) { goMoment(+b.dataset.mo); return; }
  });
  document.addEventListener('keydown', function (e) {
    if (!on || typeof currentScreen === 'undefined' || currentScreen !== 'map') return;
    var tg = e.target; if (tg && (tg.tagName === 'INPUT' || tg.tagName === 'TEXTAREA' || tg.isContentEditable)) return;
    var ms = mo >= 0 && data && MOM[data.periods[cur].id];
    if (e.key === 'ArrowRight') { if (ms) { if (mo < ms.length - 1) goMoment(mo + 1); } else show(cur + 1); e.preventDefault(); }
    else if (e.key === 'ArrowLeft') { if (ms) { if (mo > 0) goMoment(mo - 1); } else show(cur - 1); e.preventDefault(); }
    else if (e.key === 'Escape' && mo >= 0) { goMoment(-1); }
    else if (e.key === 'Escape' && sel) { pick(null); }
  });
  // the Map screen builds its bar when first shown; add the switch as soon as it is there
  var tries = 0;
  (function wait() { if (build()) return; if (++tries < 300) setTimeout(wait, 200); })();
  window.addEventListener('resize', function () { if (on) requestAnimationFrame(segLabels); });
  // r352: open Through Time at an era by id (used by "What happened next" at the end of Acts and Revelation)
  function openId(id, tries) {
    tries = tries || 0;
    if (!build()) { if (tries < 40) setTimeout(function () { openId(id, tries + 1); }, 100); return; }
    load().then(function (d) {
      if (!d) return;
      var i = d.periods.findIndex(function (p) { return p.id === id; });
      if (i >= 0) { cur = i; sel = null; save(KEY_P, String(i)); }
      if (on) whenMap(function () { show(cur); requestAnimationFrame(segLabels); }); else set(true);
    });
  }
  window.MapTime = { on: function () { return on; }, set: set, show: show, pick: pick, openId: openId };
})();
