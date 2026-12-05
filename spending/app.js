/* Spending Plan: give every dollar of take-home pay a job, compared with a 50/30/20-style guide. */

/* ---------- Setup ---------- */
const GROUPS = [
  { key: 'needs', name: 'Needs', bucket: 'needs', hint: 'Housing, groceries, utilities, transportation, insurance, minimum debt payments' },
  { key: 'wants', name: 'Wants', bucket: 'wants', hint: 'Dining out, fun, subscriptions, shopping, hobbies' },
  { key: 'saving', name: 'Saving', bucket: 'future', hint: 'Emergency fund, sinking funds, extra debt payments, investing' },
  { key: 'giving', name: 'Giving', bucket: 'future', hint: 'Church, charity, gifts' },
  { key: 'dreams', name: 'Dreams', bucket: 'future', hint: 'Trips, big goals, the life you are building' },
];
const BUCKETS = [
  { key: 'needs', name: 'Needs' },
  { key: 'wants', name: 'Wants' },
  { key: 'future', name: 'Save, give & dream' },
];
const GUIDES = { '50-30-20': [50, 30, 20], '60-20-20': [60, 20, 20], '70-20-10': [70, 20, 10] };

/* ---------- Formatting ---------- */
const money = (v) => v.toLocaleString(undefined, { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
const pct = (v) => `${Math.round(v)}%`;
const esc = (s) => String(s).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

/* ---------- State ---------- */
const KEY = 'spending-v1';
const uid = () => Math.random().toString(36).slice(2, 10);
const line = (group, name, amount) => ({ id: uid(), group, name, amount });
const DEFAULTS = {
  income: 5200,
  guide: '50-30-20',
  lines: [
    line('needs', 'Rent or mortgage', 1400),
    line('needs', 'Groceries', 550),
    line('needs', 'Utilities and phone', 220),
    line('needs', 'Gas and car costs', 350),
    line('needs', 'Insurance', 180),
    line('wants', 'Dining out', 300),
    line('wants', 'Fun and entertainment', 200),
    line('wants', 'Subscriptions', 60),
    line('wants', 'Clothing', 120),
    line('wants', 'Hobbies', 150),
    line('saving', 'Emergency fund', 300),
    line('saving', 'Sinking funds', 250),
    line('saving', 'Retirement (beyond work plan)', 200),
    line('giving', 'Church or charity', 300),
    line('giving', 'Gifts', 100),
    line('dreams', 'Family trip', 250),
    line('dreams', 'Dream fund', 150),
  ],
};
let state = structuredClone(DEFAULTS);
try {
  const s = JSON.parse(localStorage.getItem(KEY));
  if (s && Array.isArray(s.lines)) state = { ...DEFAULTS, ...s };
} catch { /* defaults */ }
if (!GUIDES[state.guide]) state.guide = DEFAULTS.guide;
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* storage unavailable */ } };

/* ---------- Math ---------- */
function totals() {
  const byGroup = Object.fromEntries(GROUPS.map((g) => [g.key, 0]));
  for (const l of state.lines) if (byGroup[l.group] !== undefined) byGroup[l.group] += Number(l.amount) || 0;
  const byBucket = { needs: 0, wants: 0, future: 0 };
  for (const g of GROUPS) byBucket[g.bucket] += byGroup[g.key];
  const planned = Object.values(byGroup).reduce((a, b) => a + b, 0);
  return { byGroup, byBucket, planned, left: state.income - planned };
}

/* ---------- Render: line items (only on structural changes, so typing keeps focus) ---------- */
const $ = (id) => document.getElementById(id);

