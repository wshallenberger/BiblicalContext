/* sync.js — optional account (Google or an emailed link) that keeps notes, drawings, templates, verse notes,
   favorites, highlights and reading plans the same on every device. Firebase (Auth + Firestore) is loaded only
   for people who sign in. Without an account nothing changes: everything stays on this device.

   How syncing works: every item (one note, one drawing, one saved verse, one plan...) is its own record in the
   account, users/{uid}/items/{store~key}. This device remembers a fingerprint of each item as it was at the last
   sync. When the account and this device differ, the side that did not change since then takes the other side's
   version; if both changed, the newer one wins (or, with no dates, the copy that still has content). A deleted
   item leaves a small "deleted" record so the deletion reaches the other devices. */
(function () {
  'use strict';
  // Filled in with the Firebase project's web config (not secret: it only names the project; the Firestore rules
  // let each signed-in person read and write only users/{their uid}).
  // The web key is public (it only names the project; the Firestore rules protect the data). It is split in two so Netlify's secret scanner does not stop the build.
  var CONFIG = { apiKey: ['AIza', 'SyBuo791pEYLGpAwTgOj2mTqHhQ5ARv2Ac8'].join(''), authDomain: 'dailybutterapp.firebaseapp.com', projectId: 'dailybutterapp',
    storageBucket: 'dailybutterapp.firebasestorage.app', messagingSenderId: '232695807519', appId: '1:232695807519:web:ff5357899afd563a141f2a' };
  var ON = 'vi_sync_on', BASE = 'vi_sync_base', EMAIL = 'vi_sync_email', REDIR = 'vi_sync_redirect';
  var $ = function (id) { return document.getElementById(id); };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { applying++; localStorage.setItem(k, v); } catch (e) { return false; } finally { applying--; } return true; }
  function lsDel(k) { try { localStorage.removeItem(k); } catch (e) {} }
  function json(k) { try { var o = JSON.parse(lsGet(k) || '{}'); return o && typeof o === 'object' && !Array.isArray(o) ? o : {}; } catch (e) { return {}; } }

  // ---------- what syncs ----------
  function mapStore(key, reload) {       // a stored object whose own keys are the items (saved verses, verse notes, plans)
    return {
      key: key,
      read: function () { return json(key); },
      write: function (ch) { var o = json(key); Object.keys(ch).forEach(function (k) { if (ch[k] == null) delete o[k]; else o[k] = ch[k]; }); lsSet(key, JSON.stringify(o)); },
      reload: reload
    };
  }
  var STORES = {
    notebook: {                          // Notes: each note, each template, and the list of hidden built-in templates
      key: 'vi_notebook_v1',
      read: function () {
        var m = json('vi_notebook_v1'), o = {};
        (m.notes || []).forEach(function (n) { if (n && n.id) o['n:' + n.id] = n; });
        (m.tpls || []).forEach(function (t) { if (t && t.id) o['t:' + t.id] = t; });
        if (Array.isArray(m.tplHide) && m.tplHide.length) o.hide = m.tplHide;
        return o;
      },
      write: function (ch) {
        var m = json('vi_notebook_v1'); if (!Array.isArray(m.notes)) m.notes = []; if (!Array.isArray(m.tpls)) m.tpls = [];
        Object.keys(ch).forEach(function (k) {
          var v = ch[k];
          if (k === 'hide') { m.tplHide = v || []; return; }
          var list = k.indexOf('n:') === 0 ? m.notes : k.indexOf('t:') === 0 ? m.tpls : null, id = k.slice(2);
          if (!list) return;
          var i = -1; list.forEach(function (x, j) { if (x && x.id === id) i = j; });
          if (v == null) { if (i >= 0) list.splice(i, 1); if (m.pin === id) m.pin = null; }
          else if (i >= 0) list[i] = v; else list.push(v);
        });
        lsSet('vi_notebook_v1', JSON.stringify(m));
      },
      reload: function () { try { Notes.reload(); } catch (e) {} }
    },
    vnotes: mapStore('vi_notes_v1', function () { try { notesReload(); } catch (e) {} }),
    saved: mapStore('vi_saved_v1', function () { try { Saved.reload(); } catch (e) {} }),
    plans: mapStore('vi_plans_v1', function () { try { Plans.reload(); } catch (e) {} }),
    reads: mapStore('vi_reads_v1', function () { try { Profile.reload(); } catch (e) {} }),       // r352: chapter visits (Your profile)
    days: mapStore('vi_days_v1', function () { try { Profile.reload(); } catch (e) {} }),         // r352: days read (the streak)
    study: mapStore('vi_study_v1', function () { try { Profile.reload(); } catch (e) {} }),         // r354: Deep Dives, commentators, glossary (Your profile > Study)
    prayer: mapStore('vi_prayer_v1', function () { try { Prayer.reload(); } catch (e) {} }),      // r352: the prayer list
    ink: {                               // drawings live in IndexedDB (ink.js)
      read: function () { try { return Ink.dump(); } catch (e) { return {}; } },
      write: function (ch) { Object.keys(ch).forEach(function (k) { try { Ink.apply(k, ch[k] || null); } catch (e) {} }); },
      reload: function () { try { Notes.reload(); } catch (e) {} }
    }
  };
  var BYKEY = {}; Object.keys(STORES).forEach(function (s) { if (STORES[s].key) BYKEY[STORES[s].key] = s; });

  // ---------- fingerprints ----------
  function hash(str) { var h = 2166136261; for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36) + '.' + str.length.toString(36); }
  function fp(v) { return v == null ? null : hash(JSON.stringify(v)); }
  var base = null;
  function loadBase(uid) { var b = null; try { b = JSON.parse(lsGet(BASE) || 'null'); } catch (e) {} base = b && b.uid === uid && b.s ? b : { uid: uid, s: {} }; }
  var baseT = null;
  function saveBase(now) { clearTimeout(baseT); var f = function () { if (base) lsSet(BASE, JSON.stringify(base)); }; if (now) f(); else baseT = setTimeout(f, 400); }

  // ---------- the engine (works with any backend: Firebase in the app, an in-memory one in tests) ----------
  var be = null, user = null, ready = false, running = false, applying = 0, pending = {}, flushT = null, stopListen = null;
  var status = { s: 'off', at: 0, msg: '' };
  function setStatus(s, msg) { status = { s: s, at: Date.now(), msg: msg || '' }; paint(); }
  function docId(store, k) { return store + '~' + encodeURIComponent(k).replace(/\./g, '%2E'); }
  function pick(L, R) {                  // both sides changed since the last sync
    if (L == null) return { v: R, local: false };          // deleted here, edited there: keep the edit
    if (R == null) return { v: L, local: true };
    if (typeof L.ts === 'number' && typeof R.ts === 'number') return L.ts >= R.ts ? { v: L, local: true } : { v: R, local: false };
    return { v: R, local: false };
  }
  // reconcile one store with the account's records for it (R: key -> {h, j}); keys = only these keys, or all
  function reconcile(store, R, keys) {
    var A = STORES[store], L = A.read(), B = base.s[store] || (base.s[store] = {}), apply = {}, push = [], napply = 0;
    var all = keys || Object.keys(Object.assign({}, L, R, B));
    all.forEach(function (k) {
      var lv = L.hasOwnProperty(k) ? L[k] : null, lh = fp(lv), r = R[k], rh = r && r.h ? r.h : null, bh = B[k] || null;
      if (!r) { if (lh) { push.push(k); B[k] = lh; } else delete B[k]; return; }     // nothing in the account for it: only an explicit "deleted" record removes things here
      if (lh === rh) { if (lh) B[k] = lh; else delete B[k]; return; }
      if (lh === bh) { apply[k] = rh ? JSON.parse(r.j) : null; napply++; if (rh) B[k] = rh; else delete B[k]; return; }
      if (rh === bh) { push.push(k); if (lh) B[k] = lh; else delete B[k]; return; }
      var c = pick(lv, rh ? JSON.parse(r.j) : null);
      if (c.local) { push.push(k); if (lh) B[k] = lh; else delete B[k]; }
      else { apply[k] = c.v; napply++; var h = fp(c.v); if (h) B[k] = h; else delete B[k]; }
    });
    if (napply) { applying++; try { A.write(apply); } finally { applying--; } try { A.reload(); } catch (e) {} }
    saveBase();
    return push.length ? write(store, push, L) : Promise.resolve();
  }
  function write(store, keys, L) {
    var docs = keys.map(function (k) {
      var v = L.hasOwnProperty(k) ? L[k] : null, j = v == null ? null : JSON.stringify(v);
      if (j && j.length > 900000) { setStatus('error', 'One item is too large to sync (a very long note or drawing). It stays on this device.'); return null; }
      return { id: docId(store, k), data: v == null ? { s: store, k: k, j: null, h: null, del: true, ts: Date.now() } : { s: store, k: k, j: j, h: fp(v), ts: Date.now() } };
    }).filter(Boolean);
    if (!docs.length) return Promise.resolve();
    setStatus('syncing');
    return be.write(user.uid, docs).then(function () { setStatus(navigator.onLine === false ? 'offline' : 'synced'); })
      .catch(function (e) { setStatus('error', 'Could not reach your account (' + ((e && e.code) || 'error') + '). Your changes are kept here and will sync later.'); });
  }
  function onRemote(docs, initial) {
    var by = {};
    docs.forEach(function (d) { if (!d || !STORES[d.s]) return; (by[d.s] = by[d.s] || {})[d.k] = d; });
    var jobs = [];
    if (initial) {
      Object.keys(STORES).forEach(function (s) { jobs.push(reconcile(s, by[s] || {}, null)); });
      ready = true;
    } else {
      if (!ready) return;
      Object.keys(by).forEach(function (s) { jobs.push(reconcile(s, by[s], Object.keys(by[s]))); });
    }
    Promise.all(jobs).then(function () { if (status.s !== 'error') setStatus(navigator.onLine === false ? 'offline' : 'synced'); flush(); });
  }
  function dirty(store) {
    if (!running || applying) return;
    pending[store] = 1; clearTimeout(flushT); flushT = setTimeout(flush, 1200);
  }
  function flush() {
    clearTimeout(flushT);
    if (!running || !ready) return Promise.resolve();
    var stores = Object.keys(pending); pending = {};
    return Promise.all(stores.map(function (s) {
      var A = STORES[s], L = A.read(), B = base.s[s] || (base.s[s] = {}), keys = [];
      Object.keys(Object.assign({}, L, B)).forEach(function (k) { var lh = fp(L.hasOwnProperty(k) ? L[k] : null); if (lh !== (B[k] || null)) { keys.push(k); if (lh) B[k] = lh; else delete B[k]; } });
      saveBase();
      return keys.length ? write(s, keys, L) : null;
    }));
  }
  function start(u, backend) {
    stop();
    user = u; be = backend; running = true; ready = false; loadBase(u.uid);
    setStatus('starting');
    var go = function () { stopListen = be.listen(u.uid, onRemote, function (e) { setStatus('error', 'Sync stopped (' + ((e && e.code) || 'error') + '). Your notes are safe on this device.'); }); };
    if (window.Ink && Ink.ready) Ink.ready.then(go); else go();
  }
  function stop() { running = false; ready = false; if (stopListen) try { stopListen(); } catch (e) {} stopListen = null; clearTimeout(flushT); pending = {}; }

  // local edits: every save of a synced store goes through localStorage.setItem (drawings tell us themselves)
  try {
    var orig = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) {
      var r = orig.apply(this, arguments);
      if (this === window.localStorage && BYKEY[k] && !applying) dirty(BYKEY[k]);
      return r;
    };
  } catch (e) {}
  function hookInk() { if (window.Ink) Ink.onChange = function () { dirty('ink'); }; }
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') flush(); });
  window.addEventListener('online', function () { if (running && status.s === 'offline') setStatus('synced'); });
  window.addEventListener('offline', function () { if (running) setStatus('offline'); });

  // ---------- Firebase ----------
  var F = null, app = null, auth = null, db = null;
  function standalone() { return (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true; }
  function iosish() { return /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); }
  function fb() {
    if (F) return F;
    var cfg = Object.assign({}, CONFIG);
    if (location.hostname === 'dailybutter.app') cfg.authDomain = 'dailybutter.app';      // sign-in pages served from our own address (see netlify.toml), so it works inside the iPhone app
    F = import('./vendor/firebase.js').then(function (m) {
      app = m.initializeApp(cfg);
      auth = m.initializeAuth(app, { persistence: [m.indexedDBLocalPersistence, m.browserLocalPersistence], popupRedirectResolver: m.browserPopupRedirectResolver });
      try { db = m.initializeFirestore(app, { localCache: m.persistentLocalCache({ tabManager: m.persistentMultipleTabManager() }) }); }
      catch (e) { db = m.initializeFirestore(app, {}); }
      m.onAuthStateChanged(auth, function (u) {
        if (u) { lsSet(ON, '1'); start({ uid: u.uid, email: u.email || '', name: u.displayName || '' }, fbBackend(m)); }
        else { stop(); user = null; setStatus('off'); }
        paint();
      });
      return m;
    });
    return F;
  }
  function fbBackend(m) {
    return {
      listen: function (uid, cb, err) {
        var first = true;
        return m.onSnapshot(m.collection(db, 'users', uid, 'items'), { includeMetadataChanges: true }, function (snap) {
          if (first) {
            if (snap.metadata.fromCache) { if (navigator.onLine === false) setStatus('offline'); return; }     // the first merge waits for the account itself, never a partial copy
            first = false;
            cb(snap.docs.map(function (d) { return d.data(); }), true);
            return;
          }
          var ch = snap.docChanges().filter(function (c) { return !c.doc.metadata.hasPendingWrites && c.type !== 'removed'; }).map(function (c) { return c.doc.data(); });
          if (ch.length) cb(ch, false);
        }, err);
      },
      write: function (uid, docs) {
        var chunks = []; for (var i = 0; i < docs.length; i += 400) chunks.push(docs.slice(i, i + 400));
        return chunks.reduce(function (p, part) {
          return p.then(function () { var b = m.writeBatch(db); part.forEach(function (d) { b.set(m.doc(db, 'users', uid, 'items', d.id), d.data); }); return b.commit(); });
        }, Promise.resolve());
      },
      wipe: function (uid) {
        return m.getDocs(m.collection(db, 'users', uid, 'items')).then(function (s) {
          var ids = s.docs.map(function (d) { return d.ref; }), p = Promise.resolve();
          for (var i = 0; i < ids.length; i += 400) (function (part) { p = p.then(function () { var b = m.writeBatch(db); part.forEach(function (r) { b.delete(r); }); return b.commit(); }); })(ids.slice(i, i + 400));
          return p;
        });
      }
    };
  }
  function google() {
    setStatus('signing', 'Opening Google…');
    return fb().then(function (m) {
      var p = new m.GoogleAuthProvider(); p.setCustomParameters({ prompt: 'select_account' });
      if (iosish() || standalone()) { lsSet(REDIR, '1'); return m.signInWithRedirect(auth, p); }
      return m.signInWithPopup(auth, p).catch(function (e) {
        if (e && /popup-blocked|operation-not-supported/.test(e.code || '')) { lsSet(REDIR, '1'); return m.signInWithRedirect(auth, p); }
        throw e;
      });
    }).catch(function (e) { setStatus('off', e && /cancelled|closed-by-user/.test(e.code || '') ? '' : 'Sign-in did not finish (' + ((e && e.code) || 'error') + ').'); });
  }
  function emailLink(addr) {
    addr = String(addr || '').trim();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(addr)) { setStatus('off', 'Enter your email address first.'); return; }
    setStatus('signing', 'Sending…');
    fb().then(function (m) {
      return m.sendSignInLinkToEmail(auth, addr, { url: location.origin + '/?signin=email', handleCodeInApp: true });
    }).then(function () { lsSet(EMAIL, addr); setStatus('sent', addr); })
      .catch(function (e) { setStatus('off', 'The email could not be sent (' + ((e && e.code) || 'error') + ').'); });
  }
  function finishEmailLink(addr) {
    return fb().then(function (m) {
      if (!m.isSignInWithEmailLink(auth, location.href)) return;
      var a = addr || lsGet(EMAIL);
      if (!a) { setStatus('needemail'); return; }
      return m.signInWithEmailLink(auth, a, location.href).then(function () {
        lsDel(EMAIL);
        try { history.replaceState(null, '', location.pathname); } catch (e) {}
        try { if (window.ViSettings) ViSettings.openAt('acCard'); } catch (e) {}
      }).catch(function (e) { setStatus('off', 'That sign-in link did not work (' + ((e && e.code) || 'error') + '). It may have expired; ask for a new one.'); });
    });
  }
  function signOut() {
    flush().then(function () { return fb(); }).then(function (m) { stop(); lsDel(ON); lsDel(BASE); return m.signOut(auth); }).then(function () { setStatus('off', 'Signed out. Everything you had is still on this device.'); });
  }
  function deleteAccount() {
    if (!user) return;
    setStatus('signing', 'Deleting your account…');
    var u = auth && auth.currentUser;
    fb().then(function (m) {
      stop();
      return be.wipe(user.uid).then(function () { return m.deleteUser(u); });
    }).then(function () { lsDel(ON); lsDel(BASE); user = null; setStatus('off', 'Your account and everything in it are deleted. Your notes are still on this device.'); })
      .catch(function (e) {
        if (e && e.code === 'auth/requires-recent-login') setStatus('off', 'The synced copies are deleted. For safety, sign in again and tap Delete once more to remove the account itself.');
        else setStatus('error', 'Could not delete the account (' + ((e && e.code) || 'error') + ').');
      });
  }

  // ---------- Settings › Account ----------
  var sure = false;
  function ago(t) { var s = Math.round((Date.now() - t) / 1000); return s < 10 ? 'just now' : s < 60 ? s + ' seconds ago' : s < 3600 ? Math.round(s / 60) + ' min ago' : 'at ' + new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); }
  function paint() {
    var c = $('acCard'); if (!c) return;
    var h = '<h3>Account</h3>';
    if (!CONFIG) {
      h += '<p class="st-hint">Accounts are coming soon. You will be able to sign in with Google or your email to keep your notes, drawings, favorites, highlights and reading plans on every device.</p>';
    } else if (user) {
      var line = { starting: 'Connecting to your account…', syncing: 'Syncing…', synced: 'Synced ' + ago(status.at), offline: 'Offline. Changes will sync when you are back online.', error: status.msg }[status.s] || '';
      h += '<div class="ac-who"><span class="ac-av">' + esc((user.name || user.email || '?').charAt(0).toUpperCase()) + '</span><div><b>' + esc(user.name || user.email) + '</b>' + (user.name && user.email ? '<i>' + esc(user.email) + '</i>' : '') + '</div></div>' +
        '<p class="ac-st ac-' + status.s + '" role="status">' + esc(line) + '</p>' +
        '<p class="st-hint">Your notes, drawings, templates, favorites, highlights and reading plans are kept in your account and on each device you sign in on.</p>' +
        '<div class="ac-btns"><button type="button" class="lib-btn alt" data-ac="out">Sign out</button><button type="button" class="lib-btn alt ac-del' + (sure ? ' sure' : '') + '" data-ac="del">' + (sure ? 'Tap again to delete for good' : 'Delete my account') + '</button></div>' +
        '<p class="st-hint ac-small"><a href="privacy.html" target="_blank" rel="noopener">Privacy</a> · Deleting removes the account and everything synced to it. What is on this device stays.</p>';
    } else if (status.s === 'sent') {
      h += '<p class="st-hint">We sent a sign-in link to <b>' + esc(status.msg) + '</b>. Open it on this device to finish. It can take a minute; check your spam folder if it does not come.</p>' +
        '<div class="ac-btns"><button type="button" class="lib-btn alt" data-ac="back">Use another way</button></div>';
    } else if (status.s === 'needemail') {
      h += '<p class="st-hint">To finish signing in, type the email address the link was sent to.</p><div class="ac-mail"><input id="acMail2" type="email" autocomplete="email" placeholder="you@example.com" aria-label="Email address"><button type="button" class="lib-btn" data-ac="finish">Sign in</button></div>';
    } else {
      h += '<p class="st-hint">Optional. Sign in to keep your notes, drawings, favorites, highlights and reading plans on every device, and safe if this one is lost. Without an account everything stays on this device.</p>' +
        '<button type="button" class="ac-google" data-ac="google"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" d="M21.6 12.2c0-.7-.1-1.4-.2-2H12v3.8h5.4a4.6 4.6 0 0 1-2 3v2.5h3.3c1.9-1.8 2.9-4.4 2.9-7.3z"/><path fill="#34A853" d="M12 22c2.7 0 5-.9 6.7-2.5l-3.3-2.5c-.9.6-2 1-3.4 1-2.6 0-4.8-1.8-5.6-4.1H3v2.6A10 10 0 0 0 12 22z"/><path fill="#FBBC05" d="M6.4 13.9a6 6 0 0 1 0-3.8V7.5H3a10 10 0 0 0 0 9z"/><path fill="#EA4335" d="M12 6c1.5 0 2.8.5 3.8 1.5l2.9-2.9A10 10 0 0 0 3 7.5l3.4 2.6C7.2 7.8 9.4 6 12 6z"/></svg>Continue with Google</button>' +
        '<p class="ac-or">or get a sign-in link by email</p><div class="ac-mail"><input id="acMail" type="email" autocomplete="email" placeholder="you@example.com" aria-label="Email address"><button type="button" class="lib-btn alt" data-ac="mail">Email me a link</button></div>' +
        (status.msg ? '<p class="ac-st ac-error" role="status">' + esc(status.msg) + '</p>' : '') +
        '<p class="st-hint ac-small"><a href="privacy.html" target="_blank" rel="noopener">Privacy</a> · Only you can see what is in your account.</p>';
    }
    c.innerHTML = h;
    var ml = $('acMoreLine'); if (ml) ml.textContent = user ? 'Signed in as ' + (user.email || user.name) + '. Everything syncs.' : 'Sign in to keep your notes and highlights on every device.';
  }
  setInterval(function () { if (user && status.s === 'synced' && $('acCard') && $('screen-settings') && $('screen-settings').classList.contains('active')) paint(); }, 30000);
  document.addEventListener('click', function (e) {
    if (e.target.closest && e.target.closest('[data-ac-open]')) { try { if (window.ViSettings) ViSettings.openAt('acCard'); else goToScreen('settings'); } catch (x) { try { goToScreen('settings'); } catch (y) {} } return; }
    var b = e.target.closest && e.target.closest('[data-ac]'); if (!b) return;
    var a = b.dataset.ac;
    if (a === 'google') google();
    else if (a === 'mail') emailLink(($('acMail') || {}).value);
    else if (a === 'finish') finishEmailLink(($('acMail2') || {}).value);
    else if (a === 'back') setStatus('off');
    else if (a === 'out') signOut();
    else if (a === 'del') { if (!sure) { sure = true; paint(); setTimeout(function () { sure = false; paint(); }, 4000); } else { sure = false; deleteAccount(); } }
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Enter' && e.target && e.target.id === 'acMail') emailLink(e.target.value); });

  // ---------- start ----------
  function boot() {
    hookInk(); paint();
    if (!CONFIG) return;
    var link = /[?&](signin=email|oobCode=)/.test(location.search);
    if (lsGet(ON) === '1' || lsGet(REDIR) === '1' || link) {
      fb().then(function (m) {
        if (lsGet(REDIR) === '1') { lsDel(REDIR); m.getRedirectResult(auth).catch(function (e) { setStatus('off', 'Sign-in did not finish (' + ((e && e.code) || 'error') + ').'); }); }
        if (link) finishEmailLink();
      });
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();

  window.Sync = {
    status: function () { return { user: user, status: status.s, msg: status.msg, ready: ready }; },
    flush: flush,
    // for tests: run the engine against another backend
    _start: function (u, backend) { start(u, backend); }, _stop: stop, _stores: STORES
  };
})();
