/* Couples Fair-Share Planner: split shared bills 50/50, by income, or a custom split. */

/* ---------- Formatting ---------- */
const money = (v) => v.toLocaleString(undefined, { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
const pct = (v) => `${Math.round(v)}%`;
const esc = (s) => String(s).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

/* ---------- State ---------- */
const KEY = 'couples-v1';
const uid = () => Math.random().toString(36).slice(2, 10);
const bill = (name, amount) => ({ id: uid(), name, amount });
const DEFAULTS = {
  name1: 'Sam', name2: 'Jordan',
  income1: 5000, income2: 3000,
  method: 'income', custom: 50,
  bills: [
    bill('Rent or mortgage', 1800),
    bill('Groceries', 700),
    bill('Utilities', 250),
    bill('Internet and phones', 150),
    bill('Insurance', 220),
    bill('Car costs', 300),
    bill('Joint savings and dreams', 300),
    bill('Date nights', 120),
  ],
};
let state = structuredClone(DEFAULTS);
try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && Array.isArray(s.bills)) state = { ...DEFAULTS, ...s }; } catch { /* defaults */ }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* storage unavailable */ } };

/* ---------- Math ---------- */
const NAMES = { income: 'By income', equal: '50 / 50', custom: 'Custom' };
// Partner 1's share (0..1) of shared bills for a method.
function p1Share(method) {
  const tot = state.income1 + state.income2;
  if (method === 'equal') return 0.5;
  if (method === 'custom') return state.custom / 100;
  return tot > 0 ? state.income1 / tot : 0.5;
}
function split(method) {
  const total = state.bills.reduce((a, b) => a + (Number(b.amount) || 0), 0);
  const s = p1Share(method);
  const pay1 = total * s, pay2 = total - pay1;
  return { total, s, pay1, pay2, left1: state.income1 - pay1, left2: state.income2 - pay2 };
}

/* ---------- Render ---------- */
const $ = (id) => document.getElementById(id);
const n1 = () => state.name1.trim() || 'Partner 1';
const n2 = () => state.name2.trim() || 'Partner 2';

function renderBills() {
  $('bills').innerHTML = state.bills.map((b) => `
    <div class="sp-line" data-id="${b.id}">
      <input class="sp-name" value="${esc(b.name)}" maxlength="50" placeholder="Bill name" aria-label="Bill name">
      <span class="sp-amt-wrap"><span aria-hidden="true">$</span><input class="sp-amt" type="number" min="0" step="10" inputmode="decimal" value="${b.amount || ''}" placeholder="0" aria-label="${esc(b.name || 'Bill')} monthly amount"></span>
      <button type="button" class="small danger sp-del" aria-label="Remove ${esc(b.name || 'bill')}" title="Remove">×</button>
    </div>`).join('') || '<p class="hint">No shared bills yet.</p>';
  render();
}

