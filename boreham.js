/* boreham.js — F. W. Boreham, "Texts That Made History" (5 books, 1920-1928, public domain in the US).
   Each of the 111 chapters tells how one Bible verse changed a life. A: a card under the commentary in the Verse
   Inspector on those verses. B: a voice in Study > Commentary that lists every story by person, Bible book or volume.
   Data: data/boreham.json (built by build/boreham.py). Audio: LibriVox recordings on the Internet Archive. */
(function () {
  'use strict';
  var D = null, P = null, st = { by: 'person', q: '' };
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function load() {
    return P || (P = fetch('data/boreham.json').then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
      if (d) d.ch.forEach(function (e, i) { e.id = i; });
      D = d; return d;
    }).catch(function () { P = null; return null; }));
  }
  function bname(b) { try { return Bk.name(b); } catch (e) { return b; } }
  function has(b) { try { return Bk.has(b); } catch (e) { return false; } }
  function label(r) {
    if (!r) return '';
    var p = r.split(':'), n = bname(p[0]);
    if (p[0] === 'psalms' && !/-/.test(p[2] || '')) n = 'Psalm';
    return n + ' ' + p[1] + (p[2] ? ':' + p[2].replace('-', '–') : '');
  }
  function covers(r, b, c, v) {
    var p = r.split(':'); if (p[0] !== b || Number(p[1]) !== Number(c)) return false;
    if (!p[2]) return true;
    var a = p[2].split('-'), lo = Number(a[0]), hi = Number(a[1] || a[0]);
    return v >= lo && v <= hi;
  }
  function possessive(n) {
    if (/Paris$/.test(n)) return n + '’s';          // Boreham writes "Sim Paris's"
    return /s$/.test(n) ? n + '’' : n + '’s';
  }
  function title(e) { return e.v === 'stars' && e.n === 'Everybody' ? 'Everybody’s text' : possessive(e.n) + ' text'; }
  function who(e) { return e.f ? 'A character in ' + e.f : e.w; }
  function vol(e) { var v = D.vols[e.v]; return v.t + ' (' + v.y + '), chapter ' + e.ch; }
  function forVerse(b, c, v) {
    if (!D) return [];
    return D.ch.filter(function (e) { return (e.r && covers(e.r, b, c, v)) || e.x.some(function (x) { return covers(x, b, c, v); }); });
  }
  var ICON = {
    play: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.5v13l11-6.5z"/></svg>',
    book: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z"/><path d="M4 20.5A2.5 2.5 0 0 0 6.5 23H20v-5"/></svg>',
    torch: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3c2 2.5 3 4.2 3 6a3 3 0 0 1-6 0c0-1 .4-2 1.2-3 .3 1 .9 1.6 1.8 1.6C12 6 12 4.5 12 3z"/><path d="M9 13h6l-1.5 8h-3z"/></svg>'
  };
  function acts(e) {
    return '<div class="bh-acts">' + (e.a ? '<button type="button" class="bh-btn" data-bh="play" data-i="' + e.id + '">' + ICON.play + 'Listen</button>' : '') +
      '<a class="bh-btn" href="' + esc(e.u) + '" target="_blank" rel="noopener">' + ICON.book + 'Read the chapter</a></div>';
  }

  // ---------- A: the card in the Verse Inspector ----------
  function cardHTML(list, b, c, v) {
    return list.map(function (e) {
      var also = e.r && !covers(e.r, b, c, v) ? '<p class="bh-also">The text itself is ' + esc(label(e.r)) + '; this verse is part of the story.</p>' : '';
      return '<div class="bh-card"><p class="bh-k">' + ICON.torch + 'Texts That Made History · F. W. Boreham</p>' +
        '<b class="bh-t">' + esc(title(e)) + '</b><p class="bh-w">' + esc(who(e)) + '</p>' + also +
        '<p class="bh-v">' + esc(vol(e)) + (e.a ? '' : ' · no recording') + '</p>' + acts(e) +
        '<button type="button" class="bh-all" data-bh="all">All 111 stories ›</button></div>';
    }).join('');
  }
  function sheet(box, b, c, v, still) {
    load().then(function () {
      if (!box || (still && !still())) return;
      var list = forVerse(b, c, v); if (!list.length) return;
      var old = box.querySelector('.bh-wrap'); if (old) old.remove();
      var w = document.createElement('div'); w.className = 'bh-wrap'; w.innerHTML = cardHTML(list, b, c, v);
      var more = box.querySelector('.cm-all-btn');
      if (more) box.insertBefore(w, more); else box.appendChild(w);
      try { if (typeof cmFit === 'function') cmFit(); } catch (e) {}
    });
  }

  // ---------- B: the Boreham "voice" page in Study > Commentary ----------
  var BIO = 'An English-born Baptist preacher who served churches in New Zealand and Australia and wrote about fifty books. In a long Sunday-evening series he told, one sermon at a time, how a single Bible verse changed a life: Luther’s, Bunyan’s, Lincoln’s, and even fictional ones like Robinson Crusoe’s. Here: all 111 chapters of the five books of Texts That Made History (1920–1928), each linked to its verse, with free LibriVox recordings for three of the books.';
  function row(e) {
    var ref = e.r ? (has(e.r.split(':')[0]) ? '<button type="button" class="bh-ref" data-bh="go" data-r="' + esc(e.r) + '">' + esc(label(e.r)) + '</button>' : '<span class="bh-ref off">' + esc(label(e.r)) + '</span>') : '<span class="bh-ref off">The word “Eternity”</span>';
    return '<div class="bh-row"><div class="bh-rt"><b>' + esc(e.n) + '</b>' + ref + '</div><p>' + esc(who(e)) + ' · ' + esc(D.vols[e.v].t) + ', ch. ' + e.ch + '</p>' + acts(e) + '</div>';
  }
  function fold(s) { return String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); }
  function listHTML() {
    var q = fold(st.q.trim()), L = D.ch.filter(function (e) { return !q || fold(e.n + ' ' + (e.w || '') + ' ' + (e.f || '') + ' ' + label(e.r)).indexOf(q) >= 0; });
    if (!L.length) return '<p class="st-hint">No story matches “' + esc(st.q) + '”.</p>';
    var h = '';
    if (st.by === 'person') {
      var s = L.slice().sort(function (a, b) { return sortName(a).localeCompare(sortName(b)); }), cur = '';
      s.forEach(function (e) { var k = sortName(e).charAt(0).toUpperCase(); if (k !== cur) { cur = k; h += '<h4 class="bh-sec">' + esc(k) + '</h4>'; } h += row(e); });
    } else if (st.by === 'book') {
      var order = []; try { order = Bk.slugs(); } catch (e) {}
      var all = ['genesis', 'exodus', 'leviticus', 'numbers', 'deuteronomy', 'joshua', 'judges', 'ruth', '1-samuel', '2-samuel', '1-kings', '2-kings', '1-chronicles', '2-chronicles', 'ezra', 'nehemiah', 'esther', 'job', 'psalms', 'proverbs', 'ecclesiastes', 'song-of-solomon', 'isaiah', 'jeremiah', 'lamentations', 'ezekiel', 'daniel', 'hosea', 'joel', 'amos', 'obadiah', 'jonah', 'micah', 'nahum', 'habakkuk', 'zephaniah', 'haggai', 'zechariah', 'malachi', 'matthew', 'mark', 'luke', 'john', 'acts', 'romans', '1-corinthians', '2-corinthians', 'galatians', 'ephesians', 'philippians', 'colossians', '1-thessalonians', '2-thessalonians', '1-timothy', '2-timothy', 'titus', 'philemon', 'hebrews', 'james', '1-peter', '2-peter', '1-john', '2-john', '3-john', 'jude', 'revelation'];
      var g = {}; L.forEach(function (e) { var b = e.r ? e.r.split(':')[0] : '~'; (g[b] = g[b] || []).push(e); });
      all.concat(['~']).forEach(function (b) {
        if (!g[b]) return;
        h += '<h4 class="bh-sec">' + esc(b === '~' ? 'No single verse' : bname(b)) + '</h4>';
        g[b].sort(function (x, y) { return num(x.r) - num(y.r); }).forEach(function (e) { h += row(e); });
      });
    } else {
      Object.keys(D.vols).forEach(function (k) {
        var es = L.filter(function (e) { return e.v === k; }); if (!es.length) return;
        var v = D.vols[k];
        h += '<h4 class="bh-sec">' + esc(v.t) + ' <span>' + v.y + '</span></h4>';
        es.forEach(function (e) { h += row(e); });
      });
    }
    return h;
  }
  function sortName(e) {
    var n = e.n.replace(/^(The|Sir|Dr|Doctor|Mr\.|Lord|General|Cardinal|Dean|St|Santa)\s+/, '').replace(/^Countess of /, '');
    if (/^(Everybody|Hopeful|Augustine)$/.test(n) || e.f) return n;
    var p = n.split(' '); return p.length > 1 ? p[p.length - 1] + ' ' + p.slice(0, -1).join(' ') : n;
  }
  function num(r) { if (!r) return 0; var p = r.split(':'); return Number(p[1]) * 1000 + Number(String(p[2] || '0').split('-')[0]); }
  function page(main) {
    main.innerHTML = '<header class="cmx-vh"><span class="cmx-mono big cmx-gp">FB</span><div><h2 class="cmx-h sm">F. W. Boreham</h2><p class="cmx-role">Baptist preacher and essayist (1871–1959)</p></div></header>' +
      '<p class="cmx-bio">' + esc(BIO) + '</p><p class="cmx-load">Gathering the stories…</p>';
    load().then(function (d) {
      if (!d) { main.querySelector('.cmx-load').textContent = 'The stories could not be loaded. Check your connection and try again.'; return; }
      var h = main.innerHTML.replace(/<p class="cmx-load">[\s\S]*$/, '') +
        '<p class="cmx-stat">111 stories · 67 with audio</p>' +
        '<div class="cmx-filters" role="tablist">' + [['person', 'By person'], ['book', 'By Bible book'], ['vol', 'By volume']].map(function (t) {
          return '<button type="button" class="cmx-chip' + (st.by === t[0] ? ' on' : '') + '" data-bh="by" data-k="' + t[0] + '" role="tab" aria-selected="' + (st.by === t[0]) + '">' + t[1] + '</button>'; }).join('') + '</div>' +
        '<input class="bh-q" id="bhQ" type="search" placeholder="Search a name or a verse" value="' + esc(st.q) + '" aria-label="Search the stories">' +
        '<div id="bhList">' + listHTML() + '</div>' +
        '<p class="bh-src">' + esc(d.src) + ' Audio: LibriVox volunteer recordings, public domain. Scans: Internet Archive.</p>';
      main.innerHTML = h;
    });
  }

  // ---------- events ----------
  document.addEventListener('click', function (ev) {
    var t = ev.target.closest && ev.target.closest('[data-bh]'); if (!t) return;
    var a = t.dataset.bh;
    if (a === 'play') {
      var e = D && D.ch[Number(t.dataset.i)]; if (!e || !e.a) return;
      var au = document.createElement('audio'); au.controls = true; au.preload = 'auto'; au.src = e.a; au.className = 'bh-audio';
      au.setAttribute('aria-label', title(e) + ', read by a LibriVox volunteer');
      t.replaceWith(au);
      au.play().catch(function () {});
      try { if (typeof cmFit === 'function') cmFit(); } catch (x) {}
      return;
    }
    if (a === 'all') { try { closeSheet(); } catch (x) {} try { Cm.openVoice('boreham'); } catch (x) {} return; }
    if (a === 'by') { st.by = t.dataset.k; Array.prototype.forEach.call(document.querySelectorAll('[data-bh="by"]'), function (b) { var on = b.dataset.k === st.by; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); }); var l = $('bhList'); if (l) l.innerHTML = listHTML(); return; }
    if (a === 'go') { var p = t.dataset.r.split(':'); try { openPassage(p[0], Number(p[1]), Number(String(p[2] || '1').split('-')[0])); } catch (x) {} return; }
  });
  document.addEventListener('play', function (ev) {      // one story at a time
    if (!ev.target.classList || !ev.target.classList.contains('bh-audio')) return;
    Array.prototype.forEach.call(document.querySelectorAll('audio.bh-audio'), function (o) { if (o !== ev.target) o.pause(); });
  }, true);
  document.addEventListener('input', function (ev) {
    if (ev.target.id !== 'bhQ') return;
    st.q = ev.target.value; var l = $('bhList'); if (l && D) l.innerHTML = listHTML();
  });
  if ('requestIdleCallback' in window) requestIdleCallback(function () { load(); }); else setTimeout(load, 3000);
  window.Boreham = { load: load, forVerse: forVerse, sheet: sheet, page: page };
})();
