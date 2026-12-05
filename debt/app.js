/* Debt Payoff Planner: snowball vs. avalanche vs. minimums only. */

/* ---------- Simulation (pure) ---------- */
const MAX_MONTHS = 600; // 50 years: treat as "never"

// strategy: 'avalanche' | 'snowball' | 'minimums'
function simulate(debts, extra, strategy) {
  const list = debts.map((d) => ({ ...d, bal: d.balance, paidMonth: null, interest: 0 }));
  const order = [...list].sort(strategy === 'snowball'
    ? (a, b) => a.balance - b.balance || b.apr - a.apr
    : (a, b) => b.apr - a.apr || a.balance - b.balance);
  // With rollover, the monthly budget stays at the original total (minimums + extra).
  const budget = list.reduce((s, d) => s + d.min, 0) + (strategy === 'minimums' ? 0 : extra);
  const totals = [list.reduce((s, d) => s + d.bal, 0)];
  let month = 0, totalInterest = 0;

  while (month < MAX_MONTHS && list.some((d) => d.bal > 0.005)) {
    month++;
    for (const d of list) if (d.bal > 0) {
      const i = (d.bal * d.apr) / 100 / 12;
      d.bal += i; d.interest += i; totalInterest += i;
    }
    let left = budget;
    for (const d of list) if (d.bal > 0) {
      const pay = Math.min(d.min, d.bal);
      d.bal -= pay; left -= pay;
    }
    if (strategy !== 'minimums') {
      for (const d of order) {
        if (left <= 0.005) break;
        if (d.bal <= 0) continue;
        const pay = Math.min(left, d.bal);
        d.bal -= pay; left -= pay;
      }
    }
    for (const d of list) if (d.bal <= 0.005 && d.paidMonth === null) { d.bal = 0; d.paidMonth = month; }
    totals.push(list.reduce((s, d) => s + Math.max(0, d.bal), 0));
  }
  const done = list.every((d) => d.paidMonth !== null);
  return { months: done ? month : null, totalInterest, totals, order, byId: Object.fromEntries(list.map((d) => [d.id, d])) };
}

/* ---------- Formatting ---------- */
const money = (v, cents = false) =>
  v.toLocaleString(undefined, { style: 'currency', currency: 'USD', minimumFractionDigits: cents ? 2 : 0, maximumFractionDigits: cents ? 2 : 0 });
const short = (v) => (Math.abs(v) >= 1000 ? `$${+(v / 1000).toFixed(v >= 10000 ? 0 : 1)}K` : `$${Math.round(v)}`);
const esc = (s) => String(s).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const now = new Date();
const monthLabel = (m) => { const i = now.getFullYear() * 12 + now.getMonth() + m; return `${MONTHS[i % 12]} ${Math.floor(i / 12)}`; };
const span = (m) => { const y = Math.floor(m / 12), r = m % 12; return [y && `${y} yr`, r && `${r} mo`].filter(Boolean).join(' ') || '0 mo'; };

/* ---------- State ---------- */
const KEY = 'debt-v1';
const uid = () => Math.random().toString(36).slice(2, 10);
const DEFAULTS = {
  extra: 200, strategy: 'avalanche',
  debts: [
    { id: uid(), name: 'Visa card', balance: 6500, apr: 24.9, min: 165 },
    { id: uid(), name: 'Store card', balance: 1200, apr: 19.9, min: 40 },
    { id: uid(), name: 'Personal loan', balance: 3000, apr: 11, min: 95 },
    { id: uid(), name: 'Car loan', balance: 11500, apr: 6.9, min: 310 },
  ],
};
let state = structuredClone(DEFAULTS);
try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && Array.isArray(s.debts)) state = { ...DEFAULTS, ...s }; } catch { /* defaults */ }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* storage unavailable */ } };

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
function renderChart(container, series, picked) {
  container.innerHTML = '';
  const W = 900, H = 280, L = 64, R = 16, T = 16, B = 30;
  // Show until the slower of snowball/avalanche finishes (minimums may run far longer).
  const fast = series.filter((s) => s.key !== 'minimums').map((s) => s.sim.totals.length - 1);
  const minLen = series.find((s) => s.key === 'minimums').sim.totals.length - 1;
  const months = Math.max(12, Math.min(Math.max(...fast) * 1.6, minLen));
  const peak = Math.max(...series.map((s) => s.sim.totals[0]));
  const { step: yStep, max: yMax } = niceScale(peak * 1.04);
  const x = (m) => L + (m / months) * (W - L - R);
  const y = (v) => T + (1 - v / yMax) * (H - T - B);
  const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img' });
  svg.appendChild(el('title', {}, 'Total debt balance by month for each payoff method'));
  for (let v = 0; v <= yMax + 1e-9; v += yStep) {
    const yy = y(v);
    if (v > 0) svg.appendChild(el('line', { x1: L, x2: W - R, y1: yy, y2: yy, class: 'grid-line' }));
    svg.appendChild(el('text', { x: L - 8, y: yy + 4, 'text-anchor': 'end' }, short(v)));
  }
  const xStep = months > 120 ? 24 : months > 48 ? 12 : 6;
  for (let m = 0; m <= months; m += xStep) {
    svg.appendChild(el('text', { x: x(m), y: H - 8, 'text-anchor': m === 0 ? 'start' : 'middle' }, m === 0 ? 'Now' : monthLabel(m)));
  }
  for (const s of series) {
    const pts = s.sim.totals.slice(0, Math.ceil(months) + 1);
    const d = pts.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join('');
    svg.appendChild(el('path', { d, class: `mline ${s.cls}${s.key === picked ? ' is-picked' : ''}` }));
  }
  svg.appendChild(el('line', { x1: L, x2: W - R, y1: y(0), y2: y(0), class: 'axis' }));
  container.appendChild(svg);
}

