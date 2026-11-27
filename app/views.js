// views.js — the HomeBudget view builders.
//
// Every function here takes plain data and returns an HTML string.
// Nothing in this file touches the page, the address bar or storage:
// main.js owns the shell, the routing and the event wiring, and calls
// these builders to fill each page. Amounts arrive as integer cents
// and are only ever formatted through moneyText, so no view ever does
// float arithmetic on money. Class names match style.css exactly.

function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

// One of the four stat tiles on the dashboard and the other pages.
// tone is '' normally, 'spend' for money going out, 'bad' when a
// figure the household wants high has gone negative.
function statTile(label, value, note, tone) {
  const cls = tone ? 'stat ' + tone : 'stat';
  return '<div class="' + cls + '"><p class="stat-label">' + label + '</p>'
    + '<p class="stat-value">' + value + '</p>'
    + '<p class="stat-note">' + note + '</p></div>';
}

// --- Donut chart -------------------------------------------------------

// A point on a circle, given in degrees where 0 is straight up.
function polar(cx, cy, r, deg) {
  const rad = (deg - 90) * Math.PI / 180;
  return [cx + r * Math.cos(rad), cy + r * Math.sin(rad)];
}

// An SVG arc path from one angle to another on the same circle.
function ringSlice(cx, cy, r, fromDeg, toDeg) {
  const start = polar(cx, cy, r, fromDeg);
  const end = polar(cx, cy, r, toDeg);
  const big = (toDeg - fromDeg) > 180 ? 1 : 0;
  return 'M ' + start[0].toFixed(2) + ' ' + start[1].toFixed(2)
    + ' A ' + r + ' ' + r + ' 0 ' + big + ' 1 '
    + end[0].toFixed(2) + ' ' + end[1].toFixed(2);
}

// Donut of spending by category for one month, with a legend and a
// line naming the biggest slice. byCategory maps names to cents.
function spendingRing(byCategory, totalCents) {
  const rows = Object.keys(byCategory)
    .map((name) => ({ name: name, cents: byCategory[name], color: colourForCategory(name) }))
    .filter((row) => row.cents > 0)
    .sort((a, b) => b.cents - a.cents);
  if (rows.length === 0 || totalCents <= 0) {
    return '<p class="empty-note">Nothing spent this month yet.</p>';
  }
  let angle = 0;
  const paths = rows.map((row) => {
    const sweep = (row.cents / totalCents) * 360;
    // A category taking the whole month is a full ring, not an arc:
    // an arc from a point back to itself draws nothing.
    if (sweep >= 360) {
      return '<circle cx="110" cy="110" r="88" fill="none" stroke="' + row.color + '" stroke-width="30"/>';
    }
    const d = ringSlice(110, 110, 88, angle, angle + sweep);
    angle += sweep;
    return '<path d="' + d + '" fill="none" stroke="' + row.color + '" stroke-width="30"/>';
  }).join('');
  const legend = rows.map((row) => {
    const pct = Math.round((row.cents / totalCents) * 100);
    return '<li><span class="swatch" style="background:' + row.color + '"></span>'
      + '<span class="legend-name">' + esc(row.name) + '</span>'
      + '<span class="legend-value">' + moneyText(row.cents) + ' · ' + pct + '%</span></li>';
  }).join('');
  const biggest = rows[0];
  return '<div class="donut-wrap">'
    + '<svg viewBox="0 0 220 220" role="img" aria-label="Spending by category">' + paths
    + '<text x="110" y="106" text-anchor="middle" class="donut-total">' + moneyText(totalCents) + '</text>'
    + '<text x="110" y="126" text-anchor="middle" class="donut-label">spent</text></svg>'
    + '<ul class="legend">' + legend + '</ul></div>'
    + '<p class="muted">Biggest category: <strong>' + esc(biggest.name) + '</strong> at ' + moneyText(biggest.cents) + '.</p>';
}

// --- Transaction lists -------------------------------------------------

