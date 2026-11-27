// data.js — the HomeBudget data layer.
// Its single responsibility is the household state: the sample
// household, the category list, and the localStorage helpers. Every
// amount is stored as integer cents, never as a float, so totalling
// a month can never drift by a stray penny.

const STORAGE_KEY = 'homebudget.v1';
const SAMPLE_MONTH = '2026-11';

// Each spending category carries a fixed colour, shared by the donut
// chart and the budget bars so a category always looks the same
// wherever it appears.
const SPEND_CATEGORIES = [
  { name: 'Housing', color: '#2e7d5b' },
  { name: 'Groceries', color: '#d9a441' },
  { name: 'Transport', color: '#4a7fb5' },
  { name: 'Utilities', color: '#7a5fb5' },
  { name: 'Dining Out', color: '#c65b4e' },
  { name: 'Entertainment', color: '#b54a8a' },
  { name: 'Health', color: '#3aa79a' },
  { name: 'Shopping', color: '#8a6d3b' },
  { name: 'Subscriptions', color: '#5b7a3a' },
  { name: 'Other', color: '#8a8f98' },
];

const EARN_CATEGORIES = ['Salary', 'Freelance', 'Other income'];

// The needs / wants split the 50/30/20 checker in views.js relies on.
const NEED_LIST = ['Housing', 'Groceries', 'Transport', 'Utilities', 'Health'];
const WANT_LIST = ['Dining Out', 'Entertainment', 'Shopping', 'Subscriptions'];

// Sample figures — swap them for your own. These describe a fictional
// household, not anyone's real finances. Sample ids are derived from
// the date, category and amount, so the same sample household always
// ends up with the same ids. Change any figure and the id follows it.
function sampleTransactions() {
  const entry = ({ date, kind, category, cents, note }) => ({
    id: 'sample-' + date + '-' + category.replace(/[^A-Za-z]/g, '') + '-' + cents,
    date,
    kind,
    category,
    amountCents: cents,
    note,
  });
  return [
    entry({ date: '2026-11-01', kind: 'income', category: 'Salary', cents: 485000, note: 'Maya — monthly pay' }),
    entry({ date: '2026-11-01', kind: 'income', category: 'Salary', cents: 390000, note: 'Jordan — monthly pay' }),
    entry({ date: '2026-11-01', kind: 'expense', category: 'Housing', cents: 185000, note: 'November rent' }),
    entry({ date: '2026-11-02', kind: 'expense', category: 'Groceries', cents: 21240, note: 'Weekly shop — market' }),
    entry({ date: '2026-11-03', kind: 'expense', category: 'Utilities', cents: 9675, note: 'Electric bill' }),
    entry({ date: '2026-11-05', kind: 'expense', category: 'Transport', cents: 4820, note: 'Fuel' }),
    entry({ date: '2026-11-06', kind: 'expense', category: 'Dining Out', cents: 6430, note: 'Dinner with friends' }),
    entry({ date: '2026-11-08', kind: 'expense', category: 'Utilities', cents: 7999, note: 'Internet — monthly' }),
    entry({ date: '2026-11-09', kind: 'expense', category: 'Groceries', cents: 18755, note: 'Weekly shop — supermarket' }),
    entry({ date: '2026-11-10', kind: 'expense', category: 'Transport', cents: 13240, note: 'Car insurance' }),
    entry({ date: '2026-11-11', kind: 'expense', category: 'Entertainment', cents: 3800, note: 'Movie night' }),
    entry({ date: '2026-11-12', kind: 'expense', category: 'Health', cents: 2740, note: 'Pharmacy' }),
    entry({ date: '2026-11-13', kind: 'expense', category: 'Transport', cents: 11000, note: 'Bus passes — both' }),
    entry({ date: '2026-11-14', kind: 'income', category: 'Freelance', cents: 62000, note: 'Weekend design work' }),
    entry({ date: '2026-11-15', kind: 'expense', category: 'Groceries', cents: 16480, note: 'Weekly shop — market' }),
    entry({ date: '2026-11-16', kind: 'expense', category: 'Subscriptions', cents: 2499, note: 'Streaming bundle' }),
    entry({ date: '2026-11-17', kind: 'expense', category: 'Shopping', cents: 7650, note: 'School supplies' }),
    entry({ date: '2026-11-18', kind: 'expense', category: 'Health', cents: 4500, note: 'Gym — monthly' }),
    entry({ date: '2026-11-19', kind: 'expense', category: 'Dining Out', cents: 4260, note: 'Takeaway Thursday' }),
    entry({ date: '2026-11-20', kind: 'income', category: 'Other income', cents: 4550, note: 'Utility overcharge refund' }),
    entry({ date: '2026-11-21', kind: 'expense', category: 'Shopping', cents: 8995, note: 'New walking shoes' }),
    entry({ date: '2026-11-22', kind: 'expense', category: 'Groceries', cents: 19830, note: 'Weekly shop — supermarket' }),
    entry({ date: '2026-11-23', kind: 'expense', category: 'Utilities', cents: 5210, note: 'Water bill' }),
    entry({ date: '2026-11-24', kind: 'expense', category: 'Entertainment', cents: 12000, note: 'Concert tickets' }),
    entry({ date: '2026-11-25', kind: 'expense', category: 'Groceries', cents: 14325, note: 'Weekly shop — market' }),
    entry({ date: '2026-11-25', kind: 'expense', category: 'Dining Out', cents: 1875, note: 'Coffee and lunch' }),
  ];
}

