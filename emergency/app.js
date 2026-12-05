/* Emergency Fund Planner: target = months of essential expenses; when you'll get there. */

/* ---------- Math (pure) ---------- */
const MAX_MONTHS = 600;
// Month-by-month balances until the target is reached (or MAX_MONTHS).
function project(saved, monthly, apy, target) {
  const r = apy / 100 / 12;
  const bal = [saved];
  let b = saved, m = 0;
  while (b < target && m < MAX_MONTHS) {
    b = b * (1 + r) + monthly;
    m++;
    bal.push(b);
    if (monthly <= 0 && r === 0) break;
  }
  return { bal, reach: b >= target ? m : null };
}
const monthOf = (bal, v) => { const i = bal.findIndex((b) => b >= v); return i < 0 ? null : i; };

/* ---------- Formatting ---------- */
const money = (v) => v.toLocaleString(undefined, { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
const short = (v) => (Math.abs(v) >= 1000 ? `$${+(v / 1000).toFixed(v >= 10000 ? 0 : 1)}K` : `$${Math.round(v)}`);
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const now = new Date();
const monthLabel = (m) => { const i = now.getFullYear() * 12 + now.getMonth() + m; return `${MONTHS[i % 12]} ${Math.floor(i / 12)}`; };
const span = (m) => { const y = Math.floor(m / 12), r = m % 12; return [y && `${y} yr`, r && `${r} mo`].filter(Boolean).join(' ') || 'now'; };
const oneDec = (v) => (Math.round(v * 10) / 10).toLocaleString();

/* ---------- State ---------- */
const KEY = 'emergency-v1';
const DEFAULTS = { expenses: 3200, months: 6, saved: 2500, monthly: 400, apy: 4, factors: [] };
let state = { ...DEFAULTS };
try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && typeof s === 'object') state = { ...DEFAULTS, ...s }; } catch { /* defaults */ }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* storage unavailable */ } };

// Needs total from the Spending Plan, if the client has one in this browser.
function spendingNeeds() {
  try {
    const s = JSON.parse(localStorage.getItem('spending-v1'));
    if (!s || !Array.isArray(s.lines)) return 0;
    return s.lines.filter((l) => l.group === 'needs').reduce((a, l) => a + (Number(l.amount) || 0), 0);
  } catch { return 0; }
}

/* ---------- Chart (plain SVG) ---------- */
const NS = 'http://www.w3.org/2000/svg';
function el(tag, attrs = {}, text) {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  if (text != null) e.textContent = text;
  return e;
}
function niceScale(peak) {
  const raw = Math.max(peak, 1) / 4;
  const p = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * p).find((s) => s >= raw);
  return { step, max: Math.ceil(peak / step) * step || step };
}
function renderChart(container, bal, target, miles) {
  container.innerHTML = '';
  const W = 900, H = 260, L = 64, R = 20, T = 18, B = 30;
  const months = Math.max(12, Math.ceil((bal.length - 1) * 1.08));
  const { step: yStep, max: yMax } = niceScale(Math.max(target, bal[bal.length - 1]) * 1.08);
  const x = (m) => L + (m / months) * (W - L - R);
  const y = (v) => T + (1 - v / yMax) * (H - T - B);
  const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img' });
  svg.appendChild(el('title', {}, 'Emergency fund balance by month, with milestones'));
  for (let v = 0; v <= yMax + 1e-9; v += yStep) {
    if (v > 0) svg.appendChild(el('line', { x1: L, x2: W - R, y1: y(v), y2: y(v), class: 'grid-line' }));
    svg.appendChild(el('text', { x: L - 8, y: y(v) + 4, 'text-anchor': 'end' }, short(v)));
  }
  const xStep = months > 120 ? 24 : months > 48 ? 12 : months > 24 ? 6 : 3;
  for (let m = 0; m <= months; m += xStep) {
    svg.appendChild(el('text', { x: x(m), y: H - 8, 'text-anchor': m === 0 ? 'start' : 'middle' }, m === 0 ? 'Now' : monthLabel(m)));
  }
  // Goal line
  svg.appendChild(el('line', { x1: L, x2: W - R, y1: y(target), y2: y(target), class: 'ef-goal' }));
  svg.appendChild(el('text', { x: W - R, y: y(target) - 6, 'text-anchor': 'end', class: 'lbl' }, `Goal ${money(target)}`));
  // Balance (flat after the goal is reached)
  const pts = [...bal];
  while (pts.length - 1 < months) pts.push(pts[pts.length - 1]);
  const line = pts.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join('');
  svg.appendChild(el('path', { d: `${line}L${x(months)} ${y(0)}L${x(0)} ${y(0)}Z`, class: 'area' }));
  svg.appendChild(el('path', { d: line, class: 'line' }));
  // Milestones reached in the future
  for (const ms of miles) {
    if (ms.month == null || ms.month === 0) continue;
    svg.appendChild(el('circle', { cx: x(ms.month), cy: y(ms.value), r: 5, class: 'dbl-dot' }));
  }
  svg.appendChild(el('line', { x1: L, x2: W - R, y1: y(0), y2: y(0), class: 'axis' }));
  container.appendChild(svg);
}

