/* VTSAX and Chill: a steady share of income in one low-cost total-market fund, compared with other choices. */

/* ---------- Choices (returns and costs are editable assumptions) ---------- */
const INSTS = [
  { key: 'vtsax', vs: 'VTSAX', name: 'VTSAX and chill', color: 'var(--accent)', base: true,
    desc: 'Total U.S. stock market index fund, bought every paycheck and left alone.', ret: 10, cost: 0.04 },
  { key: 'sp500', vs: 'the S&P 500 directly', name: 'The S&P 500, owned directly', color: '#3d9a9c', dash: true,
    desc: 'The 500 largest U.S. companies at the index’s own return, with no fund fee. Buying and rebalancing 500 stocks yourself takes work.', ret: 10, cost: 0 },
  { key: 'active', vs: 'popular mutual funds', name: 'Popular mutual funds', color: '#9b7bb8',
    desc: 'Actively managed funds. Higher fees, and most trail their index over long periods.', ret: 10, cost: 1.2 },
  { key: 'picks', vs: 'picking stocks', name: 'Picking stocks and adjusting often', color: '#d9673b',
    desc: 'Trading costs, taxes and mistakes like selling after a drop add up.', ret: 10, cost: 4 },
  { key: 'hysa', vs: 'a high-yield savings account', name: 'High-yield savings account', color: '#d99a2b',
    desc: 'Safe and steady, but rates rise and fall and usually trail stocks over decades.', ret: 3, cost: 0 },
];

/* ---------- Formatting ---------- */
const money = (v) => v.toLocaleString(undefined, { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
const short = (v) => {
  const a = Math.abs(v);
  if (a >= 1e6) return `$${+(a / 1e6).toFixed(1)}M`;
  if (a >= 1e3) return `$${+(a / 1e3).toFixed(0)}K`;
  return `$${a.toFixed(0)}`;
};
const pct2 = (v) => `${+v.toFixed(2)}%`;

/* ---------- State ---------- */
const KEY = 'vtsax-v1';
const DEFAULTS = {
  income: 60000, pct: 15, years: 35, raise: 3, start: 0, infl: 3, real: false,
  on: { vtsax: true, sp500: true, active: true, picks: true, hysa: true },
  ret: Object.fromEntries(INSTS.map((i) => [i.key, i.ret])),
  cost: Object.fromEntries(INSTS.map((i) => [i.key, i.cost])),
};
let state = structuredClone(DEFAULTS);
try {
  const s = JSON.parse(localStorage.getItem(KEY));
  if (s && typeof s === 'object') {
    state = { ...DEFAULTS, ...s, on: { ...DEFAULTS.on, ...s.on }, ret: { ...DEFAULTS.ret, ...s.ret }, cost: { ...DEFAULTS.cost, ...s.cost } };
  }
} catch { /* defaults */ }
state.on.vtsax = true;
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* storage unavailable */ } };

/* ---------- Math: monthly contributions, monthly compounding at the net return ---------- */
const net = (k) => state.ret[k] - state.cost[k];
function grow(k) {
  const mr = Math.pow(1 + net(k) / 100, 1 / 12) - 1;
  let bal = state.start, put = state.start;
  const path = [bal];
  for (let y = 0; y < state.years; y++) {
    const monthly = (state.income * Math.pow(1 + state.raise / 100, y) * state.pct) / 100 / 12;
    for (let m = 0; m < 12; m++) { bal = bal * (1 + mr) + monthly; put += monthly; }
    path.push(bal);
  }
  return { path, put, final: bal };
}
// Convert a year-y amount into today's dollars when that view is on.
const adj = (v, y) => (state.real ? v / Math.pow(1 + state.infl / 100, y) : v);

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
function renderChart(results) {
  const box = $('chart');
  const W = 900, H = 280, L = 64, R = 20, T = 18, B = 30;
  const n = state.years;
  const peak = Math.max(...results.map((r) => Math.max(...r.path.map((v, y) => adj(v, y)))));
  const { step, max } = niceScale(peak * 1.05);
  const x = (y) => L + (y / n) * (W - L - R);
  const yv = (v) => T + (1 - v / max) * (H - T - B);
  const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img' });
  svg.appendChild(el('title', {}, 'Growth of each investing choice over time'));
  for (let v = 0; v <= max + 1e-9; v += step) {
    svg.appendChild(el('line', { x1: L, x2: W - R, y1: yv(v), y2: yv(v), class: v ? 'grid-line' : 'axis' }));
    svg.appendChild(el('text', { x: L - 8, y: yv(v) + 4, 'text-anchor': 'end' }, short(v)));
  }
  const every = n > 20 ? 5 : n > 10 ? 2 : 1;
  for (let y = 0; y <= n; y += every) {
    svg.appendChild(el('text', { x: x(y), y: H - 8, 'text-anchor': y === 0 ? 'start' : y === n ? 'end' : 'middle' }, y === 0 ? 'Now' : `${y} yr`));
  }
  // Draw the baseline last so it sits on top.
  for (const r of [...results].reverse()) {
    const d = r.path.map((v, y) => `${y ? 'L' : 'M'}${x(y).toFixed(1)} ${yv(adj(v, y)).toFixed(1)}`).join('');
    svg.appendChild(el('path', { d, class: `vc-line${r.inst.dash ? ' vc-dash' : ''}${r.inst.base ? ' vc-base' : ''}`, style: `stroke:${r.inst.color}` }));
  }
  const base = results.find((r) => r.inst.base);
  svg.appendChild(el('circle', { cx: x(n), cy: yv(adj(base.final, n)), r: 5, class: 'dbl-dot' }));
  box.innerHTML = '';
  box.appendChild(svg);
}

