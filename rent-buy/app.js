/* Rent vs. Buy: compare what a buyer and a renter would each have, year by year, if they moved on. */

/* ---------- Formatting ---------- */
const money = (v) => v.toLocaleString(undefined, { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
const signedMoney = (v) => (v < 0 ? `−${money(-v)}` : money(v));
const short = (v) => {
  const a = Math.abs(v), s = v < 0 ? '−' : '';
  if (a >= 1e6) return `${s}$${+(a / 1e6).toFixed(1)}M`;
  if (a >= 1e3) return `${s}$${+(a / 1e3).toFixed(0)}K`;
  return `${s}$${a.toFixed(0)}`;
};
const yrs = (n) => `${n} year${n === 1 ? '' : 's'}`;

/* ---------- State ---------- */
const KEY = 'rent-buy-v1';
const DEFAULTS = {
  price: 300000, rent: 1900, stay: 10,
  down: 10, rate: 6.5, term: 30, tax: 1.1, ins: 1500, maint: 1, hoa: 0, closing: 3, selling: 6,
  rentUp: 3, rentIns: 200, grow: 3, ret: 6,
};
const HORIZON = 30;
const PMI_RATE = 0.5;
let state = { ...DEFAULTS };
try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && typeof s === 'object') state = { ...DEFAULTS, ...s }; } catch { /* defaults */ }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* storage unavailable */ } };