function renderGroups() {
  $('sp-groups').innerHTML = GROUPS.map((g) => {
    const rows = state.lines.filter((l) => l.group === g.key).map((l) => `
      <div class="sp-line" data-id="${l.id}">
        <input class="sp-name" value="${esc(l.name)}" maxlength="50" placeholder="Item name" aria-label="${g.name} item name">
        <span class="sp-amt-wrap"><span aria-hidden="true">$</span><input class="sp-amt" type="number" min="0" step="10" inputmode="decimal" value="${l.amount || ''}" placeholder="0" aria-label="${esc(l.name || g.name)} monthly amount"></span>
        <button type="button" class="small danger sp-del" aria-label="Remove ${esc(l.name || 'item')}" title="Remove">×</button>
      </div>`).join('');
    return `<section class="card sp-group sp-${g.key}" data-group="${g.key}">
      <div class="sp-group-head">
        <h2><span class="sw sp-sw-${g.key}"></span>${g.name}</h2>
        <span class="sp-group-total" id="total-${g.key}"></span>
      </div>
      <p class="hint sp-group-hint">${g.hint}</p>
      <div class="sp-lines">${rows || '<p class="hint">Nothing here yet.</p>'}</div>
      <button type="button" class="small sp-add" data-add="${g.key}">+ Add line</button>
    </section>`;
  }).join('');
  renderTotals();
}

/* ---------- Render: everything that depends on the numbers ---------- */
function renderTotals() {
  $('income').value = state.income || '';
  $('guide').value = state.guide;
  const t = totals();
  const inc = state.income;
  const guide = GUIDES[state.guide];
  const share = (v) => (inc > 0 ? (v / inc) * 100 : 0);

  // Hero
  const verdict = $('verdict');
  verdict.className = 'verdict';
  if (!(inc > 0)) {
    $('hero-label').textContent = 'Left to plan each month';
    $('hero-num').textContent = '—';
    $('hero-sub').textContent = 'Enter your monthly take-home pay to start.';
    verdict.textContent = '';
  } else if (t.left > 0.5) {
    $('hero-label').textContent = 'Left to plan each month';
    $('hero-num').textContent = money(t.left);
    $('hero-sub').textContent = `${money(t.planned)} of ${money(inc)} has a job so far`;
    verdict.classList.add('verdict-even');
    verdict.textContent = 'Give these dollars a job, like an emergency fund, a dream or extra on a debt.';
  } else if (t.left < -0.5) {
    $('hero-label').textContent = 'Over your take-home pay by';
    $('hero-num').textContent = money(-t.left);
    $('hero-sub').textContent = `${money(t.planned)} planned on ${money(inc)} of take-home pay`;
    verdict.classList.add('verdict-buy');
    verdict.textContent = 'This plan spends more than you bring home. Trim wants first, then look at the biggest needs.';
  } else {
    $('hero-label').textContent = 'Left to plan each month';
    $('hero-num').textContent = '$0';
    $('hero-sub').textContent = `All ${money(inc)} is planned`;
    verdict.classList.add('verdict-skip');
    verdict.textContent = 'Every dollar has a job. Nicely done.';
  }

  // Group totals
  for (const g of GROUPS) {
    const v = t.byGroup[g.key];
    $(`total-${g.key}`).textContent = inc > 0 ? `${money(v)} · ${pct(share(v))}` : money(v);
  }

  // Stacked bars: plan by group (plus unplanned) vs. guide by bucket
  const scale = Math.max(inc, t.planned, 1);
  const seg = (cls, v, label) => {
    const w = (v / scale) * 100;
    if (w <= 0) return '';
    return `<span class="sp-seg ${cls}" style="width:${w.toFixed(2)}%" title="${esc(label)}: ${money(v)}">${w >= 9 ? esc(label) : ''}</span>`;
  };
  const planSegs = GROUPS.map((g) => seg(`sp-bg-${g.key}`, t.byGroup[g.key], g.name)).join('')
    + (t.left > 0.5 ? seg('sp-bg-left', t.left, 'Left') : '');
  const guideSegs = inc > 0
    ? [seg('sp-bg-needs', (inc * guide[0]) / 100, 'Needs'), seg('sp-bg-wants', (inc * guide[1]) / 100, 'Wants'), seg('sp-bg-future', (inc * guide[2]) / 100, 'Save, give & dream')].join('')
    : '';
  $('sp-bars').innerHTML = `
    <div class="sp-bar-row"><span class="sp-bar-label">Your plan</span><div class="sp-bar">${planSegs}</div></div>
    <div class="sp-bar-row"><span class="sp-bar-label">Guide ${state.guide.replace(/-/g, '/')}</span><div class="sp-bar">${guideSegs}</div></div>
    ${t.left < -0.5 && inc > 0 ? `<div class="sp-income-mark" style="left:calc(var(--sp-label) + (100% - var(--sp-label)) * ${(inc / scale).toFixed(4)})"><span>Take-home</span></div>` : ''}`;
  $('sp-legend').innerHTML = [...GROUPS.map((g) => [g.name, g.key]), ['Left', 'left']]
    .map(([n, k]) => `<span class="lg"><span class="sw sp-sw-${k}"></span>${n}</span>`).join('');

  // Bucket comparison table
  $('sp-compare').innerHTML = BUCKETS.map((b, i) => {
    const mine = share(t.byBucket[b.key]);
    const diff = mine - guide[i];
    const sign = Math.round(diff) > 0 ? '+' : '';
    return `<tr><td><span class="sw sp-sw-${b.key === 'future' ? 'saving' : b.key}"></span>${b.name}</td>
      <td class="num"><span class="sp-dollars">${money(t.byBucket[b.key])} · </span>${pct(mine)}</td>
      <td class="num">${inc > 0 ? `<span class="sp-dollars">${money((inc * guide[i]) / 100)} · </span>` : ''}${guide[i]}%</td>
      <td class="num ${Math.abs(diff) < 3 ? 'muted' : ''}">${inc > 0 ? `${sign}${Math.round(diff)} pts` : '—'}</td></tr>`;
  }).join('');

  // One plain-language tip, most important first
  const needs = share(t.byBucket.needs), wants = share(t.byBucket.wants), fut = share(t.byBucket.future);
  let tip = '';
  if (inc > 0) {
    if (needs > guide[0] + 5) tip = `Needs take ${pct(needs)} of your pay. That's common, especially with high housing costs. Lowering one big bill gives you the most room.`;
    else if (fut < guide[2] - 5) tip = `Saving, giving and dreams get ${pct(fut)}. Even moving a little from wants each month adds up.`;
    else if (wants > guide[1] + 5) tip = `Wants take ${pct(wants)}. Enjoy them, and check they're the ones that matter most to you.`;
    else if (fut > guide[2] + 5) tip = `You're putting ${pct(fut)} toward saving, giving and dreams, above the guide's ${guide[2]}%. That builds momentum fast.`;
    else if (wants < guide[1] - 5) tip = `Wants are ${pct(wants)}, under the guide. Leave some room for fun so the plan is one you'll keep.`;
    else tip = 'Your plan is close to the guide. Adjust it to fit your values and your dreams.';
  }
  $('sp-tip').textContent = tip;

  try {
    if (inc > 0) localStorage.setItem('spending-summary', JSON.stringify({ income: inc, left: t.left, split: BUCKETS.map((b) => Math.round(share(t.byBucket[b.key]))) }));
    else localStorage.removeItem('spending-summary');
  } catch { /* storage unavailable */ }
}