// The newest few transactions as a compact list: date, note,
// category and signed amount. Used on the dashboard.
function recentList(txs, count) {
  const newest = txs.slice()
    .sort((a, b) => (a.date < b.date ? 1 : (a.date > b.date ? -1 : 0)))
    .slice(0, count);
  if (newest.length === 0) return '<p class="empty-note">No transactions yet.</p>';
  const items = newest.map((t) => {
    const signed = t.kind === 'income' ? t.amountCents : -t.amountCents;
    return '<li><span class="tx-date">' + esc(t.date) + '</span>'
      + '<span>' + esc(t.note || t.category) + '</span>'
      + '<span class="tx-cat">' + esc(t.category) + '</span>'
      + '<span class="tx-amount ' + t.kind + '">' + signedMoneyText(signed) + '</span></li>';
  }).join('');
  return '<ul class="tx-list">' + items + '</ul>';
}

// One row of the transactions table in edit mode: the whole row
// becomes a form so the entry can be corrected in place.
function editRow(t) {
  const names = t.kind === 'income'
    ? EARN_CATEGORIES
    : SPEND_CATEGORIES.map((c) => c.name);
  const options = names.map((n) => '<option' + (n === t.category ? ' selected' : '') + '>' + esc(n) + '</option>').join('');
  return '<tr><td colspan="6"><form data-form="edit-tx" data-id="' + t.id + '" class="form-grid">'
    + '<label>Date<input type="date" name="date" value="' + esc(t.date) + '" required></label>'
    + '<label>Type<select name="kind"><option value="income"' + (t.kind === 'income' ? ' selected' : '') + '>Income</option>'
    + '<option value="expense"' + (t.kind === 'expense' ? ' selected' : '') + '>Expense</option></select></label>'
    + '<label>Category<select name="category">' + options + '</select></label>'
    + '<label>Amount ($)<input type="number" name="amount" min="0" step="0.01" value="' + (t.amountCents / 100).toFixed(2) + '" required></label>'
    + '<label class="wide">Note<input type="text" name="note" value="' + esc(t.note) + '"></label>'
    + '<span><button type="submit">Save</button> <button type="button" data-action="cancel-edit">Cancel</button></span>'
    + '</form></td></tr>';
}

// The full transactions table: oldest first so the running total
// accumulates the way a bank statement does. filterCat is 'All' or
// one category name; editingId marks the row being edited.
function txTable(txs, filterCat, editingId) {
  let rows = txs.slice().sort((a, b) => (a.date < b.date ? -1 : (a.date > b.date ? 1 : 0)));
  if (filterCat && filterCat !== 'All') rows = rows.filter((t) => t.category === filterCat);
  if (rows.length === 0) return '<p class="empty-note">No transactions match.</p>';
  let running = 0;
  const body = rows.map((t) => {
    running += t.kind === 'income' ? t.amountCents : -t.amountCents;
    if (editingId === t.id) return editRow(t);
    const signed = t.kind === 'income' ? t.amountCents : -t.amountCents;
    return '<tr><td>' + esc(t.date) + '</td><td>' + esc(t.note) + '</td><td>' + esc(t.category) + '</td>'
      + '<td class="num ' + t.kind + '">' + signedMoneyText(signed) + '</td>'
      + '<td class="num">' + moneyText(running) + '</td>'
      + '<td><button type="button" data-action="edit-tx" data-id="' + t.id + '">Edit</button> '
      + '<button type="button" data-action="delete-tx" data-id="' + t.id + '">Delete</button></td></tr>';
  }).join('');
  return '<div class="table-wrap"><table><thead><tr><th>Date</th><th>Note</th><th>Category</th><th>Amount</th><th>Running total</th><th>Actions</th></tr></thead><tbody>' + body + '</tbody></table></div>';
}

// --- Budget page -------------------------------------------------------

