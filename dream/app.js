/* Dream Goal Planner: save for dreams each paycheck, by a date or by a set amount. */

/* ---------- Dates (whole days, UTC) ---------- */
const DAY = 86400000;
const toDay = (y, m, d) => Math.round(Date.UTC(y, m, d) / DAY);
const fromDay = (n) => new Date(n * DAY); // read with getUTC*
const todayDay = () => { const t = new Date(); return toDay(t.getFullYear(), t.getMonth(), t.getDate()); };
const isoToDay = (s) => { const [y, m, d] = s.split('-').map(Number); return toDay(y, m - 1, d); };
const dayToIso = (n) => fromDay(n).toISOString().slice(0, 10);
function addMonths(n, months) {
  const d = fromDay(n);
  const y = d.getUTCFullYear(), m = d.getUTCMonth() + months;
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return toDay(y, m, Math.min(d.getUTCDate(), last));
}
const fmtDate = (n) => fromDay(n).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
const money = (v, cents = true) =>
  v.toLocaleString(undefined, { style: 'currency', currency: 'USD', minimumFractionDigits: cents ? 2 : 0, maximumFractionDigits: cents ? 2 : 0 });
const ceilCents = (v) => Math.ceil(Math.round(v * 1e6) / 1e4) / 100;
const esc = (s) => String(s).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

/* ---------- Paydays ---------- */
const PER_YEAR = { weekly: 52, biweekly: 26, semimonthly: 24, monthly: 12 };
const FREQ_WORD = { weekly: 'weekly', biweekly: 'every-2-weeks', semimonthly: 'twice-monthly', monthly: 'monthly' };

// Upcoming paydays from today onward, until `stop(day, count)` returns true (max ~60 years).
function upcomingPaydays(freq, nextIso, stop) {
  const today = todayDay();
  const out = [];
  const push = (d) => { if (d >= today) out.push(d); return stop(d, out.length); };
  if (freq === 'semimonthly') {
    const t = fromDay(today);
    for (let k = 0; k < 24 * 60; k++) {
      const m = t.getUTCMonth() + Math.floor(k / 2);
      const d = toDay(t.getUTCFullYear(), m, k % 2 ? 15 : 1);
      if (d >= today && push(d)) break;
    }
    return out;
  }
  let d = isoToDay(nextIso || dayToIso(today));
  const step = (x) => (freq === 'monthly' ? addMonths(x, 1) : x + (freq === 'weekly' ? 7 : 14));
  const back = (x) => (freq === 'monthly' ? addMonths(x, -1) : x - (freq === 'weekly' ? 7 : 14));
  while (back(d) >= today) d = back(d);  // anchor may be far in the future
  while (d < today) d = step(d);          // or in the past
  for (let k = 0; k < 60 * 53; k++, d = step(d)) if (push(d)) break;
  return out;
}

/* ---------- Plan one dream (pure) ---------- */
function planDream(dream, freq, nextIso) {
  const left = Math.max(0, dream.cost - (dream.saved || 0));
  const pct = dream.cost ? Math.min(1, (dream.saved || 0) / dream.cost) : 0;
  if (left === 0) return { left, pct, per: 0, reach: todayDay(), done: true };
  if (dream.mode === 'amount') {
    const n = Math.ceil(left / dream.perCheck - 1e-9);
    const days = upcomingPaydays(freq, nextIso, (_, c) => c >= n);
    return { left, pct, per: dream.perCheck, reach: days[days.length - 1], count: n };
  }
  const target = isoToDay(dream.date);
  const days = upcomingPaydays(freq, nextIso, (d) => d > target).filter((d) => d <= target);
  if (!days.length) return { left, pct, per: left, reach: target, count: 0, tooSoon: true };
  return { left, pct, per: ceilCents(left / days.length), reach: target, count: days.length };
}

/* ---------- State ---------- */
const KEY = 'dreams-v1';
const uid = () => Math.random().toString(36).slice(2, 10);
function defaultState() {
  const t = todayDay();
  return {
    payFreq: 'biweekly',
    nextPayday: dayToIso(t),
    dreams: [
      { id: uid(), name: 'Family trip to the mountains', cost: 4000, saved: 500, mode: 'date', date: dayToIso(addMonths(t, 12)) },
      { id: uid(), name: 'Camper for weekend getaways', cost: 18000, saved: 1500, mode: 'amount', perCheck: 150 },
    ],
  };
}
function load() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (s && Array.isArray(s.dreams) && PER_YEAR[s.payFreq]) return s;
  } catch { /* fall through */ }
  return defaultState();
}
let state = load();
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* storage unavailable */ } };

