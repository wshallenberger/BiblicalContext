/* margin.js — r208: the Notetaker layout; r375: it is now the Study layout (a narrow margin on phones too, with the layers' tags). The chapter keeps its verse numbers, and the margin beside each verse holds
 * your notes on that verse (the same verse notes as the Chapter Deep Dive's Notes tab, kept in vi_notes_v1 and synced).
 * Wide reading area: a notes column beside the text. Narrow (phone, or one side of side by side): each verse's notes sit
 * under it, and a small "Add a note" line opens a new one. */
(function () {
  'use strict';
  function on() { try { return ViSettings.get().layout === 'study'; } catch (e) { return false; } }
  function key() { return currentBook + ':' + currentChapterNum; }
  function grow(ta) { ta.style.height = 'auto'; ta.style.height = Math.max(ta.scrollHeight, 34) + 'px'; }
  function field(n, rec) {
    var ta = document.createElement('textarea');
    ta.className = 'mn-ta'; ta.rows = 1; ta.value = rec ? rec.t : ''; ta.placeholder = 'Note on verse ' + n;
    ta.setAttribute('aria-label', 'Your note on verse ' + n);
    if (rec) ta.dataset.id = rec.id;
    requestAnimationFrame(function () { grow(ta); });
    return ta;
  }
  function addBtn(n) {
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'mn-add'; b.innerHTML = '<span aria-hidden="true">+</span> Add a note';
    b.setAttribute('aria-label', 'Add a note on verse ' + n);
    return b;
  }
  // r375: narrow = the reading area is under 860px (the same line as the wide notes column)
  function isNarrow() {
    var rd = document.getElementById('reader'); if (!rd) return true;
    var cs = getComputedStyle(rd); return rd.clientWidth - (parseFloat(cs.paddingLeft) || 0) - (parseFloat(cs.paddingRight) || 0) < 860;
  }
  function preview(x) {
    var d = document.createElement('button'); d.type = 'button'; d.className = 'mn-pv'; d.dataset.id = x.id; d.textContent = x.t;
    d.setAttribute('aria-label', 'Edit your note: ' + x.t.slice(0, 60)); return d;
  }
  function apply() {
    var list = document.getElementById('verseList'); if (!list) return;
    Array.prototype.forEach.call(list.querySelectorAll('.mn'), function (x) { x.remove(); });
    list.classList.toggle('mn-on', on());
    if (!on() || typeof noteRec !== 'function') return;
    var rec = noteRec(key(), false), by = {}, nar = isNarrow();
    ((rec && rec.v) || []).forEach(function (x) { (by[x.n] = by[x.n] || []).push(x); });
    Array.prototype.forEach.call(list.querySelectorAll('p.verse[data-verse]'), function (p) {
      var n = Number(p.dataset.verse), cell = document.createElement('div'), mine = (by[n] || []).sort(function (a, b) { return a.ts - b.ts; });
      cell.className = 'mn' + (mine.length ? '' : ' mn-empty'); cell.dataset.v = n;
      if (nar) mine.forEach(function (x) { cell.appendChild(preview(x)); });
      else { mine.forEach(function (x) { cell.appendChild(field(n, x)); }); cell.appendChild(addBtn(n)); }
      p.parentNode.insertBefore(cell, p.nextSibling);
    });
  }
  // saving: a short pause after typing, and again when leaving the field
  var timers = {};
  function save(ta) {
    var n = Number(ta.closest('.mn').dataset.v), k = key(), all = notesLoad(), r = noteRec(k, true), t = ta.value;
    r.v = r.v || [];
    var x = ta.dataset.id ? r.v.filter(function (y) { return y.id === ta.dataset.id; })[0] : null;
    if (!t.trim()) { if (x) r.v.splice(r.v.indexOf(x), 1); delete ta.dataset.id; }
    else if (x) { x.t = t; x.ts = Date.now(); }
    else { x = { id: 'n' + Date.now() + Math.random().toString(36).slice(2, 6), n: n, t: t, ts: Date.now() }; r.v.push(x); ta.dataset.id = x.id; }
    if (!(r.c && r.c.trim()) && !r.v.length) delete all[k];
    notesSave();
  }
  document.addEventListener('input', function (ev) {
    var ta = ev.target; if (!ta.classList || !ta.classList.contains('mn-ta')) return;
    grow(ta);
    var id = ta.dataset.id || ta; clearTimeout(timers[id]);
    timers[id] = setTimeout(function () { save(ta); }, 400);
  });
  document.addEventListener('focusout', function (ev) {
    var ta = ev.target; if (!ta.classList || !ta.classList.contains('mn-ta')) return;
    save(ta);
    if (!ta.value.trim()) {
      var cell = ta.closest('.mn'); ta.remove();
      if (cell && !cell.querySelector('.mn-ta')) cell.classList.add('mn-empty');
    }
  });
  document.addEventListener('click', function (ev) {
    var b = ev.target.closest && ev.target.closest('#verseList .mn-add, #verseList .mn-empty'); if (!b) return;
    var scr = document.getElementById('screen-read'); if (scr && scr.classList.contains('mn-narrow')) return;   // r375: the phone margin opens the note box instead
    var cell = b.closest('.mn'); if (!cell || ev.target.closest('.mn-ta')) return;
    var empty = cell.querySelector('.mn-ta:not([data-id])');
    if (!empty) { empty = field(Number(cell.dataset.v)); cell.insertBefore(empty, cell.querySelector('.mn-add')); }
    cell.classList.remove('mn-empty');
    empty.focus();
  });
  // r209: on a narrow screen (phone, or a narrow side) the add lines go away and a pencil in Read's top bar writes notes
  function narrowCheck() {
    var list = document.getElementById('verseList'), sc = document.getElementById('screen-read'), pen = document.getElementById('rdPen');
    if (!list || !sc || !pen) return;
    var narrow = on() && isNarrow(), was = sc.classList.contains('mn-narrow');
    sc.classList.toggle('mn-narrow', narrow); pen.hidden = true;   // r375: in Study the margin itself opens the note box
    if (on() && was !== narrow && list.querySelector('.mn')) { applyCore(); try { if (window.LY) LY.tags(); } catch (e) {} }   // the margin changes form when the width crosses the line
    if (!narrow) closePop();
  }
  var pop = null;
  function topVerse() {
    var rd = document.getElementById('reader'), top = rd.getBoundingClientRect().top + (parseFloat(getComputedStyle(rd).scrollPaddingTop) || 0);
    var vs = document.querySelectorAll('#verseList p.verse[data-verse]');
    for (var i = 0; i < vs.length; i++) if (vs[i].getBoundingClientRect().bottom > top + 8) return Number(vs[i].dataset.verse);
    return vs.length ? Number(vs[0].dataset.verse) : 1;
  }
  function vText(n) { var v = (currentChapterData && currentChapterData.verses || []).filter(function (x) { return x.num === n; })[0]; return v ? v.text : ''; }
  function openPop(atV, editId) {
    var sc = document.getElementById('screen-read'); if (!sc || !currentChapterData) return;
    if (!pop) {
      pop = document.createElement('div'); pop.className = 'mn-pop'; pop.id = 'mnPop'; pop.hidden = true;
      pop.setAttribute('role', 'dialog'); pop.setAttribute('aria-label', 'Write a note');
      pop.innerHTML = '<div class="mn-pop-h"><span>Note on verse</span><select id="mnPopV" aria-label="Verse"></select><button type="button" class="mn-pop-x" aria-label="Close">×</button></div>' +
        '<p class="mn-pop-vt" id="mnPopVt"></p><textarea id="mnPopT" placeholder="Write your note…" aria-label="Your note"></textarea>' +
        '<div class="mn-pop-f"><button type="button" class="mn-pop-save">Save note</button></div>';
      sc.appendChild(pop);
      pop.querySelector('#mnPopV').addEventListener('change', function () { pop.querySelector('#mnPopVt').textContent = vText(Number(this.value)); });
      pop.querySelector('.mn-pop-x').addEventListener('click', closePop);
      pop.querySelector('.mn-pop-save').addEventListener('click', savePop);
    }
    var sel = pop.querySelector('#mnPopV'), n = atV || topVerse(), ed = null;
    if (editId) { var rr = noteRec(key(), false); ed = rr && (rr.v || []).filter(function (y) { return y.id === editId; })[0]; if (ed) n = ed.n; }
    pop.dataset.id = ed ? ed.id : '';
    sel.innerHTML = currentChapterData.verses.map(function (v) { return '<option value="' + v.num + '"' + (v.num === n ? ' selected' : '') + '>' + currentChapterData.chapter + ':' + v.num + '</option>'; }).join('');
    pop.querySelector('#mnPopVt').textContent = vText(n);
    pop.querySelector('#mnPopT').value = ed ? ed.t : '';
    pop.querySelector('.mn-pop-save').textContent = ed ? 'Save' : 'Save note';
    pop.hidden = false; document.getElementById('rdPen').setAttribute('aria-expanded', 'true');
    setTimeout(function () { pop.querySelector('#mnPopT').focus(); }, 30);
  }
  function closePop() { if (pop) pop.hidden = true; var p = document.getElementById('rdPen'); if (p) p.setAttribute('aria-expanded', 'false'); }
  function savePop() {
    var t = pop.querySelector('#mnPopT').value, n = Number(pop.querySelector('#mnPopV').value), eid = pop.dataset.id;
    var r = noteRec(key(), true); r.v = r.v || [];
    var x = eid ? r.v.filter(function (y) { return y.id === eid; })[0] : null;
    if (x) {   // r375: editing a note from the phone margin; emptying it deletes it
      if (!t.trim()) r.v.splice(r.v.indexOf(x), 1); else { x.t = t; x.n = n; x.ts = Date.now(); }
      if (!(r.c && r.c.trim()) && !r.v.length) { var all = notesLoad(); delete all[key()]; }
      notesSave(); closePop(); apply(); try { if (window.LY) LY.tags(); } catch (e) {} return;
    }
    if (!t.trim()) { closePop(); return; }
    x = { id: 'n' + Date.now() + Math.random().toString(36).slice(2, 6), n: n, t: t, ts: Date.now() }; r.v.push(x);
    notesSave(); closePop(); apply(); try { if (window.LY) LY.tags(); } catch (e) {}
    var ta = document.querySelector('#verseList .mn-ta[data-id="' + x.id + '"], #verseList .mn-pv[data-id="' + x.id + '"]');
    if (ta) { ta.scrollIntoView({ block: 'center', behavior: 'smooth' }); ta.classList.add('mn-flash'); setTimeout(function () { ta.classList.remove('mn-flash'); }, 1500); }
  }
  document.addEventListener('click', function (ev) {
    if (ev.target.closest && ev.target.closest('#rdPen')) { if (pop && !pop.hidden) closePop(); else openPop(); return; }
    var pv = ev.target.closest && ev.target.closest('#verseList .mn-pv');
    if (pv) { ev.stopPropagation(); openPop(0, pv.dataset.id); return; }
    var mc = ev.target.closest && ev.target.closest('#screen-read.mn-narrow #verseList .mn');
    if (mc && !ev.target.closest('.ly-c')) { ev.stopPropagation(); openPop(Number(mc.dataset.v)); return; }
    if (pop && !pop.hidden && !ev.target.closest('#mnPop')) closePop();
  });
  document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape' && pop && !pop.hidden) closePop(); });
  var applyCore = apply;
  apply = function () { applyCore(); narrowCheck(); if (pop && !pop.hidden) closePop(); };
  try { new ResizeObserver(function () { narrowCheck(); }).observe(document.getElementById('reader')); } catch (e) { window.addEventListener('resize', narrowCheck); }
  window.MN = { apply: function () { apply(); }, on: on, write: openPop, narrow: isNarrow };
})();
