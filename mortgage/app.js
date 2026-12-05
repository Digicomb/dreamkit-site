/* Mortgage Planner: monthly payment, costs, extra payments and amortization. */

/* ---------- Math (pure) ---------- */
// Fixed-rate principal + interest payment.
function monthlyPI(loan, annualRate, months) {
  if (loan <= 0) return 0;
  const r = annualRate / 100 / 12;
  if (r === 0) return loan / months;
  return (loan * r) / (1 - Math.pow(1 + r, -months));
}

// Month-by-month schedule. PMI stops when balance <= 78% of the home price.
function amortize({ loan, annualRate, months, extra = 0, price, pmiRate }) {
  const r = annualRate / 100 / 12;
  const pi = monthlyPI(loan, annualRate, months);
  const pmiMonthly = (loan * pmiRate) / 100 / 12;
  const rows = [];
  let bal = loan, totalInterest = 0, totalPmi = 0, pmiMonths = 0;
  for (let m = 1; bal > 0.005 && m <= months; m++) {
    const interest = bal * r;
    let principal = Math.min(bal, pi - interest + extra);
    const hasPmi = pmiRate > 0 && bal > price * 0.78;
    if (hasPmi) { totalPmi += pmiMonthly; pmiMonths++; }
    bal -= principal;
    totalInterest += interest;
    rows.push({ m, interest, principal, bal: Math.max(0, bal) });
  }
  return { pi, rows, totalInterest, totalPmi, pmiMonths, pmiMonthly, months: rows.length };
}

/* ---------- Formatting ---------- */
const money = (v, cents = false) =>
  v.toLocaleString(undefined, { style: 'currency', currency: 'USD', minimumFractionDigits: cents ? 2 : 0, maximumFractionDigits: cents ? 2 : 0 });
const short = (v) => {
  const a = Math.abs(v);
  if (a >= 1e6) return `$${+(v / 1e6).toFixed(a >= 1e7 ? 0 : 1)}M`;
  if (a >= 1e3) return `$${+(v / 1e3).toFixed(0)}K`;
  return `$${Math.round(v)}`;
};
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
// Month index helpers: "2027-01" <-> absolute month number
const ymToIdx = (s) => { const [y, m] = s.split('-').map(Number); return y * 12 + (m - 1); };
const idxToLabel = (i) => `${MONTHS[i % 12]} ${Math.floor(i / 12)}`;
const yearsMonths = (n) => {
  const y = Math.floor(n / 12), m = n % 12;
  return [y && `${y} year${y === 1 ? '' : 's'}`, m && `${m} month${m === 1 ? '' : 's'}`].filter(Boolean).join(' ') || '0 months';
};
const esc = (s) => String(s).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

/* ---------- State ---------- */
const KEY = 'mortgage-v1';
function nextMonth() {
  const d = new Date();
  const i = d.getFullYear() * 12 + d.getMonth() + 1;
  return `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`;
}
const DEFAULTS = { price: 350000, down: 70000, rate: 6.5, term: 30, tax: 1.1, ins: 1500, pmi: 0.5, hoa: 0, extra: 0, start: '' };
function load() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (s && s.price > 0) return { ...DEFAULTS, ...s };
  } catch { /* fall through */ }
  return { ...DEFAULTS };
}
let state = load();
if (!state.start) state.start = nextMonth();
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

