/* Extended Warranty Planner: expected cost of buying vs. skipping a warranty. */

/* ---------- Math (pure) ---------- */
// chance is 0..1. Each repair is capped at the replacement cost.
function compare({ price, deductible, repair, replace, chance, count }) {
  const perRepair = Math.min(repair, replace);
  const ownShare = Math.min(deductible, perRepair);
  const expectedRepairs = chance * count;
  const buy = price + expectedRepairs * ownShare;          // warranty + expected deductibles
  const skip = expectedRepairs * perRepair;                 // expected repair bills
  const worstSkip = count * perRepair;                      // if it breaks as often as entered
  const worstBuy = price + count * ownShare;
  // Chance at which both cost the same: price = chance * count * (perRepair - ownShare)
  const gain = count * (perRepair - ownShare);
  const breakEven = gain > 0 ? price / gain : Infinity;
  return { perRepair, ownShare, buy, skip, worstSkip, worstBuy, breakEven };
}

/* ---------- Formatting ---------- */
const money = (v) => v.toLocaleString(undefined, { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
const short = (v) => (Math.abs(v) >= 1000 ? `$${+(v / 1000).toFixed(v >= 10000 ? 0 : 1)}K` : `$${Math.round(v)}`);
const esc = (s) => String(s).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

/* ---------- State ---------- */
const KEY = 'warranty-v1';
// Example values only; people replace them with their own quote and estimates.
const DEFAULTS = { name: '', price: 2500, years: 3, deductible: 100, replace: 25000, repair: 2000, chance: 40, count: 2, checks: [] };
function load() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (s && s.price > 0) return { ...DEFAULTS, ...s };
  } catch { /* fall through */ }
  return { ...DEFAULTS };
}
let state = load();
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

function renderChart(container, s) {
  container.innerHTML = '';
  const W = 900, H = 280, L = 64, R = 16, T = 22, B = 34;
  const at = (c) => compare({ ...s, chance: c });
  const hi = at(1);
  const { step: yStep, max: yMax } = niceScale(Math.max(hi.buy, hi.skip) * 1.04);
  const x = (c) => L + c * (W - L - R);
  const y = (v) => T + (1 - v / yMax) * (H - T - B);
  const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img' });
  svg.appendChild(el('title', {}, 'Expected cost of buying versus skipping the warranty as the chance of a repair rises'));

  for (let v = 0; v <= yMax + 1e-9; v += yStep) {
    const yy = y(v);
    if (v > 0) svg.appendChild(el('line', { x1: L, x2: W - R, y1: yy, y2: yy, class: 'grid-line' }));
    svg.appendChild(el('text', { x: L - 8, y: yy + 4, 'text-anchor': 'end' }, short(v)));
  }
  for (let c = 0; c <= 1.0001; c += 0.2) {
    const anchor = c === 0 ? 'start' : c > 0.99 ? 'end' : 'middle';
    svg.appendChild(el('text', { x: x(c), y: H - 14, 'text-anchor': anchor }, `${Math.round(c * 100)}%`));
  }
  svg.appendChild(el('text', { x: (L + W - R) / 2, y: H - 1, 'text-anchor': 'middle' }, 'Chance of a covered repair'));

  // Shade the side where skipping wins (left of break-even)
  const be = Math.min(1, at(0).breakEven);
  if (be > 0) svg.appendChild(el('rect', { x: x(0), y: T, width: x(be) - x(0), height: H - T - B, class: 'skip-zone' }));

  const lo = at(0);
  svg.appendChild(el('line', { x1: x(0), y1: y(lo.skip), x2: x(1), y2: y(hi.skip), class: 'line-skip' }));
  svg.appendChild(el('line', { x1: x(0), y1: y(lo.buy), x2: x(1), y2: y(hi.buy), class: 'line-buy' }));
  const base0 = y(0);
  svg.appendChild(el('line', { x1: L, x2: W - R, y1: base0, y2: base0, class: 'axis' }));

  if (be < 1) {
    svg.appendChild(el('line', { x1: x(be), x2: x(be), y1: T, y2: H - B, class: 'today' }));
    svg.appendChild(el('text', { x: x(be) + (be > 0.8 ? -6 : 6), y: T + 10, 'text-anchor': be > 0.8 ? 'end' : 'start' }, `Break-even ${Math.round(be * 100)}%`));
  }

  // The person's own estimate
  const c = s.chance;
  const me = at(c);
  svg.appendChild(el('line', { x1: x(c), x2: x(c), y1: y(Math.max(me.buy, me.skip)), y2: base0, class: 'hover-line' }));
  for (const [v, cls] of [[me.skip, 'dot-skip-pt'], [me.buy, 'dot-buy-pt']]) {
    svg.appendChild(el('circle', { cx: x(c), cy: y(v), r: 5.5, class: cls }));
  }
  const labelY = y(Math.max(me.buy, me.skip)) - 10;
  svg.appendChild(el('text', { x: x(c), y: Math.max(T + 22, labelY), 'text-anchor': c > 0.85 ? 'end' : c < 0.15 ? 'start' : 'middle', class: 'lbl' }, `Your estimate: ${Math.round(c * 100)}%`));
  container.appendChild(svg);
}