/* ---------- Render: choice rows (once, so typing keeps focus) ---------- */
const $ = (id) => document.getElementById(id);
$('insts').innerHTML = INSTS.map((i) => `
  <div class="vc-inst${i.base ? ' is-base' : ''}" data-key="${i.key}" style="--vc:${i.color}">
    <label class="check vc-name"><input type="checkbox" data-on="${i.key}" ${i.base ? 'checked disabled' : ''}>
      <span class="sw vc-sw"></span><span><strong>${i.name}</strong>${i.base ? ' <span class="vc-tag">Baseline</span>' : ''}<small>${i.desc}</small></span></label>
    <label class="vc-num">Return (%/yr)<input type="number" data-ret="${i.key}" min="0" max="20" step="0.5" inputmode="decimal"></label>
    <label class="vc-num">Costs (%/yr)<input type="number" data-cost="${i.key}" min="0" max="10" step="0.05" inputmode="decimal"></label>
  </div>`).join('');

/* ---------- Render: numbers ---------- */
function render() {
  const active = document.activeElement;
  for (const f of ['income', 'pct', 'raise', 'start', 'infl']) if ($(f) !== active) $(f).value = state[f];
  $('years').value = state.years;
  $('real').checked = state.real;
  for (const i of INSTS) {
    const row = document.querySelector(`.vc-inst[data-key="${i.key}"]`);
    row.querySelector('[data-on]').checked = !!state.on[i.key];
    row.classList.toggle('is-off', !state.on[i.key]);
    for (const [attr, src] of [['ret', state.ret], ['cost', state.cost]]) {
      const inp = row.querySelector(`[data-${attr}]`);
      if (inp !== active) inp.value = src[i.key];
    }
  }

  const n = state.years;
  const results = INSTS.filter((i) => state.on[i.key]).map((i) => ({ inst: i, ...grow(i.key) }));
  const base = results[0];
  const fin = (r) => adj(r.final, n);

  // Hero
  $('hero-label').textContent = `VTSAX and chill could grow to${state.real ? ' (in today’s dollars)' : ''}`;
  $('hero-num').textContent = money(fin(base));
  $('hero-sub').textContent = `after ${n} years of investing ${state.pct}% of your income, about ${money((state.income * state.pct) / 100 / 12)} a month to start${state.real ? '' : ` (about ${money(base.final / Math.pow(1 + state.infl / 100, n))} in today’s dollars)`}`;
  const others = results.slice(1).filter((r) => r.inst.key !== 'sp500');
  const sp = results.find((r) => r.inst.key === 'sp500');
  const v = $('verdict');
  if (!(state.income > 0 && state.pct > 0)) {
    v.className = 'verdict';
    v.textContent = 'Enter your income and the percent to invest.';
  } else if (others.length || sp) {
    v.className = `verdict ${others.length ? 'verdict-skip' : 'verdict-even'}`;
    const parts = others.map((r) => `${money(fin(base) - fin(r))} more than ${r.inst.vs}`);
    const lead = parts.length ? `That’s ${parts.length > 1 ? `${parts.slice(0, -1).join(', ')}${parts.length > 2 ? ',' : ''} and ${parts[parts.length - 1]}` : parts[0]}.` : '';
    let tail = '';
    if (sp) {
      const d = fin(sp) - fin(base);
      tail = Math.abs(d) < fin(base) * 0.0025
        ? 'Owning the S&P 500 directly lands almost in the same place.'
        : d > 0
          ? `Owning the S&P 500 directly would come to ${money(d)} more, about what the fund’s fee costs over ${n} years, in exchange for not managing 500 stocks yourself.`
          : `Owning the S&P 500 directly would come to ${money(-d)} less with these costs.`;
    }
    v.textContent = [lead, tail].filter(Boolean).join(' ');
  } else {
    v.className = 'verdict';
    v.textContent = 'Check a choice below to compare.';
  }

  // Stats: contributions in the same dollars as the result (today's dollars spread contributions over time).
  let put = base.put;
  if (state.real) {
    put = state.start;
    for (let y = 0; y < n; y++) put += (state.income * Math.pow(1 + state.raise / 100, y) * state.pct) / 100 / Math.pow(1 + state.infl / 100, y + 0.5);
  }
  $('stats').innerHTML = `
    <div class="stat"><div class="k">You put in${state.real ? ' (today’s dollars)' : ''}</div><div class="v">${money(put)}</div></div>
    <div class="stat"><div class="k">Growth from the market</div><div class="v">${money(Math.max(0, fin(base) - put))}</div></div>
    <div class="stat"><div class="k">Could pay you (4% guideline)</div><div class="v">${money((fin(base) * 0.04) / 12)}<small> /mo</small></div></div>`;

  // Legend, chart, table
  $('legend').innerHTML = results.map((r) => `<span class="lg"><span class="sw" style="background:${r.inst.color}"></span>${r.inst.name}</span>`).join('');
  renderChart(results);
  $('table-years').textContent = n;
  $('table').innerHTML = results.map((r) => {
    const gap = fin(r) - fin(base);
    return `<tr${r.inst.base ? ' class="vc-base-row"' : ''}><td><span class="sw" style="background:${r.inst.color}"></span>${r.inst.name}</td>
      <td class="num">${pct2(net(r.inst.key))}</td>
      <td class="num"><strong>${money(fin(r))}</strong></td>
      <td class="num">${money((fin(r) * 0.04) / 12)}/mo</td>
      <td class="num ${r.inst.base || Math.abs(gap) < fin(base) * 0.0025 ? 'muted' : gap < 0 ? 'vc-less' : ''}">${r.inst.base ? '—' : Math.abs(gap) < fin(base) * 0.0025 ? 'About the same' : `${gap < 0 ? '−' : '+'}${money(Math.abs(gap))}`}</td></tr>`;
  }).join('');

  try { localStorage.setItem('vtsax-summary', JSON.stringify({ final: fin(base), years: n, real: state.real })); } catch { /* storage unavailable */ }
}

