/* Advanced Retirement Planner: before-tax, Roth and brokerage accounts,
   employer match, contributions while working and taxed withdrawals in retirement. */

/* ---------- 2026 IRS limits (update each year) ---------- */
const LIMITS = { year: 2026, k401: 24500, k401Catch50: 8000, k401Catch60to63: 11250, ira: 7500, iraCatch50: 1100 };

/* ---------- Simulation (pure) ---------- */
// One step per year of age. Contributions are added at year end; withdrawals are
// taken at the start of each retirement year, then the remainder grows.
function simulate(p) {
  const pct = (v) => v / 100;
  let trad = p.tradBal, roth401 = p.roth401Bal, rothIra = p.rothIraBal, brok = p.brokBal, basis = p.brokBal;
  const rows = [];
  let atRetire = null, runOutAge = null, totalMatch = 0, retireTax = 0;

  for (let age = p.age; age <= p.planTo; age++) {
    const t = age - p.age;
    const row = { age, inPre: 0, inRoth: 0, inBrok: 0, outPre: 0, outRoth: 0, outBrok: 0, ss: 0, spend: 0, short: 0 };

    if (age < p.retire) {
      const sal = p.salary * Math.pow(1 + pct(p.raise), t);
      const tc = sal * pct(p.tradPct);
      const rc = sal * pct(p.roth401Pct);
      const match = Math.min(tc + rc, sal * pct(p.matchUpTo)) * pct(p.matchRate);
      const r = pct(p.retPre);
      trad = trad * (1 + r) + tc + match;
      roth401 = roth401 * (1 + r) + rc;
      rothIra = rothIra * (1 + r) + p.rothIraAmt;
      brok = brok * (1 + r) + p.brokAmt;
      basis += p.brokAmt;
      totalMatch += match;
      Object.assign(row, { inPre: tc + match, inRoth: rc + p.rothIraAmt, inBrok: p.brokAmt });
    } else {
      if (!atRetire) atRetire = { pre: trad, roth: roth401 + rothIra, brok };
      const f = Math.pow(1 + pct(p.inflation), t);
      row.spend = p.spend * f;
      row.ss = age >= p.ssAge ? p.ss * f : 0;
      let need = Math.max(0, row.spend - row.ss);

      // 1) Brokerage: only the gain share of each dollar is taxed.
      if (need > 0 && brok > 0) {
        const gainShare = Math.max(0, 1 - basis / brok);
        const w = Math.min(need / (1 - gainShare * pct(p.taxCg)), brok);
        const tax = w * gainShare * pct(p.taxCg);
        basis -= basis * (w / brok);
        brok -= w; need -= w - tax; retireTax += tax; row.outBrok = w;
      }
      // 2) Before-tax: every dollar is taxed as income.
      if (need > 0 && trad > 0) {
        const w = Math.min(need / (1 - pct(p.taxRetire)), trad);
        const tax = w * pct(p.taxRetire);
        trad -= w; need -= w - tax; retireTax += tax; row.outPre = w;
      }
      // 3) Roth: tax-free.
      if (need > 0) {
        const a = Math.min(need, roth401); roth401 -= a; need -= a;
        const b = Math.min(need, rothIra); rothIra -= b; need -= b;
        row.outRoth = a + b;
      }
      if (need > 1) { row.short = need; if (runOutAge === null) runOutAge = age; }
      const r = pct(p.retPost);
      trad *= 1 + r; roth401 *= 1 + r; rothIra *= 1 + r; brok *= 1 + r; basis = Math.min(basis, brok);
    }
    Object.assign(row, { balPre: trad, balRoth: roth401 + rothIra, balBrok: brok });
    rows.push(row);
  }
  const last = rows[rows.length - 1];
  return {
    rows, runOutAge, totalMatch, retireTax,
    atRetire: atRetire || { pre: trad, roth: roth401 + rothIra, brok },
    left: last.balPre + last.balRoth + last.balBrok,
  };
}

