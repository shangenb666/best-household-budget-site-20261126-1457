// main.js — the HomeBudget shell: routing, state and wiring.
//
// This file owns everything the view builders do not: it loads the
// household from localStorage, renders the header, banner, page and
// footer into #app, and listens for every click, submit and change
// on that one element, delegating from there. Pages are plain HTML
// strings built by the functions in views.js; this file decides
// which page a hash means and what each control does with the state.
// Every change writes the household back through writeState before
// re-rendering, so a reload always finds the latest figures.

// --- State ---------------------------------------------------------------

let ledger = readState();
let viewMonth = monthsAvailable(ledger)[0] || SAMPLE_MONTH;
let txFilter = 'All';
let editingId = null;
let trimQuery = null; // { category, cents } for the what-if answer

function saveAndRender() {
  writeState(ledger);
  render();
}

// Today's date as YYYY-MM-DD, in local time, for the add form.
function todayIso() {
  const d = new Date();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return d.getFullYear() + '-' + m + '-' + day;
}

function formValue(form, name) {
  const field = form.querySelector('[name="' + name + '"]');
  return field ? field.value : '';
}

// --- Shell ---------------------------------------------------------------

const NAV_LINKS = [
  ['/', 'Dashboard'],
  ['/transactions', 'Transactions'],
  ['/budget', 'Budget'],
  ['/goals', 'Savings goals'],
  ['/tools', 'Tools & calculator'],
];

function header(active) {
  const nav = NAV_LINKS.map((link) =>
    '<a href="#' + link[0] + '"' + (link[0] === active ? ' aria-current="page"' : '') + '>' + link[1] + '</a>').join('');
  return '<header class="site-header"><div class="brand"><span class="brand-mark">$</span><span><a class="brand-name" href="#/">HomeBudget</a>'
    + '<p class="brand-tag">A household budget planner that lives in your browser</p></span></div>'
    + '<nav>' + nav + '</nav></header>';
}

// The strip under the header: it says whose figures these are and
// offers the one-click way out of them — clear the sample household,
// or bring it back once it is gone.
function demoBanner() {
  if (ledger.demo) {
    return '<p class="demo-banner">Sample data — replace with your own. <button type="button" data-action="clear-demo">Clear demo data / start empty</button></p>';
  }
  if (ledger.transactions.length === 0 && ledger.goals.length === 0) {
    return '<p class="demo-banner">Your own budget — nothing here yet. <button type="button" data-action="restore-demo">Restore sample data</button></p>';
  }
  return '';
}

function footer() {
  return '<footer class="site-footer"><p>HomeBudget keeps everything in your browser — your figures never leave this device. '
    + 'Sample household included; clear it any time. Entered on <a href="https://make.fun/bounty/best-household-budget-site-20261126-1457">make.fun</a>.</p></footer>';
}

function monthPicker() {
  const options = monthsAvailable(ledger).map((ym) =>
    '<option value="' + ym + '"' + (ym === viewMonth ? ' selected' : '') + '>' + esc(monthLabel(ym)) + '</option>').join('');
  return '<label class="month-picker">Month <select id="month-select">' + options + '</select></label>';
}

function monthTxs() {
  return ledger.transactions.filter((t) => monthKey(t.date) === viewMonth);
}

// --- Pages ---------------------------------------------------------------

function pageDashboard() {
  const totals = totalsForMonth(ledger, viewMonth);
  const summary = budgetSummary(ledger, viewMonth);
  const byCat = spendByCategory(ledger, viewMonth);
  const txs = monthTxs();
  const paydays = txs.filter((t) => t.kind === 'income').length;
  const purchases = txs.filter((t) => t.kind === 'expense').length;
  const keptPct = totals.income > 0 ? Math.round((totals.savings / totals.income) * 100) : 0;
  const tiles = '<div class="stats">'
    + statTile('Income', moneyText(totals.income), paydays + ' paydays & payments')
    + statTile('Spending', moneyText(totals.spending), purchases + ' purchases', 'spend')
    + statTile('Saved this month', moneyText(totals.savings), keptPct + '% of income kept', totals.savings < 0 ? 'bad' : '')
    + statTile('Budget left', moneyText(summary.remaining), 'of ' + moneyText(summary.planned) + ' planned', summary.remaining < 0 ? 'bad' : '')
    + '</div>';
  return '<div class="page-head"><h1>Dashboard — ' + esc(monthLabel(viewMonth)) + '</h1>' + monthPicker() + '</div>'
    + tiles
    + '<div class="grid-two"><section class="card"><h2>Where the money went</h2>' + spendingRing(byCat, totals.spending) + '</section>'
    + '<section class="card"><h2>Recent transactions</h2>' + recentList(txs, 8)
    + '<p><a class="button" href="#/transactions">See all transactions →</a></p></section></div>'
    + '<section class="card"><h2>Recent months</h2>' + trendRows(ledger) + '</section>';
}

