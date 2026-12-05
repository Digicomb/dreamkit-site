/* Cost of a Habit Planner: yearly cost of everyday spending, and what cutting back could grow to. */

/* ---------- Math (pure) ---------- */
const PER = { day: 365, week: 52, month: 12, year: 1 };
const yearly = (h) => (Number(h.cost) || 0) * (Number(h.times) || 0) * (PER[h.per] || 0);
// Month-end balances of a monthly deposit growing at an annual rate (monthly compounding).
function grow(monthly, rate, months) {
  const r = rate / 100 / 12;
  const out = [0];
  let b = 0;
  for (let m = 1; m <= months; m++) { b = b * (1 + r) + monthly; out.push(b); }
  return out;
}

/* ---------- Formatting ---------- */
const money = (v, cents = false) =>
  v.toLocaleString(undefined, { style: 'currency', currency: 'USD', minimumFractionDigits: cents ? 2 : 0, maximumFractionDigits: cents ? 2 : 0 });
const short = (v) => (Math.abs(v) >= 1e6 ? `$${+(v / 1e6).toFixed(1)}M` : Math.abs(v) >= 1000 ? `$${+(v / 1000).toFixed(v >= 10000 ? 0 : 1)}K` : `$${Math.round(v)}`);
const esc = (s) => String(s).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

/* ---------- State ---------- */
const KEY = 'habit-v1';
const uid = () => Math.random().toString(36).slice(2, 10);
const habit = (name, cost, times, per) => ({ id: uid(), name, cost, times, per });
const DEFAULTS = {
  cut: 50, rate: 7, years: 30,
  habits: [
    habit('Coffee shop latte', 6, 5, 'week'),
    habit('Lunch out', 14, 3, 'week'),
    habit('Streaming services', 45, 1, 'month'),
  ],
};
let state = structuredClone(DEFAULTS);
try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && Array.isArray(s.habits)) state = { ...DEFAULTS, ...s }; } catch { /* defaults */ }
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
function renderChart(container, inv, cash, years) {
  container.innerHTML = '';
  const W = 900, H = 260, L = 64, R = 20, T = 18, B = 30;
  const months = years * 12;
  const { step: yStep, max: yMax } = niceScale(Math.max(inv[months], cash[months]) * 1.05);
  const x = (m) => L + (m / months) * (W - L - R);
  const y = (v) => T + (1 - v / yMax) * (H - T - B);
  const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img' });
  svg.appendChild(el('title', {}, 'Habit savings over time, invested vs. set aside'));
  for (let v = 0; v <= yMax + 1e-9; v += yStep) {
    if (v > 0) svg.appendChild(el('line', { x1: L, x2: W - R, y1: y(v), y2: y(v), class: 'grid-line' }));
    svg.appendChild(el('text', { x: L - 8, y: y(v) + 4, 'text-anchor': 'end' }, short(v)));
  }
  const yStepX = years > 20 ? 5 : years > 10 ? 2 : 1;
  for (let yr = 0; yr <= years; yr += yStepX) {
    svg.appendChild(el('text', { x: x(yr * 12), y: H - 8, 'text-anchor': yr === 0 ? 'start' : 'middle' }, yr === 0 ? 'Now' : `${yr} yr`));
  }
  const path = (arr) => arr.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join('');
  svg.appendChild(el('path', { d: `${path(inv)}L${x(months)} ${y(0)}L${x(0)} ${y(0)}Z`, class: 'area' }));
  svg.appendChild(el('path', { d: path(cash), class: 'hb-cash' }));
  svg.appendChild(el('path', { d: path(inv), class: 'line' }));
  svg.appendChild(el('circle', { cx: x(months), cy: y(inv[months]), r: 5, class: 'dbl-dot' }));
  svg.appendChild(el('text', { x: x(months) - 10, y: y(inv[months]) - 10, 'text-anchor': 'end', class: 'lbl' }, money(inv[months])));
  svg.appendChild(el('line', { x1: L, x2: W - R, y1: y(0), y2: y(0), class: 'axis' }));
  container.appendChild(svg);
}

/* ---------- Render ---------- */
const $ = (id) => document.getElementById(id);
const PER_LABEL = { day: 'a day', week: 'a week', month: 'a month', year: 'a year' };

function renderHabits() {
  $('habits').innerHTML = state.habits.map((h) => `
    <div class="hb-line" data-id="${h.id}">
      <input class="hb-name" value="${esc(h.name)}" maxlength="50" placeholder="Habit" aria-label="Habit name">
      <span class="sp-amt-wrap hb-cost"><span aria-hidden="true">$</span><input class="hb-in" data-k="cost" type="number" min="0" step="0.25" inputmode="decimal" value="${h.cost || ''}" placeholder="0" aria-label="Cost each time"></span>
      <input class="hb-in hb-times" data-k="times" type="number" min="0" step="1" inputmode="decimal" value="${h.times || ''}" placeholder="0" aria-label="Times">
      <select class="hb-in hb-per" data-k="per" aria-label="Per">
        ${Object.keys(PER).map((p) => `<option value="${p}"${p === h.per ? ' selected' : ''}>${PER_LABEL[p]}</option>`).join('')}
      </select>
      <span class="hb-year" data-year></span>
      <button type="button" class="small danger sp-del" aria-label="Remove ${esc(h.name || 'habit')}" title="Remove">×</button>
    </div>`).join('') || '<p class="hint">No habits yet. Add one below.</p>';
  render();
}

