/* journeys.js — Journeys on the map: Abraham, the Exodus, the birth of Jesus, Paul's three journeys, the voyage to Rome.
 * data/journeys.json (built by build/journeys.py): each journey is a route of numbered stops; a stop is an event pin
 * or a point of its own (a place on the road with no event, like Haran or Syracuse).
 * The map's "Journeys" button opens the list; picking one draws its route and a bar to step through the stops.
 */
(function () {
  'use strict';
  var J = null, JP = null, cur = null, k = -1, markers = [], seq = null;   // r368: seq = the stops being walked (all, or the short version)
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function load() {
    if (J) return Promise.resolve(J);
    if (!JP) JP = fetch('data/journeys.json').then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (d) { J = d; return d; }, function () { JP = null; return null; });
    return JP;
  }
  function ready(fn, n) {
    n = n || 0;
    if (typeof mapMain !== 'undefined' && mapMain && mapMainReady) return fn();
    if (n > 80) return;
    setTimeout(function () { ready(fn, n + 1); }, 150);
  }
  function bookName(slug) {
    try { var b = manifest.books.find(function (x) { return x.slug === slug; }); if (b) return b.name; } catch (e) {}
    return slug.charAt(0).toUpperCase() + slug.slice(1).replace(/-/g, ' ');
  }
  function refText(r) { if (!r) return ''; var p = r.split('|'), n = bookName(p[0]); return (n === 'Psalms' ? 'Psalm' : n) + ' ' + p[1]; }
  function openRef(r) {
    var p = r.split('|'), m = p[1].match(/^(\d+)(?::(\d+))?/), ch = Number(m[1]), v = m[2] ? Number(m[2]) : 1, mb = null;
    try { mb = manifest.books.find(function (x) { return x.slug === p[0]; }); } catch (e) {}
    if (mb && mb.availableChapters.indexOf(ch) >= 0) openPassage(p[0], ch, v, false);
    else window.open('https://www.biblegateway.com/passage/?search=' + encodeURIComponent(refText(r)) + '&version=BSB', '_blank', 'noopener');
  }

  // ---------- the list ----------
  function panel(on) {
    var p = $('mapJPanel'); if (!p) return;
    p.hidden = !on; var b = $('mapJBtn'); if (b) b.setAttribute('aria-expanded', String(!!on));
    if (on) {
      try { mapFiltOpen(false); } catch (e) {}
      try { $('mapCard').hidden = true; $('mapList').hidden = true; } catch (e) {}
      load().then(drawList);
    }
  }
  function drawList() {
    var box = $('mapJList'); if (!box || !J) return;
    var grp = function (t, lab) {
      var xs = J.filter(function (j) { return j.testament === t; }); if (!xs.length) return '';
      return '<p class="jr-gh">' + lab + '</p>' + xs.map(function (j) {
        return '<button type="button" class="jr-item' + (cur && cur.id === j.id ? ' on' : '') + '" data-j="' + j.id + '" style="--c:' + j.color + '"><i></i><span><b>' + esc(j.name) + '</b><em>' + esc(j.sub) + ' &middot; ' + j.stops.length + ' stops</em></span></button>';
      }).join('');
    };
    box.innerHTML = grp('OT', 'Old Testament') + grp('NT', 'New Testament') + '<p class="jr-foot">Places are named in the Bible; the roads between them are drawn as simple curves, not exact routes. Sites marked "debated" have no agreed location.</p>';
  }

  // ---------- the route on the map ----------
  function clearMap() {
    markers.forEach(function (m) { try { m.remove(); } catch (e) {} }); markers = [];
    try { if (typeof mapDrawAnim !== 'undefined') { cancelAnimationFrame((mapDrawAnim['jr-path'] || {}).raf); mapDrawAnim['jr-path'] = {}; } if (mapMain && mapMain.getSource('jr-path')) mapMain.getSource('jr-path').setData({ type: 'FeatureCollection', features: [] }); } catch (e) {}
  }
  function drawRoute() {
    if (!cur) return;
    clearMap();
    var coords = [], prev = null;
    cur.stops.forEach(function (s) {
      var p = [s.ln, s.la];
      if (prev && Math.hypot(p[0] - prev[0], p[1] - prev[1]) < 0.003) return;
      if (prev) { var seg = mapCurve(prev, p); seg.shift(); seg.forEach(function (q) { coords.push(q); }); } else coords.push(p);
      prev = p;
    });
    var data = { type: 'FeatureCollection', features: coords.length > 1 ? [{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: coords } }] : [] };
    try {
      if (!mapMain.getSource('jr-path')) {
        mapMain.addSource('jr-path', { type: 'geojson', data: data });
        mapMain.addLayer({ id: 'jr-casing', type: 'line', source: 'jr-path', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#fffaf0', 'line-width': 7, 'line-opacity': 0.85 } });
        mapMain.addLayer({ id: 'jr-line', type: 'line', source: 'jr-path', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': cur.color, 'line-width': 3.4, 'line-dasharray': [2, 1.4] } });
      }
      if (typeof mapDrawOn === 'function') mapDrawOn('jr-path', coords, 1500); else mapMain.getSource('jr-path').setData(data);   // r367: the route draws itself
      mapMain.setPaintProperty('jr-line', 'line-color', cur.color);
      ['jr-casing', 'jr-line'].forEach(function (id) { mapMain.setLayoutProperty(id, 'visibility', 'visible'); });
    } catch (e) {}
    // numbered stops: a place visited twice keeps one pin with both numbers
    var at = {};
    cur.stops.forEach(function (s, i) {
      var key = s.la.toFixed(3) + ',' + s.ln.toFixed(3);
      if (at[key]) { at[key].nums.push(i); return; }
      at[key] = { s: s, nums: [i] };
    });
    Object.keys(at).forEach(function (key) {
      var a = at[key], el = document.createElement('button');
      el.type = 'button'; el.className = 'jr-pin'; el.style.setProperty('--c', cur.color);
      el.dataset.ks = a.nums.join(',');
      el.setAttribute('aria-label', a.s.n);   // r364: a plain dot, no stop number on the map
      el.title = a.s.n;
      el.addEventListener('click', function (ev) { ev.stopPropagation(); var ks = a.nums, nx = ks.indexOf(k) >= 0 && ks.length > 1 ? ks[(ks.indexOf(k) + 1) % ks.length] : ks[0]; go(nx); });
      markers.push(new maplibregl.Marker({ element: el }).setLngLat([a.s.ln, a.s.la]).addTo(mapMain));
    });
  }
  function fitAll() {
    if (!cur || !mapMain) return;
    var b = new maplibregl.LngLatBounds();
    cur.stops.forEach(function (s) { b.extend([s.ln, s.la]); });
    var bar = $('mapJBar'), h = bar && !bar.hidden ? bar.offsetHeight : 0;
    try { mapMain.fitBounds(b, { padding: { top: 76, left: 36, right: 66, bottom: 70 + h }, maxZoom: 8, duration: 1300, linear: false, curve: 1.3, essential: true }); } catch (e) {}
  }
  function start(id) {
    load().then(function () {
      var j = J && J.find(function (x) { return x.id === id; }); if (!j) return;
      cur = j; k = -1; seq = null;
      var w = document.querySelector('#screen-map .map-wrap'); if (w) w.classList.add('jr-on');
      panel(false);
      try { if (typeof mapActiveStory === 'function' && mapActiveStory()) mapSetStory(null); } catch (e) {}
      renderBar();
      try { mapChipsDraw(); } catch (e) {}   // r365: Stories lights up in the top menu
      ready(function () { drawRoute(); fitAll(); paintPins(); });
    });
  }
  function stop() {
    cur = null; k = -1; seq = null; clearMap();
    var w = document.querySelector('#screen-map .map-wrap'); if (w) w.classList.remove('jr-on');
    try { ['jr-casing', 'jr-line'].forEach(function (id) { if (mapMain && mapMain.getLayer(id)) mapMain.setLayoutProperty(id, 'visibility', 'none'); }); } catch (e) {}
    var bar = $('mapJBar'); if (bar) bar.hidden = true;
    var b = $('mapJBtn'); if (b) b.classList.remove('on');
    try { mapChipsDraw(); } catch (e) {}
  }
  function paintPins() {
    markers.forEach(function (m) { var el = m.getElement(), ks = el.dataset.ks.split(',').map(Number); el.classList.toggle('on', ks.indexOf(k) >= 0); el.classList.toggle('past', k >= 0 && Math.max.apply(null, ks) < k && ks.indexOf(k) < 0); });
  }
  function go(i) {
    if (!cur) return;
    k = Math.max(0, Math.min(cur.stops.length - 1, i));
    if (seq && seq.indexOf(k) < 0) seq = null;   // a stop outside the short version: carry on with the full story
    renderBar(); paintPins();
    var s = cur.stops[k];
    ready(function () { try { mapMain.easeTo({ center: [s.ln, s.la], zoom: Math.max(mapMain.getZoom(), 6.4), duration: 900, easing: function (t) { return 1 - Math.pow(1 - t, 3); } }); } catch (e) {} });
  }
  // r338: the land under the journey: straight-line distances, days on foot, and a side view of the heights
  // r368: the short version: at most 10 stops, always the first and the last, then the stops with the most to say, spread out
  // picked by hand for each journey (stop numbers, counting from 0); any journey not listed is picked by the rule below
  var SHORT = { abraham: [0, 1, 2, 4, 8, 9, 11, 12, 13], jacob: [0, 1, 2, 4, 5, 8, 11], joseph: [0, 2, 3, 4, 7], exodus: [0, 2, 4, 5, 6, 7],
    jesus_baptism: [1, 2, 3, 4], jesus_galilee: [0, 1, 3, 5], jesus_north: [0, 2, 3, 6, 7], jesus_last: [0, 3, 4, 5, 6],
    paul1: [0, 1, 2, 4, 6, 8], paul2: [0, 1, 2, 3, 4, 6, 7, 10], paul3: [0, 1, 3, 4, 5, 8], rome: [0, 3, 4, 5, 8, 9] };
  function shortSeq(j) {
    var hand = SHORT[j.id];
    if (hand && hand.length <= 10 && hand.every(function (i) { return i < j.stops.length; })) return hand.length < j.stops.length ? hand : null;
    var n = j.stops.length, m = Math.min(10, Math.max(4, Math.round(n * 0.6)));
    if (m > n - 2) return null;
    var got = [0, n - 1];
    var score = function (i) { var s = j.stops[i]; return (s.note ? 2 : 0) + (s.e ? 1 : 0) + (s.r ? 0.5 : 0); };
    while (got.length < m) {
      var best = -1, bv = -1e9;
      for (var i = 1; i < n - 1; i++) {
        if (got.indexOf(i) >= 0) continue;
        var d = Math.min.apply(null, got.map(function (g) { return Math.abs(g - i); }));
        var v = score(i) * 10 + d;
        if (v > bv) { bv = v; best = i; }
      }
      got.push(best);
    }
    return got.sort(function (a, b) { return a - b; });
  }
  function fullSeq(j) { return j.stops.map(function (_, i) { return i; }); }
  function mi(km) { return Math.round(km * 0.6214); }
  function fmt(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  function daysTxt(km) { var m = km * 0.6214, lo = Math.max(1, Math.round(m / 20)), hi = Math.max(lo, Math.round(m / 15)); return lo === hi ? 'about ' + lo + ' day' + (lo > 1 ? 's' : '') : 'about ' + lo + '–' + hi + ' days'; }
  function hTxt(m) { var ft = Math.round(m * 3.281 / 10) * 10; return ft < 0 ? fmt(-ft) + ' ft below sea level' : fmt(ft) + ' ft above sea level'; }
  function profile(j, kk) {
    var P = j.prof; if (!P || P.length < 2) return '';
    var W = 300, H = 56, maxd = P[P.length - 1][0] || 1, hi = -1e9, lo = 1e9;
    P.forEach(function (q) { hi = Math.max(hi, q[1]); lo = Math.min(lo, q[1]); }); lo = Math.min(lo, 0); hi = Math.max(hi, lo + 200);
    var X = function (d) { return 4 + d / maxd * (W - 8); }, Y = function (e) { return 6 + (hi - e) / (hi - lo) * (H - 14); };
    var d = P.map(function (q, i) { return (i ? 'L' : 'M') + X(q[0]).toFixed(1) + ',' + Y(q[1]).toFixed(1); }).join('');
    var dots = (j.stopkm || []).map(function (sk, i) { var s = j.stops[i]; return '<circle cx="' + X(sk).toFixed(1) + '" cy="' + Y(s.el).toFixed(1) + '" r="' + (i === kk ? 3.6 : 2) + '"' + (i === kk ? ' class="on"' : '') + '/>'; }).join('');
    var sea = lo < 0 ? '<path d="M4,' + Y(0).toFixed(1) + 'H' + (W - 4) + '" class="sea"/>' : '';
    return '<div class="jr-prof"><svg viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none" aria-hidden="true"><path d="' + d + 'L' + X(maxd) + ',' + (H - 6) + 'L4,' + (H - 6) + 'Z" class="fill"/><path d="' + d + '" class="line"/>' + sea + dots + '</svg>' +
      '<span class="jr-ph">' + fmt(Math.round(hi * 3.281 / 10) * 10) + ' ft</span>' + (lo < 0 ? '<span class="jr-pl">' + fmt(Math.round(lo * 3.281 / 10) * 10) + ' ft</span>' : '') + '</div>';
  }
  function legTxt(j, kk) {
    var s = j.stops[kk]; if (!s) return '';
    var t = '';
    if (kk > 0 && s.leg) t = 'About ' + fmt(mi(s.leg.km)) + ' mi (' + fmt(s.leg.km) + ' km) from ' + esc(j.stops[kk - 1].n) + ' in a straight line' + (j.walk ? ', ' + daysTxt(s.leg.km) + ' on foot' : '') + '. ';
    if (typeof s.el === 'number') t += 'About ' + hTxt(s.el) + '.';
    return t ? '<span class="jr-land">' + t + '</span>' : '';
  }
  function renderBar() {
    var bar = $('mapJBar'); if (!bar || !cur) return;
    var b = $('mapJBtn'); if (b) b.classList.add('on');
    var sq = seq || fullSeq(cur), pos = sq.indexOf(k), n = sq.length, s = k >= 0 ? cur.stops[k] : null, sh = shortSeq(cur);
    bar.style.setProperty('--c', cur.color);
    bar.innerHTML = '<div class="jr-top"><i></i><b>' + esc(cur.name) + '</b><button type="button" class="jr-all" data-jr="all">Whole route</button><button type="button" class="jr-x" data-jr="x" aria-label="Close journey">&times;</button></div>' +
      (s ? '<div class="jr-stop"><button type="button" class="jr-step" data-jr="prev"' + (pos <= 0 ? ' disabled' : '') + ' aria-label="Previous stop">&lsaquo;</button>' +
        '<div class="jr-mid"><span class="jr-k">' + (pos + 1) + ' of ' + n + (seq && seq.length < cur.stops.length ? ' · short version' : '') + '</span><b>' + esc(s.n) + '</b><span class="jr-t">' + esc(s.t) + '</span>' +
        (s.note ? '<span class="jr-note">' + esc(s.note) + '</span>' : '') + legTxt(cur, k) +
        (s.r ? '<button type="button" class="jr-ref" data-jr="ref">' + esc(refText(s.r)) + ' &rsaquo;</button>' : '') + '</div>' +
        '<button type="button" class="jr-step" data-jr="next"' + (pos >= n - 1 ? ' disabled' : '') + ' aria-label="Next stop">&rsaquo;</button></div>' + profile(cur, k)
        : '<p class="jr-blurb">' + esc(cur.blurb) + '</p>' + (cur.km ? '<p class="jr-tot">About ' + fmt(mi(cur.km)) + ' miles (' + fmt(cur.km) + ' km) in all, measured in straight lines between the stops' + (cur.walk ? ': ' + daysTxt(cur.km) + ' on foot at 15–20 miles a day' : '') + '.</p>' + profile(cur, -1) : '') + '<div class="jr-ask">' + (sh ? '<p class="jr-q">Go through it stop by stop?</p>' : '') +
          '<button type="button" class="jr-begin" data-jr="begin">' + (sh ? 'The full story <small>' + cur.stops.length + ' stops</small>' : 'Go through it <small>' + cur.stops.length + ' stops</small>') + '</button>' +
          (sh ? '<button type="button" class="jr-begin alt" data-jr="short">The short version <small>' + sh.length + ' key stops</small></button>' : '') + '</div>');
    bar.hidden = false;
  }
  function onBar(ev) {
    var b = ev.target.closest('[data-jr]'); if (!b || !cur) return;
    var a = b.dataset.jr;
    if (a === 'x') stop();
    else if (a === 'all') { k = -1; renderBar(); paintPins(); fitAll(); }
    else if (a === 'begin') { seq = null; go(0); }
    else if (a === 'short') { seq = shortSeq(cur); go(0); }
    else if (a === 'prev') { var q = seq || fullSeq(cur), p = q.indexOf(k); if (p > 0) go(q[p - 1]); }
    else if (a === 'next') { var q2 = seq || fullSeq(cur), p2 = q2.indexOf(k); if (p2 < q2.length - 1) go(q2[p2 + 1]); }
    else if (a === 'ref') openRef(cur.stops[k].r);
  }

  function build() {
    var bar = document.querySelector('#screen-map .map-bar'), dock = $('mapDock'); if (!bar || !dock || $('mapJBtn')) return;
    var btn = document.createElement('button'); btn.type = 'button'; btn.id = 'mapJBtn'; btn.className = 'map-jbtn'; btn.setAttribute('aria-expanded', 'false');
    btn.innerHTML = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 13c2-1 2-4 5-4s3-3 5-5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-dasharray="2 1.8"/><circle cx="3" cy="13" r="1.6" fill="currentColor"/><circle cx="13" cy="4" r="1.6" fill="currentColor"/></svg>Journeys';
    var f = $('mapFiltBtn'); bar.insertBefore(btn, f ? f.nextSibling : bar.firstChild);
    btn.addEventListener('click', function () { var p = $('mapJPanel'); panel(p && p.hidden); });
    var p = document.createElement('div'); p.className = 'map-fpanel jr-panel'; p.id = 'mapJPanel'; p.hidden = true; p.setAttribute('role', 'dialog'); p.setAttribute('aria-label', 'Journeys');
    p.innerHTML = '<div class="mf-head"><b>Journeys</b><button type="button" class="mf-x" aria-label="Close journeys">&times;</button></div><div class="mf-body" id="mapJList"></div>';
    dock.insertBefore(p, dock.firstChild);
    p.querySelector('.mf-x').addEventListener('click', function () { panel(false); });
    p.addEventListener('click', function (ev) { var b = ev.target.closest('[data-j]'); if (b) start(b.dataset.j); });
    var jb = document.createElement('div'); jb.className = 'map-top jr-bar'; jb.id = 'mapJBar'; jb.hidden = true;
    dock.insertBefore(jb, bar);
    jb.addEventListener('click', onBar);
    // Filters and Journeys share the space above the bar: opening one closes the other
    if (f) f.addEventListener('click', function () { var q = $('mapJPanel'); if (q && !q.hidden) panel(false); }, true);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', build); else build();

  window.Journeys = { open: function () { build(); panel(true); }, start: start, stop: stop };
})();
