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

  // ----- the switch, the period bar and the panel, added once into the Map screen -----
  function build() {
    if (built) return true;
    var bar = document.querySelector('#screen-map .map-bar'), dock = $('mapDock'), wrap = document.querySelector('#screen-map .map-wrap');
    if (!bar || !dock || !wrap) return false;
    var sw = document.createElement('div');
    sw.className = 'map-seg mtt-mode'; sw.id = 'mttMode'; sw.setAttribute('role', 'group'); sw.setAttribute('aria-label', 'Map view');
    sw.innerHTML = '<button type="button" data-mm="places" class="on">Places</button><button type="button" data-mm="time"><span class="mtt-lg">Through time</span><span class="mtt-sm">Time</span></button>';
    bar.insertBefore(sw, bar.firstChild);
    var pb = document.createElement('div');
    pb.className = 'mtt-bar'; pb.id = 'mttBar'; pb.hidden = true;
    pb.innerHTML = '<button type="button" class="mtt-step" data-step="-1" aria-label="Earlier period">‹</button><div class="mtt-chips" id="mttChips" role="tablist" aria-label="Periods"></div><button type="button" class="mtt-step" data-step="1" aria-label="Later period">›</button>';
    dock.insertBefore(pb, dock.firstChild);
    var pn = document.createElement('div');
    pn.className = 'mtt-panel'; pn.id = 'mttPanel'; pn.hidden = true;
    wrap.appendChild(pn);
    built = true;
    try { if (localStorage.getItem(KEY_MODE) === 'time') setTimeout(function () { set(true); }, 0); } catch (e) {}
    try { var p = Number(localStorage.getItem(KEY_P)); if (p >= 0) cur = p; } catch (e) {}
    return true;
  }
  function drawChips() {
    var box = $('mttChips'); if (!box || !data) return;
    box.innerHTML = data.periods.map(function (p, i) {
      return '<button type="button" role="tab" class="mtt-chip' + (i === cur ? ' on' : '') + '" data-p="' + i + '" aria-selected="' + (i === cur) + '"><b>' + esc(p.n) + '</b><i>' + yr(p.a) + '</i></button>';
    }).join('');
    var on1 = box.querySelector('.on'); if (on1 && on1.scrollIntoView) { try { on1.scrollIntoView({ block: 'nearest', inline: 'center' }); } catch (e) {} }
  }
  function drawPanel() {
    var pn = $('mttPanel'), p = data.periods[cur]; if (!pn || !p) return;
    var rows = ROWS.map(function (r) {
      var v = p[r[0]]; if (!v) return '';
      var extra = (r[0] === 'journey' && p.rq) ? '<p class="mtt-rq">' + esc(p.rq) + '</p>' : '';
      return '<div class="mtt-row" style="--c:' + r[2] + '"><p class="mtt-rl">' + r[1] + '</p><p class="mtt-rh">' + esc(v[0]) + '</p><p class="mtt-rd">' + esc(v[1]) + '</p>' + extra + '</div>';
    }).join('');
    var notes = (p.dn ? '<p class="mtt-dn">' + esc(p.dn) + '</p>' : '') +
      '<p class="mtt-note">' + esc(p.bn || 'Borders are estimates.') + (data.credit ? ' <span class="mtt-cr">' + esc(data.credit) + '</span>' : '') + '</p>';
    pn.innerHTML = '<div class="mtt-ph"><div><p class="mtt-pd">' + yr(p.a) + ' to ' + yr(p.b) + '</p><h3>' + esc(p.n) + '</h3></div>' +
      '<button type="button" class="mtt-more" id="mttMore" aria-expanded="' + open + '">' + (open ? 'Less' : 'More') + '</button></div>' +
      '<div class="mtt-rows">' + rows + '</div>' + notes;
    pn.classList.toggle('open', open);
  }

  // ----- the map layers for one period -----
  function geo(p) {
    var ter = { type: 'FeatureCollection', features: p.ter.map(function (t) {
      if (t.g) return { type: 'Feature', properties: { c: t.c }, geometry: { type: 'MultiPolygon', coordinates: t.g } };
      var ring = t.poly.slice(); ring.push(ring[0]); return { type: 'Feature', properties: { c: t.c }, geometry: { type: 'Polygon', coordinates: [ring] } };
    }) };
    var rt = { type: 'FeatureCollection', features: p.routes.map(function (r) {
      var pts = r.pts, line = [pts[0]];
      for (var i = 1; i < pts.length; i++) {
        var seg = (typeof mapCurve === 'function') ? mapCurve(pts[i - 1], pts[i]) : [pts[i - 1], pts[i]];
        seg.shift(); seg.forEach(function (q) { line.push(q); });
      }
      return { type: 'Feature', properties: { c: r.c }, geometry: { type: 'LineString', coordinates: line } };
    }) };
    return { ter: ter, rt: rt };
  }
  function ensureLayers() {
    var m = mapMain; if (!m || m.getSource('mtt-ter')) return;
    var ls = m.getStyle().layers || [], firstSym = (ls.find(function (l) { return l.type === 'symbol' && !/^reg-/.test(l.id); }) || {}).id;
    var empty = { type: 'FeatureCollection', features: [] };
    m.addSource('mtt-ter', { type: 'geojson', data: empty });
    m.addSource('mtt-rt', { type: 'geojson', data: empty });
    m.addLayer({ id: 'mtt-fill', type: 'fill', source: 'mtt-ter', paint: { 'fill-color': ['get', 'c'], 'fill-opacity': 0.2, 'fill-opacity-transition': { duration: 400 } } }, firstSym);
    m.addLayer({ id: 'mtt-edge', type: 'line', source: 'mtt-ter', layout: { 'line-join': 'round' }, paint: { 'line-color': ['get', 'c'], 'line-width': 2, 'line-opacity': 0.75, 'line-dasharray': [3, 2] } }, firstSym);
    if (!m.hasImage('story-arrow') && typeof mapArrowImage === 'function') { try { m.addImage('story-arrow', mapArrowImage()); } catch (e) {} }
    m.addLayer({ id: 'mtt-rt-casing', type: 'line', source: 'mtt-rt', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#fffaf0', 'line-width': 6, 'line-opacity': 0.8 } }, firstSym);
    m.addLayer({ id: 'mtt-rt-line', type: 'line', source: 'mtt-rt', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': ['get', 'c'], 'line-width': 3, 'line-dasharray': [2, 1.4] } }, firstSym);
    m.on('moveend', declutter);
    m.addLayer({ id: 'mtt-rt-arrows', type: 'symbol', source: 'mtt-rt', layout: { 'symbol-placement': 'line', 'symbol-spacing': 90, 'icon-image': 'story-arrow', 'icon-size': 0.6, 'icon-allow-overlap': true, 'icon-ignore-placement': true } }, firstSym);
  }
  function setVis(show) {
    var m = mapMain; if (!m) return;
    ['mtt-fill', 'mtt-edge', 'mtt-rt-casing', 'mtt-rt-line', 'mtt-rt-arrows'].forEach(function (id) { if (m.getLayer(id)) m.setLayoutProperty(id, 'visibility', show ? 'visible' : 'none'); });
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
  function declutter() {
    if (!on || !mapMain) return;
    var items = marks.filter(function (mk) { return mk._pin; }).map(function (mk) {
      var sp = mk.getElement().querySelector('span'), pt = mapMain.project(mk.getLngLat());
      sp.style.transform = '';
      return { sp: sp, x: pt.x + 8, y: pt.y - sp.offsetHeight / 2, w: sp.offsetWidth, h: sp.offsetHeight, dy: 0 };
    });
    items.sort(function (a, b) { return a.y - b.y || a.x - b.x; });
    var done = [];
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
      if (it.dy) it.sp.style.transform = 'translateY(' + Math.round(it.dy) + 'px)';
      done.push(it);
    });
  }
  function show(i, fly) {
    if (!data || !mapMain) return;
    cur = Math.max(0, Math.min(data.periods.length - 1, i)); save(KEY_P, String(cur));
    var p = data.periods[cur], g = geo(p);
    ensureLayers();
    mapMain.getSource('mtt-ter').setData(g.ter);
    mapMain.getSource('mtt-rt').setData(g.rt);
    clearMarks();
    p.ter.forEach(function (t) {
      if (t.nolab || !t.lab || t.lab.length < 2) return;
      var el = document.createElement('div'); el.className = 'mtt-mk mtt-tl'; el.style.setProperty('--c', t.c);
      el.innerHTML = '<b>' + esc(t.n) + '</b>' + (t.s ? '<small>' + esc(t.s) + '</small>' : '');
      if (t.al === 'right') el.classList.add('mtt-tr');
      addMark(el, t.lab, t.al === 'right' ? 'right' : 'center');
    });
    p.pins.forEach(function (q) {
      var el = document.createElement('div'); el.className = 'mtt-mk mtt-pin k-' + q.k;
      el.innerHTML = '<i></i><span><b>' + esc(q.n) + '</b>' + (q.s ? '<small>' + esc(q.s) + '</small>' : '') + '</span>';
      addMark(el, q.ll, 'left')._pin = true;
    });
    drawChips(); drawPanel();
    if (fly !== false) frame(p);
    requestAnimationFrame(declutter);
  }
  function frame(p) {
    var v = p.view, wrap = document.querySelector('#screen-map .map-wrap'), dock = $('mapDock'), pn = $('mttPanel');
    var W = wide(), dh = (dock ? dock.offsetHeight : 90) + 16, ph = !W && pn && !pn.hidden ? pn.offsetHeight + 12 : 0, pw = W && pn ? pn.offsetWidth + 24 : 0;
    var pad = { top: 24, bottom: Math.min(dh + ph, (wrap ? wrap.clientHeight : 600) * 0.62), left: 24, right: (W ? 24 : 70) + pw };   // room on the right for the names beside the pins
    try { mapMain.fitBounds([[v[0], v[1]], [v[2], v[3]]], { padding: pad, duration: 800, maxZoom: 8 }); } catch (e) { try { mapMain.fitBounds([[v[0], v[1]], [v[2], v[3]]], { duration: 0 }); } catch (x) {} }
  }

  // ----- turning it on and off -----
  function set(want) {
    if (!build()) return;
    on = !!want; save(KEY_MODE, on ? 'time' : 'places');
    var wrap = document.querySelector('#screen-map .map-wrap');
    wrap.classList.toggle('mtt-on', on);
    Array.prototype.forEach.call(document.querySelectorAll('#mttMode button'), function (b) { b.classList.toggle('on', (b.dataset.mm === 'time') === on); });
    $('mttBar').hidden = !on; $('mttPanel').hidden = !on;
    if (on) { var c = $('mapCard'); if (c) c.hidden = true; var l = $('mapList'); if (l) l.hidden = true; try { mapFiltOpen(false); } catch (e) {} }
    try { mapInset(); } catch (e) {}
    if (!on) { clearMarks(); setVis(false); try { applyEra(); } catch (e) {} try { if (typeof updateStoryPath === 'function') updateStoryPath(); } catch (e) {} try { renderMarkers(); } catch (e) {} return; }
    load().then(function (d) {
      if (!d || !on) { if (!d) { var m = $('mapMsg'); if (m) { m.textContent = 'The periods could not load. Check your connection and try again.'; m.hidden = false; } } return; }
      whenMap(function () { ensureLayers(); setVis(true); show(cur); });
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
    if ((b = t.closest('.mtt-chip'))) { show(+b.dataset.p); return; }
    if ((b = t.closest('.mtt-step'))) { show(cur + Number(b.dataset.step)); return; }
    if ((b = t.closest('#mttMore'))) { open = !open; drawPanel(); return; }
  });
  document.addEventListener('keydown', function (e) {
    if (!on || typeof currentScreen === 'undefined' || currentScreen !== 'map') return;
    var tg = e.target; if (tg && (tg.tagName === 'INPUT' || tg.tagName === 'TEXTAREA' || tg.isContentEditable)) return;
    if (e.key === 'ArrowRight') { show(cur + 1); e.preventDefault(); }
    else if (e.key === 'ArrowLeft') { show(cur - 1); e.preventDefault(); }
  });
  // the Map screen builds its bar when first shown; add the switch as soon as it is there
  var tries = 0;
  (function wait() { if (build()) return; if (++tries < 300) setTimeout(wait, 200); })();
  window.MapTime = { on: function () { return on; }, set: set, show: show };
})();
