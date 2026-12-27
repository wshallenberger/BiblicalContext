/* jplan.js — Map: Jerusalem city plan (r337).
 * Zoom right in on Jerusalem and a drawn plan of the city appears: the walls, the Temple Mount and the main sites,
 * for one of four times (David, Hezekiah, Nehemiah, Jesus). Tap a site for a short note and its verses; tap the
 * temple for a photo of a model of it. data/jerusalem.json holds the plan (wall lines are approximate).
 * Uses the main map (mapMain) from app.js; adds its own source and layers (jp-*) and its own markers.
 */
(function () {
  'use strict';
  var D = null, loading = null, era = 'jesus', shown = false, markers = [], built = false, photos = false, introOpen = false;
  var KEY = 'vi_jp_era', BOX = [35.2215, 31.7635, 35.2505, 31.7885], MINZ = 13.6;
  try { era = localStorage.getItem(KEY) || 'jesus'; } catch (e) {}
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function load() {
    if (D) return Promise.resolve(D);
    if (!loading) loading = fetch('data/jerusalem.json').then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (j) { D = j; return j; }).catch(function () { loading = null; return null; });
    return loading;
  }
  function M() { return (typeof mapMain !== 'undefined' && mapMain && typeof mapMainReady !== 'undefined' && mapMainReady) ? mapMain : null; }
  function timeMode() { try { return localStorage.getItem('vi_map_mode') === 'time'; } catch (e) { return false; } }
  function eraOf(id) { return D.eras.filter(function (e) { return e.id === id; })[0] || D.eras[D.eras.length - 1]; }

  // ----- the temple courts of Herod's day, in metres from the rock (u east, v north, square to the platform) -----
  var EN = [-0.0987, 0.995], EE = [0.995, 0.0987];
  function L(u, v) { var r = D.rock; return [r[0] + (u * EE[0] + v * EN[0]) / 94622, r[1] + (u * EE[1] + v * EN[1]) / 111320]; }
  function rect(u0, u1, v0, v1) { return [[L(u0, v0), L(u1, v0), L(u1, v1), L(u0, v1), L(u0, v0)]]; }
  function poly(pts) { return [pts.concat([pts[0]])]; }
  function F(kind, coords, type, extra) { var p = { k: kind }; for (var x in (extra || {})) p[x] = extra[x]; return { type: 'Feature', properties: p, geometry: { type: type || 'Polygon', coordinates: coords } }; }
  function features(e) {
    var fs = [];
    (e.walls || []).forEach(function (w) {
      if (w.close) fs.push(F('city', poly(w.p)));
      fs.push(F('wall', w.close ? w.p.concat([w.p[0]]) : w.p, 'LineString', { deb: w.deb ? 1 : 0 }));
    });
    if (e.tunnel) fs.push(F('tunnel', e.tunnel, 'LineString'));
    if (e.herod) {
      var P = D.platform, sw = P[0], se = P[1], n = [EN[0] * 33 / 94622, EN[1] * 33 / 111320];
      fs.push(F('platform', poly(P)));
      fs.push(F('stoa', poly([sw, se, [se[0] + n[0], se[1] + n[1]], [sw[0] + n[0], sw[1] + n[1]]])));
      fs.push(F('soreg', rect(-22, 160, -42, 42)[0].concat([]), 'LineString'));
      fs.push(F('court', rect(82.4, 153.3, -35.4, 35.4)));          // court of the women (135 cubits square)
      fs.push(F('court', rect(-15.8, 82.4, -35.4, 35.4)));          // court of Israel and the priests (187 x 135 cubits)
      fs.push(F('altar', rect(53.6, 70.4, -8.4, 8.4)));
      fs.push(F('sanct', poly([L(-10, -18.4), L(36.7, -18.4), L(36.7, -26.25), L(42.5, -26.25), L(42.5, 26.25), L(36.7, 26.25), L(36.7, 18.4), L(-10, 18.4)])));
      fs.push(F('holy', rect(-5, 5.5, -5.25, 5.25)));
      var a = [35.23395, 31.78055];
      fs.push(F('antonia', poly([[a[0] - 0.0006, a[1] - 0.0002], [a[0] + 0.0006, a[1] - 0.0001], [a[0] + 0.00058, a[1] + 0.00022], [a[0] - 0.00062, a[1] + 0.00012]])));
    }
    return { type: 'FeatureCollection', features: fs };
  }
  var LAYERS = ['jp-city', 'jp-platform', 'jp-stoa', 'jp-court', 'jp-sanct', 'jp-holy', 'jp-altar', 'jp-antonia', 'jp-soreg', 'jp-wall', 'jp-walld', 'jp-tunnel'];
  function build(m) {
    if (m.getSource('jp')) return;
    m.addSource('jp', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
    var ink = '#3a2d1a';
    var add = function (o) { try { m.addLayer(o); } catch (e) { /* ignore */ } };
    add({ id: 'jp-city', type: 'fill', source: 'jp', filter: ['==', ['get', 'k'], 'city'], paint: { 'fill-color': '#efe2c0', 'fill-opacity': 0.42 } });
    add({ id: 'jp-platform', type: 'fill', source: 'jp', filter: ['==', ['get', 'k'], 'platform'], paint: { 'fill-color': '#f3e9cf', 'fill-opacity': 0.92, 'fill-outline-color': ink } });
    add({ id: 'jp-stoa', type: 'fill', source: 'jp', filter: ['==', ['get', 'k'], 'stoa'], paint: { 'fill-color': '#e0cc9c', 'fill-opacity': 0.95 } });
    add({ id: 'jp-court', type: 'fill', source: 'jp', filter: ['==', ['get', 'k'], 'court'], paint: { 'fill-color': '#fbf5e3', 'fill-opacity': 1 } });
    add({ id: 'jp-sanct', type: 'fill', source: 'jp', filter: ['==', ['get', 'k'], 'sanct'], paint: { 'fill-color': '#fffaf0', 'fill-opacity': 1 } });
    add({ id: 'jp-holy', type: 'fill', source: 'jp', filter: ['==', ['get', 'k'], 'holy'], paint: { 'fill-color': '#c9952b', 'fill-opacity': 0.6 } });
    add({ id: 'jp-altar', type: 'fill', source: 'jp', filter: ['==', ['get', 'k'], 'altar'], paint: { 'fill-color': '#d4bf93', 'fill-opacity': 1 } });
    add({ id: 'jp-antonia', type: 'fill', source: 'jp', filter: ['==', ['get', 'k'], 'antonia'], paint: { 'fill-color': '#e0cc9c', 'fill-opacity': 0.95 } });
    add({ id: 'jp-soreg', type: 'line', source: 'jp', filter: ['==', ['get', 'k'], 'soreg'], paint: { 'line-color': '#a63d32', 'line-width': 1.2, 'line-dasharray': [3, 2] } });
    add({ id: 'jp-outline', type: 'line', source: 'jp', filter: ['in', ['get', 'k'], ['literal', ['platform', 'stoa', 'court', 'sanct', 'holy', 'altar', 'antonia']]], paint: { 'line-color': ink, 'line-width': ['interpolate', ['linear'], ['zoom'], 14, 1, 17, 2.2] } });
    add({ id: 'jp-wall', type: 'line', source: 'jp', filter: ['all', ['==', ['get', 'k'], 'wall'], ['==', ['get', 'deb'], 0]], layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': '#5a4628', 'line-width': ['interpolate', ['linear'], ['zoom'], 13.6, 2.2, 17, 5] } });
    add({ id: 'jp-walld', type: 'line', source: 'jp', filter: ['all', ['==', ['get', 'k'], 'wall'], ['==', ['get', 'deb'], 1]], layout: { 'line-join': 'round' }, paint: { 'line-color': '#5a4628', 'line-width': ['interpolate', ['linear'], ['zoom'], 13.6, 2, 17, 4], 'line-dasharray': [2, 1.6] } });
    add({ id: 'jp-tunnel', type: 'line', source: 'jp', filter: ['==', ['get', 'k'], 'tunnel'], paint: { 'line-color': '#3f6f9a', 'line-width': ['interpolate', ['linear'], ['zoom'], 14, 2, 17, 3.5], 'line-dasharray': [1.5, 1.2] } });
    built = true;
  }
  function vis(m, on) { LAYERS.concat(['jp-outline']).forEach(function (id) { if (m.getLayer(id)) m.setLayoutProperty(id, 'visibility', on ? 'visible' : 'none'); }); }

  // ----- markers: sites, area names, valleys and the temple -----
  function clearMarkers() { markers.forEach(function (mk) { mk.remove(); }); markers = []; }
  function mk(m, ll, el, anchor) { var x = new maplibregl.Marker({ element: el, anchor: anchor || 'center' }).setLngLat(ll).addTo(m); markers.push(x); return x; }
  function wmUrl(file, w) { var u = 'https://commons.wikimedia.org/wiki/Special:FilePath/' + encodeURIComponent(file) + '?width=' + (typeof wmW === 'function' ? wmW(w) : w); return typeof wmFast === 'function' ? wmFast(u) : u; }
  function drawMarkers(m, e) {
    clearMarkers();
    D.common.concat(e.labels || []).forEach(function (l) {
      var el = document.createElement('div'); el.className = 'jp-lab ' + l.k; el.textContent = l.n;
      if (l.a) el.style.transform = 'rotate(' + l.a + 'deg)';
      var w = document.createElement('div'); w.className = 'jp-labw'; w.appendChild(el); mk(m, l.at, w);
    });
    (e.sites || []).forEach(function (s) {
      var el = document.createElement('button'); el.type = 'button'; el.className = 'jp-site';
      el.innerHTML = s.side === 'l' ? '<span>' + esc(s.s || s.n) + '</span><i></i>' : '<i></i><span>' + esc(s.s || s.n) + '</span>';
      el.addEventListener('click', function (ev) { ev.stopPropagation(); card(s, null); });
      mk(m, s.at, el, s.side === 'l' ? 'right' : 'left');
    });
    if (e.temple) {
      var t = e.temple, el = document.createElement('button'); el.type = 'button';
      el.className = 'jp-temple' + (t.img ? '' : ' noimg');
      el.innerHTML = (t.img ? '<span class="jp-tph"><img alt="" src="' + esc(wmUrl(t.img, 240)) + '"></span>' : '<span class="jp-tsq"></span>') + '<b>' + esc(t.n) + '</b>';
      el.addEventListener('click', function (ev) { ev.stopPropagation(); card(t, t.img); });
      var img = el.querySelector('img'); if (img) img.onerror = function () { var f = 'https://commons.wikimedia.org/wiki/Special:FilePath/' + encodeURIComponent(t.img) + '?width=240'; if (img.src !== f) img.src = f; };
      mk(m, t.pin || t.at, el);
    }
  }
  // ----- the bar (pick the time) and the card -----
  function ui() {
    var wrap = document.querySelector('#screen-map .map-wrap'); if (!wrap) return null;
    var bar = $('jpBar');
    if (!bar) {
      bar = document.createElement('div'); bar.id = 'jpBar'; bar.className = 'jp-bar'; bar.hidden = true;
      wrap.appendChild(bar);
      bar.addEventListener('click', function (ev) {
        var b = ev.target.closest('button[data-e]'); if (b) { setEra(b.dataset.e); return; }
        var p = ev.target.closest('button[data-ph]'); if (p) { photos = !photos; render(); return; }
        if (ev.target.closest('.jp-intro')) { introOpen = !introOpen; paintBar(); }
      });
      var c = document.createElement('div'); c.id = 'jpCard'; c.className = 'jp-card'; c.hidden = true; wrap.appendChild(c);
      c.addEventListener('click', function (ev) {
        if (ev.target.closest('.jp-x')) { c.hidden = true; return; }
        var r = ev.target.closest('[data-ref]'); if (r) { var a = r.dataset.ref.split('/'); if (typeof openPassage === 'function') openPassage(a[0], +a[1], parseInt(a[2], 10)); }
      });
    }
    return bar;
  }
  function refLabel(r) {
    var a = r.split('/'), name = a[0];
    try { if (typeof Bk !== 'undefined' && Bk.name(a[0])) name = Bk.name(a[0]); } catch (e) {}
    if (name === a[0]) name = a[0].replace(/^(\d)-/, '$1 ').replace(/-/g, ' ').replace(/\b\w/g, function (c) { return c.toUpperCase(); });
    return name + ' ' + a[1] + ':' + a[2];
  }
  function card(s, img) {
    var c = $('jpCard'); if (!c) return;
    var e = eraOf(era);
    c.innerHTML = '<button type="button" class="jp-x" aria-label="Close">&times;</button>' +
      (img ? '<img class="jp-cimg" alt="" src="' + esc(wmUrl(img, 800)) + '">' : '') +
      '<div class="jp-cb"><div class="jp-ct">' + esc(s.n) + '</div><div class="jp-ce">Jerusalem · ' + esc(e.name) + ', ' + esc(e.yr) + '</div>' +
      '<p>' + esc(s.t) + '</p>' +
      ((s.r && s.r.length) ? '<div class="jp-refs">' + s.r.map(function (r) { return '<button type="button" data-ref="' + esc(r) + '">' + esc(refLabel(r)) + '</button>'; }).join('') + '</div>' : '') +
      (s.credit ? '<div class="jp-cr">' + esc(s.credit) + '</div>' : '') + '</div>';
    var im = c.querySelector('.jp-cimg'); if (im) im.onerror = function () { var f = 'https://commons.wikimedia.org/wiki/Special:FilePath/' + encodeURIComponent(img) + '?width=800'; if (im.src !== f) im.src = f; };
    c.hidden = false;
  }
  function setEra(id) {
    era = id; try { localStorage.setItem(KEY, id); } catch (e) {}
    var c = $('jpCard'); if (c) c.hidden = true;
    var m = M(); if (m && D) { m.getSource('jp').setData(features(eraOf(era))); drawMarkers(m, eraOf(era)); }
    paintBar();
  }
  function paintBar() {
    var bar = ui(); if (!bar || !D) return;
    var e = eraOf(era);
    bar.innerHTML = '<div class="jp-chips"><span class="jp-bt">Jerusalem in the time of</span>' +
      D.eras.map(function (x) { return '<button type="button" data-e="' + x.id + '"' + (x.id === era ? ' class="on"' : '') + '>' + esc(x.name) + '</button>'; }).join('') +
      '<button type="button" data-ph="1" class="ph' + (photos ? ' on' : '') + '" title="Show the photo pins here too">Photos</button></div>' +
      '<div class="jp-intro' + (introOpen ? ' open' : '') + '"><b>' + esc(e.yr) + '.</b> ' + esc(e.intro) + '</div>';
  }
  // photo pins inside the plan are hidden while it shows (they cover the plan); the Photos chip brings them back
  function pins(hide) {
    var m = M(); if (!m) return;
    var r = m.getContainer().getBoundingClientRect();
    document.querySelectorAll('#bigMap .pm-wrap').forEach(function (el) {
      var b = el.getBoundingClientRect(); if (!b.width) return;
      var ll = m.unproject([b.left - r.left + b.width / 2, b.top - r.top + b.height / 2]);
      var inside = ll.lng > BOX[0] && ll.lng < BOX[2] && ll.lat > BOX[1] && ll.lat < BOX[3];
      el.classList.toggle('jp-hid', !!(hide && inside));
    });
  }
  function render() {
    var m = M(); if (!m) return;
    var c = m.getCenter(), z = m.getZoom();
    var want = z >= MINZ && c.lng > BOX[0] && c.lng < BOX[2] && c.lat > BOX[1] && c.lat < BOX[3] && !timeMode();
    if (want && !D) { load().then(function (d) { if (d) render(); }); return; }
    if (want) {
      build(m);
      if (!shown) { shown = true; vis(m, true); m.getSource('jp').setData(features(eraOf(era))); drawMarkers(m, eraOf(era)); }
      paintBar(); ui().hidden = false;
      markers.forEach(function (x) { x.getElement().style.display = ''; });
      pins(!photos);
    } else if (shown) {
      shown = false; vis(m, false); clearMarkers(); pins(false);
      var bar = $('jpBar'); if (bar) bar.hidden = true;
      var cd = $('jpCard'); if (cd) cd.hidden = true;
    }
  }
  var t = 0;
  function soon() { clearTimeout(t); t = setTimeout(render, 80); }
  function hook(n) {
    var m = M();
    if (!m) { if ((n || 0) < 120) setTimeout(function () { hook((n || 0) + 1); }, 250); return; }
    m.on('moveend', soon); m.on('zoomend', soon); m.on('styledata', function () { if (built && !m.getSource('jp')) { built = false; shown = false; soon(); } });
    soon();
  }
  window.JPlan = { render: render, setEra: setEra };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { hook(0); }); else hook(0);
})();
