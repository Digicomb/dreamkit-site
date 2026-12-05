/* Car Payment Planner: monthly payment, total cost and a loan-length comparison. */

/* ---------- Math (pure) ---------- */
function monthlyPayment(principal, apr, months) {
  if (principal <= 0) return 0;
  const r = apr / 100 / 12;
  if (r === 0) return principal / months;
  return (principal * r) / (1 - Math.pow(1 + r, -months));
}

// Works out what's financed and paid up front.
function carLoan({ price, down, trade, owed, tax, fees, financeExtras, tradeCredit }) {
  const taxable = Math.max(0, price - (tradeCredit ? trade : 0));
  const salesTax = (taxable * tax) / 100;
  const negativeEquity = Math.max(0, owed - trade);
  const tradeEquity = Math.max(0, trade - owed);
  const extras = salesTax + fees;
  const financed = Math.max(0, price - down - tradeEquity + negativeEquity + (financeExtras ? extras : 0));
  const upFront = down + (financeExtras ? 0 : extras);
  return { salesTax, negativeEquity, tradeEquity, financed, upFront };
}

/* ---------- Formatting ---------- */
const money = (v) => v.toLocaleString(undefined, { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
const esc = (s) => String(s).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const yearsLabel = (m) => (m % 12 ? `${m} months` : `${m / 12} years`);

/* ---------- State ---------- */
const KEY = 'car-v1';
const TERMS = [36, 48, 60, 72, 84];
const DEFAULTS = { price: 35000, down: 5000, rate: 7.5, term: 60, trade: 0, owed: 0, tax: 7, fees: 500, financeExtras: true, tradeCredit: true };
function load() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (s && s.price > 0) return { ...DEFAULTS, ...s };
  } catch { /* fall through */ }
  return { ...DEFAULTS };
}
let state = load();
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* storage unavailable */ } };

/* ---------- Render ---------- */
const $ = (id) => document.getElementById(id);

function render() {
  const s = state;
  const loan = carLoan(s);
  const pay = monthlyPayment(loan.financed, s.rate, s.term);
  const totalPayments = pay * s.term;
  const interest = Math.max(0, totalPayments - loan.financed);

  $('hero-num').textContent = money(pay);
  $('hero-sub').textContent = loan.financed > 0
    ? `${money(loan.financed)} financed at ${+s.rate.toFixed(2)}% for ${s.term} months (${yearsLabel(s.term)})`
    : 'Nothing to finance. Your down payment and trade-in cover the car.';

  const stats = [
    ['Amount financed', money(loan.financed)],
    ['Total interest', money(interest)],
    ['Cash due at signing', money(loan.upFront)],
    ['Sales tax', money(loan.salesTax)],
    ['Total of payments', money(totalPayments)],
    ['Car cost with tax, fees and interest', money(s.price + loan.salesTax + s.fees + interest)],
  ];
  $('stats').classList.add('stats-3');
  $('stats').innerHTML = stats.map(([k, v]) => `<div class="stat"><div class="k">${k}</div><div class="v">${esc(v)}</div></div>`).join('');

  $('trade-note').textContent = loan.negativeEquity > 0
    ? `You owe ${money(loan.negativeEquity)} more than the trade-in is worth. That amount is added to the new loan, so you'll pay interest on it too.`
    : '';

  const rows = TERMS.map((t) => {
    const p = monthlyPayment(loan.financed, s.rate, t);
    return { t, p, i: Math.max(0, p * t - loan.financed) };
  });
  const maxI = Math.max(1, ...rows.map((r) => r.i));
  $('compare').innerHTML = rows.map((r) => `<tr class="term-row${r.t === s.term ? ' is-picked' : ''}" data-term="${r.t}" tabindex="0" aria-selected="${r.t === s.term}">
      <td>${r.t} months <span class="muted">(${yearsLabel(r.t)})</span></td>
      <td class="num">${money(r.p)}</td>
      <td class="num">${money(r.i)}</td>
      <td class="bar-col"><span class="ibar"><span style="width:${((r.i / maxI) * 100).toFixed(1)}%"></span></span></td>
    </tr>`).join('');

  try { localStorage.setItem('car-summary', JSON.stringify({ monthly: pay, term: s.term, rate: s.rate })); } catch { /* storage unavailable */ }
}

/* ---------- Inputs ---------- */
const NUMS = { price: [500, 1e7], down: [0, 1e7], rate: [0, 35], trade: [0, 1e7], owed: [0, 1e7], tax: [0, 20], fees: [0, 1e5] };
const MSG = {
  price: 'Enter a car price of at least $500.',
  down: 'Down payment must be $0 or more and no more than the price.',
  rate: 'Interest rate must be between 0% and 35%.',
  trade: 'Enter a trade-in value of $0 or more.',
  owed: 'Enter what you still owe, $0 or more.',
  tax: 'Sales tax must be between 0% and 20%.',
  fees: 'Enter fees of $0 or more.',
};
function fillInputs(except) {
  for (const k of Object.keys(NUMS)) if (k !== except) $(k).value = state[k];
  $('term').value = String(state.term);
  $('finance-extras').checked = state.financeExtras;
  $('trade-credit').checked = state.tradeCredit;
}

for (const k of Object.keys(NUMS)) {
  $(k).addEventListener('input', (e) => {
    const raw = e.target.value;
    const v = raw === '' ? (k === 'price' || k === 'rate' ? NaN : 0) : Number(raw);
    const [lo, hi] = NUMS[k];
    const ok = v >= lo && v <= hi && (k !== 'down' || v <= state.price);
    $('form-error').textContent = ok ? '' : MSG[k];
    if (!ok) return;
    state[k] = v;
    save(); render();
  });
  $(k).addEventListener('change', () => { $('form-error').textContent = ''; fillInputs(); });
}
$('term').addEventListener('change', (e) => { state.term = Number(e.target.value); save(); render(); });
$('finance-extras').addEventListener('change', (e) => { state.financeExtras = e.target.checked; save(); render(); });
$('trade-credit').addEventListener('change', (e) => { state.tradeCredit = e.target.checked; save(); render(); });

// Pick a loan length from the comparison table
const pickTerm = (row) => { if (!row) return; state.term = Number(row.dataset.term); $('term').value = String(state.term); save(); render(); };
$('compare').addEventListener('click', (e) => pickTerm(e.target.closest('.term-row')));
$('compare').addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pickTerm(e.target.closest('.term-row')); } });

fillInputs();
render();