function categoryOptions(selected, names) {
  return names.map((n) => '<option' + (n === selected ? ' selected' : '') + '>' + esc(n) + '</option>').join('');
}

function pageTransactions() {
  const totals = totalsForMonth(ledger, viewMonth);
  const tiles = '<div class="stats">'
    + statTile('Income', moneyText(totals.income), 'this month')
    + statTile('Spending', moneyText(totals.spending), 'this month', 'spend')
    + statTile('Net', moneyText(totals.savings), 'money kept', totals.savings < 0 ? 'bad' : '')
    + '</div>';
  const allCats = ['All'].concat(SPEND_CATEGORIES.map((c) => c.name), EARN_CATEGORIES);
  const form = '<section class="card"><h2>Add a transaction</h2><form data-form="add-tx" class="form-grid">'
    + '<label>Date<input type="date" name="date" value="' + todayIso() + '" required></label>'
    + '<label>Type<select name="kind" id="tx-kind"><option value="expense">Expense</option><option value="income">Income</option></select></label>'
    + '<label>Category<select name="category" id="tx-category">' + categoryOptions('', SPEND_CATEGORIES.map((c) => c.name)) + '</select></label>'
    + '<label>Amount ($)<input type="number" name="amount" min="0" step="0.01" placeholder="25.00" required></label>'
    + '<label class="wide">Note<input type="text" name="note" placeholder="What was this for?"></label>'
    + '<span><button type="submit">Add transaction</button></span>'
    + '</form></section>';
  const list = '<section class="card"><h2>All transactions</h2>'
    + '<label class="filter">Filter by category <select id="tx-filter">' + categoryOptions(txFilter, allCats) + '</select></label>'
    + txTable(monthTxs(), txFilter, editingId) + '</section>';
  return '<div class="page-head"><h1>Transactions — ' + esc(monthLabel(viewMonth)) + '</h1>' + monthPicker() + '</div>'
    + tiles + form + list;
}

function pageBudget() {
  const summary = budgetSummary(ledger, viewMonth);
  const tiles = '<div class="stats">'
    + statTile('Planned', moneyText(summary.planned), 'for ' + esc(monthLabel(viewMonth)))
    + statTile('Spent', moneyText(summary.spent), 'so far this month', 'spend')
    + statTile('Left', moneyText(summary.remaining), 'of the plan', summary.remaining < 0 ? 'bad' : '')
    + '</div>';
  const setForm = '<section class="card"><h2>Set a monthly budget</h2><form data-form="set-budget" class="form-grid">'
    + '<label>Category<select name="category">' + categoryOptions(SPEND_CATEGORIES[0].name, SPEND_CATEGORIES.map((c) => c.name)) + '</select></label>'
    + '<label>Monthly budget ($)<input type="number" name="amount" min="0" step="0.01" value="' + ((ledger.budgets[SPEND_CATEGORIES[0].name] || 0) / 100).toFixed(2) + '" required></label>'
    + '<span><button type="submit">Save budget</button></span>'
    + '</form></section>';
  return '<div class="page-head"><h1>Budget — ' + esc(monthLabel(viewMonth)) + '</h1>' + monthPicker() + '</div>'
    + tiles
    + '<section class="card"><h2>Monthly budget</h2>' + budgetRows(ledger, viewMonth) + '</section>'
    + setForm;
}