/* ---------- Render ---------- */
const $ = (id) => document.getElementById(id);
const TIPS = {
  savings: 'Since you could cover a repair from savings, you can "self-insure": put the warranty money in a repair fund and keep whatever you don\'t use.',
  covered: 'You\'d be paying twice for the years already covered. Check when the existing coverage ends and price only the extra years.',
  unreliable: 'A poor reliability record makes a repair more likely. Raise the chance above to reflect it and see if the answer changes.',
  critical: 'If a surprise bill would be a real hardship, a warranty can buy peace of mind. Building a repair fund over time does the same job for less.',
  fine: 'Read the contract first: what\'s excluded, who does repairs, whether it\'s backed by the manufacturer, and whether you can cancel for a refund.',
};

function render() {
  const s = { ...state, chance: state.chance / 100 };
  const r = compare(s);
  const diff = r.buy - r.skip;
  const months = Math.max(1, Math.round(state.years * 12));
  const what = state.name.trim() ? ` for ${state.name.trim()}` : '';

  const close = Math.abs(diff) < Math.max(50, state.price * 0.05);
  if (close) {
    $('hero-label').textContent = 'On average';
    $('hero-num').textContent = 'About even';
    $('verdict').className = 'verdict verdict-even';
    $('verdict').textContent = 'The numbers are close, so the deciding factors are below: your savings and how much a surprise bill would hurt.';
  } else if (diff > 0) {
    $('hero-label').textContent = 'On average, skipping the warranty saves';
    $('hero-num').textContent = money(diff);
    $('verdict').className = 'verdict verdict-skip';
    $('verdict').textContent = `At a ${state.chance}% chance of a repair, the warranty${what} likely costs more than the repairs it would cover.`;
  } else {
    $('hero-label').textContent = 'On average, the warranty saves';
    $('hero-num').textContent = money(-diff);
    $('verdict').className = 'verdict verdict-buy';
    $('verdict').textContent = `At a ${state.chance}% chance of a repair, the warranty${what} is likely worth more than it costs.`;
  }
  $('hero-sub').textContent = `Warranty ${money(r.buy)} vs. expected repairs ${money(r.skip)} over ${state.years} year${state.years === 1 ? '' : 's'}`;

  const be = r.breakEven;
  const stats = [
    ['Cost with warranty (expected)', money(r.buy)],
    ['Repair bills without it (expected)', money(r.skip)],
    ['Break-even chance of a repair', be > 1 ? 'Never: costs more than all repairs' : `${Math.round(be * 100)}%`],
    ['Worst case if you skip', money(r.worstSkip)],
    ['Worst case if you buy', money(r.worstBuy)],
    ['Set aside instead', `${money(state.price / months)}/month`],
  ];
  $('stats').innerHTML = stats.map(([k, v]) => `<div class="stat"><div class="k">${k}</div><div class="v">${esc(v)}</div></div>`).join('');

  renderChart($('chart'), s);

  const checked = state.checks || [];
  document.querySelectorAll('[data-tip]').forEach((cb) => { cb.checked = checked.includes(cb.dataset.tip); });
  $('tips').innerHTML = checked.map((k) => (TIPS[k] ? `<li>${esc(TIPS[k])}</li>` : '')).join('');

  try { localStorage.setItem('warranty-summary', JSON.stringify({ diff, name: state.name.trim(), close })); } catch { /* storage unavailable */ }
}

/* ---------- Inputs ---------- */
const NUMS = {
  price: [1, 1e6, 'Enter a warranty price of at least $1.'],
  years: [0.5, 15, 'Coverage must be between 0.5 and 15 years.'],
  deductible: [0, 1e5, 'Enter a deductible of $0 or more.'],
  replace: [1, 1e7, 'Enter the cost to replace the item.'],
  repair: [1, 1e7, 'Enter a typical repair cost of at least $1.'],
  chance: [0, 100, 'Chance must be between 0% and 100%.'],
  count: [1, 10, 'Repairs must be a whole number from 1 to 10.'],
};
function fillInputs(except) {
  for (const k of Object.keys(NUMS)) if (k !== except) $(k).value = state[k];
  if (except !== 'name') $('name').value = state.name;
  $('chance-slider').value = state.chance;
}
for (const [k, [lo, hi, msg]] of Object.entries(NUMS)) {
  $(k).addEventListener('input', (e) => {
    const raw = e.target.value;
    const v = raw === '' ? (k === 'deductible' ? 0 : NaN) : Number(raw);
    const ok = v >= lo && v <= hi && (k !== 'count' || Number.isInteger(v));
    $('form-error').textContent = ok ? '' : msg;
    if (!ok) return;
    state[k] = v;
    if (k === 'chance') $('chance-slider').value = v;
    save(); render();
  });
  $(k).addEventListener('change', () => { $('form-error').textContent = ''; fillInputs(); });
}
$('chance-slider').addEventListener('input', (e) => {
  state.chance = Number(e.target.value);
  $('chance').value = state.chance;
  $('form-error').textContent = '';
  save(); render();
});
$('name').addEventListener('input', (e) => { state.name = e.target.value; save(); render(); });
document.querySelectorAll('[data-tip]').forEach((cb) => cb.addEventListener('change', () => {
  state.checks = [...document.querySelectorAll('[data-tip]:checked')].map((c) => c.dataset.tip);
  save(); render();
}));

fillInputs();
render();
