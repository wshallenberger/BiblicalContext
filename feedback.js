/* feedback.js (r216) — More > Report a problem or share an idea.
 * Sent to Netlify Forms (the form named "feedback"; a hidden copy in index.html lets Netlify find it when the site is
 * published). Reports show in Netlify under Forms, and Netlify can email each one. Offline, a report waits in
 * localStorage 'vi_fb_wait' and is sent the next time the app is online. */
(function () {
  'use strict';
  var WAIT = 'vi_fb_wait';
  function $(id) { return document.getElementById(id); }
  var KINDS = [['bug', 'Something is wrong'], ['content', 'A mistake in the content'], ['idea', 'An idea']];
  var kind = 'bug', last = 'read';
  function where() {
    var p = [];
    try { if (typeof currentBook !== 'undefined' && currentBook) p.push((window.Bk ? Bk.name(currentBook) : currentBook) + ' ' + currentChapterNum); } catch (e) {}
    try { var sr = $('sheetRef'); var sh = $('sheet'); if (sh && sh.classList.contains('open') && sr) p.push('Verse Inspector ' + sr.textContent); } catch (e) {}
    p.push('page: ' + last);
    return p.join(' · ');
  }
  function device() {
    var r = document.documentElement, l = [];
    l.push(window.innerWidth + '×' + window.innerHeight);
    l.push(r.classList.contains('desk') ? 'computer' : r.classList.contains('tab') ? 'tablet' : 'phone');
    try { if (window.matchMedia('(display-mode: standalone)').matches || navigator.standalone) l.push('installed app'); } catch (e) {}
    try { l.push('theme ' + (r.dataset.theme || 'light')); } catch (e) {}
    l.push(navigator.userAgent);
    return l.join(' · ');
  }
  function version() { try { var v = $('stVer'); return (v && v.textContent) || ''; } catch (e) { return ''; } }
  function enc(o) { return Object.keys(o).map(function (k) { return encodeURIComponent(k) + '=' + encodeURIComponent(o[k] == null ? '' : o[k]); }).join('&'); }
  function post(o) {
    return fetch('/', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: enc(Object.assign({ 'form-name': 'feedback' }, o)) })
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); });
  }
  function waiting() { try { return JSON.parse(localStorage.getItem(WAIT) || '[]') || []; } catch (e) { return []; } }
  function setWaiting(l) { try { if (l.length) localStorage.setItem(WAIT, JSON.stringify(l)); else localStorage.removeItem(WAIT); } catch (e) {} }
  function flush() {
    var l = waiting(); if (!l.length || !navigator.onLine) return;
    var first = l[0];
    post(first).then(function () { setWaiting(waiting().slice(1)); flush(); }).catch(function () {});
  }
  window.addEventListener('online', flush);
  setTimeout(flush, 4000);

  function render() {
    var w = $('fbWrap'); if (!w) return;
    var l = waiting().length;
    w.innerHTML =
      '<button type="button" class="mu-back" data-screen="more">‹ More</button>' +
      '<h2 class="st-title">Report a problem</h2>' +
      '<p class="st-hint mu-intro">Something not working, a mistake in a note or a date, or an idea to make Daily Butter better. It goes straight to the person who makes the app.</p>' +
      '<div class="fb-kinds" role="radiogroup" aria-label="What is it about?">' + KINDS.map(function (k) { return '<button type="button" role="radio" aria-checked="' + (kind === k[0]) + '" class="fb-kind' + (kind === k[0] ? ' on' : '') + '" data-kind="' + k[0] + '">' + k[1] + '</button>'; }).join('') + '</div>' +
      '<label class="fb-l" for="fbMsg">What happened?</label>' +
      '<textarea id="fbMsg" class="fb-ta" rows="6" maxlength="5000" placeholder="' + (kind === 'idea' ? 'Your idea…' : kind === 'content' ? 'Which verse or page, and what should it say?' : 'What did you do, and what went wrong?') + '"></textarea>' +
      '<label class="fb-l" for="fbMail">Your email <span>(optional, if you would like a reply)</span></label>' +
      '<input id="fbMail" class="fb-in" type="email" autocomplete="email" placeholder="name@example.com">' +
      '<label class="fb-chk"><input type="checkbox" id="fbWhere" checked><span>Include where I am in the app and my device <i id="fbWhereTxt"></i></span></label>' +
      '<p class="fb-err" id="fbErr" hidden></p>' +
      '<button type="button" class="fb-send" id="fbSend">Send</button>' +
      (l ? '<p class="st-hint">' + (l === 1 ? '1 report is' : l + ' reports are') + ' waiting to send when you are back online.</p>' : '') +
      '<div class="fb-done" id="fbDone" hidden></div>';
    var t = $('fbWhereTxt'); if (t) t.textContent = '(' + where() + ')';
  }
  document.addEventListener('click', function (e) {
    var b;
    if (e.target.closest('button[data-screen="feedback"]')) { setTimeout(render, 0); return; }
    if ((b = e.target.closest('#fbWrap [data-kind]'))) {
      kind = b.dataset.kind;
      Array.prototype.forEach.call(document.querySelectorAll('#fbWrap [data-kind]'), function (x) { var on = x.dataset.kind === kind; x.classList.toggle('on', on); x.setAttribute('aria-checked', String(on)); });
      var ta = $('fbMsg'); if (ta) ta.placeholder = kind === 'idea' ? 'Your idea…' : kind === 'content' ? 'Which verse or page, and what should it say?' : 'What did you do, and what went wrong?';
      return;
    }
    if (e.target.closest('#fbSend')) send();
  });
  document.addEventListener('input', function (e) { if (e.target.id === 'fbMsg' || e.target.id === 'fbMail') { var er = $('fbErr'); if (er) er.hidden = true; } });
  // remember the page you came from (More is the way in, so note the page before More)
  document.addEventListener('click', function (e) {
    if (e.target.closest('.nav-btn, [data-nav]')) { try { if (currentScreen !== 'more' && currentScreen !== 'feedback') last = currentScreen; } catch (x) {} }
  }, true);
  function send() {
    var msg = ($('fbMsg') || {}).value || '', mail = (($('fbMail') || {}).value || '').trim(), er = $('fbErr');
    er.hidden = true;
    if (!msg.trim()) { er.textContent = 'Write a few words about it first.'; er.hidden = false; $('fbMsg').focus(); return; }
    if (mail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) { er.textContent = 'That email does not look right. Fix it, or leave it empty.'; er.hidden = false; $('fbMail').focus(); return; }
    var inc = $('fbWhere') && $('fbWhere').checked;
    var o = { kind: kind, message: msg.trim(), email: mail, where: inc ? where() : '', device: inc ? device() : '', version: version(), sent: new Date().toISOString(), 'bot-field': '' };
    var btn = $('fbSend'); btn.disabled = true; btn.textContent = 'Sending…';
    function done(txt) {
      var d = $('fbDone'); ['fbMsg', 'fbMail'].forEach(function (id) { var x = $(id); if (x) x.value = ''; });
      btn.disabled = false; btn.textContent = 'Send';
      if (d) { d.hidden = false; d.innerHTML = '<b>Thank you!</b> ' + txt; d.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
    }
    if (!navigator.onLine) { var l = waiting(); l.push(o); setWaiting(l); done('You are offline, so it will be sent the next time you are online.'); return; }
    post(o).then(function () { done('Your report was sent.'); })
      .catch(function () { var l = waiting(); l.push(o); setWaiting(l); done('It could not be sent just now, so it will be tried again later.'); });
  }
  window.Feedback = { render: render, flush: flush, waiting: function () { return waiting().length; } };
})();