function render() {
  $('cut').value = String(state.cut);
  $('rate').value = state.rate;
  $('years').value = String(state.years);

  for (const row of $('habits').querySelectorAll('.hb-line')) {
    const h = state.habits.find((x) => x.id === row.dataset.id);
    if (h) row.querySelector('[data-year]').textContent = money(yearly(h));
  }
  const year = state.habits.reduce((a, h) => a + yearly(h), 0);
  const saveYear = (year * state.cut) / 100;
  const months = state.years * 12;
  const inv = grow(saveYear / 12, state.rate, months);
  const cash = inv.map((_, i) => (saveYear / 12) * i);
  const cutLabel = state.cut === 100 ? 'giving these up' : state.cut === 50 ? 'cutting these in half' : `cutting back ${state.cut}%`;

  $('habits-total').textContent = `${money(year)} a year`;
  $('hero-label').textContent = state.habits.length === 1 && state.habits[0].name ? `${state.habits[0].name} costs` : 'Your habits cost';
  $('hero-num').textContent = `${money(year)} a year`;
  $('hero-sub').textContent = year > 0 ? `That's ${money(year / 12)} a month, or ${money(year / 365, true)} a day.` : 'Add a habit to see what it costs.';
  $('verdict').textContent = year > 0
    ? `${cutLabel[0].toUpperCase()}${cutLabel.slice(1)} frees up ${money(saveYear / 12)} a month. Invested at ${+state.rate}%, that could grow to ${money(inv[months])} in ${state.years} years.`
    : '';

  $('stats').innerHTML = [
    [`Spent in ${state.years} years`, money(year * state.years)],
    ['Savings set aside', money(cash[months])],
    ['If invested', money(inv[months])],
  ].map(([k, v]) => `<div class="stat"><div class="k">${k}</div><div class="v">${v}</div></div>`).join('');

  if (year > 0) renderChart($('chart'), inv, cash, state.years);
  else $('chart').innerHTML = '';

  const rows = [1, 5, 10, 20, 30, 40].filter((y) => y <= state.years);
  if (!rows.includes(state.years)) rows.push(state.years);
  $('table').innerHTML = rows.map((y) => `<tr>
    <td>${y} year${y === 1 ? '' : 's'}</td>
    <td class="num">${money(year * y)}</td>
    <td class="num">${money(cash[y * 12])}</td>
    <td class="num">${money(inv[y * 12])}</td></tr>`).join('');

  try {
    if (year > 0) localStorage.setItem('habit-summary', JSON.stringify({ year, future: inv[months], years: state.years }));
    else localStorage.removeItem('habit-summary');
  } catch { /* storage unavailable */ }
}

/* ---------- Actions ---------- */
$('cut').addEventListener('change', (e) => { state.cut = Number(e.target.value); save(); render(); });
$('years').addEventListener('change', (e) => { state.years = Number(e.target.value); save(); render(); });
$('rate').addEventListener('input', (e) => {
  const v = e.target.value === '' ? 0 : Number(e.target.value);
  if (!(v >= 0 && v <= 15)) return;
  state.rate = v; save(); render();
});

const list = $('habits');
const onEdit = (e) => {
  const row = e.target.closest('.hb-line');
  const h = row && state.habits.find((x) => x.id === row.dataset.id);
  if (!h) return;
  if (e.target.classList.contains('hb-name')) { h.name = e.target.value; save(); render(); return; }
  const k = e.target.dataset.k;
  if (!k) return;
  if (k === 'per') h.per = e.target.value;
  else {
    const v = e.target.value === '' ? 0 : Number(e.target.value);
    if (!(v >= 0 && v <= 1e6)) return;
    h[k] = v;
  }
  save(); render();
};
list.addEventListener('input', onEdit);
list.addEventListener('change', onEdit);
list.addEventListener('click', (e) => {
  const del = e.target.closest('.sp-del');
  if (!del) return;
  const id = del.closest('.hb-line').dataset.id;
  state.habits = state.habits.filter((x) => x.id !== id);
  save(); renderHabits();
});
$('add-habit').addEventListener('click', () => {
  const h = habit('', 0, 1, 'week');
  state.habits.push(h); save(); renderHabits();
  list.querySelector(`[data-id="${h.id}"] .hb-name`).focus();
});

renderHabits();
