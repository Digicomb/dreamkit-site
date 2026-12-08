/* Account settings: name, browser backup, download, delete. Uses window.DK from account.js. */
const $ = (id) => document.getElementById(id);

DK.ready.then(({ session, profile, offline }) => {
  if (!session) {
    $('acct-out').hidden = false;
    $('acct-signin').addEventListener('click', () => DK.openSignIn());
    return;
  }
  $('acct-in').hidden = false;
  $('acct-email').textContent = session.user.email || '';
  $('acct-name').value = (profile && profile.display_name) || '';
  if (offline) $('name-note').textContent = 'Couldn’t reach your account right now. Reload to try again.';

  // Name
  $('name-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = $('acct-name').value.trim().slice(0, 80);
    $('name-note').textContent = 'Saving…';
    try {
      await DK.api(`dk_profiles?user_id=eq.${session.user.id}`, {
        method: 'PATCH', body: { display_name: name || null }, prefer: 'return=minimal',
      });
      $('name-note').textContent = 'Saved.';
    } catch {
      $('name-note').textContent = 'Couldn’t save. Please try again.';
    }
  });

  // Work set aside at first sign-in
  let backup = null;
  try { backup = JSON.parse(localStorage.getItem(DK.backupKey) || 'null'); } catch { /* none */ }
  if (backup && backup.keys && Object.keys(backup.keys).length) {
    $('backup-card').hidden = false;
    $('backup-restore').addEventListener('click', async () => {
      if (!confirm('Bring back the work from this browser? It replaces the same planners in your account.')) return;
      for (const [k, v] of Object.entries(backup.keys)) {
        if (DK.syncPattern.test(k) && typeof v === 'string') localStorage.setItem(k, v); // saved to the account
      }
      await DK.flush();
      localStorage.removeItem(DK.backupKey);
      $('backup-note').textContent = 'Done. Your planners now show that work.';
      $('backup-restore').disabled = $('backup-discard').disabled = true;
    });
    $('backup-discard').addEventListener('click', () => {
      if (!confirm('Delete the work that was set aside? This can’t be undone.')) return;
      localStorage.removeItem(DK.backupKey);
      $('backup-card').hidden = true;
    });
  }

  // Download
  $('acct-download').addEventListener('click', async () => {
    $('download-note').textContent = 'Preparing…';
    try {
      await DK.flush();
      const [rows, prof] = await Promise.all([
        DK.api('dk_planner_data?select=key,data,updated_at&order=key'),
        DK.api('dk_profiles?select=email,display_name,created_at,last_seen_at'),
      ]);
      const file = { exported: new Date().toISOString(), account: prof[0] || null, planners: rows };
      const url = URL.createObjectURL(new Blob([JSON.stringify(file, null, 2)], { type: 'application/json' }));
      const a = Object.assign(document.createElement('a'), { href: url, download: `dreamkit-data-${new Date().toISOString().slice(0, 10)}.json` });
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      $('download-note').textContent = '';
    } catch {
      $('download-note').textContent = 'Couldn’t download. Please try again.';
    }
  });

  // Delete
  $('acct-delete').addEventListener('click', async () => {
    if (!confirm('Delete your DreamKit account and everything it has saved? This can’t be undone.')) return;
    $('delete-note').textContent = 'Deleting…';
    try {
      await DK.api('rpc/dk_delete_me', { method: 'POST', body: {} });
      $('delete-note').textContent = 'Your account was deleted.';
      setTimeout(() => DK.signOut(), 800);
    } catch {
      $('delete-note').textContent = 'Couldn’t delete. Please try again.';
    }
  });

  $('acct-signout').addEventListener('click', () => DK.signOut());
});