/* ---------- Formatting ---------- */
const money = (v) => v.toLocaleString(undefined, { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
const short = (v) => {
  const a = Math.abs(v);
  if (a >= 1e6) return `$${+(v / 1e6).toFixed(a >= 1e7 ? 0 : 1)}M`;
  if (a >= 1e3) return `$${+(v / 1e3).toFixed(0)}K`;
  return `$${Math.round(v)}`;
};
const esc = (s) => String(s).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

/* ---------- State ---------- */
const KEY = 'retirement-advanced-v1';
const DEFAULTS = {
  age: 35, retire: 65, planTo: 92, salary: 80000, raise: 3,
  tradBal: 40000, tradPct: 6, matchRate: 50, matchUpTo: 6,
  roth401Bal: 10000, roth401Pct: 4, rothIraBal: 15000, rothIraAmt: 7000,
  brokBal: 10000, brokAmt: 3000,
  spend: 60000, ss: 24000, ssAge: 67, inflation: 2.5, retPre: 7, retPost: 5,
  taxNow: 22, taxRetire: 12, taxCg: 15, dollars: 'today',
};
let state = { ...DEFAULTS };
try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && s.retire > s.age) state = { ...DEFAULTS, ...s }; } catch { /* defaults */ }

/* ---------- Multi-line chart (plain SVG) ---------- */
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

// series: [{ name, cls, values: [] }] aligned with ages; marks: [{ age, label }]
function renderLines(container, ages, series, marks, title) {
  container.innerHTML = '';
  const W = 900, H = 300, L = 64, R = 16, T = 24, B = 30;
  const peak = Math.max(1, ...series.flatMap((s) => s.values));
  const { step: yStep, max: yMax } = niceScale(peak * 1.05);
  const a0 = ages[0], a1 = ages[ages.length - 1];
  const x = (a) => L + ((a - a0) / Math.max(1, a1 - a0)) * (W - L - R);
  const y = (v) => T + (1 - v / yMax) * (H - T - B);
  const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img' });
  svg.appendChild(el('title', {}, title));

  for (let v = 0; v <= yMax + 1e-9; v += yStep) {
    const yy = y(v);
    if (v > 0) svg.appendChild(el('line', { x1: L, x2: W - R, y1: yy, y2: yy, class: 'grid-line' }));
    svg.appendChild(el('text', { x: L - 8, y: yy + 4, 'text-anchor': 'end' }, short(v)));
  }
  const span = a1 - a0;
  const xStep = span > 50 ? 10 : 5;
  for (let a = Math.ceil(a0 / xStep) * xStep; a <= a1; a += xStep) {
    svg.appendChild(el('text', { x: x(a), y: H - 8, 'text-anchor': a - a0 < 2 ? 'start' : a1 - a < 2 ? 'end' : 'middle' }, `Age ${a}`));
  }
  for (const m of marks) {
    if (m.age < a0 || m.age > a1) continue;
    svg.appendChild(el('line', { x1: x(m.age), x2: x(m.age), y1: T, y2: H - B, class: 'today' }));
    const right = x(m.age) > W - 140;
    svg.appendChild(el('text', { x: x(m.age) + (right ? -5 : 5), y: T - 8, 'text-anchor': right ? 'end' : 'start', class: m.cls || '' }, m.label));
  }
  for (const s of series) {
    const d = s.values.map((v, i) => `${i ? 'L' : 'M'}${x(ages[i]).toFixed(1)} ${y(v).toFixed(1)}`).join('');
    svg.appendChild(el('path', { d, class: `mline ${s.cls}` }));
  }
  svg.appendChild(el('line', { x1: L, x2: W - R, y1: y(0), y2: y(0), class: 'axis' }));

  const hover = el('line', { y1: T, y2: H - B, class: 'hover-line', visibility: 'hidden' });
  svg.appendChild(hover);
  const wrap = document.createElement('div');
  wrap.className = 'chart-wrap';
  const tip = document.createElement('div');
  tip.className = 'tip tip-multi'; tip.hidden = true;
  wrap.append(svg, tip);
  container.appendChild(wrap);
  const show = (clientX) => {
    const rect = svg.getBoundingClientRect();
    const sx = ((clientX - rect.left) / rect.width) * W;
    if (sx < L || sx > W - R) { hide(); return; }
    const i = Math.max(0, Math.min(ages.length - 1, Math.round(((sx - L) / (W - L - R)) * span)));
    hover.setAttribute('x1', x(ages[i])); hover.setAttribute('x2', x(ages[i]));
    hover.setAttribute('visibility', 'visible');
    tip.hidden = false;
    tip.innerHTML = `<strong>Age ${ages[i]}</strong>` + series.map((s) => `<div><span class="sw ${s.cls}-sw"></span>${esc(s.name)}: ${money(s.values[i])}</div>`).join('');
    const px = (x(ages[i]) / W) * rect.width;
    tip.style.left = `${Math.min(Math.max(px, 90), rect.width - 90)}px`;
    tip.style.top = `${(T / H) * rect.height + 4}px`;
  };
  const hide = () => { hover.setAttribute('visibility', 'hidden'); tip.hidden = true; };
  svg.addEventListener('mousemove', (ev) => show(ev.clientX));
  svg.addEventListener('touchmove', (ev) => show(ev.touches[0].clientX), { passive: true });
  svg.addEventListener('mouseleave', hide);
}
const legend = (items) => items.map(([name, cls]) => `<span class="lg"><span class="sw ${cls}-sw"></span>${esc(name)}</span>`).join('');

