/* unseen.js — r378: Map > Unseen. The gods and princes the Bible names over the nations, tinted on their lands, with the
 * spiritual places (Hermon, Bashan, Zion, Carmel, Caesarea Philippi...). Zoom out far enough and the map gives way to the
 * heavens: the nations as stars around God's council, in five steps (data/unseen.json, built by build/unseen_build.py).
 * Loaded by app.js only when Unseen is turned on. Uses the main map (mapMain). */
(function () {
  'use strict';
  var data = null, on = false, built = false, marks = [], sel = null, cos = null, step = 0, raf = 0, hidden = {};
  var HIDE = ['reg-fill', 'reg-line', 'reg-label', 'reg-label-s', 'reg-city', 'reg-citylab', 'story-casing', 'story-line', 'story-arrows', 'jr-casing', 'jr-line'];
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function wrap() { return document.querySelector('#screen-map .map-wrap'); }
  function wide() { var w = wrap(); return !!w && w.clientWidth >= 760; }
  function load() { return data ? Promise.resolve(data) : fetch('data/unseen.json').then(function (r) { return r.json(); }).then(function (j) { data = j; return j; }); }
  function title(n) { return n.toLowerCase().replace(/\b\w/g, function (c) { return c.toUpperCase(); }).replace(/\bAnd\b/g, 'and'); }
  var ICON = { mount: '▲', nt: '✦', idol: '◆', contest: '✸' };

  // ----- the map layers -----
  function ensure() {
    var m = mapMain; if (m.getSource('un-land')) return;
    var ls = m.getStyle().layers || [], firstSym = (ls.find(function (l) { return l.type === 'symbol' && !/^reg-/.test(l.id); }) || {}).id;
    m.addSource('un-dim', { type: 'geojson', data: { type: 'Feature', geometry: { type: 'Polygon', coordinates: [[[-179, -85], [179, -85], [179, 85], [-179, 85], [-179, -85]]] } } });
    m.addLayer({ id: 'un-dim', type: 'fill', source: 'un-dim', paint: { 'fill-color': '#141b33', 'fill-opacity': 0.32 } }, firstSym);
    m.addSource('un-land', { type: 'geojson', data: { type: 'FeatureCollection', features: data.lands.map(function (l, i) { return { type: 'Feature', properties: { c: l.c, i: i }, geometry: { type: 'MultiPolygon', coordinates: l.g } }; }) } });
    m.addLayer({ id: 'un-fill', type: 'fill', source: 'un-land', paint: { 'fill-color': ['get', 'c'], 'fill-opacity': 0.28 } }, firstSym);
    m.addLayer({ id: 'un-edge', type: 'line', source: 'un-land', layout: { 'line-join': 'round' }, paint: { 'line-color': ['get', 'c'], 'line-width': 1.6, 'line-opacity': 0.9, 'line-dasharray': [2, 1.5] } }, firstSym);
    m.on('click', function (e) {
      if (!on) return;
      var f = m.queryRenderedFeatures(e.point, { layers: ['un-fill'] });
      if (f.length) { var best = f.reduce(function (a, b) { return area(data.lands[b.properties.i]) < area(data.lands[a.properties.i]) ? b : a; }); pick('land', best.properties.i); }
      else if (sel) pick(null);
    });
    m.on('zoomend', function () { if (on && !cos && m.getZoom() < 3.3) openCosmos(); zcls(); });
    m.on('zoom', zcls);
  }
  // zoomed out, the places show just their mark and the lands just their god; names come in as you zoom closer
  function zcls() { var w = wrap(); if (!w || !on) return; var z = mapMain.getZoom(); w.classList.toggle('un-far', z < (wide() ? 6.2 : 7.2)); w.classList.toggle('un-vfar', z < (wide() ? 4.6 : 6.2)); }
  function area(l) { var b = bbox(l.g); return (b[2] - b[0]) * (b[3] - b[1]); }
  function bbox(g) { var b = [180, 90, -180, -90]; g.forEach(function (p) { p[0].forEach(function (q) { b[0] = Math.min(b[0], q[0]); b[1] = Math.min(b[1], q[1]); b[2] = Math.max(b[2], q[0]); b[3] = Math.max(b[3], q[1]); }); }); return b; }
  function vis(show) {
    var m = mapMain;
    ['un-dim', 'un-fill', 'un-edge'].forEach(function (id) { if (m.getLayer(id)) m.setLayoutProperty(id, 'visibility', show ? 'visible' : 'none'); });
    HIDE.forEach(function (id) {
      if (!m.getLayer(id)) return;
      if (show) { hidden[id] = m.getLayoutProperty(id, 'visibility') || 'visible'; m.setLayoutProperty(id, 'visibility', 'none'); }
      else if (hidden[id]) m.setLayoutProperty(id, 'visibility', hidden[id]);
    });
    if (!show) hidden = {};
  }
  function clearMarks() { marks.forEach(function (mk) { mk.remove(); }); marks = []; }
  function drawMarks() {
    clearMarks();
    data.lands.forEach(function (l, i) {
      var el = document.createElement('button'); el.type = 'button'; el.className = 'un-mk un-land'; el.style.setProperty('--c', l.c);
      el.innerHTML = '<b>' + esc(l.n) + '</b><small>' + esc(l.god) + '</small>';
      el.addEventListener('click', function (ev) { ev.stopPropagation(); pick('land', i); });
      var mk = new maplibregl.Marker({ element: el, anchor: 'center' }).setLngLat(l.lab).addTo(mapMain); mk._land = i; marks.push(mk);
    });
    data.places.forEach(function (p, i) {
      var el = document.createElement('button'); el.type = 'button'; el.className = 'un-mk un-pin k-' + p.k;
      el.setAttribute('aria-label', p.n + ', ' + p.s);
      el.innerHTML = '<i>' + (ICON[p.k] || '✦') + '</i><span><b>' + esc(p.n) + '</b><small>' + esc(p.s) + '</small></span>';
      el.addEventListener('click', function (ev) { ev.stopPropagation(); pick('place', i); });
      var mk = new maplibregl.Marker({ element: el, anchor: 'left' }).setLngLat(p.ll).addTo(mapMain); mk._place = i; marks.push(mk);
    });
  }
  function paint() {
    var m = mapMain, li = sel && sel.t === 'land' ? sel.i : -1;
    m.setPaintProperty('un-fill', 'fill-opacity', li >= 0 ? ['case', ['==', ['get', 'i'], li], 0.48, 0.12] : 0.28);
    marks.forEach(function (mk) {
      var el = mk.getElement(), s = sel && ((sel.t === 'land' && mk._land === sel.i) || (sel.t === 'place' && mk._place === sel.i));
      el.classList.toggle('sel', !!s); el.classList.toggle('dim', !!sel && !s);
    });
  }

  // ----- the panel -----
  function card() {
    if (!sel) return '<p class="mtt-hint">Tap a land or a place to read what the Bible says.</p>';
    var o = sel.t === 'land' ? data.lands[sel.i] : data.places[sel.i];
    return '<div class="mtt-sel un-sel" style="--c:' + (o.c || '#6a5a8a') + '"><div class="mtt-selh"><p class="mtt-rl">' + (sel.t === 'land' ? 'Over the land' : 'Place') + '</p><button type="button" class="mtt-x" data-unx="1" aria-label="Clear">&times;</button></div>' +
      '<p class="mtt-rh">' + esc(sel.t === 'land' ? title(o.n) : o.n) + '</p><p class="mtt-rs">' + esc(sel.t === 'land' ? o.god : o.s) + '</p>' +
      '<p class="mtt-rd">' + esc(o.d) + '</p>' + (o.v ? '<p class="un-view"><b>Another reading.</b> ' + esc(o.v) + '</p>' : '') + (o.r ? '<span class="mtt-ref">' + esc(o.r) + '</span>' : '') + '</div>';
  }
  var open = false;
  function drawPanel() {
    var pn = $('unPanel'); if (!pn) return;
    var it = function (t, i, o) {
      var s = sel && sel.t === t && sel.i === i;
      return '<button type="button" class="mtt-it' + (s ? ' on' : '') + '" data-unt="' + t + '" data-uni="' + i + '">' +
        (t === 'land' ? '<i class="mtt-sw" style="background:' + o.c + '"></i>' : '<i class="un-ic k-' + o.k + '">' + (ICON[o.k] || '✦') + '</i>') +
        '<span><b>' + esc(t === 'land' ? title(o.n) : o.n) + '</b><small>' + esc(t === 'land' ? o.god : o.s) + '</small></span></button>';
    };
    pn.innerHTML = '<div class="mtt-ph"><div><p class="mtt-pd">The unseen realm</p><h3>Gods of the nations</h3></div><button type="button" class="mtt-more" data-unmore="1">' + (open ? 'Less' : 'More') + '</button></div>' +
      '<p class="mtt-is">The Bible names the gods each nation served, and Daniel speaks of princes over Persia and Greece. Israel is "the LORD\'s portion."</p>' +
      '<button type="button" class="un-up" data-uncos="1">✦ See it from above</button>' +
      '<div id="unSel">' + card() + '</div>' +
      '<div class="mtt-gs"><div class="mtt-g"><p class="mtt-gl">The nations and their gods</p><div class="mtt-its">' + data.lands.map(function (l, i) { return it('land', i, l); }).join('') + '</div></div>' +
      '<div class="mtt-g"><p class="mtt-gl">Places in the battle</p><div class="mtt-its">' + data.places.map(function (p, i) { return it('place', i, p); }).join('') + '</div></div></div>' +
      '<p class="mtt-note">' + esc(data.credit) + '</p>';
    pn.classList.toggle('open', open);
  }
  function pick(t, i) {
    sel = t == null || (sel && sel.t === t && sel.i === i) ? null : { t: t, i: i };
    paint(); drawPanel();
    var pn = $('unPanel'); if (pn) pn.scrollTop = 0;
    if (!sel) return;
    try {
      var c = sel.t === 'land' ? data.lands[sel.i].lab : data.places[sel.i].ll, q = mapMain.project(c), cv = mapMain.getCanvas();
      var pad = pads();
      if (q.x < pad.left || q.x > cv.clientWidth - pad.right || q.y < pad.top || q.y > cv.clientHeight - pad.bottom) mapMain.easeTo({ center: c, padding: pad, duration: 700 });
    } catch (e) {}
  }
  function pads() {
    var pn = $('unPanel'), W = wide(), w = wrap(), H = w ? w.clientHeight : 600;
    if (W) return { top: 70, left: 30, bottom: 110, right: (pn ? pn.offsetWidth + 24 : 0) + 40 };
    return { top: 70, left: 14, bottom: Math.min((pn ? pn.offsetHeight : 0) + 120, H * 0.6), right: 40 };
  }

  // ----- the heavens: five steps -----
  var STARS = null, NAT = null, COUNCIL = null;
  function seed() {
    var s = 7, r = function () { s = (s * 16807) % 2147483647; return s / 2147483647; };
    STARS = []; for (var k = 0; k < 260; k++) STARS.push([r(), r(), r() * 1.2 + 0.2, r()]);
    NAT = []; for (k = 0; k < 70; k++) { var a = k / 70 * Math.PI * 2 + (r() - 0.5) * 0.05; NAT.push({ a: a, rr: 0.80 + r() * 0.14, lit: r() }); }
    COUNCIL = []; for (k = 0; k < 24; k++) COUNCIL.push(k / 24 * Math.PI * 2);
  }
  function openCosmos() {
    if (cos) return;
    if (!STARS) seed();
    cos = document.createElement('div'); cos.className = 'un-cos'; cos.id = 'unCos';
    var c = data.cosmos;
    cos.innerHTML = '<canvas id="unCv"></canvas><button type="button" class="un-back" data-unback="1">‹ Back to the map</button>' +
      '<div class="un-card" id="unCard"></div><div class="un-steps" role="tablist">' + c.steps.map(function (s, k) { return '<button type="button" role="tab" data-unstep="' + k + '"><em>' + (k + 1) + '</em>' + esc(s.t) + '</button>'; }).join('') + '</div>';
    wrap().appendChild(cos);
    requestAnimationFrame(function () { cos.classList.add('in'); });
    go(0);
    window.addEventListener('resize', frameCos);
  }
  function closeCosmos() {
    if (!cos) return;
    cancelAnimationFrame(raf); var el = cos; cos = null; el.classList.remove('in');
    setTimeout(function () { el.remove(); }, 350);
    window.removeEventListener('resize', frameCos);
    try { mapMain.easeTo({ center: [35.5, 32.2], zoom: 5.2, duration: 700, padding: pads() }); } catch (e) {}
  }
  var shown = 0, from = 0, t0 = 0;
  function go(k) {
    var c = data.cosmos; step = Math.max(0, Math.min(c.steps.length - 1, k));
    cos.querySelectorAll('.un-steps [data-unstep]').forEach(function (b, i) { b.classList.toggle('on', i === step); b.setAttribute('aria-selected', String(i === step)); });
    var s = c.steps[step];
    $('unCard').innerHTML = '<p class="un-k">' + (step + 1) + ' of ' + c.steps.length + '</p><h3>' + esc(s.t) + '</h3><p>' + esc(s.d) + '</p><span class="mtt-ref">' + esc(s.r) + '</span>' +
      (step === 0 ? '<p class="un-intro">' + esc(c.intro) + '</p>' : '') +
      '<details class="un-views"><summary>Other views</summary>' + c.views.map(function (v) { return '<p>' + esc(v) + '</p>'; }).join('') + '</details>' +
      '<div class="un-nav"><button type="button" data-unstep="' + (step - 1) + '"' + (step ? '' : ' disabled') + '>‹</button><button type="button" data-unstep="' + (step + 1) + '"' + (step < c.steps.length - 1 ? '' : ' disabled') + '>›</button></div>';
    from = shown; t0 = performance.now(); cancelAnimationFrame(raf); raf = requestAnimationFrame(tick);
  }
  function frameCos() { if (cos) { cancelAnimationFrame(raf); raf = requestAnimationFrame(tick); } }
  function tick(now) {
    if (!cos) return;
    var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    var p = reduce ? 1 : Math.min(1, (now - t0) / 1100); p = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
    shown = from + (step - from) * p;
    draw(shown, now);
    raf = requestAnimationFrame(tick);
  }
  function lerp(a, b, t) { return a + (b - a) * Math.max(0, Math.min(1, t)); }
  function draw(s, now) {
    var cv = $('unCv'); if (!cv) return;
    var W = cv.clientWidth, H = cv.clientHeight, dpr = Math.min(2, window.devicePixelRatio || 1);
    if (cv.width !== Math.round(W * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    var x = cv.getContext('2d'); x.setTransform(dpr, 0, 0, dpr, 0, 0);
    var g = x.createRadialGradient(W / 2, H * 0.42, 10, W / 2, H * 0.42, Math.max(W, H) * 0.8);
    g.addColorStop(0, '#1c2448'); g.addColorStop(1, '#070a18'); x.fillStyle = g; x.fillRect(0, 0, W, H);
    var tw = (now || 0) / 1000;
    STARS.forEach(function (q) { x.globalAlpha = 0.35 + 0.35 * Math.sin(tw * 1.3 + q[3] * 9); x.fillStyle = '#cfd8ff'; x.beginPath(); x.arc(q[0] * W, q[1] * H, q[2] * 0.8, 0, 7); x.fill(); });
    x.globalAlpha = 1;
    var wd = wide(), aw = wd ? W - 420 : W, cx = aw / 2, cy = H * (wd ? 0.45 : 0.31), R = Math.min(aw * (wd ? 0.33 : 0.34), H * (wd ? 0.32 : 0.24));
    // how far through each step we are (0 to 1 for each transition)
    var given = lerp(0, 1, s - 0.0), judged = lerp(0, 1, s - 1), pent = lerp(0, 1, s - 2), all = lerp(0, 1, s - 3);
    // God at the centre
    var gl = x.createRadialGradient(cx, cy, 2, cx, cy, R * 0.32); gl.addColorStop(0, 'rgba(255,236,170,1)'); gl.addColorStop(0.4, 'rgba(240,200,90,.55)'); gl.addColorStop(1, 'rgba(240,200,90,0)');
    x.fillStyle = gl; x.beginPath(); x.arc(cx, cy, R * (0.32 + 0.06 * all), 0, 7); x.fill();
    // the council ring: blue, turning red when judged, fading at the end
    COUNCIL.forEach(function (a) {
      var px = cx + Math.cos(a) * R * 0.45, py = cy + Math.sin(a) * R * 0.45;
      var col = judged > 0 ? 'rgba(' + Math.round(lerp(120, 200, judged)) + ',' + Math.round(lerp(160, 70, judged)) + ',' + Math.round(lerp(255, 70, judged)) + ',' + (0.9 - 0.6 * all) + ')' : 'rgba(120,160,255,.9)';
      x.fillStyle = col; x.beginPath(); x.arc(px, py, 3.2, 0, 7); x.fill();
    });
    // the nations: lines to the council once given over; relit gold from Pentecost on
    NAT.forEach(function (n, k) {
      var px = cx + Math.cos(n.a) * R * n.rr * 1.25, py = cy + Math.sin(n.a) * R * n.rr * 1.25, isr = k === 52;
      var c = Math.floor(n.a / (Math.PI * 2) * 24) % 24, ca = COUNCIL[c], qx = cx + Math.cos(ca) * R * 0.45, qy = cy + Math.sin(ca) * R * 0.45;
      if (given > 0 && !isr) {
        x.strokeStyle = judged > 0 ? 'rgba(200,90,90,' + (0.25 * given * (1 - all)) + ')' : 'rgba(120,160,255,' + (0.22 * given * (1 - all)) + ')';
        x.lineWidth = 1; x.beginPath(); x.moveTo(px, py); x.lineTo(qx, qy); x.stroke();
      }
      if (isr && given > 0) { x.strokeStyle = 'rgba(240,200,90,' + (0.6 * given) + ')'; x.lineWidth = 1.5; x.beginPath(); x.moveTo(px, py); x.lineTo(cx, cy); x.stroke(); }
      var relit = isr ? 1 : Math.max(0, Math.min(1, pent * 2 - n.lit * 1.6)) * (1 - all) + all;
      var dimmed = isr ? 0 : given * (1 - relit);
      var r = 2.6 + 1.2 * relit;
      x.fillStyle = relit > 0.02 ? 'rgba(255,' + Math.round(lerp(255, 214, relit)) + ',' + Math.round(lerp(255, 120, relit)) + ',' + (0.6 + 0.4 * relit) + ')' : 'rgba(220,228,255,' + (0.9 - 0.55 * dimmed) + ')';
      x.beginPath(); x.arc(px, py, r, 0, 7); x.fill();
      if (relit > 0.5) { x.fillStyle = 'rgba(255,214,120,' + (0.18 * relit) + ')'; x.beginPath(); x.arc(px, py, r * 3, 0, 7); x.fill(); }
    });
    // labels
    x.font = '600 11px "IBM Plex Mono", monospace'; x.textAlign = 'center'; x.fillStyle = 'rgba(255,236,170,.9)';
    x.fillText('GOD MOST HIGH', cx, cy + R * 0.32 + 14);
    if (given > 0.3) { var ia = NAT[52].a, ix = cx + Math.cos(ia) * R * NAT[52].rr * 1.25, iy = cy + Math.sin(ia) * R * NAT[52].rr * 1.25; x.globalAlpha = given; x.fillText("THE LORD'S PORTION", ix, iy + 18); x.globalAlpha = 1; }
    x.fillStyle = 'rgba(170,195,255,' + (0.8 * (1 - all)) + ')'; x.fillText(judged > 0.5 ? 'THE RULERS JUDGED' : 'THE COUNCIL', cx, cy - R * 0.45 - 12);
  }

  // ----- on and off -----
  function set(want) {
    var w = wrap(); if (!w || typeof mapMain === 'undefined' || !mapMain) return;
    on = !!want;
    if (on) { try { if (window.MapTime && MapTime.on()) MapTime.set(false); } catch (e) {} }
    w.classList.toggle('un-on', on);
    var pn = $('unPanel');
    if (!pn) { pn = document.createElement('div'); pn.className = 'mtt-panel un-panel'; pn.id = 'unPanel'; w.appendChild(pn); }
    pn.hidden = !on;
    if (!on) { sel = null; closeCosmosQuiet(); clearMarks(); vis(false); try { renderMarkers(); } catch (e) {} try { mapChipsDraw(); } catch (e) {} return; }
    try { var c = $('mapCard'); if (c) c.hidden = true; var l = $('mapList'); if (l) l.hidden = true; mapMenuClose(); } catch (e) {}
    load().then(function () {
      if (!on) return;
      ensure(); vis(true); drawMarks(); drawPanel(); paint();
      try { if (wide()) mapMain.fitBounds([[26, 25], [49, 38.5]], { padding: pads(), duration: 800, maxZoom: 5.6 }); else mapMain.flyTo({ center: [35.9, 31.9], zoom: 6.5, padding: pads(), duration: 800 }); } catch (e) {}
      zcls();
      try { mapChipsDraw(); } catch (e) {}
    });
  }
  function closeCosmosQuiet() { if (cos) { cancelAnimationFrame(raf); cos.remove(); cos = null; window.removeEventListener('resize', frameCos); } }
  document.addEventListener('click', function (e) {
    var t = e.target; if (!t.closest || !on) return;
    var b;
    if ((b = t.closest('[data-unt]'))) { pick(b.dataset.unt, +b.dataset.uni); return; }
    if ((b = t.closest('[data-unx]'))) { pick(null); return; }
    if ((b = t.closest('[data-unmore]'))) { open = !open; drawPanel(); return; }
    if ((b = t.closest('[data-uncos]'))) { openCosmos(); return; }
    if ((b = t.closest('[data-unback]'))) { closeCosmos(); return; }
    if ((b = t.closest('[data-unstep]'))) { go(+b.dataset.unstep); return; }
  });
  document.addEventListener('keydown', function (e) {
    if (!on || !cos) return;
    if (e.key === 'Escape') closeCosmos();
    else if (e.key === 'ArrowRight') go(step + 1);
    else if (e.key === 'ArrowLeft') go(step - 1);
  });
  window.Unseen = { on: function () { return on; }, set: set, cosmos: function () { if (on) openCosmos(); } };
})();
