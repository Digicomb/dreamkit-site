/* Money Doubling Planner: shows money doubling at a steady yearly return. */

/* ---------- Math (pure) ---------- */
// Growth uses yearly compounding: value(t) = amount * (1 + r)^t.
const rateFromDoubling = (years) => Math.pow(2, 1 / years) - 1;          // exact rate for a doubling time
const doublingFromRate = (r) => Math.log(2) / Math.log(1 + r);           // exact doubling time for a rate
const ruleOf72 = (r) => 72 / (r * 100);                                  // quick estimate
const valueAt = (amount, r, t) => amount * Math.pow(1 + r, t);

/* ---------- Formatting ---------- */
const money = (v, cents = false) =>
  v.toLocaleString(undefined, { style: 'currency', currency: 'USD', minimumFractionDigits: cents ? 2 : 0, maximumFractionDigits: cents ? 2 : 0 });
const short = (v) => {
  const a = Math.abs(v);
  if (a >= 1e9) return `$${+(v / 1e9).toFixed(a >= 1e10 ? 0 : 1)}B`;
  if (a >= 1e6) return `$${+(v / 1e6).toFixed(a >= 1e7 ? 0 : 1)}M`;
  if (a >= 1e3) return `$${+(v / 1e3).toFixed(a >= 1e4 ? 0 : 1)}K`;
  return `$${Math.round(v)}`;
};
const yrs = (n) => `${+n.toFixed(1)} year${+n.toFixed(1) === 1 ? '' : 's'}`;
const pct = (r) => `${+(r * 100).toFixed(2)}%`;
const esc = (s) => String(s).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

/* ---------- State ---------- */
const KEY = 'doubling-v1';
const DEFAULTS = { amount: 10000, doubleYears: 7, years: 35, age: '' };
function load() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (s && s.amount > 0 && s.doubleYears > 0 && s.years > 0) return { ...DEFAULTS, ...s };
  } catch { /* fall through */ }
  return { ...DEFAULTS };
}
let state = load();
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* storage unavailable */ }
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

function renderChart(container, { amount, r, years, doublings, age }) {
  container.innerHTML = '';
  const W = 900, H = 300, L = 64, R = 16, T = 26, B = 30;
  const end = valueAt(amount, r, years);
  const { step: yStep, max: yMax } = niceScale(end * 1.04);
  const x = (t) => L + (t / years) * (W - L - R);
  const y = (v) => T + (1 - v / yMax) * (H - T - B);

  const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img' });
  svg.appendChild(el('title', {}, `Growth of ${money(amount)} over ${years} years, doubling every ${yrs(doublingFromRate(r))}`));

  for (let v = 0; v <= yMax + 1e-9; v += yStep) {
    const yy = y(v);
    if (v > 0) svg.appendChild(el('line', { x1: L, x2: W - R, y1: yy, y2: yy, class: 'grid-line' }));
    svg.appendChild(el('text', { x: L - 8, y: yy + 4, 'text-anchor': 'end' }, short(v)));
  }

  // X labels: about 7 evenly spaced whole years (or ages)
  const xStep = Math.max(1, Math.ceil(years / 7));
  const anchorFor = (px) => (px > W - R - 30 ? 'end' : px < L + 20 ? 'start' : 'middle');
  for (let t = 0; t <= years; t += xStep) {
    const label = age ? `Age ${age + t}` : t === 0 ? 'Now' : `Yr ${t}`;
    svg.appendChild(el('text', { x: x(t), y: H - 8, 'text-anchor': anchorFor(x(t)) }, label));
  }

  // Growth curve
  const n = Math.max(60, years * 8);
  let d = '';
  for (let i = 0; i <= n; i++) {
    const t = (i / n) * years;
    d += `${i ? 'L' : 'M'}${x(t).toFixed(1)} ${y(valueAt(amount, r, t)).toFixed(1)}`;
  }
  const base0 = y(0).toFixed(1);
  svg.appendChild(el('path', { d: `${d}V${base0}H${x(0).toFixed(1)}Z`, class: 'area' }));
  svg.appendChild(el('path', { d, class: 'line' }));
  svg.appendChild(el('line', { x1: L, x2: W - R, y1: base0, y2: base0, class: 'axis' }));

  // Doubling markers (skip labels that would crowd each other)
  let lastLabelX = -Infinity;
  for (const p of doublings) {
    const cx = x(p.t), cy = y(p.value);
    const c = el('circle', { cx, cy, r: 5, class: 'dbl-dot' });
    c.appendChild(el('title', {}, `${p.label}: ${money(p.value)}`));
    svg.appendChild(c);
    if (cx - lastLabelX > 46) {
      svg.appendChild(el('text', { x: cx, y: cy - 10, 'text-anchor': anchorFor(cx), class: 'lbl' }, short(p.value)));
      lastLabelX = cx;
    }
  }

  // Hover readout
  const hover = el('line', { y1: T, y2: H - B, class: 'hover-line', visibility: 'hidden' });
  svg.appendChild(hover);
  const wrap = document.createElement('div');
  wrap.className = 'chart-wrap';
  const tip = document.createElement('div');
  tip.className = 'tip'; tip.hidden = true;
  wrap.append(svg, tip);
  container.appendChild(wrap);

  const show = (clientX) => {
    const rect = svg.getBoundingClientRect();
    const sx = ((clientX - rect.left) / rect.width) * W;
    if (sx < L || sx > W - R) { hide(); return; }
    const t = Math.round(((sx - L) / (W - L - R)) * years);
    const v = valueAt(amount, r, t);
    hover.setAttribute('x1', x(t)); hover.setAttribute('x2', x(t));
    hover.setAttribute('visibility', 'visible');
    tip.hidden = false;
    tip.innerHTML = `<strong>${money(v)}</strong> &middot; ${age ? `age ${age + t}` : t === 0 ? 'now' : `year ${t}`}`;
    tip.style.left = `${(x(t) / W) * rect.width}px`;
    tip.style.top = `${(y(v) / H) * rect.height}px`;
  };
  const hide = () => { hover.setAttribute('visibility', 'hidden'); tip.hidden = true; };
  svg.addEventListener('mousemove', (ev) => show(ev.clientX));
  svg.addEventListener('touchmove', (ev) => show(ev.touches[0].clientX), { passive: true });
  svg.addEventListener('mouseleave', hide);
}

