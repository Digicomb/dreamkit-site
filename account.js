// DreamKit accounts: email-link sign-in and saving planner work to the person's account.
//
// Every planner already keeps its work in browser storage under keys like 'debt-v1' and
// 'debt-summary'. This file leaves the planners unchanged:
//   * Signed out: the planner starts right away and works only in this browser, as before.
//     No third-party code loads until someone clicks "Sign in".
//   * Signed in: before the planner starts, the person's saved work is copied from their
//     account into browser storage. Every later change to those keys is sent back to the
//     account a moment after it happens.
//
// Pages load it in place of their own script: <script src="account.js" data-app="app.js">.
// window.DK exposes the session for the account page.
(function () {
  const SB_URL = 'https://trpfvlxoxsprjzenuhti.supabase.co';
  // Publishable (browser-safe) key. Row-level security protects the data. Never put a secret key here.
  const SB_KEY = 'sb_publishable_bCCBqRlktzqNmxtHXv2gRQ_NBcW0Qgr';
  const LIB = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.0/dist/umd/supabase.js';
  const LIB_SRI = 'sha384-52qrr4g2otI6DO3GY9aVkrMvpcIQmZsUFXzMF3SqV/x7cWDxfdXmNBaNj1lio1MV';
  const AUTH_KEY = 'sb-trpfvlxoxsprjzenuhti-auth-token';
  const SYNC_RE = /^[a-z][a-z0-9-]{0,58}-(v[0-9]+|summary)$/; // planner keys (matches the database check)
  const USER_KEY = 'dk-user'; // whose account the work in this browser belongs to
  const BACKUP_KEY = 'dk-browser-backup'; // browser work set aside at first sign-in
  const START_TIMEOUT = 7000;

  const me = document.currentScript;
  const root = document.body.dataset.root || '';
  const appSrc = me && me.dataset.app;
  const rawSet = Storage.prototype.setItem;
  const rawRemove = Storage.prototype.removeItem;

  let sb = null;
  let session = null;
  let profile = null;
  let live = false; // true once this browser's work is the signed-in account's work
  let appStarted = false;

  /* ---------- Start the page's own script (once) ---------- */
  function runApp() {
    if (appStarted || !appSrc) { appStarted = true; return; }
    appStarted = true;
    const s = document.createElement('script');
    s.src = appSrc;
    document.body.appendChild(s);
  }

  /* ---------- Browser storage helpers ---------- */
  const syncKeys = () => Object.keys(localStorage).filter((k) => SYNC_RE.test(k));
  const clearSyncKeys = () => syncKeys().forEach((k) => rawRemove.call(localStorage, k));
  function parse(v) { try { return JSON.parse(v); } catch { return undefined; } }

  /* ---------- Talking to the database (REST, so saves can finish as the page closes) ---------- */
  function api(path, { method = 'GET', body, prefer, keepalive = false } = {}) {
    const headers = { apikey: SB_KEY, Authorization: `Bearer ${session.access_token}` };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (prefer) headers.Prefer = prefer;
    return fetch(`${SB_URL}/rest/v1/${path}`, {
      method, headers, keepalive, body: body === undefined ? undefined : JSON.stringify(body),
    }).then(async (r) => {
      if (!r.ok) throw new Error(`${r.status} ${await r.text()}`);
      return r.status === 204 ? null : r.json().catch(() => null);
    });
  }
  const withTimeout = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('timeout')), ms))]);

  /* ---------- Saving changes ---------- */
  const pending = new Map(); // key -> JSON value, or null to delete
  let timer = null;
  let failing = false;
  let offline = false; // signed in, but the account couldn't be reached at page load

  Storage.prototype.setItem = function (k, v) {
    rawSet.call(this, k, v);
    if (this === localStorage && live && SYNC_RE.test(k)) {
      const val = parse(v);
      if (val !== undefined) queue(k, val);
    }
  };
  Storage.prototype.removeItem = function (k) {
    rawRemove.call(this, k);
    if (this === localStorage && live && SYNC_RE.test(k)) queue(k, null);
  };

  function queue(k, val) {
    pending.set(k, val);
    clearTimeout(timer);
    timer = setTimeout(flush, 800);
  }

  async function flush(keepalive = false) {
    clearTimeout(timer);
    if (!pending.size || !session) return;
    const batch = new Map(pending);
    pending.clear();
    const ups = [], dels = [];
    for (const [key, data] of batch) (data === null ? dels : ups).push(key);
    try {
      if (ups.length) {
        await api('dk_planner_data?on_conflict=user_id,key', {
          method: 'POST', keepalive, prefer: 'resolution=merge-duplicates,return=minimal',
          body: ups.map((key) => ({ user_id: session.user.id, key, data: batch.get(key) })),
        });
      }
      if (dels.length) {
        const list = dels.map((k) => `"${k}"`).join(',');
        await api(`dk_planner_data?key=in.(${encodeURIComponent(list)})`, { method: 'DELETE', keepalive });
      }
      setFailing(false);
    } catch (e) {
      // Put the changes back (unless newer ones arrived) and try again shortly.
      for (const [k, v] of batch) if (!pending.has(k)) pending.set(k, v);
      setFailing(true);
      if (!keepalive) timer = setTimeout(flush, 5000);
    }
  }
  addEventListener('pagehide', () => flush(true));
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(true); });

  /* ---------- Loading the account's work into this browser ---------- */
  async function startSync() {
    const uid = session.user.id;
    profile = await api('rpc/dk_ensure_profile', { method: 'POST', body: {} });
    const rows = await api('dk_planner_data?select=key,data');
    const local = syncKeys();
    const prev = localStorage.getItem(USER_KEY);

    if (prev !== uid && !rows.length && local.length && !prev) {
      // First sign-in with work in this browser and an empty account: move it into the account.
      live = true;
      local.forEach((k) => { const v = parse(localStorage.getItem(k)); if (v !== undefined) queue(k, v); });
      await flush();
    } else {
      if (prev !== uid && local.length && !prev) {
        // Both have work: the account wins; keep the browser copy so it can be restored.
        const backup = {};
        local.forEach((k) => { backup[k] = localStorage.getItem(k); });
        rawSet.call(localStorage, BACKUP_KEY, JSON.stringify({ saved: new Date().toISOString(), keys: backup }));
      }
      clearSyncKeys();
      rows.forEach((r) => rawSet.call(localStorage, r.key, JSON.stringify(r.data)));
      live = true;
    }
    rawSet.call(localStorage, USER_KEY, uid);
  }

  /* ---------- Loading Supabase (only for signed-in people, or on "Sign in") ---------- */
  let libPromise = null;
  function loadLib() {
    if (libPromise) return libPromise;
    libPromise = new Promise((ok, no) => {
      const s = document.createElement('script');
      s.src = LIB; s.integrity = LIB_SRI; s.crossOrigin = 'anonymous';
      s.onload = () => {
        sb = window.supabase.createClient(SB_URL, SB_KEY, {
          auth: { flowType: 'implicit', detectSessionInUrl: true, persistSession: true, autoRefreshToken: true },
        });
        sb.auth.onAuthStateChange((event, s2) => {
          if (s2) session = s2;
          if (event === 'SIGNED_OUT' && live) { live = false; session = null; clearLocal(); location.reload(); }
        });
        ok(sb);
      };
      s.onerror = () => no(new Error('Could not load sign-in'));
      document.head.appendChild(s);
    });
    return libPromise;
  }

  function clearLocal() {
    clearSyncKeys();
    rawRemove.call(localStorage, USER_KEY);
  }

  async function signOut() {
    await flush();
    live = false;
    try { await loadLib(); await sb.auth.signOut({ scope: 'local' }); } catch { /* clear anyway */ }
    rawRemove.call(localStorage, AUTH_KEY);
    clearLocal();
    location.reload();
  }

  /* ---------- Header button, sign-in box and menu ---------- */
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  let slot = null;

  function renderButton() {
    const bar = document.querySelector('.top .top-inner');
    if (!bar) return;
    if (!slot) { slot = document.createElement('div'); slot.className = 'dk-acct'; bar.appendChild(slot); }
    if (session) {
      const email = session.user.email || '';
      slot.innerHTML = `<details class="dk-menu">
        <summary class="dk-btn dk-btn-user" title="${esc(email)}"><span class="dk-avatar" aria-hidden="true">${esc((email[0] || '?').toUpperCase())}</span><span class="dk-btn-label">My account</span></summary>
        <div class="dk-pop" role="menu">
          <p class="dk-pop-email">${esc(email)}</p>
          <p class="dk-pop-state" id="dk-state">${stateText()}</p>
          <a role="menuitem" href="${root}account/">Account settings</a>
          <button role="menuitem" type="button" id="dk-signout">Sign out</button>
        </div>
      </details>`;
      slot.querySelector('#dk-signout').addEventListener('click', signOut);
      document.addEventListener('click', (e) => { const d = slot.querySelector('details'); if (d && !d.contains(e.target)) d.open = false; });
    } else {
      slot.innerHTML = '<button type="button" class="dk-btn" id="dk-signin">Sign in</button>';
      slot.querySelector('#dk-signin').addEventListener('click', openSignIn);
    }
  }

  function stateText() {
    if (offline) return 'Couldn’t reach your account. Changes on this page stay in this browser only. Reload to try again.';
    return failing ? 'Changes not saved yet. Retrying…' : 'Your work saves to your account.';
  }

  function setFailing(v) {
    failing = v;
    if (slot) slot.classList.toggle('dk-failing', v);
    const st = document.getElementById('dk-state');
    if (st) st.textContent = stateText();
  }

  let dialog = null;
  function openSignIn() {
    if (!dialog) {
      dialog = document.createElement('dialog');
      dialog.className = 'dk-dialog';
      dialog.innerHTML = `<form class="dk-form" novalidate>
        <h2>Sign in to save your work</h2>
        <p>Enter your email and we'll send you a sign-in link. No password needed. New here? The same link creates your free account.</p>
        <label>Email<input type="email" name="email" required autocomplete="email" inputmode="email" maxlength="200"></label>
        <p class="dk-msg" role="status" aria-live="polite"></p>
        <div class="dk-actions">
          <button type="submit" class="dk-primary">Email me a link</button>
          <button type="button" class="dk-cancel">Cancel</button>
        </div>
        <p class="dk-fine">By signing in you agree to the <a href="${root}terms/">terms</a> and <a href="${root}privacy/">privacy policy</a>.</p>
      </form>`;
      document.body.appendChild(dialog);
      const form = dialog.querySelector('form');
      dialog.querySelector('.dk-cancel').addEventListener('click', () => dialog.close());
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const msg = form.querySelector('.dk-msg');
        const btn = form.querySelector('.dk-primary');
        const email = form.email.value.trim();
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { msg.textContent = 'Enter a valid email address.'; return; }
        btn.disabled = true; msg.textContent = 'Sending…';
        try {
          await loadLib();
          const { error } = await sb.auth.signInWithOtp({
            email, options: { emailRedirectTo: location.origin + location.pathname, shouldCreateUser: true },
          });
          if (error) throw error;
          form.innerHTML = `<h2>Check your email</h2>
            <p>We sent a sign-in link to <strong>${esc(email)}</strong>. Open it on this device to come back here signed in.</p>
            <p class="dk-fine">No email after a few minutes? Check your spam folder, then try again.</p>
            <div class="dk-actions"><button type="button" class="dk-primary dk-done">Done</button></div>`;
          form.querySelector('.dk-done').addEventListener('click', () => dialog.close());
        } catch (err) {
          btn.disabled = false;
          msg.textContent = /rate|seconds|too many/i.test(err.message || '')
            ? 'Too many requests. Please wait a minute and try again.'
            : 'We couldn’t send the link. Please try again.';
        }
      });
    }
    dialog.showModal();
    dialog.querySelector('input[type=email]')?.focus();
  }

  /* ---------- Start ---------- */
  let readyResolve;
  const ready = new Promise((ok) => { readyResolve = ok; });
  window.DK = {
    ready, // resolves to { session, profile } (session null when signed out)
    api: (path, opts) => api(path, opts),
    flush: () => flush(),
    signOut,
    openSignIn,
    backupKey: BACKUP_KEY,
    syncPattern: SYNC_RE,
  };

  const hasSession = !!localStorage.getItem(AUTH_KEY);
  const fromLink = /access_token=|error_description=/.test(location.hash);

  if (!hasSession && !fromLink) {
    renderButton();
    runApp();
    readyResolve({ session: null, profile: null });
    return;
  }

  withTimeout((async () => {
    await loadLib();
    const { data } = await sb.auth.getSession();
    session = data.session;
    if (session) await startSync();
  })(), START_TIMEOUT)
    .catch(() => {
      // Couldn't reach the account: keep working in this browser only, and say so.
      live = false;
      if (session) offline = true;
    })
    .finally(() => {
      if (fromLink) history.replaceState(null, '', location.pathname + location.search);
      renderButton();
      if (slot) slot.classList.toggle('dk-failing', offline);
      if (live) {
        // Planner footers say "saved in this browser only"; that's no longer true when signed in.
        document.querySelectorAll('main .foot').forEach((f) => {
          if (/in this browser only/.test(f.textContent)) f.textContent = 'Your work is saved to your account.';
        });
      }
      runApp();
      readyResolve({ session, profile, offline });
    });
})();
