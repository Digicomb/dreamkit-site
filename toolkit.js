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
    footer: 'Educational tools, not financial advice. Your information stays in this browser.',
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
    {
      id: 'dream',
      // Shown locked until the client finishes a training session with their coach (not enforced yet).
      locked: true,
      hidden: true,
      name: 'Dream Goal Planner',
      href: 'dream/',
      description:
        'Give each dream a price and a date, then see what to save every paycheck, or when a set amount gets you there.',
      icon: 'M16 3L19.7 11.2L28.5 12.1L21.9 18L23.8 26.7L16 22.2L8.2 26.7L10.1 18L3.5 12.1L12.3 11.2Z',
      summary() {
        const s = JSON.parse(localStorage.getItem('dreams-summary') || 'null');
        if (!s || !s.count) return '';
        const amount = s.perCheck.toLocaleString(undefined, { style: 'currency', currency: 'USD' });
        return `${amount} per ${s.freq} paycheck · ${s.count} dream${s.count === 1 ? '' : 's'}`;
      },
    },
    {
      id: 'spending',
      // Shown locked until the client finishes a training session with their coach (not enforced yet).
      locked: true,
      hidden: true,
      name: 'Spending Plan',
      href: 'spending/',
      description:
        'Give every dollar of take-home pay a job across needs, wants, saving, giving and dreams, and compare it with a 50/30/20 guide.',
      icon: 'M15 5A12 12 0 1 0 27 17H15ZM18 2A12 12 0 0 1 30 14H18Z',
      summary() {
        const s = JSON.parse(localStorage.getItem('spending-summary') || 'null');
        if (!s) return '';
        const f = (v) => v.toLocaleString(undefined, { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
        const left = Math.round(s.left);
        return `${left > 0 ? `${f(left)} left to plan` : left < 0 ? `${f(-left)} over` : 'Every dollar has a job'} · ${s.split.join('/')}`;
      },
    },
    {
      id: 'habit',
      // Shown locked until the client finishes a training session with their coach (not enforced yet).
      locked: true,
      hidden: true,
      name: 'Cost of a Habit Planner',
      href: 'habit/',
      description:
        'See what everyday spending like coffee, lunches and subscriptions costs each year, and what cutting back could grow to.',
      icon: 'M5 9H23V12H26A4 4 0 0 1 26 20H23A6 6 0 0 1 17 26H11A6 6 0 0 1 5 20ZM23 15V17H26A1 1 0 0 0 26 15Z',
      summary() {
        const s = JSON.parse(localStorage.getItem('habit-summary') || 'null');
        if (!s) return '';
        const f = (v) => v.toLocaleString(undefined, { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
        return `${f(s.year)} a year · ${f(s.future)} in ${s.years} yrs if invested`;
      },
    },
    {
      id: 'couples',
      // Shown locked until the client finishes a training session with their coach (not enforced yet).
      locked: true,
      hidden: true,
      name: 'Couples Fair-Share Planner',
      href: 'couples/',
      description:
        'Split shared bills 50/50 or by income, and see what each partner puts in and keeps for personal spending.',
      icon: 'M3 16A8 8 0 1 0 19 16A8 8 0 1 0 3 16ZM13 16A8 8 0 1 0 29 16A8 8 0 1 0 13 16Z',
      summary() {
        const s = JSON.parse(localStorage.getItem('couples-summary') || 'null');
        if (!s) return '';
        const f = (v) => v.toLocaleString(undefined, { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
        return `${s.n1} ${f(s.pay1)} · ${s.n2} ${f(s.pay2)} · ${s.method}`;
      },
    },
    {
      id: 'emergency',
      // Shown locked until the client finishes a training session with their coach (not enforced yet).
      locked: true,
      hidden: true,
      name: 'Emergency Fund Planner',
      href: 'emergency/',
      description:
        'Pick how many months of essential expenses to cover, then see your milestones and the date your safety net is ready.',
      icon: 'M16 3C9 3 3.5 8 3 15H29C28.5 8 23 3 16 3ZM15 15H17V25A4 4 0 0 1 9 25H11A2 2 0 0 0 15 25Z',
      summary() {
        const s = JSON.parse(localStorage.getItem('emergency-summary') || 'null');
        if (!s) return '';
        if (s.funded) return `Fully funded · ${s.months} months covered`;
        const c = Math.round(s.covered * 10) / 10;
        return `${c} of ${s.months} months covered${s.date ? ` · ready ${s.date}` : ''}`;
      },
    },
    {
      id: 'sinking-fund',
      // Shown locked until the client finishes a training session with their coach (not enforced yet).
      locked: true,
      hidden: true,
      name: 'Sinking Fund Planner',
      href: 'sinking-fund/',
      description:
        'Set aside a little each paycheck so the money is ready when something wears out: car batteries, tires, a water heater.',
      icon: 'M4 28V22H10V16H16V10H22V4H28V28Z',
      // Optional one-line status read from the planner's saved summary.
      summary() {
        const s = JSON.parse(localStorage.getItem('sinking-fund-summary') || 'null');
        if (!s || !s.items) return '';
        const amount = s.perCheck.toLocaleString(undefined, { style: 'currency', currency: 'USD' });
        return `${amount} per ${s.freq} paycheck · ${s.items} item${s.items === 1 ? '' : 's'}`;
      },
    },
    {
      id: 'card-trap',
      // Shown locked until the client finishes a training session with their coach (not enforced yet).
      locked: true,
      hidden: true,
      name: 'Credit Card Minimum Trap',
      href: 'card-trap/',
      description:
        'See how long minimum payments really take on a credit card, what they cost in interest, and how much a steady payment saves.',
      icon: 'M3 7H29V25H3ZM3 11V14H29V11ZM6 19V21H13V19Z',
      summary() {
        const s = JSON.parse(localStorage.getItem('card-trap-summary') || 'null');
        if (!s) return '';
        if (s.months == null) return 'Minimums never pay it off';
        const f = (v) => v.toLocaleString(undefined, { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
        const y = Math.floor(s.months / 12), m = s.months % 12;
        return `Minimums: ${y ? `${y} yrs` : ''}${y && m ? ' ' : ''}${m ? `${m} mo` : ''} · ${f(s.interest)} interest`;
      },
    },
    {
      id: 'debt',
      // Shown locked until the client finishes a training session with their coach (not enforced yet).
      locked: true,
      hidden: true,
      name: 'Debt Payoff Planner',
      href: 'debt/',
      description:
        'List your debts and compare snowball (smallest first) with avalanche (highest rate first) to see your debt-free date and interest saved.',
      icon: 'M4 6H10V26H4ZM13 11H19V26H13ZM22 17H28V26H22Z',
      summary() {
        const s = JSON.parse(localStorage.getItem('debt-summary') || 'null');
        if (!s || !s.count) return '';
        return s.date ? `Debt-free by ${s.date} · ${s.strategy}` : `${s.count} debts · add more each month`;
      },
    },
    {
      id: 'net-worth',
      // Shown locked until the client finishes a training session with their coach (not enforced yet).
      locked: true,
      hidden: true,
      name: 'Net Worth Snapshot',
      href: 'net-worth/',
      description:
        'Add up what you own and what you owe to see your net worth, then save a snapshot each month or quarter to watch it grow.',
      icon: 'M4 26H28V29H4ZM6 15H10V24H6ZM14 9H18V24H14ZM22 3H26V24H22Z',
      summary() {
        const s = JSON.parse(localStorage.getItem('net-worth-summary') || 'null');
        if (!s) return '';
        const f = (v) => v.toLocaleString(undefined, { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
        const net = s.net < 0 ? `−${f(-s.net)}` : f(s.net);
        if (s.change == null) return `Net worth ${net}`;
        return `Net worth ${net} · ${s.change >= 0 ? 'up' : 'down'} ${f(Math.abs(s.change))}`;
      },
    },
    {
      id: 'retirement',
      // Shown locked until the client finishes a training session with their coach (not enforced yet).
      locked: true,
      hidden: true,
      name: 'Retirement Planner',
      href: 'retirement/',
      description:
        'Five quick numbers show what your savings could grow to by retirement, and about how much monthly income that could provide.',
      icon: 'M16 4A12 12 0 1 0 16 28A12 12 0 1 0 16 4ZM16 7A9 9 0 1 1 16 25A9 9 0 1 1 16 7ZM14.5 10H17.5V15.4L21.5 18.3L19.8 20.7L14.5 16.9Z',
      summary() {
        const s = JSON.parse(localStorage.getItem('retirement-summary') || 'null');
        if (!s) return '';
        const f = (v) => v.toLocaleString(undefined, { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
        return `${f(s.total)} at ${s.retire} · about ${f(s.income)}/month`;
      },
    },
    {
      id: 'vtsax',
      // Shown locked until the client finishes a training session with their coach (not enforced yet).
      locked: true,
      hidden: true,
      name: 'VTSAX and Chill Planner',
      href: 'vtsax/',
      description:
        'See what 15% of your income in one low-cost total-market index fund could grow to, compared with the S&P 500, popular mutual funds, picking stocks and savings.',
      icon: 'M3 24L12 15L17 20L25 12H21V9H29V17H26V14L17 23L12 18L5 26ZM3 27H29V29H3Z',
      summary() {
        const s = JSON.parse(localStorage.getItem('vtsax-summary') || 'null');
        if (!s) return '';
        const f = (v) => v.toLocaleString(undefined, { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
        return `${f(s.final)} in ${s.years} yrs${s.real ? ' (today’s $)' : ''}`;
      },
    },
    {
      id: 'car',
      // Shown locked until the client finishes a training session with their coach (not enforced yet).
      locked: true,
      hidden: true,
      name: 'Car Payment Planner',
      href: 'car/',
      description:
        'Estimate a car payment with trade-in, tax and fees, and compare how much interest each loan length really costs.',
      icon: 'M5 15L8.5 8H23.5L27 15H28.5V24H25.5V27H21.5V24H10.5V27H6.5V24H3.5V15ZM9.5 14H22.5L20.8 10H11.2Z',
      summary() {
        const s = JSON.parse(localStorage.getItem('car-summary') || 'null');
        if (!s) return '';
        const f = (v) => v.toLocaleString(undefined, { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
        return `${f(s.monthly)}/month · ${s.term} months at ${s.rate}%`;
      },
    },
    {
      id: 'warranty',
      // Shown locked until the client finishes a training session with their coach (not enforced yet).
      locked: true,
      hidden: true,
      name: 'Extended Warranty Planner',
      href: 'warranty/',
      description:
        'Is the extended warranty worth it? Compare its cost with the repairs you’d likely pay without it, and find the break-even point.',
      icon: 'M16 3L5 7V15C5 22 10 27 16 29C22 27 27 22 27 15V7ZM9.5 17.5L11 16L14.5 19.5L21 13L22.5 14.5L14.5 22.5Z',
      summary() {
        const s = JSON.parse(localStorage.getItem('warranty-summary') || 'null');
        if (!s) return '';
        const f = (v) => Math.abs(v).toLocaleString(undefined, { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
        const what = s.name ? `${s.name}: ` : '';
        return s.close ? `${what}about even` : s.diff > 0 ? `${what}skipping saves ~${f(s.diff)}` : `${what}warranty saves ~${f(s.diff)}`;
      },
    },
    {
      id: 'rent-buy',
      // Shown locked until the client finishes a training session with their coach (not enforced yet).
      locked: true,
      hidden: true,
      name: 'Rent vs. Buy Planner',
      href: 'rent-buy/',
      description:
        'Compare renting with buying a home over the years you expect to stay, including closing costs, upkeep and what the down payment could earn.',
      icon: 'M3 16A7 7 0 1 0 17 16A7 7 0 1 0 3 16ZM7.5 16A2.5 2.5 0 1 0 12.5 16A2.5 2.5 0 1 0 7.5 16ZM17 14.5H29V21H26V17.5H24V20H21V17.5H17Z',
      summary() {
        const s = JSON.parse(localStorage.getItem('rent-buy-summary') || 'null');
        if (!s) return '';
        const f = (v) => v.toLocaleString(undefined, { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
        const who = Math.abs(s.diff) < 1000 ? 'About even' : `${s.diff > 0 ? 'Buying' : 'Renting'} ahead ${f(Math.abs(s.diff))}`;
        return `${who} at ${s.stay} yrs${s.breakEven ? ` · buy breaks even yr ${s.breakEven}` : ''}`;
      },
    },
    {
      id: 'mortgage',
      // Shown locked until the client finishes a training session with their coach (not enforced yet).
      locked: true,
      hidden: true,
      name: 'Mortgage Planner',
      href: 'mortgage/',
      description:
        'Estimate your full monthly house payment, including taxes, insurance and PMI, and see how extra payments shorten the loan.',
      icon: 'M16 4L3 15H7V28H13V20H19V28H25V15H29Z',
      summary() {
        const s = JSON.parse(localStorage.getItem('mortgage-summary') || 'null');
        if (!s) return '';
        const f = (v) => v.toLocaleString(undefined, { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
        return `${f(s.monthly)}/month · ${s.term}-year loan at ${s.rate}%`;
      },
    },
    {
      id: 'retirement-advanced',
      // Shown locked until the client finishes a training session with their coach (not enforced yet).
      locked: true,
      hidden: true,
      name: 'Advanced Retirement Planner',
      href: 'retirement-advanced/',
      description:
        'Plan with a 401(k), Roth 401(k), Roth IRA, employer match and brokerage account, from contributions while working to taxed withdrawals in retirement.',
      icon: 'M4 28V20H9V28ZM11.5 28V14H16.5V28ZM19 28V8H24V28ZM26 6L29 4V28H26Z',
      summary() {
        const s = JSON.parse(localStorage.getItem('retirement-advanced-summary') || 'null');
        if (!s) return '';
        const f = (v) => v.toLocaleString(undefined, { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
        return `${f(s.total)} at ${s.retire} · ${s.runOutAge === null ? `lasts past ${s.planTo}` : `runs short at ${s.runOutAge}`}`;
      },
    },
    {
      id: 'owner-pay',
      // Shown locked until the client finishes a training session with their coach (not enforced yet).
      locked: true,
      hidden: true,
      name: 'Owner’s Pay & Tax Set-Aside',
      href: 'owner-pay/',
      description:
        'For business owners: split what comes in into profit, your pay, taxes and operating costs, with quarterly estimated-tax amounts.',
      icon: 'M11 5H21V10H28V26H4V10H11ZM14 8V10H18V8ZM4 16V18H28V16Z',
      summary() {
        const s = JSON.parse(localStorage.getItem('owner-pay-summary') || 'null');
        if (!s) return '';
        const f = (v) => v.toLocaleString(undefined, { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
        return `Pay ${f(s.pay)}/mo · ${f(s.nextTax)} tax due ${s.nextDue}`;
      },
    },
  ],
};