/* ---------- Render ---------- */
const $ = (id) => document.getElementById(id);

function render() {
  const { amount, doubleYears, years } = state;
  const age = Number(state.age) || 0;
  const r = rateFromDoubling(doubleYears);
  const end = valueAt(amount, r, years);
  const count = Math.floor(years / doubleYears + 1e-9);

  const doublings = [];
  for (let k = 1; k <= count; k++) {
    const t = k * doubleYears;
    doublings.push({ k, t, value: amount * Math.pow(2, k), label: age ? `Age ${+(age + t).toFixed(1)}` : `Year ${+t.toFixed(1)}` });
  }

  $('hero-num').textContent = money(end);
  $('hero-sub').textContent = `${money(amount)} after ${years} year${years === 1 ? '' : 's'}${age ? ` (at age ${age + years})` : ''}, doubling every ${yrs(doubleYears)} at ${pct(r)} a year`;

  const stats = [
    ['Doubles every', yrs(doubleYears)],
    ['Yearly return needed', pct(r)],
    ['Times it doubles', `${count}×`],
    ['Growth multiple', `${+(end / amount).toFixed(1)}× your money`],
  ];
  $('stats').innerHTML = stats.map(([k, v]) => `<div class="stat"><div class="k">${k}</div><div class="v">${esc(v)}</div></div>`).join('');

  renderChart($('chart'), { amount, r, years, doublings, age });

  $('when-col').textContent = age ? 'Age' : 'Year';
  const rows = [{ k: 0, t: 0, value: amount }].concat(doublings).map((p) => `<tr>
      <td>${p.k === 0 ? 'Start' : `${p.k}${['st', 'nd', 'rd'][((p.k + 90) % 100 - 10) % 10 - 1] || 'th'} doubling`}</td>
      <td>${age ? +(age + p.t).toFixed(1) : p.k === 0 ? 'Now' : +p.t.toFixed(1)}</td>
      <td class="num">${money(p.value)}</td>
    </tr>`);
  if (years - count * doubleYears > 0.05) {
    rows.push(`<tr class="end-row"><td>End of view</td><td>${age ? age + years : years}</td><td class="num">${money(end)}</td></tr>`);
  }
  $('timeline').innerHTML = rows.join('');

  try {
    localStorage.setItem('doubling-summary', JSON.stringify({ amount, end, years, doubleYears }));
  } catch { /* storage unavailable */ }
}

/* ---------- Inputs ---------- */
function fillInputs(except) {
  const r = rateFromDoubling(state.doubleYears);
  if (except !== 'amount') $('amount').value = state.amount;
  if (except !== 'double-years') $('double-years').value = +state.doubleYears.toFixed(2);
  if (except !== 'rate') $('rate').value = +(r * 100).toFixed(2);
  if (except !== 'years') $('years').value = state.years;
  if (except !== 'age') $('age').value = state.age;
}

function onInput(e) {
  const id = e.target.id;
  const v = e.target.value === '' ? NaN : Number(e.target.value);
  let err = '';
  if (id === 'amount') {
    if (v > 0 && v <= 1e9) state.amount = v; else err = 'Enter a starting amount between $1 and $1,000,000,000.';
  } else if (id === 'double-years') {
    if (v >= 1 && v <= 100) state.doubleYears = v; else err = 'Doubling time must be between 1 and 100 years.';
  } else if (id === 'rate') {
    if (v >= 0.1 && v <= 50) state.doubleYears = doublingFromRate(v / 100); else err = 'Yearly return must be between 0.1% and 50%.';
  } else if (id === 'years') {
    if (Number.isInteger(v) && v >= 1 && v <= 70) state.years = v; else err = 'Years to show must be a whole number from 1 to 70.';
  } else if (id === 'age') {
    if (e.target.value === '') state.age = '';
    else if (Number.isInteger(v) && v >= 1 && v <= 110) state.age = v; else err = 'Age must be a whole number from 1 to 110, or blank.';
  }
  $('form-error').textContent = err;
  if (err) return;
  fillInputs(id);
  save();
  render();
}

for (const id of ['amount', 'double-years', 'rate', 'years', 'age']) $(id).addEventListener('input', onInput);
// Tidy the edited box (e.g. round the rate) when the person leaves it
for (const id of ['amount', 'double-years', 'rate', 'years', 'age']) $(id).addEventListener('change', () => { $('form-error').textContent = ''; fillInputs(); });

fillInputs();
render();