function sampleBudgets() {
  return {
    Housing: 190000,
    Groceries: 85000,
    Transport: 32000,
    Utilities: 28000,
    'Dining Out': 20000,
    Entertainment: 18000,
    Health: 12000,
    Shopping: 15000,
    Subscriptions: 4000,
    Other: 10000,
  };
}

function sampleGoals() {
  return [
    { id: 'goal-emergency', name: 'Emergency fund', targetCents: 500000, savedCents: 320000, monthlyCents: 30000, deadline: '2027-06-30' },
    { id: 'goal-vacation', name: 'Family vacation', targetCents: 240000, savedCents: 115000, monthlyCents: 15000, deadline: '2027-08-31' },
    { id: 'goal-car', name: 'New car down payment', targetCents: 800000, savedCents: 275000, monthlyCents: 40000, deadline: '2028-03-31' },
  ];
}

function sampleState() {
  return { demo: true, transactions: sampleTransactions(), budgets: sampleBudgets(), goals: sampleGoals() };
}

function blankState() {
  return { demo: false, transactions: [], budgets: {}, goals: [] };
}

function readState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return sampleState();
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.transactions)) return sampleState();
    return parsed;
  } catch (e) {
    return sampleState();
  }
}

function writeState(household) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(household)); } catch (e) { /* storage full or blocked: carry on in memory */ }
}

function monthKey(dateStr) { return dateStr.slice(0, 7); }

function monthsAvailable(household) {
  const months = new Set(household.transactions.map((t) => monthKey(t.date)));
  if (months.size === 0) months.add(SAMPLE_MONTH);
  return Array.from(months).sort().reverse();
}

function monthLabel(ym) {
  const [y, m] = ym.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
}

// Integer-cent totals for a single month, as { income, spending, savings }.
function totalsForMonth(household, ym) {
  let income = 0, spending = 0;
  for (const t of household.transactions) {
    if (monthKey(t.date) !== ym) continue;
    if (t.kind === 'income') income += t.amountCents;
    else spending += t.amountCents;
  }
  return { income, spending, savings: income - spending };
}

function spendByCategory(household, ym) {
  const totals = {};
  for (const t of household.transactions) {
    if (t.kind !== 'expense' || monthKey(t.date) !== ym) continue;
    totals[t.category] = (totals[t.category] || 0) + t.amountCents;
  }
  return totals;
}

function colourForCategory(name) {
  const found = SPEND_CATEGORIES.find((c) => c.name === name);
  return found ? found.color : '#8a8f98';
}

// Whole dollars-and-cents formatting, e.g. 123456 -> $1,234.56
function moneyText(cents) {
  const sign = cents < 0 ? '-' : '';
  const abs = Math.abs(cents);
  const dollars = Math.floor(abs / 100);
  const rem = abs % 100;
  return sign + '$' + dollars.toLocaleString('en-US') + '.' + String(rem).padStart(2, '0');
}

function signedMoneyText(cents) {
  if (cents === 0) return '$0.00';
  return (cents < 0 ? '−' : '+') + moneyText(Math.abs(cents));
}

// How much the month plans to spend, and what is left of that plan.
function budgetSummary(household, ym) {
  const planned = Object.values(household.budgets).reduce((sum, v) => sum + v, 0);
  const spent = totalsForMonth(household, ym).spending;
  return { planned, spent, remaining: planned - spent };
}

function dollarsToCents(text) {
  const cleaned = String(text).replace(/[^0-9.]/g, '');
  if (cleaned === '') return null;
  const value = Math.round(parseFloat(cleaned) * 100);
  return Number.isFinite(value) && value >= 0 ? value : null;
}

function makeId(prefix) {
  return prefix + '-' + Date.now().toString(36) + '-' + Math.floor(Math.random() * 100000).toString(36);
}
