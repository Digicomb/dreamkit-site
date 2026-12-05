/* Owner's Pay & Tax Set-Aside: split real revenue into profit, owner's pay, taxes and operating costs. */

/* ---------- Targets by yearly real revenue (common Profit First starting points) ---------- */
const BANDS = [
  { max: 250000, label: 'under $250K a year', profit: 5, pay: 50, tax: 15 },
  { max: 500000, label: '$250K to $500K a year', profit: 10, pay: 35, tax: 15 },
  { max: 1000000, label: '$500K to $1M a year', profit: 15, pay: 20, tax: 15 },
  { max: Infinity, label: 'over $1M a year', profit: 10, pay: 10, tax: 15 },
];
const bandFor = (yearReal) => BANDS.find((b) => yearReal < b.max);

/* ---------- Formatting ---------- */
const money = (v) => v.toLocaleString(undefined, { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/* ---------- Estimated-tax due dates (weekend shift only) ---------- */
function shiftWeekend(d) {
  const day = d.getDay();
  if (day === 6) d.setDate(d.getDate() + 2);
  else if (day === 0) d.setDate(d.getDate() + 1);
  return d;
}
// For tax year Y: Apr 15 (Jan–Mar), Jun 15 (Apr–May), Sep 15 (Jun–Aug), Jan 15 of Y+1 (Sep–Dec).
function dueDates(year) {
  return [
    { due: new Date(year, 3, 15), from: 0, months: 3 },
    { due: new Date(year, 5, 15), from: 3, months: 2 },
    { due: new Date(year, 8, 15), from: 5, months: 3 },
    { due: new Date(year + 1, 0, 15), from: 8, months: 4 },
  ].map((q) => ({ ...q, year, due: shiftWeekend(q.due) }));
}
function nextFour(today) {
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  return [...dueDates(today.getFullYear() - 1), ...dueDates(today.getFullYear()), ...dueDates(today.getFullYear() + 1)]
    .filter((q) => q.due >= start).slice(0, 4);
}

/* ---------- State ---------- */
const KEY = 'owner-pay-v1';
const DEFAULTS = { revenue: 15000, materials: 3000, freq: 'twice', profit: 5, pay: 50, tax: 15, actual: 4200 };
let state = { ...DEFAULTS };
try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && typeof s === 'object') state = { ...DEFAULTS, ...s }; } catch { /* defaults */ }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* storage unavailable */ } };

/* ---------- Render ---------- */
const $ = (id) => document.getElementById(id);
const PER = { twice: 2, weekly: 52 / 12, monthly: 1 };
const PER_WORD = { twice: 'each transfer', weekly: 'each week', monthly: 'each month' };
const ACCOUNTS = [
  { key: 'profit', name: 'Profit', cls: 'op-profit' },
  { key: 'pay', name: "Owner's pay", cls: 'op-pay' },
  { key: 'tax', name: 'Taxes', cls: 'op-tax' },
  { key: 'opex', name: 'Operating costs', cls: 'op-opex' },
];