/* ---------- Timeline (plain SVG) ---------- */
const NS = 'http://www.w3.org/2000/svg';
function el(tag, attrs = {}, text) {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  if (text != null) e.textContent = text;
  return e;
}
function renderTimeline(container, rows) {
  container.innerHTML = '';
  if (!rows.length) return;
  const today = todayDay();
  const end = Math.max(addMonths(today, 6), ...rows.map((r) => r.plan.reach));
  const W = 900, rowH = 34, T = 10, B = 26, L = 16, R = 16, H = T + rows.length * rowH + B;
  const x = (d) => L + ((d - today) / Math.max(1, end - today)) * (W - L - R);
  const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img' });
  svg.appendChild(el('title', {}, 'Timeline showing when each dream will be reached'));
  // Year ticks
  const y0 = fromDay(today).getUTCFullYear(), y1 = fromDay(end).getUTCFullYear();
  const yStep = Math.max(1, Math.ceil((y1 - y0 + 1) / 8));
  for (let y = y0 + 1; y <= y1; y += yStep) {
    const d = toDay(y, 0, 1);
    if (x(d) - x(today) < 50) continue; // keep clear of the "Today" label
    svg.appendChild(el('line', { x1: x(d), x2: x(d), y1: T, y2: H - B, class: 'grid-line' }));
    svg.appendChild(el('text', { x: x(d), y: H - 8, 'text-anchor': 'middle' }, String(y)));
  }
  svg.appendChild(el('text', { x: L, y: H - 8, 'text-anchor': 'start' }, 'Today'));
  rows.forEach((r, i) => {
    const cy = T + i * rowH + rowH / 2;
    const xe = x(r.plan.reach);
    svg.appendChild(el('line', { x1: x(today), x2: xe, y1: cy, y2: cy, class: 'tl-track' }));
    svg.appendChild(el('line', { x1: x(today), x2: x(today) + (xe - x(today)) * r.plan.pct, y1: cy, y2: cy, class: 'tl-fill' }));
    svg.appendChild(el('text', { x: xe, y: cy + 6, 'text-anchor': 'middle', class: 'tl-star' }, '★'));
    const right = xe > W * 0.6;
    svg.appendChild(el('text', { x: xe + (right ? -14 : 14), y: cy + 4, 'text-anchor': right ? 'end' : 'start', class: 'lbl' },
      `${r.dream.name} · ${fmtDate(r.plan.reach)}`));
  });
  container.appendChild(svg);
}

/* ---------- Render ---------- */
const $ = (id) => document.getElementById(id);
let openId = null;

function render() {
  $('pay-freq').value = state.payFreq;
  $('next-payday').value = state.nextPayday;
  const rows = state.dreams.map((dream) => ({ dream, plan: planDream(dream, state.payFreq, state.nextPayday) }));
  rows.sort((a, b) => a.plan.reach - b.plan.reach);

  const total = rows.reduce((s, r) => s + r.plan.per, 0);
  const perYear = PER_YEAR[state.payFreq];
  $('hero-num').textContent = money(total);
  $('hero-sub').textContent = rows.length
    ? `per ${FREQ_WORD[state.payFreq]} paycheck for ${rows.length} dream${rows.length > 1 ? 's' : ''}, about ${money((total * perYear) / 12, false)} a month`
    : 'Add a dream to get started.';

  const cost = rows.reduce((s, r) => s + r.dream.cost, 0);
  const saved = rows.reduce((s, r) => s + Math.min(r.dream.saved || 0, r.dream.cost), 0);
  const next = rows.find((r) => !r.plan.done);
  const stats = [
    ['Next dream reached', next ? next.dream.name : rows.length ? 'All funded!' : '—'],
    ['On', next ? fmtDate(next.plan.reach) : '—'],
    ['Saved so far', `${money(saved, false)} of ${money(cost, false)}`],
    ['Overall progress', cost ? `${Math.round((saved / cost) * 100)}%` : '—'],
  ];
  $('stats').innerHTML = stats.map(([k, v]) => `<div class="stat"><div class="k">${k}</div><div class="v">${esc(v)}</div></div>`).join('');

  $('dream-list').innerHTML = rows.length ? rows.map(({ dream, plan }) => {
    const how = plan.done ? 'Fully funded. Time to enjoy it!'
      : plan.tooSoon ? `No paydays left before ${fmtDate(plan.reach)}. Pick a later date or save ${money(plan.left, false)} now.`
      : dream.mode === 'amount' ? `${money(plan.per)} a paycheck gets you there by ${fmtDate(plan.reach)}`
      : `Save ${money(plan.per)} a paycheck to reach it by ${fmtDate(plan.reach)}`;
    const open = openId === dream.id;
    return `<div class="dream${plan.done ? ' is-done' : ''}">
      <button type="button" class="dream-row" data-open="${dream.id}" aria-expanded="${open}">
        <span class="dr-name">${esc(dream.name)}</span>
        <span class="dr-bar"><span style="width:${(plan.pct * 100).toFixed(1)}%"></span></span>
        <span class="dr-meta">${money(dream.saved || 0, false)} of ${money(dream.cost, false)} · ${Math.round(plan.pct * 100)}%</span>
        <span class="dr-per">${plan.done ? '✓' : money(plan.per)}</span>
      </button>
      ${open ? `<div class="dream-detail">
        <p class="dr-how">${esc(how)}</p>
        <div class="dr-add">
          <label class="inline">I saved $<input type="number" min="0.01" step="0.01" id="add-${dream.id}" placeholder="${plan.per ? plan.per.toFixed(2) : '50'}"></label>
          <button type="button" class="primary small" data-add="${dream.id}">Add to savings</button>
        </div>
        <div class="item-actions">
          <button type="button" class="small" data-edit="${dream.id}">Edit</button>
          <button type="button" class="small danger" data-del="${dream.id}">Delete</button>
        </div>
      </div>` : ''}
    </div>`;
  }).join('') : '<p class="empty">No dreams yet. Add one below.</p>';

  renderTimeline($('timeline'), rows);

  try {
    localStorage.setItem('dreams-summary', JSON.stringify({ perCheck: total, freq: FREQ_WORD[state.payFreq], count: rows.length, next: next ? next.dream.name : '' }));
  } catch { /* storage unavailable */ }
}

