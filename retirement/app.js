/* Retirement Planner: the simplest version. Monthly compounding, 4% rule income. */

function project({ age, retire, saved, monthly, rate }) {
  const n = Math.max(0, Math.round((retire - age) * 12));
  const i = rate / 100 / 12;
  const grow = Math.pow(1 + i, n);
  const total = saved * grow + (i ? monthly * ((grow - 1) / i) : monthly * n);
  const putIn = saved + monthly * n;
  return { total, putIn, growth: Math.max(0, total - putIn), income: (total * 0.04) / 12 };
}

const money = (v) => v.toLocaleString(undefined, { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
const $ = (id) => document.getElementById(id);

const KEY = 'retirement-v1';
const DEFAULTS = { age: 35, retire: 65, saved: 25000, monthly: 500, rate: 7 };
let state = { ...DEFAULTS };
try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && s.retire > s.age) state = { ...DEFAULTS, ...s }; } catch { /* use defaults */ }

function render() {
  const r = project(state);
  const years = state.retire - state.age;
  $('hero-label').textContent = `At age ${state.retire} you could have`;
  $('hero-num').textContent = money(r.total);
  $('hero-sub').textContent = `About ${money(r.income)} a month in retirement, after ${years} year${years === 1 ? '' : 's'} of saving`;
  $('put-in').textContent = money(r.putIn);
  $('growth').textContent = money(r.growth);
  $('bar-in').style.flex = String(r.putIn || 0.0001);
  $('bar-growth').style.flex = String(r.growth);
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
    localStorage.setItem('retirement-summary', JSON.stringify({ total: r.total, retire: state.retire, income: r.income }));
  } catch { /* storage unavailable */ }
}

const LIMITS = { age: [15, 90], retire: [20, 95], saved: [0, 1e8], monthly: [0, 1e6], rate: [0, 15] };
for (const [k, [lo, hi]] of Object.entries(LIMITS)) {
  $(k).value = state[k];
  $(k).addEventListener('input', (e) => {
    const raw = e.target.value;
    const v = raw === '' && (k === 'saved' || k === 'monthly') ? 0 : Number(raw);
    const next = { ...state, [k]: v };
    const err = raw === '' && !(k === 'saved' || k === 'monthly') ? 'Fill in every box.'
      : !(v >= lo && v <= hi) ? `Enter a number from ${lo} to ${hi.toLocaleString()}.`
      : next.retire <= next.age ? 'Retirement age must be after your current age.'
      : '';
    $('form-error').textContent = err;
    if (err) return;
    state = next;
    render();
  });
  $(k).addEventListener('change', () => { $('form-error').textContent = ''; $(k).value = state[k]; });
}

render();