function pageGoals() {
  const saved = ledger.goals.reduce((sum, g) => sum + g.savedCents, 0);
  const target = ledger.goals.reduce((sum, g) => sum + g.targetCents, 0);
  const tiles = '<div class="stats">'
    + statTile('Saved toward goals', moneyText(saved), ledger.goals.length + (ledger.goals.length === 1 ? ' active goal' : ' active goals'))
    + statTile('Still to save', moneyText(target - saved), 'of ' + moneyText(target) + ' in targets')
    + '</div>';
  const addForm = '<section class="card"><h2>Add a savings goal</h2><form data-form="add-goal" class="form-grid">'
    + '<label>Goal name<input type="text" name="name" placeholder="Holiday fund" required></label>'
    + '<label>Target ($)<input type="number" name="target" min="0" step="0.01" placeholder="2000.00" required></label>'
    + '<label>Monthly saving ($)<input type="number" name="monthly" min="0" step="0.01" placeholder="150.00" required></label>'
    + '<label>Deadline<input type="date" name="deadline" required></label>'
    + '<span><button type="submit">Add goal</button></span>'
    + '</form></section>';
  return '<div class="page-head"><h1>Savings goals</h1></div>'
    + tiles
    + '<div class="goals-grid">' + goalCards(ledger.goals) + '</div>'
    + addForm;
}

function pageTools() {
  const answer = trimQuery ? trimResult(trimQuery.category, trimQuery.cents, ledger, viewMonth) : '';
  const form = '<section class="card"><h2>What-if calculator</h2><p class="muted">Pick a category and a monthly trim to see what it saves over a year.</p>'
    + '<form data-form="whatif" class="form-grid">'
    + '<label>Category<select name="category">' + categoryOptions('Groceries', SPEND_CATEGORIES.map((c) => c.name)) + '</select></label>'
    + '<label>Trim by ($ per month)<input type="number" name="amount" min="0" step="0.01" placeholder="25.00" required></label>'
    + '<span><button type="submit">See the saving</button></span>'
    + '</form>' + answer + '</section>';
  return '<div class="page-head"><h1>Tools & calculator</h1>' + monthPicker() + '</div>'
    + '<section class="card"><h2>50/30/20 rule checker — ' + esc(monthLabel(viewMonth)) + '</h2>' + ruleSection(ledger, viewMonth) + '</section>'
    + form;
}

// --- Routing -------------------------------------------------------------

