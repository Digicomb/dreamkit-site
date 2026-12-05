/* Credit Card Minimum Trap: how long minimum payments take, and what a steady payment saves. */

/* ---------- Formatting ---------- */
const money = (v) => v.toLocaleString(undefined, { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
const short = (v) => (v >= 1000 ? `$${+(v / 1000).toFixed(1)}K` : `$${Math.round(v)}`);
const span = (m) => {
  if (m == null) return 'Never';
  const y = Math.floor(m / 12), mo = m % 12;
  if (!y) return `${mo} month${mo === 1 ? '' : 's'}`;
  return `${y} yr${y === 1 ? '' : 's'}${mo ? ` ${mo} mo` : ''}`;
};
const spanLong = (m) => {
  const y = Math.floor(m / 12), mo = m % 12;
  if (!y) return `${mo} month${mo === 1 ? '' : 's'}`;
  return `${y} year${y === 1 ? '' : 's'}${mo ? `, ${mo} month${mo === 1 ? '' : 's'}` : ''}`;
};

/* ---------- State ---------- */
const KEY = 'card-trap-v1';
const DEFAULTS = { balance: 5000, apr: 22.9, fixed: 200, rule: '1i', floor: 35 };
let state = { ...DEFAULTS };
try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && typeof s === 'object') state = { ...DEFAULTS, ...s }; } catch { /* defaults */ }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* storage unavailable */ } };
const MAX_MONTHS = 100 * 12;

/* ---------- Math ---------- */
function minimumFor(bal, interest) {
  const base = state.rule === '1i' ? bal * 0.01 + interest : (bal + interest) * (Number(state.rule) / 100);
  return Math.max(state.floor, base);
}
// payment: a number (fixed) or 'min'. Returns months to payoff (null if never), interest and the balance path.
function payoff(payment) {
  const r = state.apr / 100 / 12;
  let bal = state.balance, interestPaid = 0, m = 0;
  const path = [bal];
  while (bal > 0.005 && m < MAX_MONTHS) {
    const interest = bal * r;
    let pay = payment === 'min' ? minimumFor(bal, interest) : payment;
    pay = Math.min(pay, bal + interest);
    if (pay <= interest + 1e-9) return { months: null, interest: Infinity, path };
    bal = bal + interest - pay;
    interestPaid += interest;
    m++;
    path.push(Math.max(0, bal));
  }
  if (bal > 0.005) return { months: null, interest: Infinity, path };
  return { months: m, interest: interestPaid, path };
}
// Monthly payment that clears the balance in n months.
function paymentFor(n) {
  const r = state.apr / 100 / 12;
  return r === 0 ? state.balance / n : (state.balance * r) / (1 - Math.pow(1 + r, -n));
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
  const step = [1, 2, 2.5, 5, 10].map((x) => x * p).find((x) => x >= raw);
  return { step, max: Math.ceil(peak / step) * step || step };
}
function renderChart(minRes, fixRes) {
  const box = $('chart');
  const W = 900, H = 260, L = 64, R = 20, T = 18, B = 30;
  const months = Math.max(12, minRes.path.length - 1, fixRes ? fixRes.path.length - 1 : 0);
  const { step, max } = niceScale(state.balance * 1.05);
  const x = (m) => L + (m / months) * (W - L - R);
  const y = (v) => T + (1 - v / max) * (H - T - B);
  const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img' });
  svg.appendChild(el('title', {}, 'Card balance over time: minimum payments vs. your payment'));
  for (let v = 0; v <= max + 1e-9; v += step) {
    svg.appendChild(el('line', { x1: L, x2: W - R, y1: y(v), y2: y(v), class: v ? 'grid-line' : 'axis' }));
    svg.appendChild(el('text', { x: L - 8, y: y(v) + 4, 'text-anchor': 'end' }, short(v)));
  }
  const yrs = months / 12;
  const every = yrs > 40 ? 10 : yrs > 16 ? 5 : yrs > 6 ? 2 : 1;
  for (let yr = 0; yr * 12 <= months; yr += every) {
    svg.appendChild(el('text', { x: x(yr * 12), y: H - 8, 'text-anchor': yr === 0 ? 'start' : 'middle' }, yr === 0 ? 'Now' : `${yr} yr`));
  }
  const path = (p) => p.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join('');
  svg.appendChild(el('path', { d: `${path(minRes.path)}L${x(minRes.path.length - 1)} ${y(0)}L${x(0)} ${y(0)}Z`, class: 'ct-area' }));
  svg.appendChild(el('path', { d: path(minRes.path), class: 'ct-min' }));
  if (fixRes) {
    svg.appendChild(el('path', { d: path(fixRes.path), class: 'line' }));
    if (fixRes.months) {
      svg.appendChild(el('circle', { cx: x(fixRes.months), cy: y(0), r: 5, class: 'dbl-dot' }));
    }
  }
  box.innerHTML = '';
  box.appendChild(svg);
}

/* ---------- Render ---------- */
const $ = (id) => document.getElementById(id);
const FIELDS = ['balance', 'apr', 'fixed', 'floor'];