/* ---------- Actions ---------- */
const LIMITS = { income: [0, 1e8], pct: [0, 100], raise: [0, 15], start: [0, 1e9], infl: [0, 10] };
for (const f of Object.keys(LIMITS)) {
  $(f).addEventListener('input', (e) => {
    const val = e.target.value === '' ? 0 : Number(e.target.value);
    const [lo, hi] = LIMITS[f];
    if (!(val >= lo && val <= hi)) return;
    state[f] = val; save(); render();
  });
}
$('years').addEventListener('change', (e) => { state.years = Number(e.target.value); save(); render(); });
$('real').addEventListener('change', (e) => { state.real = e.target.checked; save(); render(); });
$('insts').addEventListener('change', (e) => {
  const k = e.target.dataset.on;
  if (k && k !== 'vtsax') { state.on[k] = e.target.checked; save(); render(); }
});
$('insts').addEventListener('input', (e) => {
  const t = e.target;
  const k = t.dataset.ret || t.dataset.cost;
  if (!k) return;
  const val = t.value === '' ? 0 : Number(t.value);
  const hi = t.dataset.ret ? 20 : 10;
  if (!(val >= 0 && val <= hi)) return;
  (t.dataset.ret ? state.ret : state.cost)[k] = val;
  save(); render();
});

render();