/* ---------- List actions ---------- */
$('dream-list').addEventListener('click', (e) => {
  const t = e.target.closest('button');
  if (!t) return;
  if (t.dataset.open) { openId = openId === t.dataset.open ? null : t.dataset.open; render(); return; }
  if (t.dataset.edit) { startEdit(t.dataset.edit); return; }
  if (t.dataset.del) {
    const d = state.dreams.find((x) => x.id === t.dataset.del);
    if (d && confirm(`Delete "${d.name}"?`)) { state.dreams = state.dreams.filter((x) => x.id !== d.id); openId = null; save(); render(); }
    return;
  }
  if (t.dataset.add) {
    const input = $(`add-${t.dataset.add}`);
    const v = Number(input.value || input.placeholder);
    if (!(v > 0)) { input.focus(); return; }
    const d = state.dreams.find((x) => x.id === t.dataset.add);
    d.saved = Math.round(((d.saved || 0) + v) * 100) / 100;
    save(); render();
  }
});

/* ---------- Form ---------- */
const form = $('dream-form');
const mode = () => form.querySelector('input[name="f-mode"]:checked').value;
function syncMode() {
  $('f-date-wrap').hidden = mode() !== 'date';
  $('f-per-wrap').hidden = mode() !== 'amount';
}
form.querySelectorAll('input[name="f-mode"]').forEach((r) => r.addEventListener('change', syncMode));
function resetForm() {
  form.reset();
  $('f-id').value = '';
  $('f-date').value = dayToIso(addMonths(todayDay(), 12));
  $('form-title').textContent = 'Add a dream';
  $('f-submit').textContent = 'Add dream';
  $('f-cancel').hidden = true;
  $('form-error').textContent = '';
  syncMode();
}
function startEdit(id) {
  const d = state.dreams.find((x) => x.id === id);
  if (!d) return;
  $('f-id').value = d.id;
  $('f-name').value = d.name;
  $('f-cost').value = d.cost;
  $('f-saved').value = d.saved || '';
  form.querySelector(`input[name="f-mode"][value="${d.mode}"]`).checked = true;
  $('f-date').value = d.date || dayToIso(addMonths(todayDay(), 12));
  $('f-per').value = d.perCheck || '';
  $('form-title').textContent = 'Edit dream';
  $('f-submit').textContent = 'Save changes';
  $('f-cancel').hidden = false;
  syncMode();
  form.scrollIntoView({ behavior: 'smooth', block: 'center' });
  $('f-name').focus();
}
form.addEventListener('submit', (ev) => {
  ev.preventDefault();
  const name = $('f-name').value.trim();
  const cost = Number($('f-cost').value);
  const saved = Number($('f-saved').value || 0);
  const m = mode();
  const date = $('f-date').value;
  const per = Number($('f-per').value);
  const err = !name ? 'Give your dream a name.'
    : !(cost > 0) ? 'Enter what it costs.'
    : !(saved >= 0) ? 'Already saved can\'t be negative.'
    : m === 'date' && !date ? 'Pick a target date.'
    : m === 'date' && isoToDay(date) <= todayDay() ? 'Pick a target date in the future.'
    : m === 'amount' && !(per > 0) ? 'Enter how much you\'ll save each paycheck.'
    : '';
  if (err) { $('form-error').textContent = err; return; }
  const data = { name, cost, saved, mode: m, date: m === 'date' ? date : undefined, perCheck: m === 'amount' ? per : undefined };
  const id = $('f-id').value;
  if (id) Object.assign(state.dreams.find((x) => x.id === id), data);
  else state.dreams.push({ id: uid(), ...data });
  save(); resetForm(); render();
});
$('f-cancel').addEventListener('click', resetForm);

/* ---------- Settings ---------- */
$('pay-freq').addEventListener('change', (e) => { state.payFreq = e.target.value; save(); render(); });
$('next-payday').addEventListener('change', (e) => { if (e.target.value) { state.nextPayday = e.target.value; save(); render(); } });

resetForm();
render();