/* ---------- Render ---------- */
const $ = (id) => document.getElementById(id);

function render() {
  const p = state;
  const sim = simulate(p);
  const totalAtRetire = sim.atRetire.pre + sim.atRetire.roth + sim.atRetire.brok;

  $('hero-label').textContent = `At age ${p.retire} you could have`;
  $('hero-num').textContent = money(totalAtRetire);
  $('hero-sub').textContent = `Across all accounts after ${p.retire - p.age} years of saving, before inflation`;
  if (sim.runOutAge !== null) {
    $('verdict').className = 'verdict verdict-buy';
    $('verdict').textContent = `Your savings run short at about age ${sim.runOutAge}. Try saving more, retiring later or spending less.`;
  } else {
    $('verdict').className = 'verdict verdict-skip';
    $('verdict').textContent = `Your savings last through age ${p.planTo}, with about ${money(sim.left)} left.`;
  }

  const buckets = [
    ['pre', 'Before tax', 'Traditional 401(k) + match', sim.atRetire.pre, 'Taxed as income when withdrawn'],
    ['roth', 'Roth (tax-free)', 'Roth 401(k) + Roth IRA', sim.atRetire.roth, 'Withdrawals are tax-free'],
    ['brok', 'Brokerage (taxable)', 'Taxable investments', sim.atRetire.brok, 'Only gains taxed, at capital-gains rates'],
  ];
  $('buckets').innerHTML = buckets.map(([cls, title, what, v, rule]) => `<div class="bucket bucket-${cls}">
      <div class="bk-title">${title}</div>
      <div class="bk-val">${money(v)}</div>
      <div class="bk-what">${what}</div>
      <div class="bk-rule">${rule}</div>
      <div class="bk-share"><span style="width:${totalAtRetire ? ((v / totalAtRetire) * 100).toFixed(1) : 0}%"></span></div>
    </div>`).join('');

  const firstSpend = p.spend * Math.pow(1 + p.inflation / 100, p.retire - p.age);
  const taxSavedNow = p.salary * (p.tradPct / 100) * (p.taxNow / 100);
  const stats = [
    ['Employer match, all years', money(sim.totalMatch)],
    ['Tax saved this year (before-tax 401k)', money(taxSavedNow)],
    ['First-year retirement spending', `${money(firstSpend)}/yr`],
    ['Taxes paid on withdrawals', money(sim.retireTax)],
    [`Left at age ${p.planTo}`, money(sim.left)],
    ['Money lasts until', sim.runOutAge !== null ? `Age ${sim.runOutAge}` : `Past ${p.planTo}`],
  ];
  $('stats').innerHTML = stats.map(([k, v]) => `<div class="stat"><div class="k">${k}</div><div class="v">${esc(v)}</div></div>`).join('');

  // Limit warnings (current year)
  const notes = [];
  const emp401 = p.salary * (p.tradPct + p.roth401Pct) / 100;
  const k401Max = LIMITS.k401 + (p.age >= 60 && p.age <= 63 ? LIMITS.k401Catch60to63 : p.age >= 50 ? LIMITS.k401Catch50 : 0);
  const iraMax = LIMITS.ira + (p.age >= 50 ? LIMITS.iraCatch50 : 0);
  if (emp401 > k401Max) notes.push(`Your 401(k) contributions (${money(emp401)}) are over the ${LIMITS.year} limit of ${money(k401Max)} for traditional and Roth combined.`);
  if (p.rothIraAmt > iraMax) notes.push(`Roth IRA contributions are limited to ${money(iraMax)} in ${LIMITS.year}.`);
  $('limit-note').textContent = notes.join(' ');

  const ages = sim.rows.map((r) => r.age);
  // Charts can show today's dollars (divide out inflation) or future dollars.
  const today = p.dollars !== 'future';
  const adj = (r, v) => (today ? v / Math.pow(1 + p.inflation / 100, r.age - p.age) : v);
  const unit = today ? "today's dollars" : 'future dollars';
  const flow = [
    { name: 'Before tax', cls: 'ln-pre', values: sim.rows.map((r) => adj(r, r.inPre + r.outPre)) },
    { name: 'Roth', cls: 'ln-roth', values: sim.rows.map((r) => adj(r, r.inRoth + r.outRoth)) },
    { name: 'Brokerage', cls: 'ln-brok', values: sim.rows.map((r) => adj(r, r.inBrok + r.outBrok)) },
    { name: 'Social Security', cls: 'ln-ss', values: sim.rows.map((r) => adj(r, r.ss)) },
  ];
  const marks = [{ age: p.retire, label: `Retire at ${p.retire} · contributions ← | → withdrawals` }];
  if (sim.runOutAge !== null) marks.push({ age: sim.runOutAge, label: `Runs short at ${sim.runOutAge}`, cls: 'mark-warn' });
  renderLines($('flow-chart'), ages, flow, marks, `Yearly contributions before retirement and withdrawals after, by account type, in ${unit}`);
  $('flow-legend').innerHTML = legend(flow.map((s) => [s.name, s.cls]));

  const bal = [
    { name: 'Before tax', cls: 'ln-pre', values: sim.rows.map((r) => adj(r, r.balPre)) },
    { name: 'Roth', cls: 'ln-roth', values: sim.rows.map((r) => adj(r, r.balRoth)) },
    { name: 'Brokerage', cls: 'ln-brok', values: sim.rows.map((r) => adj(r, r.balBrok)) },
    { name: 'Total', cls: 'ln-total', values: sim.rows.map((r) => adj(r, r.balPre + r.balRoth + r.balBrok)) },
  ];
  renderLines($('bal-chart'), ages, bal, [{ age: p.retire, label: `Retire at ${p.retire}` }], `Account balances by age, in ${unit}`);
  $('bal-legend').innerHTML = legend(bal.map((s) => [s.name, s.cls]));

  try {
    localStorage.setItem(KEY, JSON.stringify(state));
    localStorage.setItem('retirement-advanced-summary', JSON.stringify({ total: totalAtRetire, retire: p.retire, runOutAge: sim.runOutAge, planTo: p.planTo }));
  } catch { /* storage unavailable */ }
}