/* ---------- Model (monthly steps) ---------- */
function simulate(s) {
  const loan0 = s.price * (1 - s.down / 100);
  const n = s.term * 12;
  const r = s.rate / 100 / 12;
  const pi = loan0 <= 0 ? 0 : r === 0 ? loan0 / n : (loan0 * r) / (1 - Math.pow(1 + r, -n));
  const gM = Math.pow(1 + s.grow / 100, 1 / 12) - 1;
  const iM = Math.pow(1 + s.ret / 100, 1 / 12) - 1;
  const upfront = s.price * (s.down / 100) + s.price * (s.closing / 100);

  let value = s.price, bal = loan0, buyInv = 0, rentInv = upfront, rent = s.rent;
  const pmiOn = () => bal > 0 && bal / s.price > 0.8; // PMI drops at 20% equity on the original price
  const first = {
    pi, tax: (s.price * s.tax) / 100 / 12, ins: s.ins / 12, maint: (s.price * s.maint) / 100 / 12, hoa: s.hoa,
    pmi: pmiOn() ? (loan0 * PMI_RATE) / 100 / 12 : 0,
  };
  first.total = first.pi + first.tax + first.ins + first.maint + first.hoa + first.pmi;
  const rentFirst = s.rent + s.rentIns / 12;

  // Year 0 means "sell right away": the buyer has lost closing and selling costs.
  const years = [{ buy: s.price * (1 - s.selling / 100) - loan0, rent: upfront }];
  let interestPaid = 0, ownCostPaid = 0, rentPaid = 0;
  for (let m = 1; m <= HORIZON * 12; m++) {
    if ((m - 1) % 12 === 0 && m > 1) rent *= 1 + s.rentUp / 100;
    // Owner's costs this month, based on today's home value.
    const interest = bal * r;
    const pay = bal > 0 ? Math.min(pi, bal + interest) : 0;
    const pmi = pmiOn() ? (loan0 * PMI_RATE) / 100 / 12 : 0;
    const own = pay + pmi + (value * s.tax) / 100 / 12 + (s.ins / 12) * Math.pow(1 + s.grow / 100, Math.floor((m - 1) / 12))
      + (value * s.maint) / 100 / 12 + s.hoa;
    bal = Math.max(0, bal + interest - pay);
    interestPaid += Math.min(interest, pay);
    ownCostPaid += own;
    const renterCost = rent + s.rentIns / 12;
    rentPaid += renterCost;
    // Grow investments, then the cheaper side invests the difference.
    buyInv *= 1 + iM;
    rentInv *= 1 + iM;
    if (own > renterCost) rentInv += own - renterCost; else buyInv += renterCost - own;
    value *= 1 + gM;
    if (m % 12 === 0) {
      years.push({
        buy: value * (1 - s.selling / 100) - bal + buyInv,
        rent: rentInv,
        value, bal, interestPaid, ownCostPaid, rentPaid,
      });
    }
  }
  // Break-even: first year buying is ahead and stays ahead through the horizon.
  let breakEven = null;
  for (let y = 1; y <= HORIZON; y++) {
    if (years.slice(y).every((p) => p.buy >= p.rent)) { breakEven = y; break; }
  }
  return { years, first, rentFirst, upfront, loan0, breakEven };
}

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
  return [1, 2, 2.5, 5, 10].map((m) => m * p).find((x) => x >= raw);
}
function renderChart(res) {
  const box = $('chart');
  const W = 900, H = 280, L = 70, R = 20, T = 22, B = 30;
  const all = res.years.flatMap((p) => [p.buy, p.rent]);
  let lo = Math.min(0, ...all), hi = Math.max(0, ...all);
  const step = niceStep((hi - lo) * 1.05);
  lo = Math.floor(lo / step) * step; hi = Math.ceil((hi * 1.05) / step) * step || step;
  const x = (yr) => L + (yr / HORIZON) * (W - L - R);
  const y = (v) => T + (1 - (v - lo) / (hi - lo)) * (H - T - B);
  const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img' });
  svg.appendChild(el('title', {}, 'What a buyer and a renter would each have, by year'));
  for (let v = lo; v <= hi + 1e-9; v += step) {
    svg.appendChild(el('line', { x1: L, x2: W - R, y1: y(v), y2: y(v), class: Math.abs(v) < 1e-9 ? 'axis' : 'grid-line' }));
    svg.appendChild(el('text', { x: L - 8, y: y(v) + 4, 'text-anchor': 'end' }, short(v)));
  }
  for (let yr = 0; yr <= HORIZON; yr += 5) {
    svg.appendChild(el('text', { x: x(yr), y: H - 8, 'text-anchor': yr === 0 ? 'start' : yr === HORIZON ? 'end' : 'middle' }, yr === 0 ? 'Now' : `${yr} yr`));
  }
  // Marker at the chosen stay.
  svg.appendChild(el('line', { x1: x(state.stay), x2: x(state.stay), y1: T, y2: H - B, class: 'rb-stay' }));
  svg.appendChild(el('text', { x: x(state.stay) + (state.stay > 24 ? -6 : 6), y: T + 2, 'text-anchor': state.stay > 24 ? 'end' : 'start', class: 'lbl' }, `You stay ${yrs(state.stay)}`));
  const path = (key) => res.years.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(p[key]).toFixed(1)}`).join('');
  svg.appendChild(el('path', { d: path('rent'), class: 'rb-rent' }));
  svg.appendChild(el('path', { d: path('buy'), class: 'line' }));
  if (res.breakEven) {
    const p = res.years[res.breakEven];
    svg.appendChild(el('circle', { cx: x(res.breakEven), cy: y(p.buy), r: 5, class: 'dbl-dot' }));
  }
  box.innerHTML = '';
  box.appendChild(svg);
}

/* ---------- Render ---------- */
const $ = (id) => document.getElementById(id);
const FIELDS = ['price', 'rent', 'down', 'rate', 'tax', 'ins', 'maint', 'hoa', 'closing', 'selling', 'rentUp', 'rentIns', 'grow', 'ret'];

function render() {
  const active = document.activeElement;
  for (const f of FIELDS) if ($(f) !== active) $(f).value = state[f];
  $('stay').value = state.stay;
  $('term').value = state.term;

  const res = simulate(state);
  const at = res.years[state.stay];
  const diff = at.buy - at.rent;
  const v = $('verdict');
  v.className = 'verdict';
  $('hero-label').textContent = `If you stay ${yrs(state.stay)}`;
  if (!(state.price > 0) || !(state.rent > 0)) {
    $('hero-num').textContent = '—';
    $('hero-sub').textContent = 'Enter a home price and a rent to compare.';
    v.textContent = '';
  } else {
    const winner = Math.abs(diff) < 1000 ? 'even' : diff > 0 ? 'buy' : 'rent';
    $('hero-num').textContent = winner === 'even' ? 'About even' : winner === 'buy' ? 'Buying wins' : 'Renting wins';
    $('hero-sub').textContent = winner === 'even'
      ? `Both come out within ${money(1000)} of each other`
      : `by about ${money(Math.abs(diff))} (${money(at.buy)} vs. ${money(at.rent)})`;
    if (res.breakEven == null) {
      v.classList.add('verdict-buy');
      v.textContent = `With these numbers, renting stays ahead for all ${HORIZON} years.`;
    } else if (res.breakEven <= state.stay) {
      v.classList.add('verdict-skip');
      v.textContent = `Buying pulls ahead after about ${yrs(res.breakEven)}, and you plan to stay ${yrs(state.stay)}.`;
    } else {
      v.classList.add('verdict-even');
      v.textContent = `Buying pulls ahead after about ${yrs(res.breakEven)}. Staying at least that long tips it toward buying.`;
    }
  }

  // Stats
  $('stats').innerHTML = `
    <div class="stat"><div class="k">Cash to buy</div><div class="v">${money(res.upfront)}</div></div>
    <div class="stat"><div class="k">Owning, first month</div><div class="v">${money(res.first.total)}</div></div>
    <div class="stat"><div class="k">Renting, first month</div><div class="v">${money(res.rentFirst)}</div></div>`;

  // First-month breakdown
  const f = res.first;
  const rows = [
    ['Principal and interest', f.pi],
    ['Property tax', f.tax],
    ['Home insurance', f.ins],
    ['Upkeep and repairs', f.maint],
    ...(f.hoa > 0 ? [['HOA dues', f.hoa]] : []),
    ...(f.pmi > 0 ? [['PMI', f.pmi]] : []),
  ];
  const firstPrincipal = res.loan0 > 0 ? f.pi - res.loan0 * (state.rate / 100 / 12) : 0;
  $('month').innerHTML = rows.map(([k, val]) => `<tr><td>${k}</td><td class="num">${money(val)}</td></tr>`).join('')
    + `<tr class="rb-total"><td>Total to own</td><td class="num">${money(f.total)}</td></tr>`
    + `<tr><td>Rent plus renter’s insurance</td><td class="num">${money(res.rentFirst)}</td></tr>`
    + `<tr class="rb-note"><td colspan="2">${firstPrincipal > 0 ? `About ${money(firstPrincipal)} of the first payment pays down the loan and becomes equity. ` : ''}${f.total > res.rentFirst ? `The renter invests the ${money(f.total - res.rentFirst)} difference.` : `The buyer invests the ${money(res.rentFirst - f.total)} difference.`}</td></tr>`;

  renderChart(res);

  // Year-by-year table
  const show = [1, 3, 5, 7, 10, 15, 20, 30];
  if (!show.includes(state.stay)) show.push(state.stay);
  show.sort((a, b) => a - b);
  $('table').innerHTML = show.map((yr) => {
    const p = res.years[yr];
    const d = p.buy - p.rent;
    const who = Math.abs(d) < 1000 ? 'Even' : d > 0 ? `Buy +${short(d)}` : `Rent +${short(-d)}`;
    return `<tr class="term-row${yr === state.stay ? ' is-picked' : ''}" data-yr="${yr}" tabindex="0">
      <td>${yr} yr</td><td class="num">${signedMoney(p.buy)}</td><td class="num">${signedMoney(p.rent)}</td>
      <td class="num ${d >= 1000 ? 'rb-buy' : d <= -1000 ? 'rb-rentc' : 'muted'}">${who}</td></tr>`;
  }).join('');

  try {
    if (state.price > 0 && state.rent > 0) {
      localStorage.setItem('rent-buy-summary', JSON.stringify({ diff, stay: state.stay, breakEven: res.breakEven }));
    } else localStorage.removeItem('rent-buy-summary');
  } catch { /* storage unavailable */ }
}

/* ---------- Actions ---------- */
const LIMITS = { price: [0, 1e8], rent: [0, 1e6], down: [0, 100], rate: [0, 20], tax: [0, 5], ins: [0, 1e6], maint: [0, 5], hoa: [0, 1e5],
  closing: [0, 10], selling: [0, 12], rentUp: [0, 15], rentIns: [0, 1e5], grow: [-10, 15], ret: [0, 15] };
for (const f of FIELDS) {
  $(f).addEventListener('input', (e) => {
    const val = e.target.value === '' ? 0 : Number(e.target.value);
    const [lo, hi] = LIMITS[f];
    if (!(val >= lo && val <= hi)) return;
    state[f] = val; save(); render();
  });
}
$('stay').addEventListener('change', (e) => { state.stay = Number(e.target.value); save(); render(); });
$('term').addEventListener('change', (e) => { state.term = Number(e.target.value); save(); render(); });
const pick = (row) => { state.stay = Number(row.dataset.yr); save(); render(); };
$('table').addEventListener('click', (e) => { const row = e.target.closest('[data-yr]'); if (row) pick(row); });
$('table').addEventListener('keydown', (e) => {
  const row = e.target.closest('[data-yr]');
  if (row && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); pick(row); }
});

render();
