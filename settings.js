/* settings.js — the Settings screen: theme, reading font, text size, line spacing, verse numbers.
 * Choices are kept on this device (localStorage key "vi_set"). The theme is also applied by a tiny script in index.html's <head>
 * so the page never flashes the wrong colours. Nothing here is sent anywhere.
 */
(function () {
  'use strict';
  var KEY = 'vi_set';
  var DEF = { theme: 'light', font: 'literata', size: 1, lh: 'normal', vnums: 'on', redletter: 'on', resetpos: 'on', navhide: 'on', layout: 'verses', lyr: ['q', 'rt', 'nm', 'id', 'rp', 'gn'], poetry: 'on', genre: 'off', gloss: 'off', vorder: ['cm', 'gr', 'cp', 'gl'], vtabs: [], fav: [], hide: [] };
  var VOICES = [
    { id: 'piper', name: 'John Piper' }, { id: 'keller', name: 'Tim Keller' }, { id: 'guzik', name: 'David Guzik' },
    { id: 'henry', name: 'Matthew Henry' }, { id: 'spurgeon', name: 'Charles Spurgeon' }, { id: 'lewis', name: 'C.S. Lewis' },
    { id: 'ryle', name: 'J.C. Ryle' }, { id: 'stott', name: 'John Stott' }, { id: 'begg', name: 'Alistair Begg' }, { id: 'joby', name: 'Joby Martin' }, { id: 'comer', name: 'John Mark Comer' },
    { id: 'mackie', name: 'Tim Mackie' }, { id: 'peterson', name: 'Jordan Peterson' },
    { id: 'barclay', name: 'William Barclay' }, { id: 'macarthur', name: 'John MacArthur' }, { id: 'mitchell', name: 'Philip Anthony Mitchell (2819 Church)' },
    { id: 'lakepointe', name: 'Lakepointe Church' }, { id: 'bema', name: 'Marty Solomon (BEMA)' }, { id: 'vanderlaan', name: 'Ray Vander Laan' }, { id: 'kramer', name: 'Joel Kramer (Expedition Bible)' },
    { id: 'jfb', name: 'Jamieson, Fausset & Brown' }, { id: 'clarke', name: 'Adam Clarke' }, { id: 'keil', name: 'Keil & Delitzsch' }, { id: 'calvin', name: 'John Calvin' },
    { id: 'boreham', name: 'F. W. Boreham' },
    { id: 'early', name: 'Early church writers' }
  ];
  var FONTS = [
    { id: 'literata', name: 'Literata', css: "'Literata', serif" },
    { id: 'lora', name: 'Lora', css: "'Lora', serif" },
    { id: 'source', name: 'Source Serif', css: "'Source Serif 4', serif" },
    { id: 'georgia', name: 'Georgia', css: "Georgia, 'Times New Roman', serif" },
    { id: 'plex', name: 'IBM Plex Sans', css: "'IBM Plex Sans', sans-serif" },
    { id: 'atkinson', name: 'Atkinson (easy to read)', css: "'Atkinson Hyperlegible', sans-serif" }
  ];
  var SIZES = [0.85, 1, 1.15, 1.3, 1.5];                         // index 1 is the normal size
  var LH = { tight: 1.4, normal: 1.55, roomy: 1.75 };
  var FONT_URL = 'https://fonts.googleapis.com/css2?family=Lora:wght@400;500;600&family=Source+Serif+4:opsz,wght@8..60,400;8..60,500;8..60,600&family=Atkinson+Hyperlegible:wght@400;700&display=swap';
  var st = {}, fontsLoaded = false, mq = null;
  var root = document.documentElement;

  function load() {
    var o = {};
    try { o = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) {}
    st = {
      theme: ['light', 'dark', 'auto'].indexOf(o.theme) >= 0 ? o.theme : DEF.theme,
      font: FONTS.some(function (f) { return f.id === o.font; }) ? o.font : DEF.font,
      size: typeof o.size === 'number' && o.size >= 0 && o.size < SIZES.length ? Math.round(o.size) : DEF.size,
      lh: LH[o.lh] ? o.lh : DEF.lh,
      vnums: 'on',                                         // Reader's layout is the way to read without numbers
      gloss: o.gloss === 'always' ? 'always' : 'off',     // r191: Always on (marked on the reading page) or Off; in the inspector the marks follow its Glossary section
      vorder: (function (v) { var all = ['cm', 'gr', 'cp', 'gl']; return Array.isArray(v) && v.length === 4 && all.every(function (t) { return v.indexOf(t) >= 0; }) ? v.slice() : all; })(o.vorder),
      fav: Array.isArray(o.fav) ? o.fav.filter(function (x) { return typeof x === 'string'; }).slice(0, 30) : [],
      vtabs: Array.isArray(o.vtabs) ? o.vtabs.filter(function (x) { return ['cm', 'gr', 'cp', 'gl'].indexOf(x) >= 0; }).slice(0, 3) : [],
      redletter: o.redletter === 'off' ? 'off' : 'on',
      resetpos: o.resetpos === 'off' ? 'off' : 'on',
      navhide: o.navhide === 'off' ? 'off' : 'on',
      layout: o.layout === 'reader' ? 'reader' : (o.layout === 'study' || o.layout === 'notes') ? 'study' : 'verses',   // r375: Normal (verses), Reader's, Study (was Notetaker)
      lyr: (function () { var L = Array.isArray(o.lyr) ? o.lyr.filter(function (x) { return ['q', 'rt', 'nm', 'id', 'rp', 'gn'].indexOf(x) >= 0; }) : ['q', 'rt', 'nm', 'id', 'rp', 'gn']; if (o.lyv !== 2 && L.indexOf('gn') < 0) L.push('gn'); return L; })(),   // r375: Study layers that are on; r385: Kinds of writing on for everyone once
      lyv: 2,
      poetry: o.pgv !== 2 ? 'on' : (o.poetry === 'off' ? 'off' : 'on'),   // r181: the guide's colours are on for everyone once, then the reader's choice
      pgv: 2,
      genre: o.genre === 'on' ? 'on' : 'off',          // r182: colours by kind of writing, off unless chosen
      hide: Array.isArray(o.hide) ? o.hide.filter(function (h) { return VOICES.some(function (v) { return v.id === h; }); }) : []
    };
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) {} }
  function fontOf(id) { for (var i = 0; i < FONTS.length; i++) if (FONTS[i].id === id) return FONTS[i]; return FONTS[0]; }
  function loadFonts() {
    if (fontsLoaded) return; fontsLoaded = true;
    var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = FONT_URL; document.head.appendChild(l);
  }
  function resolvedTheme() {
    if (st.theme === 'auto') return window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    return st.theme;
  }
  function apply() {
    root.setAttribute('data-theme', resolvedTheme());
    var f = fontOf(st.font);
    if (f.id !== 'literata' && f.id !== 'georgia' && f.id !== 'plex') loadFonts();
    root.style.setProperty('--read-font', f.css);
    root.style.setProperty('--read-scale', String(SIZES[st.size]));
    root.style.setProperty('--read-lh', String(LH[st.lh]));
    document.body.classList.toggle('no-vnums', st.vnums === 'off');
    document.body.classList.toggle('no-rl', st.redletter === 'off');
    document.body.classList.toggle('no-gx', st.vtabs.indexOf('gl') >= 0);   // the inspector's marks go with its Glossary section
    orderTabs();
    ['cm', 'gr', 'cp', 'gl'].forEach(function (t) { document.body.classList.toggle('no-sx-' + t, st.vtabs.indexOf(t) >= 0); });
    document.body.classList.toggle('no-navhide', st.navhide === 'off');
    document.body.classList.toggle('rd-mode', st.layout === 'reader');
    document.body.classList.toggle('rd-notes', st.layout === 'study'); document.body.classList.toggle('rd-study', st.layout === 'study');
    document.body.classList.toggle('pg-on', st.poetry === 'on');
    if (st.navhide === 'off') { var phn = document.querySelector('.phone'); if (phn) phn.classList.remove('nav-dock'); }
  }
  // r191: the verse inspector's sections in the reader's order (Settings > Verse inspector)
  function orderTabs() {
    var tabs = document.querySelector('#sxMain .sx-tabs');
    if (tabs) st.vorder.forEach(function (t) { var b = tabs.querySelector('button[data-p="' + t + '"]'); if (b) tabs.appendChild(b); });
    var rows = document.getElementById('stVtabs');
    if (rows) st.vorder.forEach(function (t, i) { var r = rows.querySelector('.st-vt[data-row="' + t + '"]'); if (!r) return; rows.appendChild(r);
      var u = r.querySelector('[data-mv="-1"]'), d = r.querySelector('[data-mv="1"]'); if (u) u.disabled = i === 0; if (d) d.disabled = i === 3; });
  }
  function paint() {
    var w = document.getElementById('stWrap'); if (!w) return;
    w.querySelectorAll('.st-seg').forEach(function (g) {
      g.querySelectorAll('button').forEach(function (b) { b.classList.toggle('on', b.dataset.v === String(st[g.dataset.key])); });
    });
    w.querySelectorAll('#stVoices button[data-voice]').forEach(function (b) {
      var f = st.fav.indexOf(b.dataset.voice);
      b.classList.toggle('on', st.hide.indexOf(b.dataset.voice) < 0); b.classList.toggle('fav', f >= 0);
      var n = b.querySelector('.st-fn'); if (n) n.textContent = f >= 0 ? '★ ' + (f + 1) : '';
    });
    w.querySelectorAll('#stVoiceMode button').forEach(function (b) { b.classList.toggle('on', b.dataset.m === voiceMode); });
    var vh = document.getElementById('stVoiceHint'); if (vh) vh.textContent = voiceMode === 'fav' ? 'Tap a voice to make it a favorite (tap again to remove it). Favorites come first, in the order you pick them, so they are the ones you see in the verse inspector.' : 'Tap a name to hide or show it. Hidden voices disappear from the verse inspector and from Deep Dive.';
    w.querySelectorAll('#stVtabs button[data-t]').forEach(function (b) { var on = st.vtabs.indexOf(b.dataset.t) < 0; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
    var vs = document.getElementById('stVoicesAll'); if (vs) vs.disabled = st.hide.length === 0;
    w.querySelectorAll('#stFonts button').forEach(function (b) { b.classList.toggle('on', b.dataset.f === st.font); });
    var v = document.getElementById('stSizeVal'); if (v) v.textContent = Math.round(SIZES[st.size] * 100) + '%';
    var a = document.getElementById('stSmaller'), z = document.getElementById('stBigger');
    if (a) a.disabled = st.size <= 0; if (z) z.disabled = st.size >= SIZES.length - 1;
  }
  function set(k, v) {
    var was = st[k]; st[k] = v; save(); apply(); paint();
    if ((k === 'layout' || k === 'poetry' || k === 'genre' || k === 'lyr') && was !== v) try { document.dispatchEvent(new CustomEvent('vi-layout', { detail: { key: k } })); } catch (e) {}
    if (k === 'gloss' && was !== v) try { document.dispatchEvent(new CustomEvent('vi-gloss')); } catch (e) {}
    if (k === 'vtabs' || k === 'vorder') try { document.dispatchEvent(new CustomEvent('vi-vtabs')); } catch (e) {}
  }

  var voiceMode = 'show';                               // what a tap on a voice does: show/hide, or favorite
  function build() {
    var vt = document.getElementById('stVtabs');
    if (vt) vt.addEventListener('click', function (ev) {
      var mv = ev.target.closest('button[data-mv]');
      if (mv) { var o = st.vorder.slice(), t = mv.closest('.st-vt').dataset.row, i = o.indexOf(t), j = i + Number(mv.dataset.mv);
        if (j < 0 || j > 3) return; o.splice(i, 1); o.splice(j, 0, t); set('vorder', o); return; }
      var b = ev.target.closest('button[data-t]'); if (!b) return;
      var h = st.vtabs.slice(), i = h.indexOf(b.dataset.t);
      if (i >= 0) h.splice(i, 1); else { if (h.length >= 3) { var n = document.getElementById('stVtabsNote'); if (n) { n.hidden = false; clearTimeout(n._t); n._t = setTimeout(function () { n.hidden = true; }, 2600); } return; } h.push(b.dataset.t); }
      set('vtabs', h);
    });
    var box = document.getElementById('stFonts'); if (!box) return;
    box.innerHTML = FONTS.map(function (f) { return '<button type="button" data-f="' + f.id + '" style="font-family:' + f.css + '">' + f.name + '</button>'; }).join('');
    box.addEventListener('click', function (ev) { var b = ev.target.closest('button'); if (b) set('font', b.dataset.f); });
    var vb = document.getElementById('stVoices');
    if (vb) {
      vb.innerHTML = VOICES.map(function (v) { return '<button type="button" data-voice="' + v.id + '"><span class="st-fn"></span>' + v.name + '</button>'; }).join('');
      vb.addEventListener('click', function (ev) {
        var b = ev.target.closest('button[data-voice]'); if (!b) return;
        var id = b.dataset.voice;
        if (voiceMode === 'fav') {                         // favorites: first tap adds (at the end of the order), second removes
          var f = st.fav.slice(), j = f.indexOf(id); if (j >= 0) f.splice(j, 1); else f.push(id);
          var hh = st.hide.slice(), k = hh.indexOf(id); if (k >= 0 && j < 0) { hh.splice(k, 1); st.hide = hh; }   // a favorite is shown
          set('fav', f); return;
        }
        var h = st.hide.slice(), i = h.indexOf(id); if (i >= 0) h.splice(i, 1); else h.push(id);
        set('hide', h);
      });
      document.getElementById('stVoicesAll').onclick = function () { set('hide', []); };
      var vm = document.getElementById('stVoiceMode');
      if (vm) vm.addEventListener('click', function (ev) { var b = ev.target.closest('button[data-m]'); if (!b) return; voiceMode = b.dataset.m; paint(); });
      var fc = document.getElementById('stFavClear'); if (fc) fc.onclick = function () { set('fav', []); };
    }
    document.getElementById('stWrap').addEventListener('click', function (ev) {
      var b = ev.target.closest('.st-seg button'); if (!b) return;
      var key = b.parentNode.dataset.key, v = b.dataset.v;
      set(key, v);
    });
    document.getElementById('stSmaller').onclick = function () { if (st.size > 0) set('size', st.size - 1); };
    document.getElementById('stBigger').onclick = function () { if (st.size < SIZES.length - 1) set('size', st.size + 1); };
    document.getElementById('stReset').onclick = function () { st = { theme: DEF.theme, font: DEF.font, size: 1, lh: DEF.lh, vnums: DEF.vnums, redletter: DEF.redletter, resetpos: DEF.resetpos, navhide: DEF.navhide, layout: DEF.layout, lyr: DEF.lyr.slice(), poetry: DEF.poetry, pgv: 2, genre: DEF.genre, gloss: DEF.gloss, vorder: DEF.vorder.slice(), vtabs: [], fav: [], hide: [] }; save(); apply(); paint(); try { document.dispatchEvent(new CustomEvent('vi-layout', { detail: { key: 'reset' } })); } catch (e) {} };
    var scr = document.getElementById('screen-settings');
    if (scr && typeof MutationObserver !== 'undefined') new MutationObserver(function () { if (scr.classList.contains('active')) loadFonts(); }).observe(scr, { attributes: true, attributeFilter: ['class'] });
    if (window.matchMedia) {
      mq = matchMedia('(prefers-color-scheme: dark)');
      var onchg = function () { if (st.theme === 'auto') apply(); };
      if (mq.addEventListener) mq.addEventListener('change', onchg); else if (mq.addListener) mq.addListener(onchg);
    }
  }
  function start() { load(); apply(); build(); paint(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
  function openAt(id, mode) {
    if (mode) voiceMode = mode;
    goToScreen('settings');
    setTimeout(function () {
      var el = document.getElementById(id); if (!el) return;
      var d = el.tagName === 'DETAILS' ? el : el.querySelector('details'); if (d) d.open = true;
      paint();
      var w = document.getElementById('stWrap'); if (w) { try { w.scrollTo({ top: el.closest('section').offsetTop - 12, behavior: 'smooth' }); } catch (e) { w.scrollTop = el.closest('section').offsetTop - 12; } }
    }, 60);
  }
  window.ViSettings = { openAt: openAt, get: function () { return Object.assign({}, st); }, set: set, fonts: FONTS, sizes: SIZES, loadFonts: loadFonts, hidden: function () { return st.hide.slice(); } };
})();