/* ---------- Actions ---------- */
$('income').addEventListener('input', (e) => {
  const v = e.target.value === '' ? 0 : Number(e.target.value);
  if (!(v >= 0 && v <= 1e7)) return;
  state.income = v; save(); renderTotals();
});
$('guide').addEventListener('change', (e) => { state.guide = e.target.value; save(); renderTotals(); });

const groupsEl = $('sp-groups');
groupsEl.addEventListener('input', (e) => {
  const row = e.target.closest('.sp-line');
  if (!row) return;
  const l = state.lines.find((x) => x.id === row.dataset.id);
  if (!l) return;
  if (e.target.classList.contains('sp-name')) { l.name = e.target.value; save(); return; }
  if (e.target.classList.contains('sp-amt')) {
    const v = e.target.value === '' ? 0 : Number(e.target.value);
    if (!(v >= 0 && v <= 1e7)) return;
    l.amount = v; save(); renderTotals();
  }
});
groupsEl.addEventListener('click', (e) => {
  const add = e.target.closest('[data-add]');
  if (add) {
    const l = line(add.dataset.add, '', 0);
    state.lines.push(l); save(); renderGroups();
    groupsEl.querySelector(`[data-id="${l.id}"] .sp-name`).focus();
    return;
  }
  const del = e.target.closest('.sp-del');
  if (del) {
    const id = del.closest('.sp-line').dataset.id;
    state.lines = state.lines.filter((x) => x.id !== id);
    save(); renderGroups();
  }
});

renderGroups();