function render() {
  const active = document.activeElement;
  for (const [id, v] of [['revenue', state.revenue], ['materials', state.materials], ['p-profit', state.profit], ['p-pay', state.pay], ['p-tax', state.tax], ['actual', state.actual]]) {
    if ($(id) !== active) $(id).value = v;
  }
  $('freq').value = state.freq;

  const real = Math.max(0, state.revenue - state.materials);
  const opexPct = 100 - state.profit - state.pay - state.tax;
  $('p-opex').value = opexPct;
  $('pct-error').textContent = opexPct < 0 ? `Profit, pay and taxes add up to more than 100% (${100 - opexPct}%). Lower one of them.` : '';
  const pct = { profit: state.profit, pay: state.pay, tax: state.tax, opex: Math.max(0, opexPct) };
  const amt = Object.fromEntries(Object.entries(pct).map(([k, p]) => [k, (real * p) / 100]));
  const per = PER[state.freq];

  $('real-total').textContent = `${money(real)} a month`;
  $('hero-num').textContent = money(amt.pay);
  $('hero-sub').textContent = real > 0
    ? `${money(amt.pay * 12)} a year, ${money(amt.pay / per)} ${PER_WORD[state.freq]}`
    : 'Enter what comes in each month to start.';

  const v = $('verdict');
  v.className = 'verdict';
  if (state.materials > state.revenue) {
    v.classList.add('verdict-buy');
    v.textContent = 'Materials are more than what comes in. Check the numbers, or raise prices.';
  } else if (real > 0) {
    v.classList.add('verdict-even');
    v.textContent = `Set aside ${money(amt.tax)} a month for taxes and ${money(amt.profit)} for profit before paying the bills.`;
  } else v.textContent = '';

  $('cards').innerHTML = ACCOUNTS.map((a) => `<div class="stat op-card ${a.cls}">
    <div class="k">${a.name} · ${pct[a.key]}%</div>
    <div class="v">${money(amt[a.key])}<small> /mo</small></div>
    <div class="op-per">${money(amt[a.key] / per)} ${PER_WORD[state.freq]}</div></div>`).join('');

  $('bar').innerHTML = real > 0 ? ACCOUNTS.map((a) => pct[a.key] > 0
    ? `<span class="sp-seg ${a.cls}-bg" style="width:${pct[a.key]}%" title="${a.name}: ${pct[a.key]}%">${pct[a.key] >= 9 ? a.name : ''}</span>` : '').join('') : '';

  // Target for this size
  const band = bandFor(real * 12);
  const tOpex = 100 - band.profit - band.pay - band.tax;
  const onTarget = band.profit === state.profit && band.pay === state.pay && band.tax === state.tax;
  $('target-note').textContent = `Common targets for real revenue ${band.label} (${money(real * 12)} for you): profit ${band.profit}%, owner's pay ${band.pay}%, taxes ${band.tax}%, operating costs ${tOpex}%.${onTarget ? ' You are using these.' : ''}`;
  $('use-target').hidden = onTarget;

  // Operating-cost check
  const ov = $('opex-verdict');
  ov.className = 'verdict';
  if (state.actual > 0 && real > 0) {
    const gap = state.actual - amt.opex;
    if (gap > 0.5) {
      ov.classList.add('verdict-buy');
      ov.textContent = `You spend ${money(gap)} a month more than your ${pct.opex}% operating budget (${money(amt.opex)}). Trim costs a little each quarter, or start with smaller profit and pay percentages and grow them.`;
    } else {
      ov.classList.add('verdict-skip');
      ov.textContent = `Your costs fit inside your ${pct.opex}% operating budget with ${money(-gap)} a month to spare.`;
    }
  } else ov.textContent = '';

  // Quarterly taxes
  $('taxes').innerHTML = nextFour(new Date()).map((q) => {
    const end = q.from + q.months - 1;
    return `<tr><td><strong>${MONTHS[q.due.getMonth()]} ${q.due.getDate()}, ${q.due.getFullYear()}</strong></td>
      <td>${MONTHS[q.from]}–${MONTHS[end]} ${q.year}</td>
      <td class="num">${money(amt.tax * q.months)}</td></tr>`;
  }).join('');

  try {
    if (real > 0) {
      const nq = nextFour(new Date())[0];
      localStorage.setItem('owner-pay-summary', JSON.stringify({ pay: amt.pay, nextTax: amt.tax * nq.months, nextDue: `${MONTHS[nq.due.getMonth()]} ${nq.due.getDate()}` }));
    } else localStorage.removeItem('owner-pay-summary');
  } catch { /* storage unavailable */ }
}

/* ---------- Actions ---------- */
const num = (id, key, max) => $(id).addEventListener('input', (e) => {
  const val = e.target.value === '' ? 0 : Number(e.target.value);
  if (!(val >= 0 && val <= max)) return;
  state[key] = val; save(); render();
});
num('revenue', 'revenue', 1e8);
num('materials', 'materials', 1e8);
num('actual', 'actual', 1e8);
num('p-profit', 'profit', 100);
num('p-pay', 'pay', 100);
num('p-tax', 'tax', 100);
$('freq').addEventListener('change', (e) => { state.freq = e.target.value; save(); render(); });
$('use-target').addEventListener('click', () => {
  const b = bandFor(Math.max(0, state.revenue - state.materials) * 12);
  Object.assign(state, { profit: b.profit, pay: b.pay, tax: b.tax });
  save(); render();
});

render();