/* ---------- Render ---------- */
const $ = (id) => document.getElementById(id);
const NAMES = { avalanche: 'Avalanche', snowball: 'Snowball', minimums: 'Minimums only' };

function render() {
  $('extra').value = state.extra;
  $('strategy').value = state.strategy;
  const debts = state.debts;
  if (!debts.length) {
    $('hero-num').textContent = '—';
    $('hero-sub').textContent = 'Add a debt to get started.';
    $('verdict').textContent = '';
    ['compare', 'chart', 'debts', 'chart-legend', 'budget-note', 'min-warn'].forEach((id) => { $(id).innerHTML = ''; });
    localStorage.removeItem('debt-summary');
    return;
  }
  const sims = {
    avalanche: simulate(debts, state.extra, 'avalanche'),
    snowball: simulate(debts, state.extra, 'snowball'),
    minimums: simulate(debts, state.extra, 'minimums'),
  };
  const pick = sims[state.strategy];
  const base = sims.minimums;
  const totalMin = debts.reduce((s, d) => s + d.min, 0);

  $('budget-note').textContent = `${money(totalMin + state.extra, true)} a month total: ${money(totalMin, true)} in minimums + ${money(state.extra, true)} extra.`;
  if (pick.months) {
    $('hero-label').textContent = 'You could be debt-free by';
    $('hero-num').textContent = monthLabel(pick.months);
    $('hero-sub').textContent = `${span(pick.months)} with the ${NAMES[state.strategy].toLowerCase()} method, paying ${money(pick.totalInterest)} in interest`;
    const saved = base.months ? base.totalInterest - pick.totalInterest : null;
    $('verdict').textContent = base.months
      ? `Compared with paying only minimums, that's ${span(base.months - pick.months)} sooner and ${money(saved)} less interest.`
      : 'Paying only the minimums would never clear this debt. Your plan does.';
  } else {
    $('hero-label').textContent = 'With these payments';
    $('hero-num').textContent = 'Not paid off';
    $('hero-sub').textContent = 'The payments don\'t keep up with the interest. Add more each month.';
    $('verdict').textContent = '';
  }

  // Comparison cards
  const winner = sims.avalanche.totalInterest <= sims.snowball.totalInterest ? 'avalanche' : 'snowball';
  $('compare').innerHTML = ['minimums', 'snowball', 'avalanche'].map((k) => {
    const s = sims[k];
    const picked = k === state.strategy;
    const firstWin = k !== 'minimums' ? s.order.find((d) => s.byId[d.id].paidMonth) : null;
    return `<button type="button" class="cmp cmp-${k}${picked ? ' is-picked' : ''}" ${k === 'minimums' ? 'disabled' : `data-pick="${k}"`}>
      <span class="cmp-name">${NAMES[k]}${k === winner && sims.avalanche.totalInterest !== sims.snowball.totalInterest ? ' <em>saves most</em>' : ''}</span>
      <span class="cmp-date">${s.months ? monthLabel(s.months) : 'Never'}</span>
      <span class="cmp-meta">${s.months ? `${span(s.months)} · ${money(s.totalInterest)} interest` : 'Payments don\'t cover interest'}</span>
      ${firstWin ? `<span class="cmp-meta">First debt gone: ${esc(firstWin.name)}, ${monthLabel(s.byId[firstWin.id].paidMonth)}</span>` : ''}
    </button>`;
  }).join('');

  renderChart($('chart'), [
    { key: 'minimums', cls: 'ln-min', sim: base },
    { key: 'snowball', cls: 'ln-snow', sim: sims.snowball },
    { key: 'avalanche', cls: 'ln-aval', sim: sims.avalanche },
  ], state.strategy);
  $('chart-legend').innerHTML = [['Minimums only', 'ln-min'], ['Snowball', 'ln-snow'], ['Avalanche', 'ln-aval']]
    .map(([n, c]) => `<span class="lg"><span class="sw ${c}-sw"></span>${n}</span>`).join('');

  $('order-title').textContent = `Your debts, in ${NAMES[state.strategy].toLowerCase()} payoff order`;
  $('debts').innerHTML = pick.order.map((d, i) => {
    const r = pick.byId[d.id];
    return `<tr>
      <td class="muted">${i + 1}</td>
      <td><strong>${esc(d.name)}</strong></td>
      <td class="num">${money(d.balance)}</td>
      <td class="num">${+d.apr.toFixed(2)}%</td>
      <td class="num">${money(d.min)}</td>
      <td class="num">${r.paidMonth ? monthLabel(r.paidMonth) : 'Not paid off'}</td>
      <td class="row-actions"><button type="button" class="small" data-edit="${d.id}">Edit</button><button type="button" class="small danger" data-del="${d.id}">Delete</button></td>
    </tr>`;
  }).join('');

  const under = debts.filter((d) => d.min <= (d.balance * d.apr) / 100 / 12);
  $('min-warn').textContent = under.length
    ? `The minimum on ${under.map((d) => d.name).join(', ')} doesn't cover the monthly interest, so that balance grows unless you pay more.`
    : '';

  try {
    localStorage.setItem('debt-summary', JSON.stringify({ months: pick.months, date: pick.months ? monthLabel(pick.months) : null, strategy: NAMES[state.strategy], count: debts.length }));
  } catch { /* storage unavailable */ }
}