function renderChart(container, { loan, base, withExtra, startIdx, months }) {
  container.innerHTML = '';
  const W = 900, H = 280, L = 64, R = 16, T = 16, B = 30;
  const { step: yStep, max: yMax } = niceScale(loan * 1.02);
  const x = (m) => L + (m / months) * (W - L - R);
  const y = (v) => T + (1 - v / yMax) * (H - T - B);
  const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img' });
  svg.appendChild(el('title', {}, 'Remaining loan balance by month'));

  for (let v = 0; v <= yMax + 1e-9; v += yStep) {
    const yy = y(v);
    if (v > 0) svg.appendChild(el('line', { x1: L, x2: W - R, y1: yy, y2: yy, class: 'grid-line' }));
    svg.appendChild(el('text', { x: L - 8, y: yy + 4, 'text-anchor': 'end' }, short(v)));
  }
  const yearsSpan = months / 12;
  const xStepYears = yearsSpan > 20 ? 5 : yearsSpan > 8 ? 2 : 1;
  const anchorFor = (px) => (px > W - R - 30 ? 'end' : px < L + 20 ? 'start' : 'middle');
  for (let m = 0; m <= months; m += xStepYears * 12) {
    svg.appendChild(el('text', { x: x(m), y: H - 8, 'text-anchor': anchorFor(x(m)) }, String(Math.floor((startIdx + m) / 12))));
  }

  const pathFor = (rows) => {
    let d = `M${x(0).toFixed(1)} ${y(loan).toFixed(1)}`;
    for (const r of rows) d += `L${x(r.m).toFixed(1)} ${y(r.bal).toFixed(1)}`;
    return d;
  };
  const base0 = y(0).toFixed(1);
  const dBase = pathFor(base.rows);
  svg.appendChild(el('path', { d: `${dBase}V${base0}H${x(0).toFixed(1)}Z`, class: 'area' }));
  svg.appendChild(el('path', { d: dBase, class: 'line' }));
  if (withExtra) svg.appendChild(el('path', { d: pathFor(withExtra.rows), class: 'line-extra' }));
  svg.appendChild(el('line', { x1: L, x2: W - R, y1: base0, y2: base0, class: 'axis' }));

  // Hover readout
  const hover = el('line', { y1: T, y2: H - B, class: 'hover-line', visibility: 'hidden' });
  svg.appendChild(hover);
  const wrap = document.createElement('div');
  wrap.className = 'chart-wrap';
  const tip = document.createElement('div');
  tip.className = 'tip'; tip.hidden = true;
  wrap.append(svg, tip);
  container.appendChild(wrap);
  const balAt = (rows, m) => (m <= 0 ? loan : m > rows.length ? 0 : rows[m - 1].bal);
  const show = (clientX) => {
    const rect = svg.getBoundingClientRect();
    const sx = ((clientX - rect.left) / rect.width) * W;
    if (sx < L || sx > W - R) { hide(); return; }
    const m = Math.round(((sx - L) / (W - L - R)) * months);
    const b = balAt(base.rows, m);
    hover.setAttribute('x1', x(m)); hover.setAttribute('x2', x(m));
    hover.setAttribute('visibility', 'visible');
    tip.hidden = false;
    tip.innerHTML = `${idxToLabel(startIdx + Math.max(0, m - 1))}: <strong>${money(b)}</strong>` +
      (withExtra ? ` &middot; with extra ${money(balAt(withExtra.rows, m))}` : '');
    tip.style.left = `${(x(m) / W) * rect.width}px`;
    tip.style.top = `${(y(b) / H) * rect.height}px`;
  };
  const hide = () => { hover.setAttribute('visibility', 'hidden'); tip.hidden = true; };
  svg.addEventListener('mousemove', (ev) => show(ev.clientX));
  svg.addEventListener('touchmove', (ev) => show(ev.touches[0].clientX), { passive: true });
  svg.addEventListener('mouseleave', hide);
}

/* ---------- Render ---------- */
const $ = (id) => document.getElementById(id);

function render() {
  const { price, down, rate, term, tax, ins, pmi, hoa, extra, start } = state;
  const loan = Math.max(0, price - down);
  const months = term * 12;
  const downPct = price ? (down / price) * 100 : 0;
  const pmiRate = downPct < 20 ? pmi : 0;
  const startIdx = ymToIdx(start || nextMonth());

  const base = amortize({ loan, annualRate: rate, months, price, pmiRate });
  const withExtra = extra > 0 ? amortize({ loan, annualRate: rate, months, extra, price, pmiRate }) : null;
  const plan = withExtra || base;

  const taxM = (price * tax) / 100 / 12;
  const insM = ins / 12;
  const pmiM = pmiRate > 0 && loan > price * 0.78 ? base.pmiMonthly : 0;
  const parts = [
    ['Principal & interest', base.pi, 'pi'],
    ['Property tax', taxM, 'tax'],
    ['Insurance', insM, 'ins'],
    ['PMI', pmiM, 'pmi'],
    ['HOA', hoa, 'hoa'],
    ['Extra principal', extra, 'extra'],
  ].filter(([, v]) => v > 0);
  const totalMonthly = parts.reduce((s, [, v]) => s + v, 0);

  $('hero-num').textContent = money(totalMonthly);
  $('hero-sub').textContent = `${money(loan)} loan at ${+rate.toFixed(3)}% for ${term} years` + (extra > 0 ? `, including ${money(extra)} extra` : '');
  $('pay-bar').innerHTML = parts.map(([, v, c]) => `<span class="seg seg-${c}" style="flex:${v}"></span>`).join('');
  $('pay-legend').innerHTML = parts.map(([k, v, c]) => `<li><span class="sw seg-${c}"></span>${k} <strong>${money(v)}</strong></li>`).join('');

  const payoffIdx = startIdx + plan.months - 1;
  const stats = [
    ['Loan amount', money(loan)],
    ['Total interest', money(plan.totalInterest)],
    ['Paid off', idxToLabel(payoffIdx)],
    ['Total of P&I payments', money(loan + plan.totalInterest)],
  ];
  if (withExtra) {
    stats.push(['Interest saved', money(base.totalInterest - withExtra.totalInterest)]);
    stats.push(['Paid off sooner by', yearsMonths(base.months - withExtra.months)]);
  }
  $('stats').classList.toggle('stats-3', stats.length === 6);
  $('stats').innerHTML = stats.map(([k, v]) => `<div class="stat"><div class="k">${k}</div><div class="v">${esc(v)}</div></div>`).join('');

  $('pmi-note').textContent = pmiRate > 0
    ? `With ${+downPct.toFixed(1)}% down, PMI of about ${money(base.pmiMonthly)} a month applies for roughly ${yearsMonths(plan.pmiMonths)}, until the balance reaches 78% of the price.`
    : downPct >= 20 ? 'With 20% or more down, no PMI is needed.' : '';

  $('chart-legend').innerHTML = withExtra
    ? '<span class="dot dot-base"></span> Regular payments <span class="dot dot-extra"></span> With extra'
    : '';
  if (loan > 0) renderChart($('chart'), { loan, base, withExtra, startIdx, months });
  else $('chart').innerHTML = '<p class="empty">No loan needed. The down payment covers the price.</p>';

  // Yearly schedule (calendar-agnostic: loan year 1 = first 12 payments)
  const rows = [];
  for (let i = 0; i < plan.rows.length; i += 12) {
    const yr = plan.rows.slice(i, i + 12);
    rows.push(`<tr><td>${i / 12 + 1} <span class="muted">(${Math.floor((startIdx + i) / 12)})</span></td>
      <td class="num">${money(yr.reduce((s, r) => s + r.principal, 0))}</td>
      <td class="num">${money(yr.reduce((s, r) => s + r.interest, 0))}</td>
      <td class="num">${money(yr[yr.length - 1].bal)}</td></tr>`);
  }
  $('schedule').innerHTML = rows.join('');

  try { localStorage.setItem('mortgage-summary', JSON.stringify({ monthly: totalMonthly, loan, rate, term })); } catch { /* storage unavailable */ }
}

