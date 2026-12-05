/* Net Worth Snapshot: what you own minus what you owe, with saved snapshots to track the trend. */

/* ---------- Setup ---------- */
const GROUPS = [
  { key: 'cash', name: 'Cash & savings', bar: 'Cash', side: 'own', hint: 'Checking, savings, emergency fund, sinking funds' },
  { key: 'invest', name: 'Investments & retirement', bar: 'Investments', side: 'own', hint: '401(k), IRA, brokerage, HSA, college savings' },
  { key: 'property', name: 'Home & things', bar: 'Home & things', side: 'own', hint: 'What your home, cars and other big items would sell for today' },
  { key: 'debts', name: 'Debts', bar: 'Debts', side: 'owe', hint: 'Mortgage, car loans, student loans, credit cards, personal loans' },
];

/* ---------- Formatting ---------- */
const money = (v) => v.toLocaleString(undefined, { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
const signed = (v) => `${v > 0.5 ? '+' : v < -0.5 ? '−' : ''}${money(Math.abs(v))}`;
const short = (v) => {
  const a = Math.abs(v), s = v < 0 ? '−' : '';
  if (a >= 1e6) return `${s}$${+(a / 1e6).toFixed(1)}M`;
  if (a >= 1e3) return `${s}$${+(a / 1e3).toFixed(0)}K`;
  return `${s}$${a.toFixed(0)}`;
};
const esc = (s) => String(s).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const todayIso = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const dateLabel = (iso) => { const [y, m, d] = iso.split('-').map(Number); return `${MONTHS[m - 1]} ${d}, ${y}`; };
const monthLabel = (iso) => { const [y, m] = iso.split('-').map(Number); return `${MONTHS[m - 1]} ${String(y).slice(2)}`; };

/* ---------- State ---------- */
const KEY = 'net-worth-v1';
const uid = () => Math.random().toString(36).slice(2, 10);
const line = (group, name, amount) => ({ id: uid(), group, name, amount });
const DEFAULTS = {
  lines: [
    line('cash', 'Checking', 2400),
    line('cash', 'Savings and emergency fund', 6500),
    line('invest', '401(k)', 48000),
    line('invest', 'Roth IRA', 12500),
    line('property', 'Home value', 285000),
    line('property', 'Car', 14000),
    line('debts', 'Mortgage', 212000),
    line('debts', 'Car loan', 11500),
    line('debts', 'Student loan', 18000),
    line('debts', 'Credit cards', 7700),
  ],
  history: [], // [{ date: 'YYYY-MM-DD', own, owe }]
};
let state = structuredClone(DEFAULTS);
try {
  const s = JSON.parse(localStorage.getItem(KEY));
  if (s && Array.isArray(s.lines)) state = { ...DEFAULTS, ...s, history: Array.isArray(s.history) ? s.history : [] };
} catch { /* defaults */ }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* storage unavailable */ } };

/* ---------- Math ---------- */
function totals() {
  const byGroup = Object.fromEntries(GROUPS.map((g) => [g.key, 0]));
  for (const l of state.lines) if (byGroup[l.group] !== undefined) byGroup[l.group] += Number(l.amount) || 0;
  const own = byGroup.cash + byGroup.invest + byGroup.property;
  const owe = byGroup.debts;
  return { byGroup, own, owe, net: own - owe };
}
// Most recent snapshot from an earlier date (today's own snapshot doesn't count as "last time").
const lastSnap = () => [...state.history].reverse().find((h) => h.date < todayIso());

