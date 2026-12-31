/* unseen.js — r378/r379: Map > Unseen. The gods and princes the Bible names over the nations, tinted on their lands, with the
 * spiritual places (Hermon, Bashan, Zion, Carmel, Caesarea Philippi...), and a Giants trail across the land. Zoom out and the
 * map fades into the heavens: the nations as stars around God's council, in seven steps (data/unseen.json, built by
 * build/unseen_build.py). "Every mention" lists load only when asked for (data/unseen-mentions.json).
 * Loaded by app.js only when Unseen is turned on. Uses the main map (mapMain). */
(function () {
  'use strict';
  var data = null, ment = null, on = false, marks = [], gmarks = [], sel = null, cos = null, full = false, step = 0, raf = 0, hidden = {};
  var mode = 'gods', gstep = 0, mOpen = false, actsT0 = 0, actsShown = -1;
  var PEEK = 4.0, FULLZ = 3.3, padWas = null;
  var HIDE = ['reg-fill', 'reg-line', 'reg-label', 'reg-label-s', 'reg-city', 'reg-citylab', 'story-casing', 'story-line', 'story-arrows', 'jr-casing', 'jr-line'];
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function wrap() { return document.querySelector('#screen-map .map-wrap'); }
  function wide() { var w = wrap(); return !!w && w.clientWidth >= 760; }
  function reduced() { return !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches); }
  function load() { return data ? Promise.resolve(data) : fetch('data/unseen.json').then(function (r) { return r.json(); }).then(function (j) { data = j; return j; }); }
  function title(n) { return n.toLowerCase().replace(/\b\w/g, function (c) { return c.toUpperCase(); }).replace(/\bAnd\b/g, 'and'); }
  var ICON = { mount: '▲', nt: '✦', idol: '◆', contest: '✸' };
  var GIANT = '<svg viewBox="0 0 12 16" width="9" height="12" aria-hidden="true"><circle cx="6" cy="2.4" r="2.1" fill="currentColor"/><path d="M3 5.6h6l-.6 5H7.3L7 16H5l-.3-5.4H3.6z" fill="currentColor"/></svg>';

  // ----- Bible references you can tap (open in Read) -----
  function bookOf(t) { var s = ''; try { s = Bk.slugOf(t); } catch (e) {} if (!s && /^psalms?$/i.test(t)) s = 'psalms'; return s; }
  function refHTML(r) {
    if (!r) return '';
    var out = [], book = '', re = null;
    try { re = Bk.splitRe(); } catch (e) {}
    String(r).split(';').forEach(function (seg) {
      seg = seg.trim(); if (!seg) return;
      var m = re && seg.match(re), rest = seg, lab = seg;
      if (m) { book = bookOf(m[1]); rest = m[2]; } else if (book) { lab = (Bk.short ? Bk.short(book) : book) + ' ' + seg; }
      var q = rest.match(/^(\d+)(?::(\d+))?/);
      if (!book || !q) { out.push(esc(lab)); return; }
      out.push('<button type="button" class="un-r" data-unref="1" data-b="' + book + '" data-c="' + q[1] + '" data-v="' + (q[2] || 1) + '">' + esc(lab.replace(/-/g, '\u2013')) + '</button>');
    });
    return '<span class="mtt-ref un-refs">' + out.join('; ') + '</span>';
  }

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
      if (!on || mode !== 'gods') return;
      var f = m.queryRenderedFeatures(e.point, { layers: ['un-fill'] });
      if (f.length) { var best = f.reduce(function (a, b) { return area(data.lands[b.properties.i]) < area(data.lands[a.properties.i]) ? b : a; }); pick('land', best.properties.i); }
      else if (sel) pick(null);
    });
    m.on('zoom', function () { zcls(); peek(); });
    m.on('zoomend', function () { zcls(); peek(); if (on && cos && !full && m.getZoom() < FULLZ + 0.1) setFull(true); });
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
  function clearMarks() { marks.concat(gmarks).forEach(function (mk) { mk.remove(); }); marks = []; gmarks = []; }
  function drawMarks() {
    clearMarks();
    data.lands.forEach(function (l, i) {
      var el = document.createElement('button'); el.type = 'button'; el.className = 'un-mk un-land'; el.style.setProperty('--c', l.c);
      el.innerHTML = '<b>' + esc(l.n) + '</b><small>' + esc(l.god) + '</small>';
      el.addEventListener('click', function (ev) { ev.stopPropagation(); if (mode === 'gods') pick('land', i); });
      var mk = new maplibregl.Marker({ element: el, anchor: 'center' }).setLngLat(l.lab).addTo(mapMain); mk._land = i; marks.push(mk);
    });
    data.places.forEach(function (p, i) {
      var el = document.createElement('button'); el.type = 'button'; el.className = 'un-mk un-pin k-' + p.k;
      el.setAttribute('aria-label', p.n + ', ' + p.s);
      el.innerHTML = '<i>' + (ICON[p.k] || '✦') + '</i><span><b>' + esc(p.n) + '</b><small>' + esc(p.s) + '</small></span>';
      el.addEventListener('click', function (ev) { ev.stopPropagation(); pick('place', i); });
      var mk = new maplibregl.Marker({ element: el, anchor: 'left' }).setLngLat(p.ll).addTo(mapMain); mk._place = i; marks.push(mk);
    });
    // the giants' places: one pin per place, tagged with every step that names it
    var seen = {};
    data.giants.steps.forEach(function (st, k) {
      st.p.forEach(function (p) {
        if (seen[p.n]) { seen[p.n]._steps.push(k); return; }
        var el = document.createElement('button'); el.type = 'button'; el.className = 'un-mk un-pin un-gp';
        el.innerHTML = '<i>' + GIANT + '</i><span><b>' + esc(p.n) + '</b></span>';
        el.addEventListener('click', function (ev) { ev.stopPropagation(); var s = mk._steps, at = s.indexOf(gstep); goGiant(s[at >= 0 ? (at + 1) % s.length : 0]); });
        var mk = new maplibregl.Marker({ element: el, anchor: 'left' }).setLngLat(p.ll).addTo(mapMain); mk._steps = [k]; seen[p.n] = mk; gmarks.push(mk);
      });
    });
  }
  function paint() {
    var m = mapMain, li = mode === 'gods' && sel && sel.t === 'land' ? sel.i : -1;
    if (m.getLayer('un-fill')) m.setPaintProperty('un-fill', 'fill-opacity', mode === 'giants' ? 0.14 : li >= 0 ? ['case', ['==', ['get', 'i'], li], 0.48, 0.12] : 0.28);
    marks.forEach(function (mk) {
      var el = mk.getElement(), s = mode === 'gods' && sel && ((sel.t === 'land' && mk._land === sel.i) || (sel.t === 'place' && mk._place === sel.i));
      el.classList.toggle('sel', !!s); el.classList.toggle('dim', mode === 'gods' && !!sel && !s);
    });
    gmarks.forEach(function (mk) { var s = mk._steps.indexOf(gstep) >= 0; mk.getElement().classList.toggle('sel', s); mk.getElement().classList.toggle('dim', !s); });
    var w = wrap(); if (w) w.classList.toggle('un-gi', mode === 'giants');
  }

  // ----- the panel -----
  function card() {
    if (!sel) return '<p class="mtt-hint">Tap a land or a place to read what the Bible says.</p>';
    var o = sel.t === 'land' ? data.lands[sel.i] : data.places[sel.i];
    return '<div class="mtt-sel un-sel" style="--c:' + (o.c || '#6a5a8a') + '"><div class="mtt-selh"><p class="mtt-rl">' + (sel.t === 'land' ? 'Over the land' : 'Place') + '</p><button type="button" class="mtt-x" data-unx="1" aria-label="Clear">&times;</button></div>' +
      '<p class="mtt-rh">' + esc(sel.t === 'land' ? title(o.n) : o.n) + '</p><p class="mtt-rs">' + esc(sel.t === 'land' ? o.god : o.s) + '</p>' +
      '<p class="mtt-rd">' + esc(o.d) + '</p>' + (o.v ? '<p class="un-view"><b>Another reading.</b> ' + esc(o.v) + '</p>' : '') + refHTML(o.r) +
      (sel.t === 'land' && o.mc ? '<button type="button" class="un-mb" data-unment="1" aria-expanded="' + mOpen + '">' + (mOpen ? 'Hide' : 'Every mention of ' + esc(o.ml)) + ' <em>' + o.mc + '</em><i>' + (mOpen ? '▴' : '▾') + '</i></button><div class="un-ml" id="unMl">' + (mOpen ? mentList() : '') + '</div>' : '') +
      '</div>';
  }
  function mentList() {
    if (!ment) return '<p class="un-mw">Loading…</p>';
    var o = data.lands[sel.i], L = ment[o.n]; if (!L) return '';
    return (L.note ? '<p class="un-mn">' + esc(L.note) + '</p>' : '') + L.v.map(function (x) {
      return '<button type="button" class="un-mi" data-unref="1" data-b="' + x[0] + '" data-c="' + x[1] + '" data-v="' + x[2] + '"><b>' + esc((Bk.short ? Bk.short(x[0]) : x[0]) + ' ' + x[1] + ':' + x[2]) + '</b><span>' + esc(x[3]) + '</span></button>';
    }).join('');
  }
  function toggleMent() {
    mOpen = !mOpen;
    var s = $('unSel'); if (s) s.innerHTML = card();
    if (mOpen && !ment) fetch('data/unseen-mentions.json').then(function (r) { return r.json(); }).then(function (j) { ment = j; var l = $('unMl'); if (l && mOpen) l.innerHTML = mentList(); }).catch(function () { var l = $('unMl'); if (l) l.innerHTML = '<p class="un-mw">Could not load the list. Check your connection.</p>'; });
  }
  function giantCard() {
    var G = data.giants, st = G.steps[gstep];
    return '<div class="un-gc"><p class="un-gk">' + (gstep + 1) + ' of ' + G.steps.length + '</p><p class="mtt-rh">' + esc(st.t) + '</p>' +
      '<p class="mtt-rd">' + esc(st.d) + '</p>' + (st.v ? '<p class="un-view"><b>Another reading.</b> ' + esc(st.v) + '</p>' : '') + refHTML(st.r) +
      '<div class="un-gnav"><button type="button" data-ungs="' + (gstep - 1) + '"' + (gstep ? '' : ' disabled') + ' aria-label="Back">‹</button><button type="button" data-ungs="' + (gstep + 1) + '"' + (gstep < G.steps.length - 1 ? '' : ' disabled') + ' aria-label="Next">Next ›</button></div></div>';
  }
  var open = false;
  function drawPanel() {
    var pn = $('unPanel'); if (!pn) return;
    var seg = '<div class="un-seg" role="tablist"><button type="button" role="tab" data-unmode="gods" aria-selected="' + (mode === 'gods') + '"' + (mode === 'gods' ? ' class="on"' : '') + '>gods</button><button type="button" role="tab" data-unmode="giants" aria-selected="' + (mode === 'giants') + '"' + (mode === 'giants' ? ' class="on"' : '') + '>' + GIANT + ' giants</button></div>';
    var head = '<div class="mtt-ph"><div><p class="mtt-pd">The unseen realm</p><h3>' + (mode === 'gods' ? 'Gods of the nations' : 'The giants') + '</h3></div><button type="button" class="mtt-more" data-unmore="1">' + (open ? 'Less' : 'More') + '</button></div>';
    if (mode === 'giants') {
      var G = data.giants;
      pn.innerHTML = head + seg + '<p class="mtt-is">' + esc(G.intro) + '</p><div id="unSel">' + giantCard() + '</div>' +
        '<div class="mtt-gs"><div class="mtt-g"><p class="mtt-gl">The trail</p><div class="mtt-its">' + G.steps.map(function (s, k) {
          return '<button type="button" class="mtt-it' + (k === gstep ? ' on' : '') + '" data-ungs="' + k + '"><i class="un-ic un-gn">' + (k + 1) + '</i><span><b>' + esc(s.t) + '</b><small>' + esc(s.p.map(function (p) { return p.n; }).join(' · ')) + '</small></span></button>';
        }).join('') + '</div></div></div><p class="mtt-note">' + esc(data.credit) + '</p>';
    } else {
      var it = function (t, i, o) {
        var s = sel && sel.t === t && sel.i === i;
        return '<button type="button" class="mtt-it' + (s ? ' on' : '') + '" data-unt="' + t + '" data-uni="' + i + '">' +
          (t === 'land' ? '<i class="mtt-sw" style="background:' + o.c + '"></i>' : '<i class="un-ic k-' + o.k + '">' + (ICON[o.k] || '✦') + '</i>') +
          '<span><b>' + esc(t === 'land' ? title(o.n) : o.n) + '</b><small>' + esc(t === 'land' ? o.god : o.s) + '</small></span></button>';
      };
      pn.innerHTML = head + seg +
        '<p class="mtt-is">The Bible names the gods each nation served, and Daniel speaks of princes over Persia and Greece. Israel is "the LORD\'s portion."</p>' +
        '<button type="button" class="un-up" data-uncos="1">✦ See it from above</button>' +
        '<div id="unSel">' + card() + '</div>' +
        '<div class="mtt-gs"><div class="mtt-g"><p class="mtt-gl">The nations and their gods</p><div class="mtt-its">' + data.lands.map(function (l, i) { return it('land', i, l); }).join('') + '</div></div>' +
        '<div class="mtt-g"><p class="mtt-gl">Places in the battle</p><div class="mtt-its">' + data.places.map(function (p, i) { return it('place', i, p); }).join('') + '</div></div></div>' +
        '<p class="mtt-note">' + esc(data.credit) + '</p>';
    }
    pn.classList.toggle('open', open);
  }
  function pick(t, i) {
    sel = t == null || (sel && sel.t === t && sel.i === i) ? null : { t: t, i: i };
    mOpen = false;
    paint(); drawPanel();
    var pn = $('unPanel'); if (pn) pn.scrollTop = 0;
    if (!sel) return;
    try {
      var c = sel.t === 'land' ? data.lands[sel.i].lab : data.places[sel.i].ll, q = mapMain.project(c), cv = mapMain.getCanvas();
      var pad = pads();
      if (q.x < pad.left || q.x > cv.clientWidth - pad.right || q.y < pad.top || q.y > cv.clientHeight - pad.bottom) mapMain.easeTo({ center: c, padding: pad, duration: 700 });
    } catch (e) {}
  }
  function setMode(md) {
    if (md === mode) return;
    mode = md; sel = null; mOpen = false;
    paint(); drawPanel();
    var pn = $('unPanel'); if (pn) pn.scrollTop = 0;
    if (mode === 'giants') goGiant(gstep, true); else homeView(700);
  }
  function goGiant(k, force) {
    var G = data.giants; k = Math.max(0, Math.min(G.steps.length - 1, k));
    if (k === gstep && !force && mode === 'giants') return;
    gstep = k; if (mode !== 'giants') { mode = 'giants'; sel = null; }
    paint(); drawPanel();
    var st = G.steps[k], ll = st.p.map(function (p) { return p.ll; });
    try {
      if (ll.length === 1) mapMain.flyTo({ center: ll[0], zoom: st.z || 8, padding: pads(), duration: reduced() ? 0 : 1100 });
      else {
        var b = [[180, 90], [-180, -90]]; ll.forEach(function (q) { b[0][0] = Math.min(b[0][0], q[0]); b[0][1] = Math.min(b[0][1], q[1]); b[1][0] = Math.max(b[1][0], q[0]); b[1][1] = Math.max(b[1][1], q[1]); });
        mapMain.fitBounds(b, { padding: pads(), maxZoom: 8.6, duration: reduced() ? 0 : 1100 });
      }
    } catch (e) {}
  }
  function pads() {
    var pn = $('unPanel'), W = wide(), w = wrap(), H = w ? w.clientHeight : 600;
    if (W) return { top: 70, left: 30, bottom: 110, right: (pn ? pn.offsetWidth + 24 : 0) + 40 };
    return { top: 70, left: 30, bottom: Math.min((pn ? pn.offsetHeight : 0) + 120, H * 0.6), right: 70 };
  }
  function homeView(dur) {
    try { if (wide()) { var cam = mapMain.cameraFor ? mapMain.cameraFor([[28, 26], [48, 38]], pads(), 5.6) : null; if (cam) mapMain.easeTo({ center: cam.center, zoom: Math.max(cam.zoom, PEEK + 0.4), padding: { top: 0, bottom: 0, left: 0, right: 0 }, duration: dur }); else mapMain.fitBounds([[28, 26], [48, 38]], { padding: pads(), maxZoom: 5.6, duration: dur }); } else mapMain.flyTo({ center: [35.9, 31.9], zoom: 6.5, padding: pads(), duration: dur }); } catch (e) {}
  }

  // ----- the heavens: ten steps, faded in as you zoom out (r389: drawn as the council above the nations) -----
  var STARS = null, ACTS = null, CL = [];
  function seed() {
    var s = 7, r = function () { s = (s * 16807) % 2147483647; return s / 2147483647; };
    STARS = []; for (var k = 0; k < 220; k++) STARS.push([r(), r(), r() * 1.2 + 0.2, r()]);
    // nine nations along the earth (the middle one becomes Israel), seven people each: about seventy
    CL = []; for (k = 0; k < 9; k++) CL.push({ x: 100 + k * 100, y: 392 });
    // each place in Acts goes to the nation on its side of Jerusalem (west to the left)
    ACTS = (data.cosmos.acts || []).map(function (p, i) {
      if (p.a == null) return { n: p.n, r: p.r, i: 4 };
      var dx = Math.cos(p.a), want = 500 + dx * 420, best = 0, bd = 1e9;
      CL.forEach(function (c, k) { if (k === 4) return; var d = Math.abs(c.x - want) + (i % 2) * 30; if (d < bd) { bd = d; best = k; } });
      return { n: p.n, r: p.r, i: best };
    });
  }
  function stepIdx(flag) { var st = data.cosmos.steps; for (var k = 0; k < st.length; k++) if (st[k][flag]) return k; return -1; }
  function makeCos() {
    if (cos) return;
    if (!STARS) seed();
    cos = document.createElement('div'); cos.className = 'un-cos peek'; cos.id = 'unCos'; cos.style.opacity = '0';
    var c = data.cosmos;
    cos.innerHTML = '<canvas id="unCv"></canvas><button type="button" class="un-back" data-unback="1">‹ Back to the map</button>' +
      '<div class="un-card" id="unCard"></div><div class="un-steps" role="tablist">' + c.steps.map(function (s, k) { return '<button type="button" role="tab" data-unstep="' + k + '"><em>' + (k + 1) + '</em><span><b>' + esc(s.t) + '</b>' + (s.sr ? '<small>' + esc(s.sr) + '</small>' : '') + '</span></button>'; }).join('') + '</div>';
    wrap().appendChild(cos);
    full = false; step = 0; shown = 0; from = 0;
    go(0, true);
    window.addEventListener('resize', frameCos);
  }
  function setFull(f) {
    if (!cos) return;
    full = f; cos.classList.toggle('peek', !f);
    if (f) { cos.style.opacity = '1'; var b = cos.querySelector('.un-steps .on'); if (b) b.focus({ preventScroll: true }); }
  }
  // the overlay follows the zoom between PEEK (map) and FULLZ (heavens)
  function peek() {
    if (!on || mode !== 'gods' || !data) return;
    var z = mapMain.getZoom();
    if (full) return;
    if (z < PEEK) { makeCos(); var t = Math.max(0, Math.min(1, (PEEK - z) / (PEEK - FULLZ))); cos.style.opacity = String(t * t * (3 - 2 * t)); }
    else if (cos) removeCos();
  }
  function openCosmos() {
    if (full) return;
    if (reduced() || mapMain.getZoom() < PEEK) { makeCos(); setFull(true); return; }
    makeCos();
    mapMain.easeTo({ center: [35.5, 32], zoom: FULLZ - 0.05, duration: 1500, padding: { top: 0, left: 0, right: 0, bottom: 0 } });
  }
  function closeCosmos() {
    if (!cos) return;
    if (reduced()) { removeCos(); homeView(0); return; }
    full = false; cos.classList.add('peek');
    homeView(1300);
    setTimeout(function () { if (cos && !full && mapMain.getZoom() >= PEEK - 0.05) removeCos(); }, 1500);
  }
  function removeCos() { if (!cos) return; cancelAnimationFrame(raf); cos.remove(); cos = null; full = false; window.removeEventListener('resize', frameCos); }
  var shown = 0, from = 0, t0 = 0;
  function go(k, quiet) {
    var c = data.cosmos; step = Math.max(0, Math.min(c.steps.length - 1, k));
    cos.querySelectorAll('.un-steps [data-unstep]').forEach(function (b, i) { b.classList.toggle('on', i === step); b.setAttribute('aria-selected', String(i === step)); if (i === step && !quiet) try { b.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' }); } catch (e) {} });
    var s = c.steps[step];
    $('unCard').innerHTML = '<p class="un-k">' + (step + 1) + ' of ' + c.steps.length + '</p><h3>' + esc(s.t) + '</h3><p>' + esc(s.d) + '</p>' + refHTML(s.r) +
      (s.acts ? '<p class="un-acts" id="unActs"></p><button type="button" class="un-replay" data-unreplay="1">↻ Replay</button>' : '') +
      (s.giants ? '<button type="button" class="un-tog" data-ungiants="1">Follow the giants on the map ›</button>' : '') +
      (step === 0 ? '<p class="un-intro">' + esc(c.intro) + '</p>' : '') +
      '<details class="un-views"><summary>Other views</summary>' + c.views.map(function (v) { return '<p>' + esc(v) + '</p>'; }).join('') + '</details>' +
      '<div class="un-nav"><button type="button" data-unstep="' + (step - 1) + '"' + (step ? '' : ' disabled') + ' aria-label="Back">‹</button><button type="button" data-unstep="' + (step + 1) + '"' + (step < c.steps.length - 1 ? '' : ' disabled') + ' aria-label="Next">›</button></div>';
    if (s.acts) { actsT0 = performance.now() + 700; actsShown = -1; }
    from = shown; t0 = performance.now(); cancelAnimationFrame(raf); raf = requestAnimationFrame(tick);
  }
  function frameCos() { if (cos) { cancelAnimationFrame(raf); raf = requestAnimationFrame(tick); } }
  function tick(now) {
    if (!cos) return;
    var p = reduced() ? 1 : Math.min(1, (now - t0) / 1100); p = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
    shown = from + (step - from) * p;
    draw(shown, now);
    raf = requestAnimationFrame(tick);
  }
  function lerp(a, b, t) { return a + (b - a) * Math.max(0, Math.min(1, t)); }
  var ACT_GAP = 650;
  function actsLit(now) {   // how many of the Acts places are lit (fractional while one fades in)
    var ai = stepIdx('acts'); if (ai < 0) return 0;
    if (step > ai) return ACTS.length;
    if (step < ai) return 0;
    if (reduced()) return ACTS.length;
    return Math.max(0, Math.min(ACTS.length, (now - actsT0) / ACT_GAP + 1));
  }
  function draw(s, now) {
    var cv = $('unCv'); if (!cv) return;
    var W = cv.clientWidth, H = cv.clientHeight, dpr = Math.min(2, window.devicePixelRatio || 1);
    if (cv.width !== Math.round(W * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    var x = cv.getContext('2d'); x.setTransform(dpr, 0, 0, dpr, 0, 0);
    var g = x.createRadialGradient(W / 2, H * 0.3, 10, W / 2, H * 0.3, Math.max(W, H) * 0.9);
    g.addColorStop(0, '#16224a'); g.addColorStop(1, '#060a1a'); x.fillStyle = g; x.fillRect(0, 0, W, H);
    var tw = (now || 0) / 1000;
    STARS.forEach(function (q) { x.globalAlpha = 0.3 + 0.3 * Math.sin(tw * 1.3 + q[3] * 9); x.fillStyle = '#cfd8ff'; x.beginPath(); x.arc(q[0] * W, q[1] * H, q[2] * 0.75, 0, 7); x.fill(); });
    x.globalAlpha = 1;
    // the drawing area: between the timeline and the card on a computer; above the card on a phone
    var wd = wide(), ax = wd ? 214 : 6, aw = wd ? W - 214 - 380 : W - 12, ay = wd ? 24 : 50, ah = wd ? H - 48 : Math.max(220, H * 0.5 - 62);
    var sx = aw / 1000, sy = Math.min(ah / 600, sx * 1.7), sc = Math.min(sx, sy) * (wd ? 1.08 : 1), ox = ax, oy = ay + (ah - 600 * sy) / 2;
    var X = function (v) { return ox + v * sx; }, Y = function (v) { return oy + v * sy; };
    function pk(k) { return Math.max(0, Math.min(1, s - k + 1)); }
    var eden = pk(1), fall = pk(2), babel = pk(3), isr = pk(4), pri = pk(5), jud = pk(6), vic = pk(7), pent = pk(8), newc = pk(9);
    var GOLD = '255,211,107', BLUE = '143,180,255', RED = '255,96,96';
    function col(c, a) { return 'rgba(' + c + ',' + a + ')'; }
    function mix(c1, c2, t) { var a = c1.split(','), b = c2.split(','); return a.map(function (v, i) { return Math.round(+v + (b[i] - v) * t); }).join(','); }
    function glow(c, b) { x.shadowColor = 'rgba(' + c + ',.85)'; x.shadowBlur = b * sc; }
    function noglow() { x.shadowBlur = 0; }
    function dot(px, py, r, c, a) { if (a <= 0.01) return; x.globalAlpha = a; glow(c, 14); x.fillStyle = col(c, 1); x.beginPath(); x.arc(X(px), Y(py), r * sc, 0, 7); x.fill(); noglow(); x.globalAlpha = 1; }
    function line(pts, c, a, w, dash) {
      if (a <= 0.01) return; x.globalAlpha = a; x.strokeStyle = col(c, 1); x.lineWidth = (w || 1.6) * sc; x.setLineDash(dash ? dash.map(function (d) { return d * sc; }) : []);
      x.beginPath(); x.moveTo(X(pts[0]), Y(pts[1]));
      if (pts.length === 4) x.lineTo(X(pts[2]), Y(pts[3])); else x.bezierCurveTo(X(pts[2]), Y(pts[3]), X(pts[4]), Y(pts[5]), X(pts[6]), Y(pts[7]));
      x.stroke(); x.setLineDash([]); x.globalAlpha = 1;
    }
    function branch(x1, y1, x2, y2, c, a, w) { var my = (y1 + y2) / 2; line([x1, y1, x1, my, x2, my, x2, y2], c, a, w); }
    function pill(px, py, txt, c, a, opt) {
      if (a <= 0.01) return; opt = opt || {};
      var fs = (opt.fs || 18) * sc; x.font = (opt.it ? 'italic ' : '') + '500 ' + fs + 'px Literata, Georgia, serif';
      var tw2 = x.measureText(txt).width, pw = tw2 + 30 * sc, ph = fs * 1.9;
      x.globalAlpha = a; glow(c, opt.glow == null ? 12 : opt.glow);
      x.fillStyle = opt.bg || 'rgba(14,20,44,.92)'; x.strokeStyle = col(c, 1); x.lineWidth = 1.6 * sc;
      x.beginPath(); if (x.roundRect) x.roundRect(X(px) - pw / 2, Y(py) - ph / 2, pw, ph, ph / 2); else x.rect(X(px) - pw / 2, Y(py) - ph / 2, pw, ph);
      x.fill(); noglow(); x.stroke();
      x.fillStyle = opt.tc || '#ffe9b0'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(txt, X(px), Y(py) + 1 * sc);
      x.globalAlpha = 1;
    }
    function caps(px, py, txt, c, a, fs) { if (a <= 0.01) return; x.globalAlpha = a; x.font = '600 ' + (fs || 11) * sc + 'px "IBM Plex Mono", monospace'; x.fillStyle = col(c, 1); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(txt.split('').join(String.fromCharCode(8202)), X(px), Y(py)); x.globalAlpha = 1; }
    function crown(px, py, r, c, a) {
      if (a <= 0.01) return; x.globalAlpha = a; glow(c, 16);
      x.fillStyle = 'rgba(30,14,18,.9)'; x.strokeStyle = col(c, 1); x.lineWidth = 1.6 * sc; x.beginPath(); x.arc(X(px), Y(py), r * sc, 0, 7); x.fill(); x.stroke(); noglow();
      var k = r * 0.5; x.fillStyle = col(c, 1); x.beginPath();
      x.moveTo(X(px - k), Y(py + k * 0.6)); x.lineTo(X(px - k), Y(py - k * 0.4)); x.lineTo(X(px - k * 0.5), Y(py)); x.lineTo(X(px), Y(py - k * 0.7)); x.lineTo(X(px + k * 0.5), Y(py)); x.lineTo(X(px + k), Y(py - k * 0.4)); x.lineTo(X(px + k), Y(py + k * 0.6)); x.closePath(); x.fill();
      x.globalAlpha = 1;
    }
    var lit = actsLit(now || 0), litBy = {};
    ACTS.forEach(function (p, k) { var t = Math.max(0, Math.min(1, lit - k)); litBy[p.i] = Math.max(litBy[p.i] || 0, t); });
    // the earth
    var eg = Math.max(newc, 0), rim = mix(BLUE, GOLD, eg);
    var E = 528; x.save(); x.beginPath(); x.rect(0, 0, W, Y(612)); x.clip(); x.beginPath(); x.ellipse(X(500), Y(E + 1500), 1500 * sx, 1500 * sy, 0, 0, 7);
    var ef = x.createLinearGradient(0, Y(E), 0, Y(612)); ef.addColorStop(0, 'rgba(' + mix('40,70,130', '120,100,50', eg) + ',.55)'); ef.addColorStop(1, 'rgba(8,14,32,0)');
    x.fillStyle = ef; x.fill(); glow(rim, 22); var rf = x.createLinearGradient(0, Y(E), 0, Y(612)); rf.addColorStop(0, col(rim, 0.95)); rf.addColorStop(0.55, col(rim, 0.5)); rf.addColorStop(1, col(rim, 0)); x.strokeStyle = rf; x.lineWidth = 2 * sc; x.stroke(); noglow(); x.restore();
    // the prison below the earth (Genesis 6; 2 Peter 2:4; Jude 6)
    var pa = fall * (1 - 0.6 * vic) * (1 - newc);
    if (pa > 0.01) { var pg = x.createRadialGradient(X(500), Y(582), 2, X(500), Y(582), 90 * sc); pg.addColorStop(0, col(RED, 0.45 * pa)); pg.addColorStop(1, col(RED, 0)); x.fillStyle = pg; x.fillRect(X(380), Y(E + 4), 240 * sx, 90 * sy); pill(500, 582, 'PRISON', RED, pa, { fs: 12, tc: '#ffb3b3' }); }
    // Yahweh
    var yg = 0.85 + 0.15 * Math.sin(tw * 1.6);
    var rg = x.createRadialGradient(X(500), Y(62), 4, X(500), Y(62), 150 * sc); rg.addColorStop(0, col(GOLD, 0.55 * yg)); rg.addColorStop(1, col(GOLD, 0)); x.fillStyle = rg; x.fillRect(X(330), Y(-60), 340 * sx, 260 * sy);
    x.save(); glow(GOLD, 26); x.fillStyle = 'rgba(30,24,10,.92)'; x.strokeStyle = col(GOLD, 1); x.lineWidth = 2.2 * sc;
    var dh = 48 * sc, dcx = X(500), dcy = Y(62); x.beginPath(); x.moveTo(dcx, dcy - dh); x.lineTo(dcx + dh * 1.15, dcy); x.lineTo(dcx, dcy + dh); x.lineTo(dcx - dh * 1.15, dcy); x.closePath(); x.fill(); x.stroke(); x.restore();
    x.font = '600 ' + 17 * sc + 'px Literata, Georgia, serif'; x.fillStyle = '#ffe9b0'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('YAHWEH', X(500), Y(63));
    x.globalAlpha = 0.9; x.strokeStyle = col(GOLD, 1); x.lineWidth = 2 * sc; x.beginPath(); x.moveTo(dcx, dcy + dh); x.lineTo(dcx, Y(150) - 16 * sc); x.stroke(); x.globalAlpha = 1;
    // the council ring
    for (var k = 0; k < 12; k++) { var an = k / 12 * Math.PI * 2 + tw * 0.08; dot(500 + Math.cos(an) * 250, 150 + Math.sin(an) * 26, 4.2, GOLD, 0.95); }
    x.globalAlpha = 0.25; x.strokeStyle = col(GOLD, 1); x.lineWidth = 1 * sc; x.beginPath(); x.ellipse(X(500), Y(150), 250 * sx, 26 * sy, 0, 0, 7); x.stroke(); x.globalAlpha = 1;
    pill(500, 150, 'Divine Council', GOLD, 1);
    // the sons of God
    var SX = [180, 260, 340, 420, 500, 580, 660, 740, 820], SY = 250;
    x.globalAlpha = 0.6; x.strokeStyle = col(GOLD, 1); x.lineWidth = 1.2 * sc; x.setLineDash([6 * sc, 6 * sc]); x.beginPath(); if (x.roundRect) x.roundRect(X(140), Y(220), 720 * sx, 70 * sy, 35 * sc); x.stroke(); x.setLineDash([]); x.globalAlpha = 1;
    x.font = 'italic 500 ' + 16 * sc + 'px Literata, Georgia, serif'; x.fillStyle = '#ffe9b0'; x.textAlign = 'center'; x.fillText('sons of God', X(500), Y(276));
    SX.forEach(function (sx, i) {
      var c = GOLD, a = 1;
      if (i === 8) { c = mix(GOLD, RED, eden); }                                   // the rebel in Eden
      if (i !== 4 && i !== 8) { c = mix(GOLD, RED, jud); a = 1 - 0.7 * vic; }        // the rulers judged, then disarmed
      if (i === 8) a = 1 - 0.7 * vic;
      if ((i === 2 || i === 6) && pri > 0) c = mix(c, RED, pri);
      branch(500, 169, sx, 244, mix(GOLD, c, 0.6), 0.55 * a, 1.3);
      dot(sx, 247, 6.5, c, a);
      // allotted to the nations at Babel (the middle one stays with Israel)
      if (i !== 4) { var cl = CL[i], lc = mix(BLUE, RED, jud); branch(sx, 254, cl.x, cl.y - 12, lc, 0.5 * babel * (1 - 0.75 * vic), 1.3); }
    });
    // Eden and the rebel
    if (eden > 0.01) {
      var ea = eden * (1 - fall * 0.7);
      x.globalAlpha = ea; glow(GOLD, 14); x.fillStyle = col(GOLD, 1);
      x.beginPath(); x.arc(X(905), Y(92), 22 * sc, 0, 7); x.arc(X(885), Y(102), 16 * sc, 0, 7); x.arc(X(925), Y(102), 16 * sc, 0, 7); x.fill(); x.fillRect(X(905) - 4 * sc, Y(105), 8 * sc, 30 * sc); noglow(); x.globalAlpha = 1;
      caps(905, 150, 'EDEN', GOLD, ea, 12);
      var t = Math.min(1, eden * 1.4); line([820, 247, 860, 200, 880, 180, 900, 140 + (1 - t) * 100], RED, ea * t, 2, [6, 5]);
      pill(820, 205, 'the rebel', RED, eden * (1 - fall), { fs: 12, tc: '#ffc2c2', glow: 6 });
    }
    // Genesis 6: some leave their place for the earth, and are held for judgment
    var FX = [400, 450, 500, 550, 600];
    FX.forEach(function (fx, i) {
      if (fall <= 0.01) return;
      var t1 = Math.min(1, fall * 1.6), t2 = Math.max(0, fall * 1.6 - 0.6);
      var px = 500 + (fx - 500) * t1, py = 262 + 70 * t1 + 250 * t2 + (babel > 0 ? 0 : 0);
      if (s >= 3) py = 582;
      dot(px, Math.min(py, 582), 6, RED, (s >= 3 ? 0.5 : 0.95) * (1 - newc));
      if (t1 > 0 && s < 3) line([500, 262, px, py - 10], RED, 0.6 * (1 - t2), 1.4, [4, 4]);
    });
    caps(500, 335, 'GENESIS 6:1-4', RED, fall * (1 - babel) * 0.9, 11);
    // Babel: the tower, and the nations given their boundaries
    if (babel > 0.01) {
      var ba = babel * (1 - isr);
      x.globalAlpha = ba; glow(GOLD, 18); x.fillStyle = 'rgba(60,46,20,.95)'; x.strokeStyle = col(GOLD, 0.9); x.lineWidth = 1.4 * sc;
      for (var t = 0; t < 4; t++) { var bw = 120 - t * 26, by = E - 14 - t * 16; x.beginPath(); x.rect(X(500 - bw / 2), Y(by), bw * sx, 16 * sy); x.fill(); x.stroke(); }
      noglow(); x.globalAlpha = 1; caps(592, E - 22, 'BABEL', GOLD, ba, 12);
    }
    CL.forEach(function (c, i) {
      var a = i === 4 ? isr : babel; if (a <= 0.01) return;
      var tc = i === 4 ? GOLD : BLUE;
      var l = litBy[i] || 0; if (pent > 0.5 || newc > 0) tc = mix(tc, GOLD, Math.max(l, newc));
      if (i !== 4) tc = mix(tc, BLUE, 0);
      dot(c.x, c.y - 12, 4.5, tc, a);
      for (var k2 = 0; k2 < 7; k2++) { var row = k2 < 3 ? 0 : 1, kk = row ? k2 - 3 : k2, n = row ? 4 : 3, px2 = c.x + (kk - (n - 1) / 2) * 14, py2 = c.y + 8 + row * 13; branch(c.x, c.y - 8, px2, py2 - 3, tc, 0.35 * a, 1); dot(px2, py2, 3, tc, a * 0.95); }
    });
    caps(150, 442, '~70 NATIONS', BLUE, babel * (1 - pent) * 0.9, 11);
    // Israel, the LORD's portion
    if (isr > 0.01) {
      line([500, 169, 500, 362], GOLD, isr * 0.9, 2.2);
      crown(500, 370, 14, GOLD, isr);
      pill(500, 432, 'Israel', GOLD, isr * (1 - pent * 0.3), { fs: 13 });
      caps(500, 455, "THE LORD'S PORTION", GOLD, isr * (1 - pri), 10);
    }
    // the princes of Daniel 10
    if (pri > 0.01) {
      var pa2 = pri * (1 - vic * 0.6);
      crown(340, 247, 11, RED, pa2); crown(660, 247, 11, RED, pa2); crown(500, 247, 11, GOLD, pri);
      pill(340, 205, 'Prince of Greece', RED, pa2 * (1 - jud), { fs: 11, tc: '#ffc2c2', glow: 6 });
      pill(660, 205, 'Prince of Persia', RED, pa2 * (1 - jud), { fs: 11, tc: '#ffc2c2', glow: 6 });
      pill(500, 205, 'Michael', GOLD, pri * (1 - jud), { fs: 11, glow: 6 });
      caps(300, 440, 'GREECE', BLUE, pri * (1 - jud), 10); caps(700, 440, 'PERSIA', BLUE, pri * (1 - jud), 10);
    }
    // Psalm 82: the rulers judged
    if (jud > 0.01) {
      var ja = jud * (1 - vic);
      x.globalAlpha = ja * 0.8; x.strokeStyle = col(RED, 1); x.lineWidth = 1.4 * sc; x.setLineDash([5 * sc, 5 * sc]); x.beginPath(); if (x.roundRect) x.roundRect(X(150), Y(300), 700 * sx, 40 * sy, 20 * sc); x.stroke(); x.setLineDash([]); x.globalAlpha = 1;
      caps(500, 320, 'PSALM 82 · THE RULERS JUDGED', RED, ja, 11);
    }
    // the cross: Christ's victory over the powers
    if (vic > 0.01) {
      var va = vic * (1 - pent * 0.5);
      var vg = x.createRadialGradient(X(500), Y(318), 2, X(500), Y(318), 70 * sc); vg.addColorStop(0, col(GOLD, 0.7 * va)); vg.addColorStop(1, col(GOLD, 0)); x.fillStyle = vg; x.fillRect(X(420), Y(240), 160 * sx, 160 * sy);
      x.globalAlpha = va; glow(GOLD, 18); x.fillStyle = col(GOLD, 1);
      x.fillRect(X(500) - 4 * sc, Y(318) - 22 * sc, 8 * sc, 44 * sc); x.fillRect(X(500) - 18 * sc, Y(318) - 12 * sc, 36 * sc, 8 * sc); noglow(); x.globalAlpha = 1;
      caps(500, 352, "CHRIST'S VICTORY", GOLD, vic * (1 - pent), 11);
    }
    // Pentecost: from Jerusalem out to the nations
    if (pent > 0.01) {
      var fl = 0.8 + 0.2 * Math.sin(tw * 6);
      x.globalAlpha = pent; glow('255,140,60', 18); x.fillStyle = 'rgba(255,170,80,' + fl + ')';
      x.beginPath(); x.moveTo(X(500), Y(372)); x.bezierCurveTo(X(486), Y(388), X(490), Y(402), X(500), Y(406)); x.bezierCurveTo(X(510), Y(402), X(514), Y(388), X(500), Y(372)); x.fill(); noglow(); x.globalAlpha = 1;
      ACTS.forEach(function (p, k) {
        var t = Math.max(0, Math.min(1, lit - k)) * (1 - newc); if (t <= 0 || p.i === 4) return;
        var c = CL[p.i], mx = (500 + c.x) / 2;
        line([500, 400, mx, 330, mx, 330, c.x, c.y - 14], GOLD, 0.55 * t, 1.4);
      });
      var cur = ACTS[Math.min(ACTS.length - 1, Math.floor(lit - 0.001))];
      if (lit > 0 && cur && newc < 0.5) { var cc = CL[cur.i]; caps(cc.x, cc.y + 50, cur.n.toUpperCase() + ' · ' + cur.r.toUpperCase(), GOLD, Math.min(1, lit - Math.floor(lit - 0.001)) * (1 - newc), 10); }
    }
    // the new creation
    if (newc > 0.01) {
      var ng = x.createRadialGradient(X(500), Y(470), 10, X(500), Y(470), 420 * sc); ng.addColorStop(0, col(GOLD, 0.35 * newc)); ng.addColorStop(1, col(GOLD, 0)); x.fillStyle = ng; x.fillRect(X(80), Y(330), 840 * sx, 280 * sy);
      pill(500, 556, 'New Creation', GOLD, newc, { fs: 16 });
      caps(500, 586, 'FROM EVERY NATION · THEY WILL REIGN FOREVER', GOLD, newc, 10);
    }
    var shownN = Math.floor(lit + 0.0001);
    if (shownN !== actsShown) { actsShown = shownN; var el = $('unActs'); if (el) el.innerHTML = ACTS.slice(0, shownN).map(function (p) { return '<span>' + esc(p.n) + '</span>'; }).join('<i>›</i>'); }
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
    if (!on) { sel = null; mode = 'gods'; w.classList.remove('un-gi'); removeCos(); clearMarks(); vis(false); try { if (padWas) mapMain.setPadding(padWas); padWas = null; } catch (e) {} try { renderMarkers(); } catch (e) {} try { mapChipsDraw(); } catch (e) {} return; }
    try { if (!padWas) padWas = mapMain.getPadding(); } catch (e) {}
    try { var c = $('mapCard'); if (c) c.hidden = true; var l = $('mapList'); if (l) l.hidden = true; mapMenuClose(); } catch (e) {}
    load().then(function () {
      if (!on) return;
      ensure(); vis(true); drawMarks(); drawPanel(); paint();
      homeView(800);
      zcls();
      try { mapChipsDraw(); } catch (e) {}
    });
  }
  document.addEventListener('click', function (e) {
    var t = e.target; if (!t.closest || !on) return;
    var b;
    if ((b = t.closest('[data-unref]'))) { if (typeof openPassage === 'function') { removeCos(); openPassage(b.dataset.b, +b.dataset.c, +b.dataset.v, false); } return; }
    if ((b = t.closest('[data-unt]'))) { pick(b.dataset.unt, +b.dataset.uni); return; }
    if ((b = t.closest('[data-unx]'))) { pick(null); return; }
    if ((b = t.closest('[data-unment]'))) { toggleMent(); return; }
    if ((b = t.closest('[data-unmode]'))) { setMode(b.dataset.unmode); return; }
    if ((b = t.closest('[data-ungs]'))) { goGiant(+b.dataset.ungs); var pn = $('unPanel'); if (pn && !wide()) pn.scrollTop = 0; return; }
    if ((b = t.closest('[data-unmore]'))) { open = !open; drawPanel(); return; }
    if ((b = t.closest('[data-uncos]'))) { openCosmos(); return; }
    if ((b = t.closest('[data-unback]'))) { closeCosmos(); return; }
    if ((b = t.closest('[data-unreplay]'))) { actsT0 = performance.now() + 300; actsShown = -1; return; }
    if ((b = t.closest('[data-ungiants]'))) { removeCos(); setMode('giants'); return; }
    if ((b = t.closest('[data-unstep]'))) { if (cos && full) go(+b.dataset.unstep); return; }
  });
  document.addEventListener('keydown', function (e) {
    if (!on) return;
    if (cos && full) {
      if (e.key === 'Escape') closeCosmos();
      else if (e.key === 'ArrowRight') go(step + 1);
      else if (e.key === 'ArrowLeft') go(step - 1);
    } else if (mode === 'giants' && !/INPUT|TEXTAREA/.test((e.target && e.target.tagName) || '')) {
      if (e.key === 'ArrowRight') goGiant(gstep + 1);
      else if (e.key === 'ArrowLeft') goGiant(gstep - 1);
    }
  });
  window.Unseen = { on: function () { return on; }, set: set, cosmos: function () { if (on) openCosmos(); }, giants: function () { if (on) setMode('giants'); } };
})();