function render() {
  // Inputs that the user isn't typing in
  const active = document.activeElement;
  for (const [id, v] of [['name1', state.name1], ['name2', state.name2], ['income1', state.income1 || ''], ['income2', state.income2 || '']]) {
    if ($(id) !== active) $(id).value = v;
  }
  $('method').value = state.method;
  $('custom').value = state.custom;
  $('custom-wrap').hidden = state.method !== 'custom';
  $('custom-label').textContent = `${n1()} pays ${state.custom}%, ${n2()} pays ${100 - state.custom}%`;
  $('th-p1').textContent = `${n1()} pays`;
  $('th-p2').textContent = `${n2()} pays`;

  const r = split(state.method);
  const of1 = state.income1 > 0 ? (r.pay1 / state.income1) * 100 : 0;
  const of2 = state.income2 > 0 ? (r.pay2 / state.income2) * 100 : 0;
  $('bills-total').textContent = `${money(r.total)} a month`;

  $('fs-hero').innerHTML = [[n1(), r.pay1, of1, 'fs-p1'], [n2(), r.pay2, of2, 'fs-p2']].map(([n, v, p, cls]) => `
    <div class="fs-amt ${cls}"><span class="fs-who">${esc(n)}</span><span class="fs-num">${money(v)}</span><span class="fs-of">${pct(p)} of take-home</span></div>`).join('');

  const tot = state.income1 + state.income2;
  $('method-note').textContent = state.method === 'income'
    ? (tot > 0 ? `${n1()} earns ${pct((state.income1 / tot) * 100)} of your combined ${money(tot)}, so pays that share.` : 'Enter both incomes to split by income.')
    : state.method === 'equal' ? 'Each of you pays half, whatever you earn.' : 'Slide to set the split.';

  const v = $('verdict');
  v.className = 'verdict';
  if (r.left1 < 0 || r.left2 < 0) {
    v.classList.add('verdict-buy');
    v.textContent = `${r.left1 < 0 ? n1() : n2()}'s share is more than their take-home pay. Try splitting by income, or trim shared bills.`;
  } else if (r.total <= 0 || tot <= 0) {
    v.textContent = '';
  } else if (Math.abs(of1 - of2) < 1) {
    v.classList.add('verdict-skip');
    v.textContent = `You each put in about ${pct(of1)} of your pay. That's an even effort.`;
  } else {
    const hi = of1 > of2 ? n1() : n2();
    v.classList.add('verdict-even');
    v.textContent = `${hi} puts in a bigger share of their pay (${pct(Math.max(of1, of2))} vs. ${pct(Math.min(of1, of2))}). Splitting by income would even that out.`;
  }

  // Bars: share vs. left, scaled to the larger income
  const scale = Math.max(state.income1, state.income2, r.pay1, r.pay2, 1);
  $('fs-bars').innerHTML = [[n1(), state.income1, r.pay1, r.left1], [n2(), state.income2, r.pay2, r.left2]].map(([n, inc, pay, left]) => {
    const wPay = (Math.min(pay, Math.max(inc, pay)) / scale) * 100;
    const wLeft = (Math.max(0, left) / scale) * 100;
    return `<div class="fs-bar-row">
      <div class="fs-bar-head"><strong>${esc(n)}</strong><span>${left >= 0 ? `${money(left)} left` : `${money(-left)} short`}</span></div>
      <div class="fs-bar"><span class="fs-seg-share" style="width:${wPay.toFixed(2)}%"></span><span class="fs-seg-left" style="width:${wLeft.toFixed(2)}%"></span></div>
      <div class="fs-bar-foot">${money(pay)} to shared bills from ${money(inc)} take-home</div>
    </div>`;
  }).join('');

  // Comparison
  const methods = ['equal', 'income', ...(state.method === 'custom' ? ['custom'] : [])];
  $('compare').innerHTML = methods.map((m) => {
    const s = split(m);
    const p1 = state.income1 > 0 ? pct((s.pay1 / state.income1) * 100) : '—';
    const p2 = state.income2 > 0 ? pct((s.pay2 / state.income2) * 100) : '—';
    return `<tr class="term-row${m === state.method ? ' is-picked' : ''}" data-method="${m}" tabindex="0">
      <td>${NAMES[m]}${m === 'custom' ? ` (${state.custom}/${100 - state.custom})` : ''}</td>
      <td class="num">${money(s.pay1)} <span class="muted">· ${p1}</span></td>
      <td class="num">${money(s.pay2)} <span class="muted">· ${p2}</span></td></tr>`;
  }).join('');

  try {
    localStorage.setItem('couples-summary', JSON.stringify({ method: NAMES[state.method], n1: n1(), n2: n2(), pay1: r.pay1, pay2: r.pay2 }));
  } catch { /* storage unavailable */ }
}

/* ---------- Actions ---------- */
for (const id of ['name1', 'name2']) {
  $(id).addEventListener('input', (e) => { state[id] = e.target.value; save(); render(); });
}
for (const id of ['income1', 'income2']) {
  $(id).addEventListener('input', (e) => {
    const v = e.target.value === '' ? 0 : Number(e.target.value);
    if (!(v >= 0 && v <= 1e7)) return;
    state[id] = v; save(); render();
  });
}
$('method').addEventListener('change', (e) => {
  state.method = e.target.value;
  if (state.method === 'custom') state.custom = Math.round(p1Share('income') * 100);
  save(); render();
});
$('custom').addEventListener('input', (e) => { state.custom = Number(e.target.value); save(); render(); });
const pick = (e) => {
  const row = e.target.closest('[data-method]');
  if (row) { state.method = row.dataset.method; save(); render(); }
};
$('compare').addEventListener('click', pick);
$('compare').addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(e); } });

const billsEl = $('bills');
billsEl.addEventListener('input', (e) => {
  const row = e.target.closest('.sp-line');
  const b = row && state.bills.find((x) => x.id === row.dataset.id);
  if (!b) return;
  if (e.target.classList.contains('sp-name')) { b.name = e.target.value; save(); return; }
  const v = e.target.value === '' ? 0 : Number(e.target.value);
  if (!(v >= 0 && v <= 1e7)) return;
  b.amount = v; save(); render();
});
billsEl.addEventListener('click', (e) => {
  const del = e.target.closest('.sp-del');
  if (!del) return;
  const id = del.closest('.sp-line').dataset.id;
  state.bills = state.bills.filter((x) => x.id !== id);
  save(); renderBills();
});
$('add-bill').addEventListener('click', () => {
  const b = bill('', 0);
  state.bills.push(b); save(); renderBills();
  billsEl.querySelector(`[data-id="${b.id}"] .sp-name`).focus();
});

renderBills();
