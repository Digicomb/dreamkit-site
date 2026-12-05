'use strict';

/* ---------- Dates as whole day numbers (no time-zone drift) ---------- */
const DAY = 86400000;
const toDay = (y, m, d) => Math.round(Date.UTC(y, m, d) / DAY);
const fromDay = (n) => new Date(n * DAY); // read with getUTC*
const todayDay = () => { const t = new Date(); return toDay(t.getFullYear(), t.getMonth(), t.getDate()); };
const isoToDay = (s) => { const [y, m, d] = s.split('-').map(Number); return toDay(y, m - 1, d); };
const dayToIso = (n) => fromDay(n).toISOString().slice(0, 10);
function addMonths(n, months) {
  const d = fromDay(n);
  const y = d.getUTCFullYear(), m = d.getUTCMonth() + months, day = d.getUTCDate();
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return toDay(y, m, Math.min(day, last));
}
const fmtDate = (n, opts = { month: 'short', day: 'numeric', year: 'numeric' }) =>
  fromDay(n).toLocaleDateString(undefined, { ...opts, timeZone: 'UTC' });

const money = (v, cents = true) =>
  (v < 0 ? '-' : '') + '$' + Math.abs(v).toLocaleString(undefined, cents
    ? { minimumFractionDigits: 2, maximumFractionDigits: 2 }
    : { maximumFractionDigits: 0 });
const ceilCents = (v) => Math.ceil(Math.round(v * 1e6) / 1e4) / 100;

/* ---------- State ---------- */
const KEY = 'sinking-fund-v1';
const PER_YEAR = { weekly: 52, biweekly: 26, semimonthly: 24, monthly: 12 };
const FREQ_WORD = { weekly: 'weekly', biweekly: 'every-2-weeks', semimonthly: 'twice-monthly', monthly: 'monthly' };

function defaultState() {
  const t = todayDay();
  return {
    payFreq: 'weekly',
    nextPayday: dayToIso(t),
    items: [{ id: uid(), name: 'Car battery', cost: 120, lifeMonths: 48, bought: dayToIso(t), saved: 0, savedAsOf: dayToIso(t), inflation: 0 }],
  };
}
function uid() { return Math.random().toString(36).slice(2, 10); }
function load() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (s && Array.isArray(s.items) && PER_YEAR[s.payFreq]) return s;
  } catch { /* fall through */ }
  return defaultState();
}
let state = load();
const save = () => localStorage.setItem(KEY, JSON.stringify(state));

/* ---------- Paydays ---------- */
// All paydays d with a <= d <= b (or a < d when exclusiveStart).
function paydays(a, b, exclusiveStart = false) {
  const lo = exclusiveStart ? a + 1 : a;
  const out = [];
  if (lo > b) return out;
  const f = state.payFreq;
  const anchor = isoToDay(state.nextPayday);
  if (f === 'weekly' || f === 'biweekly') {
    const step = f === 'weekly' ? 7 : 14;
    let k = Math.ceil((lo - anchor) / step);
    for (let d = anchor + k * step; d <= b; d += step) out.push(d);
  } else if (f === 'monthly') {
    let k = 0;
    while (addMonths(anchor, k) > lo) k -= 12;
    while (addMonths(anchor, k) < lo) k++;
    for (let d = addMonths(anchor, k); d <= b; d = addMonths(anchor, ++k)) out.push(d);
  } else { // 1st and 15th
    const s = fromDay(lo);
    let y = s.getUTCFullYear(), m = s.getUTCMonth();
    for (;;) {
      for (const day of [1, 15]) {
        const d = toDay(y, m, day);
        if (d > b) return out;
        if (d >= lo) out.push(d);
      }
      m++; if (m > 11) { m = 0; y++; }
    }
  }
  return out;
}

/* ---------- Plan one item ----------
   Starting from the day "saved" was recorded, each cycle spreads what is
   still needed (the cost, grown by the yearly price increase) evenly over
   the paydays left before the replacement date, rounded up to the cent. */
