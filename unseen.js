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
        mapMain.fitBounds(b, { padding: padAdj(), maxZoom: 8.6, duration: reduced() ? 0 : 1100 });
      }
    } catch (e) {}
  }
  function pads() {
    var pn = $('unPanel'), W = wide(), w = wrap(), H = w ? w.clientHeight : 600;
    if (W) return { top: 70, left: 30, bottom: 110, right: (pn ? pn.offsetWidth + 24 : 0) + 40 };
    return { top: 70, left: 30, bottom: Math.min((pn ? pn.offsetHeight : 0) + 120, H * 0.6), right: 70 };
  }
  // fitBounds adds the map's own padding (left by earlier flyTo/easeTo calls) to the one passed, so pass only the difference
  function padAdj() { var p = pads(), c = {}; try { c = mapMain.getPadding() || {}; } catch (e) {} var o = {}; ['top', 'right', 'bottom', 'left'].forEach(function (k) { o[k] = Math.max(0, p[k] - (c[k] || 0)); }); return o; }
  function homeView(dur) {
    try { if (wide()) { var cam = mapMain.cameraForBounds([[28, 26], [48, 38]], { padding: padAdj(), maxZoom: 5.6 }); mapMain.easeTo({ center: cam.center, zoom: Math.max(cam.zoom, PEEK + 0.4), duration: dur }); } else mapMain.flyTo({ center: [35.9, 31.9], zoom: 6.5, padding: pads(), duration: dur }); } catch (e) {}
  }

  // ----- the heavens: seven steps, faded in as you zoom out -----
  var STARS = null, NAT = null, COUNCIL = null, ACTS = null;
  var ISR = 52, SERP = 3, SONS = [5, 6, 7];
  function seed() {
    var s = 7, r = function () { s = (s * 16807) % 2147483647; return s / 2147483647; };
    STARS = []; for (var k = 0; k < 260; k++) STARS.push([r(), r(), r() * 1.2 + 0.2, r()]);
    NAT = []; for (k = 0; k < 70; k++) { var a = k / 70 * Math.PI * 2 + (r() - 0.5) * 0.05; NAT.push({ a: a, rr: 0.80 + r() * 0.14, lit: r() }); }
    COUNCIL = []; for (k = 0; k < 24; k++) COUNCIL.push(k / 24 * Math.PI * 2);
    // each place in Acts takes the free star nearest its direction from Jerusalem (north is up)
    var used = {}; used[ISR] = 1;
    ACTS = (data.cosmos.acts || []).map(function (p) {
      if (p.a == null) return { n: p.n, r: p.r, i: ISR };
      var want = (p.a + Math.PI * 2) % (Math.PI * 2), best = -1, bd = 9;
      NAT.forEach(function (n, k) { if (used[k]) return; var d = Math.abs(n.a - want); d = Math.min(d, Math.PI * 2 - d); if (d < bd) { bd = d; best = k; } });
      used[best] = 1; return { n: p.n, r: p.r, i: best };
    });
  }
  function stepIdx(flag) { var st = data.cosmos.steps; for (var k = 0; k < st.length; k++) if (st[k][flag]) return k; return -1; }
  function makeCos() {
    if (cos) return;
    if (!STARS) seed();
    cos = document.createElement('div'); cos.className = 'un-cos peek'; cos.id = 'unCos'; cos.style.opacity = '0';
    var c = data.cosmos;
    cos.innerHTML = '<canvas id="unCv"></canvas><button type="button" class="un-back" data-unback="1">‹ Back to the map</button>' +
      '<div class="un-card" id="unCard"></div><div class="un-steps" role="tablist">' + c.steps.map(function (s, k) { return '<button type="button" role="tab" data-unstep="' + k + '"><em>' + (k + 1) + '</em>' + esc(s.t) + '</button>'; }).join('') + '</div>';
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
    var g = x.createRadialGradient(W / 2, H * 0.42, 10, W / 2, H * 0.42, Math.max(W, H) * 0.8);
    g.addColorStop(0, '#1c2448'); g.addColorStop(1, '#070a18'); x.fillStyle = g; x.fillRect(0, 0, W, H);
    var tw = (now || 0) / 1000;
    STARS.forEach(function (q) { x.globalAlpha = 0.35 + 0.35 * Math.sin(tw * 1.3 + q[3] * 9); x.fillStyle = '#cfd8ff'; x.beginPath(); x.arc(q[0] * W, q[1] * H, q[2] * 0.8, 0, 7); x.fill(); });
    x.globalAlpha = 1;
    var wd = wide(), aw = wd ? W - 420 : W, cx = aw / 2, cy = H * (wd ? 0.45 : 0.31), R = Math.min(aw * (wd ? 0.33 : 0.34), H * (wd ? 0.32 : 0.24));
    // how far through each step we are (0 to 1 for each transition)
    var eden = lerp(0, 1, s), sons = lerp(0, 1, s - 1), given = lerp(0, 1, s - 2), judged = lerp(0, 1, s - 3), pent = lerp(0, 1, s - 4), all = lerp(0, 1, s - 5);
    var lit = actsLit(now || 0);
    // God at the centre
    var gl = x.createRadialGradient(cx, cy, 2, cx, cy, R * 0.32); gl.addColorStop(0, 'rgba(255,236,170,1)'); gl.addColorStop(0.4, 'rgba(240,200,90,.55)'); gl.addColorStop(1, 'rgba(240,200,90,0)');
    x.fillStyle = gl; x.beginPath(); x.arc(cx, cy, R * (0.32 + 0.06 * all), 0, 7); x.fill();
    // the council ring: blue, turning red when judged, fading at the end
    var ringCol = function (a) { return judged > 0 ? 'rgba(' + Math.round(lerp(120, 200, judged)) + ',' + Math.round(lerp(160, 70, judged)) + ',' + Math.round(lerp(255, 70, judged)) + ',' + a + ')' : 'rgba(120,160,255,' + a + ')'; };
    COUNCIL.forEach(function (a, k) {
      var rr = 0.45, col = ringCol(0.9 - 0.6 * all), rad = 3.2;
      if (k === SERP) {   // Eden: one of the council falls away, red
        rr = lerp(0.45, 0.8, eden); col = 'rgba(' + Math.round(lerp(120, 220, eden)) + ',' + Math.round(lerp(160, 60, eden)) + ',' + Math.round(lerp(255, 60, eden)) + ',' + (0.95 - 0.5 * given) + ')';
        if (eden > 0 && eden < 1.01) { x.strokeStyle = 'rgba(220,70,70,' + (0.35 * eden * (1 - sons)) + ')'; x.setLineDash([3, 4]); x.beginPath(); x.moveTo(cx + Math.cos(a) * R * 0.45, cy + Math.sin(a) * R * 0.45); x.lineTo(cx + Math.cos(a) * R * rr, cy + Math.sin(a) * R * rr); x.stroke(); x.setLineDash([]); }
      } else if (SONS.indexOf(k) >= 0) {   // Genesis 6: sons of God leave their place for the earth below
        rr = lerp(0.45, 0.74, sons); if (sons > 0) col = 'rgba(' + Math.round(lerp(120, 210, sons)) + ',' + Math.round(lerp(160, 80, sons)) + ',' + Math.round(lerp(255, 80, sons)) + ',' + (0.95 - 0.55 * given) + ')';
      }
      var px = cx + Math.cos(a) * R * rr, py = cy + Math.sin(a) * R * rr;
      x.fillStyle = col; x.beginPath(); x.arc(px, py, rad, 0, 7); x.fill();
      if (SONS.indexOf(k) >= 0 && sons > 0.2) {   // and the Nephilim beside them
        var na = (sons - 0.2) / 0.8 * (1 - 0.6 * given);
        [-0.06, 0.06].forEach(function (d) { var qx = cx + Math.cos(a + d) * R * 0.86, qy = cy + Math.sin(a + d) * R * 0.86; x.fillStyle = 'rgba(200,90,70,' + na + ')'; x.beginPath(); x.arc(qx, qy, 4.2, 0, 7); x.fill(); });
      }
    });
    // the nations: lines to the council once given over; lit gold as Acts reaches them; all gold at the end
    var acti = {}; ACTS.forEach(function (p, k) { acti[p.i] = k; });
    var ix = cx + Math.cos(NAT[ISR].a) * R * NAT[ISR].rr * 1.25, iy = cy + Math.sin(NAT[ISR].a) * R * NAT[ISR].rr * 1.25;
    NAT.forEach(function (n, k) {
      var px = cx + Math.cos(n.a) * R * n.rr * 1.25, py = cy + Math.sin(n.a) * R * n.rr * 1.25, isr = k === ISR;
      var c = Math.floor(n.a / (Math.PI * 2) * 24) % 24, ca = COUNCIL[c], qx = cx + Math.cos(ca) * R * 0.45, qy = cy + Math.sin(ca) * R * 0.45;
      var ak = acti[k], al = ak == null ? 0 : Math.max(0, Math.min(1, lit - ak)) * Math.min(1, pent * 1.5);
      if (given > 0 && !isr) {
        x.strokeStyle = judged > 0 ? 'rgba(200,90,90,' + (0.25 * given * (1 - all) * (1 - al)) + ')' : 'rgba(120,160,255,' + (0.22 * given * (1 - all)) + ')';
        x.lineWidth = 1; x.beginPath(); x.moveTo(px, py); x.lineTo(qx, qy); x.stroke();
      }
      if (isr && given > 0) { x.strokeStyle = 'rgba(240,200,90,' + (0.6 * given) + ')'; x.lineWidth = 1.5; x.beginPath(); x.moveTo(px, py); x.lineTo(cx, cy); x.stroke(); }
      if (al > 0 && !isr) { x.strokeStyle = 'rgba(255,214,120,' + (0.35 * al * (1 - all)) + ')'; x.lineWidth = 1; x.beginPath(); x.moveTo(ix, iy); x.lineTo(px, py); x.stroke(); }
      var relit = isr ? 1 : Math.max(al, all);
      var dimmed = isr ? 0 : given * (1 - relit);
      var r = 2.6 + 1.2 * relit;
      x.fillStyle = relit > 0.02 ? 'rgba(255,' + Math.round(lerp(255, 214, relit)) + ',' + Math.round(lerp(255, 120, relit)) + ',' + (0.6 + 0.4 * relit) + ')' : 'rgba(220,228,255,' + (0.9 - 0.55 * dimmed) + ')';
      x.beginPath(); x.arc(px, py, r, 0, 7); x.fill();
      if (relit > 0.5) { x.fillStyle = 'rgba(255,214,120,' + (0.18 * relit) + ')'; x.beginPath(); x.arc(px, py, r * 3, 0, 7); x.fill(); }
    });
    // labels
    x.font = '600 11px "IBM Plex Mono", monospace'; x.textAlign = 'center'; x.fillStyle = 'rgba(255,236,170,.9)';
    x.fillText('GOD MOST HIGH', cx, cy + R * 0.32 + 14);
    if (given > 0.3 && !(pent > 0.5 && all < 0.5)) { x.globalAlpha = given; x.fillText("THE LORD'S PORTION", ix, iy + 18); x.globalAlpha = 1; }
    var ca2 = 0.8 * (1 - all);
    x.fillStyle = 'rgba(170,195,255,' + ca2 + ')'; x.fillText(judged > 0.5 ? 'THE RULERS JUDGED' : 'THE COUNCIL', cx, cy - R * 0.45 - 12);
    var sa = COUNCIL[SERP], la = eden * (1 - sons);
    if (la > 0.05) { x.fillStyle = 'rgba(240,130,120,' + la + ')'; x.textAlign = 'left'; x.fillText('THE SERPENT', cx + Math.cos(sa) * R * 0.8 + 10, cy + Math.sin(sa) * R * 0.8 + 4); x.textAlign = 'center'; }
    var na2 = sons * (1 - given);
    if (na2 > 0.05) { x.fillStyle = 'rgba(240,140,120,' + na2 + ')'; x.fillText('THE NEPHILIM', cx, cy + R * 0.86 + 20); }
    // Acts: the newest place reached, by its star
    if (pent > 0.5 && all < 0.5 && lit > 0) {
      var cur = ACTS[Math.min(ACTS.length - 1, Math.floor(lit - 0.001))], n = NAT[cur.i], fa = Math.min(1, lit - Math.floor(lit - 0.001));
      var lx = cx + Math.cos(n.a) * R * (n.rr * 1.25 + 0.16), ly = cy + Math.sin(n.a) * R * (n.rr * 1.25 + 0.16);
      x.textAlign = Math.cos(n.a) > 0.3 ? 'left' : Math.cos(n.a) < -0.3 ? 'right' : 'center';
      x.font = '600 12px "IBM Plex Sans", sans-serif';
      var tw2 = x.measureText(cur.n).width, al2 = x.textAlign, left = al2 === 'left' ? lx : al2 === 'right' ? lx - tw2 : lx - tw2 / 2;
      if (left < 8) lx += 8 - left; else if (left + tw2 > W - 8) lx -= left + tw2 - (W - 8);
      x.fillStyle = 'rgba(255,236,170,' + (0.4 + 0.6 * fa) + ')'; x.fillText(cur.n, lx, ly);
      x.font = '500 10px "IBM Plex Mono", monospace'; x.fillStyle = 'rgba(255,214,120,' + (0.3 + 0.5 * fa) + ')'; x.fillText(cur.r.toUpperCase(), lx, ly + 13);
      x.textAlign = 'center';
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