// One progress row per spending category: what was spent against
// what was planned, with a bar and a tag saying how it stands.
function budgetRows(household, ym) {
  const spent = spendByCategory(household, ym);
  return SPEND_CATEGORIES.map((cat) => {
    const planned = household.budgets[cat.name] || 0;
    const used = spent[cat.name] || 0;
    const pct = planned > 0 ? Math.round((used / planned) * 100) : 0;
    const width = planned > 0 ? Math.min(100, (used / planned) * 100) : 0;
    let tag = '<span class="tag tag-ok">On track</span>';
    if (planned === 0 && used > 0) tag = '<span class="tag tag-warn">No budget set</span>';
    else if (used > planned) tag = '<span class="tag tag-over">Over by ' + moneyText(used - planned) + '</span>';
    else if (pct >= 80) tag = '<span class="tag tag-warn">Nearly there</span>';
    return '<div class="budget-row"><div class="budget-head">'
      + '<span class="budget-name">' + esc(cat.name) + '</span>'
      + '<span class="budget-nums">' + moneyText(used) + ' of ' + moneyText(planned) + '</span>'
      + tag + '</div>'
      + '<div class="bar-track"><div class="bar-fill' + (used > planned ? ' over' : '') + '" style="width:' + width.toFixed(1) + '%;background:' + cat.color + '"></div></div>'
      + '<p class="budget-pct">' + pct + '% of the plan used</p></div>';
  }).join('');
}

// --- Savings goals -----------------------------------------------------

// How a goal is doing, in plain words: months to finish at the
// current monthly contribution, or why no date can be given yet.
function goalProjection(g, now) {
  if (g.savedCents >= g.targetCents) return 'Goal reached — well done!';
  if (!g.monthlyCents || g.monthlyCents <= 0) return 'Set a monthly contribution to see a finish date.';
  const months = Math.ceil((g.targetCents - g.savedCents) / g.monthlyCents);
  const finish = new Date(now.getFullYear(), now.getMonth() + months, 1);
  const label = finish.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  return 'On track to finish in ' + months + (months === 1 ? ' month' : ' months') + ' — about ' + label + '.';
}

// One card per goal: progress, deadline, projection, a form to add
// a contribution, and a delete button.
function goalCards(goals) {
  if (goals.length === 0) return '<p class="empty-note">No savings goals yet — add one below.</p>';
  const now = new Date();
  return goals.map((g) => {
    const pct = g.targetCents > 0 ? Math.min(100, Math.round((g.savedCents / g.targetCents) * 100)) : 0;
    const toGo = Math.max(0, g.targetCents - g.savedCents);
    const daysLeft = Math.ceil((new Date(g.deadline + 'T00:00:00') - now) / 86400000);
    return '<div class="goal-card"><div class="goal-head"><h3>' + esc(g.name) + '</h3>'
      + '<span class="goal-pct">' + pct + '%</span></div>'
      + '<div class="bar-track"><div class="bar-fill" style="width:' + pct + '%;background:var(--pine)"></div></div>'
      + '<p class="goal-nums">' + moneyText(g.savedCents) + ' saved of ' + moneyText(g.targetCents) + ' · ' + moneyText(toGo) + ' to go</p>'
      + '<p class="goal-meta">Deadline ' + esc(g.deadline) + ' (' + daysLeft + ' days left) · ' + moneyText(g.monthlyCents) + ' / month</p>'
      + '<p class="goal-projection">' + goalProjection(g, now) + '</p>'
      + '<form data-form="contribute" data-id="' + esc(g.id) + '" class="contribute-form">'
      + '<label>Add a contribution<input type="number" name="amount" min="0" step="0.01" placeholder="25.00" required></label>'
      + '<button type="submit">Add $</button></form>'
      + '<p><button type="button" class="danger" data-action="delete-goal" data-id="' + esc(g.id) + '">Delete goal</button></p>'
      + '</div>';
  }).join('');
}

// --- Tools page --------------------------------------------------------

