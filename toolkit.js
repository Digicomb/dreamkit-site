// Toolkit settings: brand wording and the list of planners on the dashboard.
// Brand text lives here (not in the pages) so the toolkit can be re-branded per coach.
// To add a planner: make its folder, then add an entry to `calculators` below.
// `locked: true` shows a planner as locked until a coaching session is done (display only for now).
// `hidden: true` leaves a planner off the dashboard (its page still works by direct link).
window.TOOLKIT = {
  brand: {
    name: 'Dream Driven Money Tools',
    logo: 'brands/ddm/logo.svg',
    tagline: 'Simple planners to help you dream, save, and spend with confidence.',
    footer: 'Educational tools, not financial advice. Without an account, your information stays in this browser.',
  },
  calculators: [
    {
      id: 'doubling',
      name: 'Money Doubling Planner',
      href: 'doubling/',
      description:
        'See how money grows when it keeps doubling. At about 10% a year, it doubles roughly every 7 years (the Rule of 72).',
      icon: 'M3 28V26H8V28ZM10 28V24H15V28ZM17 28V20H22V28ZM24 28V12H29V28Z',
      summary() {
        const s = JSON.parse(localStorage.getItem('doubling-summary') || 'null');
        if (!s) return '';
        const f = (v) => v.toLocaleString(undefined, { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
        return `${f(s.amount)} → ${f(s.end)} in ${s.years} years`;
      },
    },
  ],
};
