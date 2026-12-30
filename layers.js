/* layers.js — r375: the Study layout's layers. Each layer marks words in the chapter and puts a short tag in the margin
 * (margin.js makes the margin cells); tapping a mark or a tag opens a card that explains it.
 *   q   Quotes: words quoted from earlier Scripture (data/study/q/<book>.json), and in the source, where it is quoted later
 *   nm  Names of God: LORD, Lord GOD, LORD of Hosts, God Almighty, Most High... found in the BSB text itself
 *   rp  Repeated words: the words a chapter keeps coming back to, worked out from the text (data/study/df.json says how
 *       common each word is across the Bible, so ordinary words are left out)
 *   gn  Kinds of writing: rmode.js draws it (data/genre.json); here it is only a switch
 * Nothing here loads or runs unless the layout is Study. */
(function () {
  'use strict';
  var LAYERS = [['q', 'Quotes', '#b8890b'], ['nm', 'Names of God', '#b0412e'], ['rp', 'Repeated words', '#8a5cb0'], ['gn', 'Kinds of writing', '#5f7f3a']];
  function st() { try { return ViSettings.get(); } catch (e) { return {}; } }
  function on() { return st().layout === 'study'; }
  function has(id) { return on() && (st().lyr || []).indexOf(id) >= 0; }
  function toggle(id) {
    var l = (st().lyr || []).slice(), i = l.indexOf(id);
    if (i >= 0) l.splice(i, 1); else l.push(id);
    try { ViSettings.set('lyr', l); } catch (e) {}
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  var P = {};
  function getJ(u) { return P[u] || (P[u] = fetch(u).then(function (r) { if (!r.ok) throw 0; return r.json(); }).catch(function () { delete P[u]; return null; })); }
  var OTB = ['genesis', 'exodus', 'leviticus', 'numbers', 'deuteronomy', 'joshua', 'judges', 'ruth', '1-samuel', '2-samuel', '1-kings', '2-kings', '1-chronicles', '2-chronicles', 'ezra', 'nehemiah', 'esther', 'job', 'psalms', 'proverbs', 'ecclesiastes', 'song-of-solomon', 'isaiah', 'jeremiah', 'lamentations', 'ezekiel', 'daniel', 'hosea', 'joel', 'amos', 'obadiah', 'jonah', 'micah', 'nahum', 'habakkuk', 'zephaniah', 'haggai', 'zechariah', 'malachi'];
  function isOT(b) { return OTB.indexOf(b) >= 0; }
  function bname(b) { try { return (window.Bk && Bk.name && Bk.name(b)) || b; } catch (e) {} return b.replace(/-/g, ' ').replace(/\b\w/g, function (c) { return c.toUpperCase(); }); }
  function refTxt(r) { var n = bname(r[0]); return (r[0] === 'psalms' ? 'Psalm' : n) + ' ' + r[1] + ':' + r[2] + (r[3] && r[3] !== r[2] ? '-' + r[3] : ''); }

  // ---------- marking words in a verse (across red-letter and glossary spans) ----------
  function textNodes(el) {
    var out = [], w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, { acceptNode: function (n) {
      var p = n.parentNode; while (p && p !== el) { if (p.classList && (p.classList.contains('verse-num') || p.classList.contains('vmk') || p.classList.contains('pg-chip') || p.classList.contains('gk-tag'))) return NodeFilter.FILTER_REJECT; p = p.parentNode; }
      return NodeFilter.FILTER_ACCEPT; } });
    while (w.nextNode()) out.push(w.currentNode);
    return out;
  }
  // wrap characters [a, b) of the verse's text in spans with class cls; returns the first span
  function wrapRange(el, a, b, cls, data) {
    var tn = textNodes(el), pos = 0, first = null;
    for (var i = 0; i < tn.length && pos < b; i++) {
      var n = tn[i], len = n.nodeValue.length, s = Math.max(a, pos) - pos, e = Math.min(b, pos + len) - pos;
      pos += len;
      if (e <= s) continue;
      var mid = s > 0 ? n.splitText(s) : n; if (e - s < mid.nodeValue.length) mid.splitText(e - s);
      var sp = document.createElement('span'); sp.className = cls;
      for (var k in data) sp.dataset[k] = data[k];
      mid.parentNode.insertBefore(sp, mid); sp.appendChild(mid);
      if (!first) first = sp;
    }
    return first;
  }
  function vText(el) { return textNodes(el).map(function (n) { return n.nodeValue; }).join(''); }
  function verseEls() { return Array.prototype.slice.call(document.querySelectorAll('#verseList p.verse[data-verse]')); }
  // loose match: the same words in order, ignoring quote marks and punctuation, so data written from plain text finds its place
  function findLoose(text, ph) {
    var at = text.indexOf(ph); if (at >= 0) return [at, at + ph.length];
    var words = ph.match(/[A-Za-z0-9]+/g); if (!words) return null;
    var re = new RegExp(words.map(function (w) { return w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }).join('[^A-Za-z0-9]+'));
    var m = re.exec(text); return m ? [m.index, m.index + m[0].length] : null;
  }

  // ---------- tags in the margin ----------
  var TAGS = {};   // verse -> [[layer, cls, text, cardKey]]
  function addTag(v, layer, cls, text, key) { (TAGS[v] = TAGS[v] || []).push([layer, cls, text, key]); }
  function tags() {
    document.querySelectorAll('#verseList .ly-tags').forEach(function (x) { x.remove(); });
    if (!on()) return;
    document.querySelectorAll('#verseList .mn[data-v]').forEach(function (cell) {
      var t = TAGS[cell.dataset.v]; if (!t || !t.length) return;
      var box = document.createElement('div'); box.className = 'ly-tags';
      box.innerHTML = t.map(function (x) { return '<button type="button" class="ly-c ' + x[1] + '" data-k="' + esc(x[3]) + '">' + esc(x[2]) + '</button>'; }).join('');
      cell.insertBefore(box, cell.firstChild); cell.classList.remove('mn-empty');
    });
  }

  // ---------- the card ----------
  var CARDS = {}, card = null, dim = null;
  function closeCard() { if (card) { card.classList.remove('open'); dim.classList.remove('open'); } }
  function openCard(html) {
    var sc = document.getElementById('screen-read') || document.body;
    if (!card) {
      dim = document.createElement('div'); dim.className = 'ly-dim'; dim.addEventListener('click', closeCard);
      card = document.createElement('div'); card.className = 'ly-card'; card.setAttribute('role', 'dialog'); card.setAttribute('aria-modal', 'true');
      card.addEventListener('click', function (ev) {
        var b = ev.target.closest('[data-go]');
        if (b) { var r = b.dataset.go.split(':'); closeCard(); try { goRef(r[0], Number(r[1]), Number(r[2])); } catch (e) {} return; }
        if (ev.target.closest('.ly-x')) closeCard();
      });
    }
    if (card.parentNode !== sc) { sc.appendChild(dim); sc.appendChild(card); }
    card.innerHTML = '<div class="ly-grab" aria-hidden="true"></div><button type="button" class="ly-x" aria-label="Close">×</button>' + html;
    card.scrollTop = 0;
    requestAnimationFrame(function () { dim.classList.add('open'); card.classList.add('open'); });
  }
  function goRef(b, c, v) {
    if (typeof openPassage === 'function') { try { openPassage(b, c, v); return; } catch (e) {} }
    if (window.openChapterTop) window.openChapterTop(b, c);
  }
  document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape' && card && card.classList.contains('open')) closeCard(); });
  // a tap on a mark or a tag opens its card, not the verse sheet underneath (capture, so it runs before the verse's own click)
  document.addEventListener('click', function (ev) {
    var t = ev.target.closest && ev.target.closest('#verseList .lym, #verseList .ly-c'); if (!t || !on()) return;
    var k = t.dataset.k, f = CARDS[k]; if (!f) return;
    ev.stopPropagation(); ev.preventDefault();
    f();
  }, true);

  // ---------- Names of God ----------
  var NM = {
    yhwh: ['LORD', 'Yahweh (YHWH)', 'God’s own name, which He made known to Moses at the burning bush (Exodus 3:13-15). Out of reverence, Jewish readers came to say Adonai, “Lord,” instead of speaking the name, and most English Bibles follow that custom by printing LORD in capital letters. The name appears nearly 7,000 times in the Old Testament.'],
    adonai: ['Lord', 'Adonai', 'A title meaning “Lord” or “Master.” With a capital L it is used of God. It was also the word Jewish readers spoke in place of God’s name.'],
    adyhwh: ['Lord GOD', 'Adonai Yahweh', '“Lord Yahweh”: the title Adonai followed by God’s name. Because readers already said “Lord” for the name, English Bibles print the name here as GOD in capitals, so that it does not read “Lord LORD.” Ezekiel uses it more than any other book.'],
    sabaoth: ['LORD of Hosts', 'Yahweh Sabaoth', '“Hosts” means armies: the armies of heaven, and sometimes Israel’s. The title first appears in 1 Samuel 1:3 and is especially common in Isaiah, Jeremiah, Haggai, Zechariah and Malachi.'],
    shaddai: ['God Almighty', 'El Shaddai', 'The name God used when He made His covenant with Abraham (Genesis 17:1), and the name by which Abraham, Isaac and Jacob knew Him (Exodus 6:3). Its exact meaning is debated; “Almighty” follows the Latin and the Greek of Job.'],
    shaddai1: ['The Almighty', 'Shaddai', 'The short form of El Shaddai, “God Almighty.” The book of Job uses it more than any other.'],
    elyon: ['Most High', 'Elyon', 'God above every power and nation. It first appears when Melchizedek, priest of God Most High, blesses Abram (Genesis 14:18-20), and it is common in the Psalms. Daniel uses the same title in Aramaic.'],
    iam: ['I AM', 'Ehyeh', 'God’s answer when Moses asked His name at the burning bush (Exodus 3:14). The Hebrew ehyeh, “I am” or “I will be,” is closely related to the name YHWH, given in the next verse.'],
    yireh: ['The LORD Will Provide', 'Yahweh Yireh', 'The name Abraham gave the place on the mountain in Moriah where God provided a ram in place of Isaac (Genesis 22:14).'],
    nissi: ['The LORD Is My Banner', 'Yahweh Nissi', 'The name Moses gave an altar after Israel’s victory over the Amalekites (Exodus 17:15).'],
    shalom: ['The LORD Is Peace', 'Yahweh Shalom', 'The name Gideon gave the altar he built at Ophrah after the angel of the LORD appeared to him (Judges 6:24).'],
    tsid: ['The LORD Our Righteousness', 'Yahweh Tsidkenu', 'The name of the righteous Branch God would raise up for David (Jeremiah 23:5-6). Jeremiah 33:16 gives the same name to Jerusalem.'],
    shammah: ['The LORD Is There', 'Yahweh Shammah', 'The name of the city at the end of Ezekiel’s vision (Ezekiel 48:35): God will live among His people.'],
    rophe: ['The LORD who heals you', 'Yahweh Rophe', 'God’s words at Marah, after He made the bitter water sweet (Exodus 15:26).'],
    roi: ['The God who sees me', 'El Roi', 'Hagar’s name for God, when the angel of the LORD found her by a spring in the wilderness (Genesis 16:13).'],
    eei: ['El-Elohe-Israel', '“God, the God of Israel”', 'The name Jacob gave the altar he set up at Shechem when he came back to Canaan (Genesis 33:20).'],
    ancient: ['Ancient of Days', 'Aramaic ʿattiq yomin', 'Daniel’s name for God, seated on His throne with hair white like wool, in the vision of chapter 7 (Daniel 7:9, 13, 22).'],
    holy: ['Holy One of Israel', 'Qedosh Yisrael', 'A title for God used most of all by Isaiah, about 25 times: utterly holy, yet bound to His people.'],
    mighty: ['Mighty One of Jacob', 'Abir Yaakov', 'A title first used in Jacob’s blessing of Joseph (Genesis 49:24).'],
    abba: ['Abba', 'Aramaic for “father”', 'The word Jesus used as He prayed in Gethsemane (Mark 14:36). Paul says the Spirit leads believers to cry “Abba, Father” too (Romans 8:15; Galatians 4:6).']
  };
  var NMP = [['I AM WHO I AM', 'iam'], ['I AM has sent', 'iam'], ['The LORD Will Provide', 'yireh'], ['The LORD Is My Banner', 'nissi'], ['The LORD Is Peace', 'shalom'],
    ['The LORD Our Righteousness', 'tsid'], ['THE LORD IS THERE', 'shammah'], ['the LORD who heals you', 'rophe'], ['the God who sees me', 'roi'], ['El-Elohe-Israel', 'eei'],
    ['LORD God of Hosts', 'sabaoth'], ['LORD of Hosts', 'sabaoth'], ['Lord GOD', 'adyhwh'], ['God Almighty', 'shaddai'], ['Almighty', 'shaddai1'], ['God Most High', 'elyon'],
    ['Most High', 'elyon'], ['Ancient of Days', 'ancient'], ['Holy One of Israel', 'holy'], ['Mighty One of Jacob', 'mighty'], ['Abba', 'abba'], ['LORD', 'yhwh'], ['Lord', 'adonai']];
  var NMRE = new RegExp('\\b(' + NMP.map(function (p) { return p[0].replace(/[-]/g, '\\-'); }).join('|') + ')\\b', 'g'), NMK = {};
  NMP.forEach(function (p) { NMK[p[0]] = p[1]; });
  Object.keys(NM).forEach(function (k) {
    CARDS['nm:' + k] = function () {
      var x = NM[k];
      openCard('<div class="ly-k" style="--c:#b0412e">NAME OF GOD</div><h3 class="ly-h">' + esc(x[0]) + '</h3><p class="ly-sub">' + esc(x[1]) + '</p><p class="ly-p">' + esc(x[2]) + '</p>');
    };
  });
  function doNames(book) {
    var ot = isOT(book), seen = {};
    verseEls().forEach(function (el) {
      var t = vText(el), m, hits = [], v = el.dataset.verse, tagged = {};
      NMRE.lastIndex = 0;
      while ((m = NMRE.exec(t))) { var k = NMK[m[1]]; if (k === 'abba' || ot) hits.push([m.index, m.index + m[1].length, k, m[1]]); }
      for (var i = hits.length - 1; i >= 0; i--) wrapRange(el, hits[i][0], hits[i][1], 'lym lyg', { k: 'nm:' + hits[i][2] });
      hits.forEach(function (h) {
        var k = h[2], common = k === 'yhwh' || k === 'adonai';
        if (tagged[k] || (common && seen[k])) return;
        tagged[k] = seen[k] = 1;
        addTag(v, 'nm', 'ly-g', NM[k][0] + (common ? ' · ' + NM[k][1].split(' ')[0] : ''), 'nm:' + k);
      });
    });
  }

  // ---------- Repeated words ----------
  var STOP = ('a about above after again against all also am an and any are as at be because been before being below between both but by can could did do does doing down during each even ever every few for from further had has have having he her here hers herself him himself his how i if in into is it its itself just let like may me might more most much must my myself no nor not now of off on once one only or other our ours out over own same shall she should so some such than that the their theirs them then there these they this those through to too under until up upon very was we were what when where which while who whom whose why will with would yet you your yours ' +
    'said say says saying tell told came come comes went go goes gone made make makes take took taken give gave given put brought bring see saw seen let shall unto thee thou thy thine ye hath doth also day days man men people every thing things way therefore however yes indeed among against toward along away back still another two three four five first second').split(' ');
  var STOPS = {}; STOP.forEach(function (w) { STOPS[w] = 1; });
  function stem(w) {
    w = w.toLowerCase().replace(/[’']s$/, '');
    if (w.length > 5 && /ies$/.test(w)) w = w.slice(0, -3) + 'y';
    else if (w.length > 5 && /ing$/.test(w)) w = w.slice(0, -3);
    else if (w.length > 4 && /ed$/.test(w)) w = w.slice(0, -2);
    else if (w.length > 4 && /es$/.test(w) && !/(ss|us)es$/.test(w)) w = w.slice(0, -2);
    else if (w.length > 3 && /s$/.test(w) && !/(ss|us|is)$/.test(w)) w = w.slice(0, -1);
    if (w.length > 3) w = w.replace(/e$/, '');
    return w;
  }
  function doRepeat(book, chap, df) {
    var els = verseEls(), N = (df && df._n) || 1189, by = {};
    if (els.length < 5) return;
    els.forEach(function (el) {
      var t = vText(el), re = /[A-Za-z’']+/g, m;
      while ((m = re.exec(t))) {
        var w = m[0].replace(/^[’']+|[’']+$/g, ''), lw = w.toLowerCase(), cap = /^[A-Z]/.test(w);
        if (lw.length < 3 || STOPS[lw] || (w.length > 1 && w === w.toUpperCase())) continue;   // short and common words, and LORD/GOD
        if (/^[A-Z]/.test(w) && !/(^|[.!?:;"“‘(]\s*)$/.test(t.slice(0, m.index))) continue;   // a name in the middle of a sentence
        var s = stem(w), r = by[s] || (by[s] = { n: 0, cap: 0, vs: {}, f: {}, at: [] });
        r.n++; if (cap) r.cap++; r.vs[el.dataset.verse] = 1; r.f[lw] = (r.f[lw] || 0) + 1; r.at.push([el, m.index + m[0].indexOf(w), m.index + m[0].indexOf(w) + w.length]);
      }
    });
    var cand = Object.keys(by).map(function (s) {
      var r = by[s], nv = Object.keys(r.vs).length, d = (df && df[s]) || 1;
      if (r.n < 3 || nv < 3 || d / N > 0.2 || r.cap === r.n) return null;   // a word always capitalized is a name
      return [s, r.n * Math.log(N / d), r];
    }).filter(Boolean).sort(function (a, b) { return b[1] - a[1]; });
    cand = cand.filter(function (c) { return c[1] >= 9; }).slice(0, 3);
    if (!cand.length) return;
    var key = 'rp:' + book + ':' + chap, first = null, info = [];
    cand.forEach(function (c) {
      var r = c[2], word = Object.keys(r.f).sort(function (a, b) { return r.f[b] - r.f[a]; })[0], vl = Object.keys(r.vs).map(Number).sort(function (a, b) { return a - b; });
      var same = info.filter(function (x) { return x[2].join() === vl.join(); })[0];   // words of one refrain go together
      if (same) same[0] += ' / ' + word; else info.push([word, r.n, vl]);
      r.at.slice().reverse().forEach(function (a) { wrapRange(a[0], a[1], a[2], 'lym lyr', { k: key }); });
      var fv = Math.min.apply(null, Object.keys(r.vs).map(Number)); if (first === null || fv < first) first = fv;
    });
    addTag(first, 'rp', 'ly-r', info.map(function (x) { return x[0] + ' ×' + x[1]; }).join(' · '), key);
    CARDS[key] = function () {
      openCard('<div class="ly-k" style="--c:#8a5cb0">REPEATED WORDS</div><h3 class="ly-h">What this chapter keeps saying</h3>' +
        '<div class="ly-rw">' + info.map(function (x) { return '<p><b>' + esc(x[0]) + '</b> <span>' + x[1] + ' times · verses ' + x[2].join(', ') + '</span></p>'; }).join('') + '</div>' +
        '<p class="ly-p ly-dimp">Bible writers often repeat a key word to tie a passage together and show what matters most. These are the words this chapter uses again and again that are not common everywhere else.</p>');
    };
  }

  // ---------- Quotes ----------
  var STR = { q: ['Quoted', 'Word for word, or nearly'], l: ['Loose quote', 'Clearly quoted, in different words'], e: ['Echo', 'Borrowed words or an allusion, not a direct quote'] };
  function chapterOf(b, c) { return getJ('data/' + b + '/' + c + '.json'); }
  function srcText(r) {
    return chapterOf(r[0], r[1]).then(function (d) {
      if (!d) return '';
      return d.verses.filter(function (v) { return v.num >= r[2] && v.num <= (r[3] || r[2]); }).map(function (v) { return v.text; }).join(' ');
    });
  }
  function quoteCard(q) {
    var s = STR[q.s] || STR.q, src = q.src || [];
    var head = '<div class="ly-k" style="--c:#b8890b">' + (q.s === 'e' ? 'ECHOES' : 'QUOTED FROM') + '</div>' +
      '<h3 class="ly-h">' + (src.length ? esc(refTxt(src[0])) : esc(q.t || 'Earlier Scripture')) + (src.length > 1 ? ' <small>+ ' + src.slice(1).map(function (r) { return esc(refTxt(r)); }).join(', ') + '</small>' : '') + '</h3>' +
      '<span class="ly-str ly-s-' + q.s + '" title="' + esc(s[1]) + '">' + s[0] + '</span>';
    var body = (q.set ? '<h4 class="ly-h4">What was happening</h4><p class="ly-p">' + esc(q.set) + '</p>' : '') +
      (q.how ? '<h4 class="ly-h4">How it’s used here</h4><p class="ly-p">' + esc(q.how) + '</p>' : '');
    var btn = src.length ? '<div class="ly-btns"><button type="button" class="ly-btn" data-go="' + src[0][0] + ':' + src[0][1] + ':' + src[0][2] + '">Read ' + esc(src[0][0] === 'psalms' ? 'Psalm ' + src[0][1] : bname(src[0][0]) + ' ' + src[0][1]) + ' ›</button></div>' : '';
    openCard(head + '<blockquote class="ly-q" id="lyQt">' + (src.length ? '…' : '') + '</blockquote>' + body + btn);
    var qt = document.getElementById('lyQt');
    if (!src.length) { qt.remove(); return; }
    Promise.all(src.slice(0, 2).map(srcText)).then(function (ts) {
      if (!qt.isConnected) return;
      qt.innerHTML = ts.map(function (t, i) { return (src.length > 1 ? '<b>' + esc(refTxt(src[i])) + '</b> ' : '') + '“' + esc(t) + '”'; }).join('<br>');
    });
  }
  function laterCard(v, list) {
    openCard('<div class="ly-k" style="--c:#b8890b">QUOTED LATER IN</div><h3 class="ly-h">' + esc(refTxt([currentBook, currentChapterNum, Number(v)])) + '</h3>' +
      list.map(function (x) { return '<button type="button" class="ly-li" data-go="' + x[0] + ':' + x[1] + ':' + x[2] + '"><b>' + esc(refTxt([x[0], x[1], x[2]])) + '</b><span>' + esc(x[4] || '') + '<em>' + (STR[x[3]] || STR.q)[0] + '</em></span></button>'; }).join(''));
  }
  function doQuotes(book, chap, d) {
    if (!d) return;
    var q = d.q || {}, by = d.by || {}, pre = chap + ':';
    verseEls().forEach(function (el) {
      var v = el.dataset.verse, list = q[pre + v], later = by[pre + v];
      (list || []).forEach(function (x, i) {
        var key = 'q:' + book + ':' + chap + ':' + v + ':' + i, t = vText(el), r = x.p ? findLoose(t, x.p) : null;
        if (r) wrapRange(el, r[0], r[1], 'lym lyq lyq-' + x.s, { k: key });
        addTag(v, 'q', 'ly-q ly-q-' + x.s, x.src && x.src.length ? refTxt(x.src[0]) : (x.t || 'Echo'), key);
        CARDS[key] = function () { quoteCard(x); };
      });
      if (later && later.length) {
        var key2 = 'ql:' + book + ':' + chap + ':' + v;
        addTag(v, 'q', 'ly-q ly-q-later', 'quoted later ↗ ' + later.length, key2);
        CARDS[key2] = function () { laterCard(v, later); };
      }
    });
  }

  // ---------- the bar of layer switches at the top of the chapter ----------
  function bar(counts) {
    var box = document.getElementById('verseList'); if (!box) return;
    var old = box.querySelector('.ly-bar'); if (old) old.remove();
    var lyr = st().lyr || [], el = document.createElement('div');
    el.className = 'ly-bar'; el.setAttribute('role', 'group'); el.setAttribute('aria-label', 'Study layers');
    el.innerHTML = LAYERS.map(function (l) {
      var o = lyr.indexOf(l[0]) >= 0, n = l[0] === 'q' && counts && counts.q;
      return '<button type="button" class="ly-chip' + (o ? ' on' : '') + '" data-lyc="' + l[0] + '" aria-pressed="' + o + '" style="--c:' + l[2] + '"><i aria-hidden="true"></i>' + l[1] + (o && n ? ' <em>' + n + '</em>' : '') + '</button>';
    }).join('');
    var at = box.querySelector(':scope > .gk-key') || box.querySelector(':scope > .pg-card') || box.querySelector(':scope > .ps-title');
    box.insertBefore(el, at ? at : box.firstChild);
  }
  document.addEventListener('click', function (ev) {
    var b = ev.target.closest && ev.target.closest('#verseList .ly-chip'); if (!b) return;
    ev.stopPropagation(); toggle(b.dataset.lyc);
  });

  // ---------- run for the chapter on screen ----------
  var gen = 0;
  function apply(book, chap) {
    TAGS = {}; CARDS = Object.keys(CARDS).filter(function (k) { return k.indexOf('nm:') === 0; }).reduce(function (o, k) { o[k] = CARDS[k]; return o; }, {});
    if (!on()) return;
    var my = ++gen, counts = {};
    bar(counts);
    if (has('nm')) doNames(book);
    var jobs = [];
    if (has('q')) jobs.push(getJ('data/study/q/' + book + '.json').then(function (d) { if (my === gen) doQuotes(book, chap, d); }));
    if (has('rp')) jobs.push(getJ('data/study/df.json').then(function (df) { if (my === gen) doRepeat(book, chap, df); }));
    tags();
    Promise.all(jobs).then(function () {
      if (my !== gen || book !== currentBook || chap !== currentChapterNum) return;
      Object.keys(TAGS).forEach(function (v) { TAGS[v].forEach(function (t) { counts[t[0]] = (counts[t[0]] || 0) + 1; }); });
      tags(); bar(counts);
    });
  }
  window.LY = { LAYERS: LAYERS, apply: apply, tags: tags, toggle: toggle, on: on, close: closeCard };
})();