/* ---------- Inputs ---------- */
const FIELDS = ['price', 'down', 'down-pct', 'rate', 'term', 'tax', 'ins', 'pmi', 'hoa', 'extra', 'start'];
function fillInputs(except) {
  const set = (id, v) => { if (id !== except) $(id).value = v; };
  set('price', state.price);
  set('down', Math.round(state.down));
  set('down-pct', +((state.down / state.price) * 100).toFixed(2));
  set('rate', state.rate);
  set('term', String(state.term));
  set('tax', state.tax);
  set('ins', state.ins);
  set('pmi', state.pmi);
  set('hoa', state.hoa);
  set('extra', state.extra);
  set('start', state.start);
}

function onInput(e) {
  const id = e.target.id;
  const raw = e.target.value;
  const v = raw === '' ? NaN : Number(raw);
  const between = (lo, hi) => v >= lo && v <= hi;
  let err = '';
  switch (id) {
    case 'price':
      if (between(1000, 1e8)) { const pct = state.down / state.price; state.price = v; state.down = Math.round(v * pct); }
      else err = 'Enter a home price of at least $1,000.';
      break;
    case 'down':
      if (between(0, state.price)) state.down = v; else err = 'Down payment must be between $0 and the home price.';
      break;
    case 'down-pct':
      if (between(0, 100)) state.down = Math.round((state.price * v) / 100); else err = 'Down payment must be between 0% and 100%.';
      break;
    case 'rate':
      if (between(0, 25)) state.rate = v; else err = 'Interest rate must be between 0% and 25%.';
      break;
    case 'term': state.term = Number(raw); break;
    case 'tax':
      if (between(0, 10)) state.tax = v; else err = 'Property tax must be between 0% and 10% a year.';
      break;
    case 'ins':
      if (raw === '' || between(0, 1e5)) state.ins = v || 0; else err = 'Enter yearly insurance of $0 or more.';
      break;
    case 'pmi':
      if (raw === '' || between(0, 5)) state.pmi = v || 0; else err = 'PMI must be between 0% and 5% a year.';
      break;
    case 'hoa':
      if (raw === '' || between(0, 1e5)) state.hoa = v || 0; else err = 'Enter HOA dues of $0 or more.';
      break;
    case 'extra':
      if (raw === '' || between(0, 1e6)) state.extra = v || 0; else err = 'Enter an extra payment of $0 or more.';
      break;
    case 'start':
      if (/^\d{4}-\d{2}$/.test(raw)) state.start = raw; else err = 'Choose the month of the first payment.';
      break;
  }
  $('form-error').textContent = err;
  if (err) return;
  fillInputs(id);
  save();
  render();
}

for (const id of FIELDS) {
  $(id).addEventListener(id === 'term' ? 'change' : 'input', onInput);
  $(id).addEventListener('change', () => { $('form-error').textContent = ''; fillInputs(); });
}

fillInputs();
render();