/* ---------- Inputs ---------- */
const RANGES = {
  age: [18, 80], retire: [25, 85], planTo: [60, 110], salary: [0, 1e7], raise: [0, 15],
  tradBal: [0, 1e8], tradPct: [0, 100], matchRate: [0, 200], matchUpTo: [0, 25],
  roth401Bal: [0, 1e8], roth401Pct: [0, 100], rothIraBal: [0, 1e8], rothIraAmt: [0, 1e6],
  brokBal: [0, 1e8], brokAmt: [0, 1e7],
  spend: [0, 1e7], ss: [0, 1e6], ssAge: [62, 70], inflation: [0, 10], retPre: [0, 15], retPost: [0, 15],
  taxNow: [0, 50], taxRetire: [0, 50], taxCg: [0, 40],
};
const WHOLE = new Set(['age', 'retire', 'planTo', 'ssAge']);
$('dollars').value = state.dollars;
$('dollars').addEventListener('change', (e) => { state.dollars = e.target.value; render(); });
for (const [k, [lo, hi]] of Object.entries(RANGES)) {
  $(k).value = state[k];
  $(k).addEventListener('input', (e) => {
    const raw = e.target.value;
    const v = raw === '' && !WHOLE.has(k) ? 0 : Number(raw);
    const next = { ...state, [k]: v };
    const err = raw === '' && WHOLE.has(k) ? 'Fill in every age.'
      : !(v >= lo && v <= hi) || (WHOLE.has(k) && !Number.isInteger(v)) ? `Enter a value from ${lo} to ${hi.toLocaleString()}.`
      : next.retire <= next.age ? 'Retirement age must be after your current age.'
      : next.planTo <= next.retire ? '"Plan to age" must be after your retirement age.'
      : next.tradPct + next.roth401Pct > 100 ? '401(k) contributions can\'t be more than 100% of pay.'
      : '';
    $('form-error').textContent = err;
    if (err) return;
    state = next;
    render();
  });
  $(k).addEventListener('change', () => { $('form-error').textContent = ''; $(k).value = state[k]; });
}

render();