function render() {
  const active = document.activeElement;
  for (const f of FIELDS) if ($(f) !== active) $(f).value = state[f];
  $('rule').value = state.rule;

  const v = $('verdict');
  v.className = 'verdict';
  if (!(state.balance > 0)) {
    $('hero-num').textContent = '—';
    $('hero-sub').textContent = 'Enter your card balance to start.';
    v.textContent = '';
    $('stats').innerHTML = '';
    $('table').innerHTML = '';
    $('chart').innerHTML = '';
    try { localStorage.removeItem('card-trap-summary'); } catch { /* storage unavailable */ }
    return;
  }

  const r = state.apr / 100 / 12;
  const firstInterest = state.balance * r;
  const firstMin = Math.min(minimumFor(state.balance, firstInterest), state.balance + firstInterest);
  const minRes = payoff('min');
  const fixRes = state.fixed > 0 ? payoff(state.fixed) : null;

  // Hero
  if (minRes.months == null) {
    $('hero-num').textContent = 'Forever';
    $('hero-sub').textContent = `The minimum of ${money(Math.ceil(firstMin))} doesn’t cover the interest, so the balance never goes down.`;
  } else {
    $('hero-num').textContent = spanLong(minRes.months);
    $('hero-sub').textContent = `and ${money(minRes.interest)} in interest, starting at ${money(Math.ceil(firstMin))} a month`;
  }
  if (!fixRes) {
    v.textContent = '';
  } else if (fixRes.months == null) {
    v.classList.add('verdict-buy');
    v.textContent = `${money(state.fixed)} a month doesn’t cover the ${money(firstInterest)} of interest each month. Try a larger payment.`;
  } else if (minRes.months != null && fixRes.months >= minRes.months) {
    v.classList.add('verdict-even');
    v.textContent = `${money(state.fixed)} a month is about the same as the minimum. Try a larger payment to see the difference.`;
  } else {
    const saved = minRes.months == null ? null : minRes.interest - fixRes.interest;
    const faster = minRes.months == null ? null : minRes.months - fixRes.months;
    v.classList.add('verdict-skip');
    v.textContent = saved == null
      ? `Paying ${money(state.fixed)} a month clears it in ${spanLong(fixRes.months)}.`
      : `Paying ${money(state.fixed)} a month clears it in ${spanLong(fixRes.months)}, ${spanLong(faster)} sooner, and saves ${money(saved)} in interest.`;
  }

  // Stats
  const p3 = paymentFor(36);
  $('stats').innerHTML = `
    <div class="stat"><div class="k">This month’s minimum</div><div class="v">${money(Math.ceil(firstMin))}</div></div>
    <div class="stat"><div class="k">Interest this month</div><div class="v">${money(firstInterest)}</div></div>
    <div class="stat"><div class="k">To be debt-free in 3 years</div><div class="v">${money(Math.ceil(p3))}<small> /mo</small></div></div>`;

  renderChart(minRes, fixRes);

  // Comparison table
  const steady = Math.ceil(firstMin);
  const options = [
    { label: 'Minimum only', sub: 'shrinks as you pay', pay: 'min' },
    { label: `${money(steady)}`, sub: 'first minimum, kept steady', pay: steady },
    { label: `${money(Math.ceil(p3))}`, sub: 'debt-free in 3 years', pay: Math.ceil(p3) },
    { label: `${money(Math.ceil(paymentFor(24)))}`, sub: 'debt-free in 2 years', pay: Math.ceil(paymentFor(24)) },
  ];
  if (state.fixed > 0 && !options.some((o) => o.pay === state.fixed)) options.push({ label: money(state.fixed), sub: 'your payment', pay: state.fixed });
  options.sort((a, b) => (a.pay === 'min' ? -1 : b.pay === 'min' ? 1 : a.pay - b.pay));
  $('table').innerHTML = options.map((o) => {
    const res = o.pay === 'min' ? minRes : payoff(o.pay);
    const picked = o.pay === state.fixed;
    const row = o.pay === 'min' ? '<tr>' : `<tr class="term-row${picked ? ' is-picked' : ''}" data-pay="${o.pay}" tabindex="0">`;
    return `${row}<td>${o.label}<small class="ct-sub">${o.sub}</small></td>
      <td class="num">${span(res.months)}</td>
      <td class="num">${res.months == null ? '—' : money(res.interest)}</td></tr>`;
  }).join('');

  try {
    localStorage.setItem('card-trap-summary', JSON.stringify({ months: minRes.months, interest: minRes.interest }));
  } catch { /* storage unavailable */ }
}

/* ---------- Debt Payoff Planner cards ---------- */
let debts = [];
try {
  const d = JSON.parse(localStorage.getItem('debt-v1') || 'null');
  debts = (d?.debts || []).filter((x) => Number(x.balance) > 0);
} catch { /* none */ }
if (debts.length) {
  $('from-debt-wrap').hidden = false;
  $('from-debt').innerHTML = '<option value="">Choose a card…</option>'
    + debts.map((x, i) => `<option value="${i}">${String(x.name || 'Debt').replace(/[&<>"']/g, '')} · ${money(Number(x.balance))}</option>`).join('');
  $('from-debt').addEventListener('change', (e) => {
    const x = debts[Number(e.target.value)];
    if (!x) return;
    state.balance = Number(x.balance);
    if (Number(x.apr) >= 0) state.apr = Number(x.apr);
    save(); render();
  });
}

/* ---------- Actions ---------- */
const LIMITS = { balance: [0, 1e7], apr: [0, 40], fixed: [0, 1e6], floor: [0, 1000] };
for (const f of FIELDS) {
  $(f).addEventListener('input', (e) => {
    const val = e.target.value === '' ? 0 : Number(e.target.value);
    const [lo, hi] = LIMITS[f];
    if (!(val >= lo && val <= hi)) return;
    state[f] = val; save(); render();
  });
}
$('rule').addEventListener('change', (e) => { state.rule = e.target.value; save(); render(); });
const pick = (row) => { state.fixed = Number(row.dataset.pay); save(); render(); };
$('table').addEventListener('click', (e) => { const row = e.target.closest('[data-pay]'); if (row) pick(row); });
$('table').addEventListener('keydown', (e) => {
  const row = e.target.closest('[data-pay]');
  if (row && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); pick(row); }
});

render();