function planItem(item, horizonEnd) {
  const today = todayDay();
  const start = isoToDay(item.savedAsOf || dayToIso(today));
  let replace = addMonths(isoToDay(item.bought), item.lifeMonths);
  let overdue = false;
  if (replace <= start) { overdue = true; replace = addMonths(start, item.lifeMonths); }

  const rate = (item.inflation || 0) / 100;
  const priceAt = (d) => item.cost * Math.pow(1 + rate, Math.max(0, d - today) / 365.25);

  const events = [];
  const cycles = [];
  let bal = item.saved || 0;
  let cycleStart = start, cycleEnd = replace, first = true;
  while (cycleStart < horizonEnd) {
    const days = paydays(cycleStart, cycleEnd, !first);
    const target = Math.round(priceAt(cycleEnd) * 100) / 100;
    const per = days.length ? ceilCents(Math.max(0, target - bal) / days.length) : 0;
    cycles.push({ start: cycleStart, end: cycleEnd, per, count: days.length, target, startBal: bal });
    for (const d of days) { bal += per; events.push({ t: d, delta: per }); }
    bal -= target;
    events.push({ t: cycleEnd, delta: -target, buy: target });
    cycleStart = cycleEnd;
    cycleEnd = addMonths(cycleEnd, item.lifeMonths);
    first = false;
  }
  const current = cycles.find((c) => today <= c.end) || cycles[cycles.length - 1];
  return { item, start, initial: item.saved || 0, events, cycles, current, overdue };
}

// Balance series: [{t, bal}] after each event, starting at (start, initial).
function series(start, initial, events) {
  const sorted = [...events].sort((a, b) => a.t - b.t || (a.buy ? 1 : 0) - (b.buy ? 1 : 0));
  const pts = [{ t: start, bal: initial }];
  let bal = initial;
  for (const e of sorted) { bal += e.delta; pts.push({ t: e.t, bal: Math.round(bal * 100) / 100, buy: e.buy }); }
  return pts;
}
function balanceAt(pts, t) {
  let lo = 0, hi = pts.length - 1, ans = pts[0].bal;
  while (lo <= hi) { const mid = (lo + hi) >> 1; if (pts[mid].t <= t) { ans = pts[mid].bal; lo = mid + 1; } else hi = mid - 1; }
  return ans;
}