// The 50/30/20 checker: needs, wants and savings as shares of the
// month's income, against their targets, with a score line and tips.
function ruleSection(household, ym) {
  const totals = totalsForMonth(household, ym);
  const byCat = spendByCategory(household, ym);
  const needs = NEED_LIST.reduce((sum, name) => sum + (byCat[name] || 0), 0);
  const wants = WANT_LIST.reduce((sum, name) => sum + (byCat[name] || 0), 0);
  const savings = Math.max(0, totals.savings);
  const income = totals.income;
  const buckets = [
    { label: 'Needs', hint: 'housing, groceries, transport, utilities, health', actual: needs, target: 50 },
    { label: 'Wants', hint: 'dining out, entertainment, shopping, subscriptions', actual: wants, target: 30 },
    { label: 'Savings', hint: 'income left after spending', actual: savings, target: 20 },
  ];
  let drift = 0;
  const rows = buckets.map((b) => {
    const actualPct = income > 0 ? Math.round((b.actual / income) * 100) : 0;
    const gap = actualPct - b.target;
    drift += Math.abs(gap);
    let verdict = '<span class="tag tag-ok">On target</span>';
    if (gap > 5) verdict = '<span class="tag tag-over">Over by ' + gap + ' points</span>';
    else if (gap < -5) verdict = '<span class="tag tag-warn">Under by ' + (-gap) + ' points</span>';
    return '<tr><td><strong>' + b.label + '</strong><br><span class="muted">' + b.hint + '</span></td>'
      + '<td class="num">' + moneyText(b.actual) + '</td>'
      + '<td class="num">' + actualPct + '%</td><td class="num">' + b.target + '%</td><td>' + verdict + '</td></tr>';
  }).join('');
  const score = drift <= 10
    ? 'Right on the 50/30/20 rule — your split is ' + drift + ' points away from it in total.'
    : drift <= 20
      ? 'Close to the 50/30/20 rule — your split is ' + drift + ' points away from it in total.'
      : 'A way off the 50/30/20 rule — your split is ' + drift + ' points away from it in total.';
  const tips = [];
  if (income > 0 && needs > income / 2) tips.push('Needs take more than half your income — the usual fixes are housing costs and the weekly shop, the two biggest needs here.');
  if (income > 0 && wants > income * 0.3) tips.push('Wants run over 30% — trimming dining out and subscriptions is the fastest way back.');
  if (savings < income * 0.2) tips.push('Savings are under 20% — pay yourself first: move a fixed amount to savings on payday, before the month starts.');
  if (tips.length === 0) tips.push('Every bucket sits near its target — keep the split and let the goals do the work.');
  return '<div class="table-wrap"><table class="rule-table"><thead><tr><th>Bucket</th><th>Amount</th><th>Actual</th><th>Target</th><th>Verdict</th></tr></thead><tbody>' + rows + '</tbody></table></div>'
    + '<p class="score-line">' + score + '</p>'
    + '<ul class="tips">' + tips.map((t) => '<li>' + t + '</li>').join('') + '</ul>';
}

// The answer to a what-if question: what trimming one category by a
// monthly amount saves over a year. The cut is capped at what the
// household actually spends on that category this month.
function trimResult(category, cutCents, household, ym) {
  const spent = spendByCategory(household, ym)[category] || 0;
  const cut = Math.min(cutCents, spent);
  const monthly = totalsForMonth(household, ym).spending;
  let html = '<div class="whatif-result"><p><strong>Cutting ' + esc(category) + ' by ' + moneyText(cut) + ' a month saves ' + moneyText(cut * 12) + ' a year.</strong></p>'
    + '<p>Your monthly spending would drop from ' + moneyText(monthly) + ' to ' + moneyText(monthly - cut) + '.</p>';
  if (cut < cutCents) {
    html += '<p class="muted">That is all you spend on ' + esc(category) + ' this month, so the cut was capped there.</p>';
  }
  return html + '</div>';
}

// --- Dashboard trend ---------------------------------------------------

// One row per recent month: income and spending bars scaled to the
// biggest figure shown, so months compare at a glance.
function trendRows(household) {
  const months = monthsAvailable(household).slice(0, 6);
  if (months.length === 0) return '<p class="empty-note">No months to show yet.</p>';
  const data = months.map((ym) => ({ ym: ym, t: totalsForMonth(household, ym) }));
  let peak = 0;
  data.forEach((row) => { peak = Math.max(peak, row.t.income, row.t.spending); });
  return data.map((row) => {
    const incomeWidth = peak > 0 ? (row.t.income / peak) * 100 : 0;
    const spendWidth = peak > 0 ? (row.t.spending / peak) * 100 : 0;
    return '<div class="trend-row"><span class="trend-month">' + esc(monthLabel(row.ym)) + '</span>'
      + '<span class="trend-bars"><span class="trend-bar income" style="width:' + incomeWidth.toFixed(1) + '%"></span>'
      + '<span class="trend-bar spending" style="width:' + spendWidth.toFixed(1) + '%"></span></span>'
      + '<span class="trend-nums">' + moneyText(row.t.income) + ' in · ' + moneyText(row.t.spending) + ' out</span></div>';
  }).join('');
}