/* ---------- Chart (plain SVG) ---------- */
const NS = 'http://www.w3.org/2000/svg';
function el(tag, attrs = {}, text) {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  if (text != null) e.textContent = text;
  return e;
}
function niceStep(range) {
  const raw = Math.max(range, 1) / 4;
  const p = Math.pow(10, Math.floor(Math.log10(raw)));
  return [1, 2, 2.5, 5, 10].map((m) => m * p).find((s) => s >= raw);
}
function renderChart() {
  const box = $('chart');
  const pts = state.history.map((h) => ({ date: h.date, net: h.own - h.owe }));
  const empty = $('chart-empty');
  if (pts.length < 2) {
    box.innerHTML = '';
    box.hidden = true;
    empty.hidden = false;
    empty.textContent = pts.length
      ? 'One snapshot saved. Save another next month and your progress line appears here.'
      : 'No snapshots yet. Save today’s snapshot to start your history.';
    return;
  }
  box.hidden = false;
  empty.hidden = true;
  const W = 900, H = 260, L = 70, R = 20, T = 18, B = 30;
  const vals = pts.map((p) => p.net);
  let lo = Math.min(0, ...vals), hi = Math.max(0, ...vals);
  const step = niceStep((hi - lo) * 1.05);
  lo = Math.floor(lo / step) * step; hi = Math.ceil((hi * 1.05) / step) * step || step;
  const t0 = Date.parse(pts[0].date), t1 = Date.parse(pts[pts.length - 1].date);
  const x = (iso) => L + ((Date.parse(iso) - t0) / Math.max(t1 - t0, 1)) * (W - L - R);
  const y = (v) => T + (1 - (v - lo) / (hi - lo)) * (H - T - B);
  const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img' });
  svg.appendChild(el('title', {}, 'Net worth at each saved snapshot'));
  for (let v = lo; v <= hi + 1e-9; v += step) {
    svg.appendChild(el('line', { x1: L, x2: W - R, y1: y(v), y2: y(v), class: Math.abs(v) < 1e-9 ? 'axis' : 'grid-line' }));
    svg.appendChild(el('text', { x: L - 8, y: y(v) + 4, 'text-anchor': 'end' }, short(v)));
  }
  // Up to ~6 date labels, always first and last.
  const every = Math.max(1, Math.ceil(pts.length / 6));
  pts.forEach((p, i) => {
    if (i % every && i !== pts.length - 1) return;
    if (i !== pts.length - 1 && pts.length - 1 - i < every) return;
    const anchor = i === 0 ? 'start' : i === pts.length - 1 ? 'end' : 'middle';
    svg.appendChild(el('text', { x: x(p.date), y: H - 8, 'text-anchor': anchor }, monthLabel(p.date)));
  });
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${x(p.date).toFixed(1)} ${y(p.net).toFixed(1)}`).join('');
  svg.appendChild(el('path', { d: `${d}L${x(pts[pts.length - 1].date)} ${y(Math.max(lo, 0))}L${x(pts[0].date)} ${y(Math.max(lo, 0))}Z`, class: 'area' }));
  svg.appendChild(el('path', { d, class: 'line' }));
  pts.forEach((p) => svg.appendChild(el('circle', { cx: x(p.date), cy: y(p.net), r: 4, class: 'dbl-dot' })));
  box.innerHTML = '';
  box.appendChild(svg);
}

/* ---------- Render: line items (only on structural changes, so typing keeps focus) ---------- */
const $ = (id) => document.getElementById(id);

function renderGroups() {
  $('nw-groups').innerHTML = GROUPS.map((g) => {
    const rows = state.lines.filter((l) => l.group === g.key).map((l) => `
      <div class="sp-line" data-id="${l.id}">
        <input class="sp-name" value="${esc(l.name)}" maxlength="50" placeholder="Name" aria-label="${g.name} name">
        <span class="sp-amt-wrap"><span aria-hidden="true">$</span><input class="sp-amt" type="number" min="0" step="100" inputmode="decimal" value="${l.amount || ''}" placeholder="0" aria-label="${esc(l.name || g.name)} amount"></span>
        <button type="button" class="small danger sp-del" aria-label="Remove ${esc(l.name || 'item')}" title="Remove">×</button>
      </div>`).join('');
    const importBtn = g.key === 'debts' ? '<button type="button" class="small" id="use-debt" hidden>Use debts from my Debt Payoff Planner</button>' : '';
    return `<section class="card sp-group nw-${g.key}" data-group="${g.key}">
      <div class="sp-group-head">
        <h2><span class="sw nw-sw-${g.key}"></span>${g.name}</h2>
        <span class="sp-group-total" id="total-${g.key}"></span>
      </div>
      <p class="hint sp-group-hint">${g.hint}</p>
      <div class="sp-lines">${rows || '<p class="hint">Nothing here yet.</p>'}</div>
      <div class="nw-group-actions"><button type="button" class="small sp-add" data-add="${g.key}">+ Add line</button>${importBtn}</div>
    </section>`;
  }).join('');
  // Offer to pull balances from the Debt Payoff Planner if it has any.
  const btn = $('use-debt');
  try {
    const d = JSON.parse(localStorage.getItem('debt-v1') || 'null');
    if (d && Array.isArray(d.debts) && d.debts.some((x) => Number(x.balance) > 0)) btn.hidden = false;
  } catch { /* none */ }
  renderTotals();
}

/* ---------- Render: everything that depends on the numbers ---------- */
function renderTotals() {
  const t = totals();
  for (const g of GROUPS) $(`total-${g.key}`).textContent = money(t.byGroup[g.key]);

  // Hero
  $('hero-num').textContent = t.net < 0 ? `−${money(-t.net)}` : money(t.net);
  $('hero-sub').textContent = `You own ${money(t.own)} and owe ${money(t.owe)}`;
  const v = $('verdict');
  v.className = 'verdict';
  const prev = lastSnap();
  const change = prev ? t.net - (prev.own - prev.owe) : null;
  const since = prev ? ` since ${dateLabel(prev.date)}` : '';
  if (prev && change > 0.5) {
    v.classList.add('verdict-skip');
    v.textContent = `Up ${money(change)}${since}. Keep going.`;
  } else if (prev && change < -0.5) {
    v.classList.add('verdict-buy');
    v.textContent = `Down ${money(-change)}${since}. Markets and home values move; look at the long-term trend and what you can control.`;
  } else if (t.own === 0 && t.owe === 0) {
    v.textContent = 'Add what you own and what you owe to see your net worth.';
  } else if (t.net >= 0) {
    v.classList.add('verdict-skip');
    v.textContent = 'You own more than you owe. Save a snapshot to start tracking your progress.';
  } else {
    v.classList.add('verdict-even');
    v.textContent = 'You owe more than you own right now. That’s common early on, and every payment moves this number up.';
  }

  // Stats
  const ratio = t.own > 0 ? Math.round((t.owe / t.own) * 100) : null;
  const liquid = t.byGroup.cash + t.byGroup.invest;
  $('stats').innerHTML = `
    <div class="stat"><div class="k">Cash &amp; investments</div><div class="v">${money(liquid)}</div></div>
    <div class="stat"><div class="k">Debt as % of what you own</div><div class="v">${ratio == null ? '—' : `${ratio}%`}</div></div>
    <div class="stat"><div class="k">Change since last snapshot</div><div class="v">${change == null ? '—' : signed(change)}</div></div>`;

  // Own vs. owe bars on one scale
  const scale = Math.max(t.own, t.owe, 1);
  const seg = (key, val, label, bar) => {
    const w = (val / scale) * 100;
    if (w <= 0) return '';
    return `<span class="sp-seg nw-bg-${key}" style="width:${w.toFixed(2)}%" title="${esc(label)}: ${money(val)}">${w >= bar.length * 1.1 ? esc(bar) : ''}</span>`;
  };
  $('nw-bars').innerHTML = `
    <div class="sp-bar-row"><span class="sp-bar-label">Own ${short(t.own)}</span><div class="sp-bar nw-bar">${GROUPS.filter((g) => g.side === 'own').map((g) => seg(g.key, t.byGroup[g.key], g.name, g.bar)).join('')}</div></div>
    <div class="sp-bar-row"><span class="sp-bar-label">Owe ${short(t.owe)}</span><div class="sp-bar nw-bar">${seg('debts', t.owe, 'Debts', 'Debts')}</div></div>`;
  $('nw-legend').innerHTML = GROUPS.map((g) => `<span class="lg"><span class="sw nw-sw-${g.key}"></span>${g.name}</span>`).join('');

  // Snapshot box
  const todays = state.history.find((h) => h.date === todayIso());
  $('snap-text').textContent = todays
    ? (todays.own === t.own && todays.owe === t.owe ? 'Today’s snapshot is saved.' : 'You changed numbers since saving today. Save again to update it.')
    : prev ? `Last snapshot: ${dateLabel(prev.date)}.` : 'No snapshots saved yet.';
  $('save-snap').textContent = todays ? 'Update today’s snapshot' : 'Save today’s snapshot';

  try {
    if (t.own > 0 || t.owe > 0) localStorage.setItem('net-worth-summary', JSON.stringify({ net: t.net, change }));
    else localStorage.removeItem('net-worth-summary');
  } catch { /* storage unavailable */ }
}

function renderHistory() {
  const rows = state.history.map((h, i) => {
    const net = h.own - h.owe;
    const before = i ? state.history[i - 1].own - state.history[i - 1].owe : null;
    const ch = before == null ? null : net - before;
    return `<tr><td>${dateLabel(h.date)}</td><td class="num">${money(h.own)}</td><td class="num">${money(h.owe)}</td>
      <td class="num"><strong>${net < 0 ? `−${money(-net)}` : money(net)}</strong></td>
      <td class="num ${ch == null ? 'muted' : ch >= 0 ? 'nw-up' : 'nw-down'}">${ch == null ? '—' : signed(ch)}</td>
      <td class="num"><button type="button" class="small danger sp-del" data-del-snap="${h.date}" aria-label="Delete snapshot from ${dateLabel(h.date)}" title="Delete">×</button></td></tr>`;
  }).reverse().join('');
  $('history').innerHTML = rows;
  $('history-wrap').hidden = !state.history.length;
  renderChart();
}

/* ---------- Actions ---------- */
const groupsEl = $('nw-groups');
groupsEl.addEventListener('input', (e) => {
  const row = e.target.closest('.sp-line');
  if (!row) return;
  const l = state.lines.find((x) => x.id === row.dataset.id);
  if (!l) return;
  if (e.target.classList.contains('sp-name')) { l.name = e.target.value; save(); return; }
  if (e.target.classList.contains('sp-amt')) {
    const v = e.target.value === '' ? 0 : Number(e.target.value);
    if (!(v >= 0 && v <= 1e9)) return;
    l.amount = v; save(); renderTotals();
  }
});
groupsEl.addEventListener('click', (e) => {
  if (e.target.id === 'use-debt') {
    try {
      const d = JSON.parse(localStorage.getItem('debt-v1') || 'null');
      const add = (d?.debts || []).filter((x) => Number(x.balance) > 0);
      if (!add.length) return;
      // Replace debts with the same name; add the rest.
      for (const x of add) {
        const same = state.lines.find((l) => l.group === 'debts' && l.name.trim().toLowerCase() === String(x.name || '').trim().toLowerCase());
        if (same) same.amount = Number(x.balance);
        else state.lines.push(line('debts', x.name || 'Debt', Number(x.balance)));
      }
      save(); renderGroups();
    } catch { /* ignore */ }
    return;
  }
  const add = e.target.closest('[data-add]');
  if (add) {
    const l = line(add.dataset.add, '', 0);
    state.lines.push(l); save(); renderGroups();
    groupsEl.querySelector(`[data-id="${l.id}"] .sp-name`).focus();
    return;
  }
  const del = e.target.closest('.sp-del');
  if (del) {
    const id = del.closest('.sp-line').dataset.id;
    state.lines = state.lines.filter((x) => x.id !== id);
    save(); renderGroups();
  }
});
$('save-snap').addEventListener('click', () => {
  const t = totals();
  const date = todayIso();
  state.history = state.history.filter((h) => h.date !== date);
  state.history.push({ date, own: t.own, owe: t.owe });
  state.history.sort((a, b) => a.date.localeCompare(b.date));
  save(); renderTotals(); renderHistory();
});
$('history').addEventListener('click', (e) => {
  const b = e.target.closest('[data-del-snap]');
  if (!b) return;
  if (!confirm(`Delete the snapshot from ${dateLabel(b.dataset.delSnap)}?`)) return;
  state.history = state.history.filter((h) => h.date !== b.dataset.delSnap);
  save(); renderTotals(); renderHistory();
});

renderGroups();
renderHistory();