/* ---------- Render ---------- */
const $ = (id) => document.getElementById(id);

function suggestion() {
  return Math.min(12, 3 + state.factors.reduce((a, v) => a + v, 0));
}
function nearestOption(m) {
  return [3, 4, 5, 6, 9, 12].find((o) => o >= m) || 12;
}

function render() {
  $('expenses').value = state.expenses || '';
  $('months').value = String(state.months);
  $('saved').value = state.saved || '';
  $('monthly').value = state.monthly || '';
  $('apy').value = state.apy;
  [...$('factors').querySelectorAll('input')].forEach((c, i) => { c.checked = !!state.factors[i]; });

  const needs = spendingNeeds();
  const useBtn = $('use-spending');
  useBtn.hidden = !(needs > 0) || Math.round(needs) === Math.round(state.expenses);
  useBtn.textContent = `Use needs from my Spending Plan (${money(needs)})`;

  const sug = nearestOption(suggestion());
  const anyFactor = state.factors.some(Boolean);
  $('suggest-text').textContent = !anyFactor
    ? 'Check anything that fits and we’ll suggest a number of months. With none checked, 3 months is a solid start.'
    : sug === state.months
      ? `You're set: ${sug} months fits what you checked.`
      : `Suggested for you: ${sug} months of expenses${state.expenses > 0 ? ` (${money(sug * state.expenses)})` : ''}.`;
  $('use-suggest').hidden = !anyFactor || sug === state.months;

  const target = state.expenses * state.months;
  const covered = state.expenses > 0 ? state.saved / state.expenses : 0;
  $('ef-fill').style.width = `${target > 0 ? Math.min(100, (state.saved / target) * 100) : 0}%`;

  if (!(target > 0)) {
    $('hero-label').textContent = 'Your safety net is ready by';
    $('hero-num').textContent = '—';
    $('hero-sub').textContent = 'Enter your essential monthly expenses to start.';
    $('ef-covered').textContent = '';
    ['stats', 'chart', 'miles', 'whatif'].forEach((id) => { $(id).innerHTML = ''; });
    localStorage.removeItem('emergency-summary');
    return;
  }

  const p = project(state.saved, state.monthly, state.apy, target);
  $('ef-covered').textContent = `You're covered for ${oneDec(Math.min(covered, state.months))} of ${state.months} months today (${Math.min(100, Math.round((state.saved / target) * 100))}%).`;
  if (p.reach === 0) {
    $('hero-label').textContent = 'Your safety net is';
    $('hero-num').textContent = 'Fully funded';
    $('hero-sub').textContent = `${money(state.saved)} covers ${oneDec(covered)} months of essentials. Point new savings toward your dreams.`;
  } else if (p.reach) {
    $('hero-label').textContent = 'Your safety net is ready by';
    $('hero-num').textContent = monthLabel(p.reach);
    $('hero-sub').textContent = `${span(p.reach)} adding ${money(state.monthly)} a month toward ${money(target)}`;
  } else {
    $('hero-label').textContent = 'Your safety net is ready by';
    $('hero-num').textContent = 'Not yet';
    $('hero-sub').textContent = 'Add a monthly amount to see when you\'ll reach your goal.';
  }

  const interest = p.reach ? p.bal[p.bal.length - 1] - state.saved - state.monthly * p.reach : 0;
  $('stats').innerHTML = [
    ['Goal', money(target)],
    ['Still needed', money(Math.max(0, target - state.saved))],
    ['Interest earned on the way', money(Math.max(0, interest))],
  ].map(([k, v]) => `<div class="stat"><div class="k">${k}</div><div class="v">${v}</div></div>`).join('');

  // Milestones
  const raw = [
    { value: 1000, label: 'Starter fund ($1,000)' },
    { value: state.expenses, label: '1 month of expenses' },
    { value: state.expenses * 3, label: '3 months of expenses' },
    { value: target, label: `Full goal: ${state.months} months` },
  ];
  const miles = raw
    .filter((m, i, a) => m.value <= target && a.findIndex((n) => Math.abs(n.value - m.value) < 1) === i)
    .sort((a, b) => a.value - b.value)
    .map((m) => ({ ...m, month: monthOf(p.bal, m.value) }));
  $('miles').innerHTML = miles.map((m) => {
    const done = state.saved >= m.value;
    return `<li class="${done ? 'is-done' : ''}"><span class="ef-mark">${done ? '✓' : ''}</span>
      <span class="ef-mile-name">${m.label}<small>${money(m.value)}</small></span>
      <span class="ef-mile-when">${done ? 'Reached' : m.month != null ? monthLabel(m.month) : 'Not yet'}</span></li>`;
  }).join('');
  renderChart($('chart'), p.bal, target, miles);

  // What-if table
  const amounts = [...new Set([state.monthly, state.monthly + 100, state.monthly + 250, state.monthly + 500].map((v) => Math.round(v)))];
  $('whatif').innerHTML = amounts.map((a) => {
    const r = project(state.saved, a, state.apy, target).reach;
    return `<tr class="term-row${a === Math.round(state.monthly) ? ' is-picked' : ''}" data-amt="${a}" tabindex="0">
      <td>${money(a)}${a === Math.round(state.monthly) ? ' <span class="muted">(now)</span>' : ''}</td>
      <td class="num">${r === 0 ? 'Funded' : r ? monthLabel(r) : 'Not yet'}</td>
      <td class="num">${r ? span(r) : r === 0 ? '—' : 'Not yet'}</td></tr>`;
  }).join('');

  try {
    localStorage.setItem('emergency-summary', JSON.stringify({ covered: Math.min(covered, state.months), months: state.months, date: p.reach ? monthLabel(p.reach) : null, funded: p.reach === 0 }));
  } catch { /* storage unavailable */ }
}

/* ---------- Actions ---------- */
const num = (id, key, max) => $(id).addEventListener('input', (e) => {
  const v = e.target.value === '' ? 0 : Number(e.target.value);
  if (!(v >= 0 && v <= max)) return;
  state[key] = v; save(); render();
});
num('expenses', 'expenses', 1e6);
num('saved', 'saved', 1e8);
num('monthly', 'monthly', 1e6);
num('apy', 'apy', 15);
$('months').addEventListener('change', (e) => { state.months = Number(e.target.value); save(); render(); });
$('use-spending').addEventListener('click', () => { state.expenses = Math.round(spendingNeeds()); save(); render(); });
$('factors').addEventListener('change', () => {
  state.factors = [...$('factors').querySelectorAll('input')].map((c) => (c.checked ? Number(c.value) : 0));
  save(); render();
});
$('use-suggest').addEventListener('click', () => { state.months = nearestOption(suggestion()); save(); render(); });
const pickRow = (e) => {
  const row = e.target.closest('[data-amt]');
  if (!row) return;
  state.monthly = Number(row.dataset.amt); save(); render();
};
$('whatif').addEventListener('click', pickRow);
$('whatif').addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pickRow(e); } });

render();