/* ---------- Stair-step chart (plain SVG) ---------- */
const NS = 'http://www.w3.org/2000/svg';
function el(tag, attrs = {}, text) {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  if (text != null) e.textContent = text;
  return e;
}
// Round tick step (1, 2, 2.5, 5 x 10^n) giving about 4 gridlines.
function niceScale(peak) {
  const raw = Math.max(peak, 1) / 4;
  const p = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * p).find((s) => s >= raw);
  return { step, max: Math.ceil(peak / step) * step || step };
}
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function renderChart(container, pts, from, to, { height = 260 } = {}) {
  container.innerHTML = '';
  const W = 900, H = height, L = 64, R = 16, T = 16, B = 30;
  const visible = pts.filter((p) => p.t >= from && p.t <= to);
  const startBal = balanceAt(pts, from);
  const peak = Math.max(startBal, ...visible.map((p) => p.bal + (p.buy || 0)));
  const { step: yStep, max: yMax } = niceScale(peak * 1.05);
  const x = (t) => L + ((t - from) / (to - from)) * (W - L - R);
  const y = (v) => T + (1 - Math.max(0, v) / yMax) * (H - T - B);

  const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img' });
  svg.appendChild(el('title', {}, 'Fund balance over time, stepping up each payday and dropping at each purchase'));

  for (let v = 0; v <= yMax + 1e-9; v += yStep) {
    const yy = y(v);
    if (v > 0) svg.appendChild(el('line', { x1: L, x2: W - R, y1: yy, y2: yy, class: 'grid-line' }));
    svg.appendChild(el('text', { x: L - 8, y: yy + 4, 'text-anchor': 'end' }, money(v, yStep % 1 !== 0)));
  }

  // X ticks: Jan of each year for long spans, else every few months
  const span = to - from;
  const f = fromDay(from);
  let k = 0, tick;
  const stepMonths = span > 365 * 3 ? 12 : span > 365 * 1.5 ? 6 : span > 240 ? 3 : 1;
  const base = toDay(f.getUTCFullYear(), stepMonths >= 6 ? 0 : f.getUTCMonth(), 1);
  // Keep edge labels inside the chart
  const anchorFor = (px) => (px > W - R - 30 ? 'end' : px < L + 20 ? 'start' : 'middle');
  if (span <= 120) {
    // Short zoom: a label on every other week so single paydays are easy to read
    for (let t = from; t <= to; t += 14) {
      const td = fromDay(t);
      svg.appendChild(el('text', { x: x(t), y: H - 8, 'text-anchor': anchorFor(x(t)) }, `${MONTHS[td.getUTCMonth()]} ${td.getUTCDate()}`));
    }
  }
  while (span > 120 && (tick = addMonths(base, k * stepMonths)) <= to) {
    if (tick >= from) {
      const td = fromDay(tick);
      const label = stepMonths >= 12 ? String(td.getUTCFullYear()) : `${MONTHS[td.getUTCMonth()]} ${td.getUTCFullYear()}`;
      svg.appendChild(el('text', { x: x(tick), y: H - 8, 'text-anchor': anchorFor(x(tick)) }, label));
    }
    k++;
  }

  // Stair-step path
  let d = `M${x(from).toFixed(1)} ${y(startBal).toFixed(1)}`;
  for (const p of visible) d += `H${x(p.t).toFixed(1)}V${y(p.bal).toFixed(1)}`;
  d += `H${x(to).toFixed(1)}`;
  const base0 = y(0).toFixed(1);
  svg.appendChild(el('path', { d: `${d}V${base0}H${x(from).toFixed(1)}Z`, class: 'area' }));
  svg.appendChild(el('path', { d, class: 'line' }));
  svg.appendChild(el('line', { x1: L, x2: W - R, y1: base0, y2: base0, class: 'axis' }));

  // Today marker
  const today = todayDay();
  if (today > from && today < to) {
    svg.appendChild(el('line', { x1: x(today), x2: x(today), y1: T, y2: H - B, class: 'today' }));
    svg.appendChild(el('text', { x: x(today) + 4, y: T + 10 }, 'Today'));
  }

  // Purchase markers
  for (const p of visible) if (p.buy) {
    const c = el('circle', { cx: x(p.t), cy: y(p.bal + p.buy), r: 5, class: 'buy' });
    c.appendChild(el('title', {}, `${fmtDate(p.t)}: buy for ${money(p.buy)}`));
    svg.appendChild(c);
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

  svg.addEventListener('mousemove', (ev) => {
    const r = svg.getBoundingClientRect();
    const sx = ((ev.clientX - r.left) / r.width) * W;
    if (sx < L || sx > W - R) { hover.setAttribute('visibility', 'hidden'); tip.hidden = true; return; }
    const t = Math.round(from + ((sx - L) / (W - L - R)) * (to - from));
    const bal = balanceAt(pts, t);
    hover.setAttribute('x1', x(t)); hover.setAttribute('x2', x(t));
    hover.setAttribute('visibility', 'visible');
    tip.hidden = false;
    tip.innerHTML = `<strong>${money(bal)}</strong> &middot; ${fmtDate(t)}`;
    tip.style.left = `${(x(t) / W) * r.width}px`;
    tip.style.top = `${(y(bal) / H) * r.height}px`;
  });
  svg.addEventListener('mouseleave', () => { hover.setAttribute('visibility', 'hidden'); tip.hidden = true; });
}

/* ---------- Render ---------- */
const $ = (id) => document.getElementById(id);
let chartChoice = 'all';

function render() {
  $('pay-freq').value = state.payFreq;
  $('next-payday').value = state.nextPayday;

  const today = todayDay();
  const horizonEnd = addMonths(today, Number($('horizon').value) || 3); // value is months
  const farthest = Math.max(horizonEnd, ...state.items.map((i) => addMonths(isoToDay(i.bought), i.lifeMonths * 2)));
  const plans = state.items.map((i) => planItem(i, farthest));

  // Hero + stats
  const total = plans.reduce((s, p) => s + p.current.per, 0);
  const perYear = PER_YEAR[state.payFreq];
  $('total-per-check').textContent = money(total);
  $('total-sub').textContent = plans.length
    ? `per ${FREQ_WORD[state.payFreq]} paycheck for ${plans.length} item${plans.length > 1 ? 's' : ''}, about ${money((total * perYear) / 12)} a month`
    : 'Add an item to get started.';
  // Short summary for the planners dashboard (../). Best effort only.
  try {
    localStorage.setItem('sinking-fund-summary', JSON.stringify({
      perCheck: total, freq: FREQ_WORD[state.payFreq], items: plans.length, updated: dayToIso(today),
    }));
  } catch { /* storage unavailable */ }

  const allPts = series(Math.min(today, ...plans.map((p) => p.start)),
    plans.reduce((s, p) => s + p.initial, 0), plans.flatMap((p) => p.events));
  const nowBal = plans.length ? balanceAt(allPts, today) : 0;
  const next = plans.map((p) => ({ name: p.item.name, end: p.current.end, cost: p.current.target }))
    .sort((a, b) => a.end - b.end)[0];
  const statsHtml = [
    ['Should be saved by now', money(nowBal)],
    ['Next purchase', next ? `${next.name}` : '—'],
    ['Next purchase date', next ? `${fmtDate(next.end)}` : '—'],
    ['Saved per year', money(total * perYear)],
  ].map(([k, v]) => `<div class="stat"><div class="k">${k}</div><div class="v">${esc(v)}</div></div>`).join('');
  $('stats').innerHTML = statsHtml;

  // One chart; the dropdown picks all funds or a single item
  const pick = $('chart-item');
  const prev = chartChoice;
  pick.innerHTML = '<option value="all">All funds together</option>' +
    plans.map((p) => `<option value="${esc(p.item.id)}">${esc(p.item.name)}</option>`).join('');
  chartChoice = plans.some((p) => p.item.id === prev) ? prev : 'all';
  pick.value = chartChoice;
  const chosen = plans.find((p) => p.item.id === chartChoice);
  if (!plans.length) $('total-chart').innerHTML = '<div class="empty">No items yet.</div>';
  else if (chosen) renderChart($('total-chart'), series(chosen.start, chosen.initial, chosen.events),
    Math.min(chosen.start, today), horizonEnd, { height: 280 });
  else renderChart($('total-chart'), allPts, today, horizonEnd, { height: 280 });

  // Details panel inside the chart card
  const box = $('chart-detail');
  box.innerHTML = '';
  if (!plans.length) return;
  const info = (p) => {
    const balNow = balanceAt(series(p.start, p.initial, p.events), today);
    const pct = p.current.target ? Math.min(100, Math.max(0, (balNow / p.current.target) * 100)) : 0;
    return { balNow, pct };
  };

  if (!chosen) {
    // All funds: one row per item; click a row to chart it
    const rows = plans.map((p) => {
      const { balNow, pct } = info(p), c = p.current;
      return `<button type="button" class="fund-row" data-pick="${esc(p.item.id)}">
        <span class="fr-name">${esc(p.item.name)}</span>
        <span class="fr-bar" aria-hidden="true"><span style="width:${pct.toFixed(1)}%"></span></span>
        <span class="fr-meta">${money(balNow)} of ${money(c.target)} &middot; by ${fmtDate(c.end, { month: 'short', year: 'numeric' })}</span>
        <span class="fr-per">${money(c.per)}</span>
      </button>`;
    }).join('');
    box.innerHTML = `<div class="fund-list">${rows}</div>`;
    box.querySelectorAll('[data-pick]').forEach((b) =>
      b.addEventListener('click', () => { chartChoice = b.dataset.pick; render(); }));
    return;
  }

  // One item: its details and actions
  const p = chosen, it = p.item, c = p.current;
  const { balNow, pct } = info(p);
  box.innerHTML = `
    <div class="item-head">
      <div class="item-meta">${money(it.cost)} today &middot; lasts ${it.lifeMonths} month${it.lifeMonths > 1 ? 's' : ''}
        &middot; replace by ${fmtDate(c.end)} (${c.count} paycheck${c.count === 1 ? '' : 's'})
        ${it.inflation ? `<br>Expected price then: ${money(c.target)} at ${it.inflation}% a year` : ''}
        ${p.overdue ? '<br><strong>Replacement date had passed.</strong> Planning from the day you entered it; update "Last bought on" if you replaced it.' : ''}
      </div>
      <div class="item-per"><div class="v">${money(c.per)}</div><div class="k">per paycheck</div></div>
    </div>
    <div class="progress" aria-hidden="true"><div style="width:${pct.toFixed(1)}%"></div></div>
    <div class="progress-label"><span>Should have ${money(balNow)} saved by today</span><span>Goal ${money(c.target)}</span></div>
    <div class="item-actions">
      <button type="button" class="small" data-act="edit">Edit</button>
      <button type="button" class="small" data-act="bought">I replaced it today</button>
      <button type="button" class="small danger" data-act="delete">Delete</button>
    </div>`;
  box.querySelector('.item-actions').addEventListener('click', (ev) => {
    const act = ev.target.dataset && ev.target.dataset.act;
    if (act === 'edit') startEdit(it.id);
    if (act === 'delete' && confirm(`Delete "${it.name}"? This can't be undone.`)) {
      state.items = state.items.filter((x) => x.id !== it.id); save(); render();
    }
    if (act === 'bought') {
      Object.assign(it, { bought: dayToIso(today), saved: Math.max(0, Math.round((balNow - c.target) * 100) / 100), savedAsOf: dayToIso(today) });
      save(); render();
    }
  });
}
function esc(s) { return String(s).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch])); }