/* ---------- Actions ---------- */
$('compare').addEventListener('click', (e) => {
  const b = e.target.closest('[data-pick]');
  if (b) { state.strategy = b.dataset.pick; save(); render(); }
});
$('strategy').addEventListener('change', (e) => { state.strategy = e.target.value; save(); render(); });
$('extra').addEventListener('input', (e) => {
  const v = e.target.value === '' ? 0 : Number(e.target.value);
  if (!(v >= 0 && v <= 1e6)) return;
  state.extra = v; save(); render();
});
$('debts').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.edit) startEdit(b.dataset.edit);
  if (b.dataset.del) {
    const d = state.debts.find((x) => x.id === b.dataset.del);
    if (d && confirm(`Delete "${d.name}"?`)) { state.debts = state.debts.filter((x) => x.id !== d.id); save(); render(); }
  }
});

/* ---------- Form ---------- */
const form = $('debt-form');
function resetForm() {
  form.reset();
  $('f-id').value = '';
  $('form-title').textContent = 'Add a debt';
  $('f-submit').textContent = 'Add debt';
  $('f-cancel').hidden = true;
  $('form-error').textContent = '';
}
function startEdit(id) {
  const d = state.debts.find((x) => x.id === id);
  if (!d) return;
  $('f-id').value = d.id;
  $('f-name').value = d.name;
  $('f-balance').value = d.balance;
  $('f-apr').value = d.apr;
  $('f-min').value = d.min;
  $('form-title').textContent = 'Edit debt';
  $('f-submit').textContent = 'Save changes';
  $('f-cancel').hidden = false;
  form.scrollIntoView({ behavior: 'smooth', block: 'center' });
  $('f-name').focus();
}
form.addEventListener('submit', (ev) => {
  ev.preventDefault();
  const name = $('f-name').value.trim();
  const balance = Number($('f-balance').value);
  const apr = Number($('f-apr').value);
  const min = Number($('f-min').value);
  const err = !name ? 'Give the debt a name.'
    : !(balance > 0) ? 'Enter the balance owed.'
    : $('f-apr').value === '' || !(apr >= 0 && apr <= 60) ? 'Enter an interest rate from 0% to 60%.'
    : !(min > 0) ? 'Enter the minimum monthly payment.'
    : '';
  if (err) { $('form-error').textContent = err; return; }
  const id = $('f-id').value;
  const data = { name, balance, apr, min };
  if (id) Object.assign(state.debts.find((x) => x.id === id), data);
  else state.debts.push({ id: uid(), ...data });
  save(); resetForm(); render();
});
$('f-cancel').addEventListener('click', resetForm);

resetForm();
render();
