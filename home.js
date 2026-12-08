// Dashboard: lists every planner from toolkit.js that isn't hidden, plus a "more coming" card.
(function () {
  const { brand } = window.TOOLKIT;
  const calculators = window.TOOLKIT.calculators.filter((c) => !c.hidden);
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

  document.title = brand.name;
  $('brand-tagline').textContent = brand.tagline;
  $('brand-footer').textContent = brand.footer;

  const LOCK_SVG = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M7 10V7a5 5 0 0 1 10 0v3h1.5A1.5 1.5 0 0 1 20 11.5v9a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 20.5v-9A1.5 1.5 0 0 1 5.5 10ZM9.5 10h5V7a2.5 2.5 0 0 0-5 0Z" fill="currentColor" fill-rule="evenodd"/></svg>';
  const cards = calculators.map((c) => {
    let status = '';
    try { status = c.summary ? c.summary() : ''; } catch { /* no saved data */ }
    return `<li>
      <a class="calc-card${c.locked ? ' is-locked' : ''}" href="${esc(c.href)}"${c.locked ? ' aria-describedby="lock-note"' : ''}>
        ${c.locked ? `<span class="calc-lock" title="Unlocks after a training session with your coach">${LOCK_SVG}</span>` : ''}
        <span class="calc-icon" aria-hidden="true"><svg viewBox="0 0 32 32" width="26" height="26"><path d="${esc(c.icon)}" fill-rule="evenodd"/></svg></span>
        <span class="calc-name">${esc(c.name)}</span>
        <span class="calc-desc">${esc(c.description)}</span>
        ${status ? `<span class="calc-status">${esc(status)}</span>` : ''}
        <span class="calc-open">Open <span aria-hidden="true">→</span></span>
      </a>
    </li>`;
  });

  cards.push(`<li>
    <div class="calc-card calc-soon">
      <span class="calc-icon" aria-hidden="true"><svg viewBox="0 0 32 32" width="26" height="26"><path d="M16 6v20M6 16h20" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg></span>
      <span class="calc-name">More planners coming</span>
      <span class="calc-desc">New tools will appear here as they're added.</span>
    </div>
  </li>`);

  $('calc-list').innerHTML = cards.join('');
  if (calculators.some((c) => c.locked) && !document.getElementById('lock-note')) {
    const note = document.createElement('p');
    note.id = 'lock-note'; note.className = 'sr-only';
    note.textContent = 'Locked: unlocks after a training session with your coach. Open for now.';
    document.body.appendChild(note);
  }
})();