/* ---------- Form ---------- */
const form = $('item-form');
function resetForm() {
  form.reset();
  $('f-id').value = '';
  $('f-bought').value = dayToIso(todayDay());
  $('form-title').textContent = 'Add an item';
  $('f-submit').textContent = 'Add item';
  $('f-cancel').hidden = true;
  $('form-error').textContent = '';
}
function startEdit(id) {
  const it = state.items.find((x) => x.id === id);
  if (!it) return;
  $('f-id').value = it.id;
  $('f-name').value = it.name;
  $('f-cost').value = it.cost;
  $('f-life').value = it.lifeMonths;
  $('f-bought').value = it.bought;
  $('f-saved').value = it.saved || '';
  $('f-infl').value = it.inflation || '';
  $('form-title').textContent = `Edit ${it.name}`;
  $('f-submit').textContent = 'Save changes';
  $('f-cancel').hidden = false;
  form.scrollIntoView({ behavior: 'smooth', block: 'start' });
  $('f-name').focus();
}
form.addEventListener('input', () => { $('form-error').textContent = ''; });
form.addEventListener('submit', (ev) => {
  ev.preventDefault();
  const name = $('f-name').value.trim();
  const cost = Number($('f-cost').value);
  const life = Number($('f-life').value);
  const bought = $('f-bought').value;
  const saved = Number($('f-saved').value || 0);
  const infl = Number($('f-infl').value || 0);
  const err = !name ? 'Enter the item name.'
    : !(cost > 0) ? 'Enter a cost greater than $0.'
    : !(life >= 1 && Number.isInteger(life)) ? 'Enter how many whole months it lasts (1 or more).'
    : !bought ? 'Enter the date you last bought it.'
    : isoToDay(bought) > todayDay() ? 'The last-bought date can\'t be in the future.'
    : !(saved >= 0) ? 'Already saved can\'t be negative.'
    : !(infl >= 0 && infl <= 50) ? 'Price increase must be between 0% and 50%.'
    : '';
  if (err) { $('form-error').textContent = err; return; }
  const data = { name, cost, lifeMonths: life, bought, saved, savedAsOf: dayToIso(todayDay()), inflation: infl };
  const id = $('f-id').value;
  if (id) Object.assign(state.items.find((x) => x.id === id), data);
  else state.items.push({ id: uid(), ...data });
  save(); resetForm(); render();
});
$('f-cancel').addEventListener('click', resetForm);

/* ---------- Settings, import/export ---------- */
$('pay-freq').addEventListener('change', (e) => { state.payFreq = e.target.value; save(); render(); });
$('next-payday').addEventListener('change', (e) => { if (e.target.value) { state.nextPayday = e.target.value; save(); render(); } });
$('horizon').addEventListener('change', render);
$('chart-item').addEventListener('change', (e) => { chartChoice = e.target.value; render(); });
$('export-btn').addEventListener('click', () => {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `sinking-fund-${dayToIso(todayDay())}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
});
$('import-file').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  try {
    const s = JSON.parse(await file.text());
    if (!s || !Array.isArray(s.items) || !PER_YEAR[s.payFreq]) throw new Error('bad');
    if (!confirm(`Replace your ${state.items.length} item(s) with ${s.items.length} from this file?`)) return;
    state = s; save(); render();
  } catch { alert('That file isn\'t a Sinking Fund Planner export.'); }
  e.target.value = '';
});

resetForm();
render();