function render() {
  const hash = (location.hash || '#/').replace(/^#/, '') || '/';
  const app = document.getElementById('app');
  let page = '';
  let active = '/';
  if (hash === '/transactions') { page = pageTransactions(); active = '/transactions'; }
  else if (hash === '/budget') { page = pageBudget(); active = '/budget'; }
  else if (hash === '/goals') { page = pageGoals(); active = '/goals'; }
  else if (hash === '/tools') { page = pageTools(); active = '/tools'; }
  else { page = pageDashboard(); active = '/'; }
  app.innerHTML = header(active) + demoBanner() + page + footer();
}

// --- Form actions ----------------------------------------------------------

function addTransaction(form) {
  const date = formValue(form, 'date');
  const kind = formValue(form, 'kind');
  const category = formValue(form, 'category');
  const cents = dollarsToCents(formValue(form, 'amount'));
  const note = formValue(form, 'note').trim();
  if (!date || !kind || !category || cents === null) return;
  ledger.transactions.push({
    id: makeId('tx'), date: date, kind: kind, category: category,
    amountCents: cents, note: note || category,
  });
  viewMonth = monthKey(date);
  txFilter = 'All'; // a filter could hide the entry just added
  saveAndRender();
}

function saveTransaction(form) {
  const id = form.getAttribute('data-id');
  const tx = ledger.transactions.find((t) => t.id === id);
  if (!tx) { editingId = null; render(); return; }
  const cents = dollarsToCents(formValue(form, 'amount'));
  if (cents === null) return;
  tx.date = formValue(form, 'date') || tx.date;
  tx.kind = formValue(form, 'kind') || tx.kind;
  tx.category = formValue(form, 'category') || tx.category;
  tx.amountCents = cents;
  tx.note = formValue(form, 'note').trim() || tx.category;
  viewMonth = monthKey(tx.date);
  editingId = null;
  saveAndRender();
}

function setBudget(form) {
  const category = formValue(form, 'category');
  const cents = dollarsToCents(formValue(form, 'amount'));
  if (!category || cents === null) return;
  ledger.budgets[category] = cents;
  saveAndRender();
}

function contribute(form) {
  const id = form.getAttribute('data-id');
  const goal = ledger.goals.find((g) => g.id === id);
  const cents = dollarsToCents(formValue(form, 'amount'));
  if (!goal || cents === null || cents <= 0) return;
  goal.savedCents += cents;
  saveAndRender();
}

function addGoal(form) {
  const name = formValue(form, 'name').trim();
  const target = dollarsToCents(formValue(form, 'target'));
  const monthly = dollarsToCents(formValue(form, 'monthly'));
  const deadline = formValue(form, 'deadline');
  if (!name || target === null || target <= 0 || monthly === null || !deadline) return;
  ledger.goals.push({
    id: makeId('goal'), name: name, targetCents: target,
    savedCents: 0, monthlyCents: monthly, deadline: deadline,
  });
  saveAndRender();
}

function runWhatIf(form) {
  const category = formValue(form, 'category');
  const cents = dollarsToCents(formValue(form, 'amount'));
  if (!category || cents === null || cents <= 0) return;
  trimQuery = { category: category, cents: cents };
  render();
}

// When the kind changes on a transaction form, the category list has
// to follow it: income takes the earning categories, an expense the
// spending ones. The current choice survives if it is still valid.
function syncCategoryOptions(form) {
  const kindField = form.querySelector('[name="kind"]');
  const catField = form.querySelector('[name="category"]');
  if (!kindField || !catField) return;
  const current = catField.value;
  const names = kindField.value === 'income'
    ? EARN_CATEGORIES
    : SPEND_CATEGORIES.map((c) => c.name);
  catField.innerHTML = names.map((n) => '<option' + (n === current ? ' selected' : '') + '>' + esc(n) + '</option>').join('');
}

// --- Event wiring ----------------------------------------------------------

function wire() {
  const app = document.getElementById('app');
  app.addEventListener('click', (event) => {
    const target = event.target && event.target.closest ? event.target.closest('[data-action]') : null;
    if (!target) return;
    const action = target.getAttribute('data-action');
    const id = target.getAttribute('data-id');
    if (action === 'clear-demo') {
      ledger = blankState();
      writeState(ledger);
      render();
    } else if (action === 'restore-demo') {
      ledger = sampleState();
      viewMonth = monthsAvailable(ledger)[0] || SAMPLE_MONTH;
      writeState(ledger);
      render();
    } else if (action === 'delete-tx') {
      if (window.confirm && !window.confirm('Delete this transaction?')) return;
      ledger.transactions = ledger.transactions.filter((t) => t.id !== id);
      saveAndRender();
    } else if (action === 'edit-tx') {
      editingId = id;
      render();
    } else if (action === 'cancel-edit') {
      editingId = null;
      render();
    } else if (action === 'delete-goal') {
      if (window.confirm && !window.confirm('Delete this savings goal?')) return;
      ledger.goals = ledger.goals.filter((g) => g.id !== id);
      saveAndRender();
    }
  });
  app.addEventListener('submit', (event) => {
    const form = event.target;
    const kind = form.getAttribute ? form.getAttribute('data-form') : null;
    if (!kind) return;
    event.preventDefault();
    if (kind === 'add-tx') addTransaction(form);
    else if (kind === 'edit-tx') saveTransaction(form);
    else if (kind === 'set-budget') setBudget(form);
    else if (kind === 'contribute') contribute(form);
    else if (kind === 'add-goal') addGoal(form);
    else if (kind === 'whatif') runWhatIf(form);
  });
  app.addEventListener('change', (event) => {
    const target = event.target;
    if (!target) return;
    if (target.id === 'month-select') {
      viewMonth = target.value;
      render();
    } else if (target.id === 'tx-filter') {
      txFilter = target.value;
      render();
    } else if (target.name === 'kind' && target.form) {
      syncCategoryOptions(target.form);
    } else if (target.name === 'category' && target.form
      && target.form.getAttribute && target.form.getAttribute('data-form') === 'set-budget') {
      const amount = target.form.querySelector('[name="amount"]');
      if (amount) amount.value = ((ledger.budgets[target.value] || 0) / 100).toFixed(2);
    }
  });
  window.addEventListener('hashchange', render);
}

wire();
render();
