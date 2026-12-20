import { isUuid, euro, parseAmount } from '../src/format.js';
import {
  advanceRecurring, bookRecurringThisMonth, bookSalaryAsIncome, budgetSummary, categoryMonthlyLimit, depositToGoal,
  exportBudgetCSV, exportCSV, exportJSON, exportSalaryCSV, filterSalaries, goalMonthlyNeed, hasMonthlyLimit,
  importBudgetCSV, importTxCSV, monthForecast, monthTotals, monthlyEquivalent, netWorth, normalize, occurrencesInMonth,
  parseMonthlyLimit, periodTaxReserve, periodTotals, periodTransactions, recurringBookedInMonth, recurringBudgetImpact,
  removeTransaction, salaryChartMonths, salaryKpis, saveTransaction, seedState, setCategoryLimit, syncBudgetRows, taxReserve
} from '../src/store.js';

const state = seedState();
const dec = monthTotals(state, '2026-12');
const nov = monthTotals(state, '2026-11');
const salary = state.transactions.find((t) => t.description === 'Salaris december');
const weekly = { ...salary, recurrence: 'wekelijks', date: '2026-12-01' };
const forecast = monthForecast(state, '2026-12', new Date('2026-12-19'));
const worth = netWorth(state);
const tax = taxReserve(state, '2026-12');
const ids = [
  ...state.categories, ...state.transactions, ...state.accounts, ...state.recurring,
  ...state.goals, ...state.notes, ...state.budgets, ...state.salaries
].map((x) => x.id);
const kpis = salaryKpis(state, '2026', 'alles');
const priveKpis = salaryKpis(state, '2026', 'prive');
const chart = salaryChartMonths(state, '2026', 'alles');
const newest = filterSalaries(state, { year: '2026' })[0];
const unbooked = state.salaries.find((s) => s.payMonth === '2026-10' && s.scope === 'prive');
const payAccount = state.accounts.find((a) => a.type === 'betaal');
const beforeBal = payAccount.balance;
const booked = bookSalaryAsIncome(state, unbooked, payAccount.id);
const bookedAgain = bookSalaryAsIncome(state, unbooked, payAccount.id);
const afterBook = payAccount.balance;
removeTransaction(state, booked.id);
const afterUndo = payAccount.balance;
const rent = state.recurring.find((r) => r.name === 'Zorgverzekering');
const rentTx = bookRecurringThisMonth(state, rent, '2026-12');
const rentAgain = bookRecurringThisMonth(state, rent, '2026-12');
const goal = state.goals.find((g) => g.title === 'Noodbuffer');
const need = goalMonthlyNeed(goal, new Date('2026-12-20'));
const deposited = depositToGoal(state, goal, 50, { recordTx: true, accountId: payAccount.id });
const csv = exportSalaryCSV(state);
saveTransaction(state, {
  type: 'uitgave', amount: 10, categoryId: state.categories.find((c) => c.name === 'Overig').id,
  category: 'Overig', description: 'Saldo-check', date: '2026-12-20', recurrence: 'eenmalig',
  note: '', scope: 'prive', btwRate: 0, accountId: payAccount.id
});

const limited = seedState();
const limitedSummary = budgetSummary(limited, '2026-12');
const unlimited = seedState();
const overig = unlimited.categories.find((c) => c.name === 'Overig' && c.kind === 'uitgave');
const leisure = unlimited.categories.find((c) => c.name === 'Vrije tijd' && c.kind === 'uitgave');
setCategoryLimit(overig, null);
syncBudgetRows(unlimited);
const unlimitedSummary = budgetSummary(unlimited, '2026-12');
const overigSpent = monthTotals(unlimited, '2026-12').byCat[overig.id] || 0;
const zorg = unlimited.recurring.find((r) => r.name === 'Zorgverzekering');
const zorgImpact = recurringBudgetImpact(unlimited, zorg);
const unlimitedForecast = monthForecast(unlimited, '2026-12', new Date('2026-12-19'));
const jsonRound = normalize(JSON.parse(exportJSON(unlimited)).data);
const jsonOverig = jsonRound.categories.find((c) => c.name === 'Overig' && c.kind === 'uitgave');
const jsonBudget = jsonRound.budgets.find((b) => b.category === 'Overig');
const stored = normalize(JSON.parse(JSON.stringify(unlimited)));
const storedOverig = stored.categories.find((c) => c.name === 'Overig' && c.kind === 'uitgave');
const budgetCsv = exportBudgetCSV(unlimited);
const csvState = seedState();
const imported = importBudgetCSV(csvState, budgetCsv);
const csvOverig = csvState.categories.find((c) => c.name === 'Overig' && c.kind === 'uitgave');
setCategoryLimit(overig, 90);
syncBudgetRows(overig && unlimited);
const switchedBack = categoryMonthlyLimit(overig);
setCategoryLimit(leisure, null);
const leisureSummary = budgetSummary(unlimited, '2026-12');
const leisureSpent = monthTotals(unlimited, '2026-12').byCat[leisure.id] || 0;
const scopedUnlimited = { ...unlimited, scope: 'prive' };
const scopedSummary = budgetSummary(scopedUnlimited, '2026-12');

const checks = [
  ['euro format', euro(1250) === '€\u00a01.250,00' || euro(1250).includes('1.250,00')],
  ['parse dutch amount', parseAmount('1.250,50') === 1250.5],
  ['december has income', dec.income > 3000],
  ['december has expenses', dec.expense > 1000],
  ['november has rows', nov.rows.length > 0],
  ['monthly salary in january', occurrencesInMonth(salary, '2027-01').length === 1],
  ['weekly expands', occurrencesInMonth(weekly, '2026-12').length >= 4],
  ['leisure over budget', (dec.byCat[state.categories.find((c) => c.name === 'Vrije tijd').id] || 0) > 160],
  ['all ids are uuid', ids.every(isUuid)],
  ['forecast has upcoming', forecast.upcoming.length > 0],
  ['net worth positive', worth.total > 0],
  ['tax reserve computed', tax.btwReserve >= 0 && tax.taxReserve >= 0],
  ['zakelijk scope exists', state.transactions.some((t) => t.scope === 'zakelijk')],
  ['demo salaries exist', state.salaries.length >= 12],
  ['salary newest first', newest && newest.payMonth === '2026-12'],
  ['2026 salary year total', kpis.netTotal > 30000],
  ['prive salary average', priveKpis.avgNet > 3000],
  ['salary chart has 12 months', chart.length === 12 && chart[4].gross > chart[0].gross],
  ['holiday allowance in may', state.salaries.some((s) => s.payMonth === '2026-05' && s.holidayAllowance > 3000)],
  ['book salary once', !!booked && booked.type === 'inkomst' && booked.category === 'Salaris' && !bookedAgain],
  ['salary booking updates balance', Math.abs(afterBook - (beforeBal + booked.amount)) < 0.001],
  ['deleting salary tx restores balance', Math.abs(afterUndo - beforeBal) < 0.001],
  ['book recurring once', !!rentTx && !rentAgain && recurringBookedInMonth(state, rent, '2026-12')],
  ['goal monthly need', need > 0],
  ['goal deposit records tx', !!deposited && !!deposited.tx && goal.current >= 2450],
  ['manual tx changes balance', payAccount.balance < afterUndo],
  ['salary csv header', csv.startsWith('"id";"werkgever"') || csv.startsWith('id;werkgever') || csv.includes('werkgever')],
  ['null limit stays null', parseMonthlyLimit(null) === null && parseMonthlyLimit('Geen limiet') === null],
  ['numeric limit stays number', parseMonthlyLimit(1250) === 1250 && parseMonthlyLimit('90,5') === 90.5],
  ['zero is a real limit', parseMonthlyLimit(0) === 0 && hasMonthlyLimit({ kind: 'uitgave', budget: 0, monthlyLimit: 0 })],
  ['seed budgets keep numeric limits', limited.categories.filter((c) => c.kind === 'uitgave').every((c) => hasMonthlyLimit(c) && categoryMonthlyLimit(c) > 0)],
  ['limited kpi uses only capped spend', limitedSummary.unlimitedCount === 0 && limitedSummary.limitTotal === 2415 && limitedSummary.overCount >= 1],
  ['create unlimited budget', categoryMonthlyLimit(jsonOverig) === null && jsonOverig.budget === null && jsonOverig.monthlyLimit === null],
  ['json keeps null monthly_limit', jsonBudget && jsonBudget.monthly_limit === null && jsonBudget.monthlyLimit === null],
  ['local json roundtrip keeps null', storedOverig && storedOverig.budget === null && storedOverig.monthlyLimit === null],
  ['unlimited spend excluded from limit kpi', unlimitedSummary.unlimitedCount === 1 && unlimitedSummary.spentUnlimited === overigSpent && unlimitedSummary.limitTotal === 2325],
  ['unlimited never counts as over', unlimitedSummary.overCount === limitedSummary.overCount && !unlimitedSummary.cats.filter((c) => !hasMonthlyLimit(c)).some((c) => (unlimitedSummary.totals.byCat[c.id] || 0) > 0 && unlimitedSummary.overCount < 0)],
  ['unlimited over-count ignores tracking cats', leisureSummary.overCount === limitedSummary.overCount - 1 && leisureSpent > 160],
  ['recurring unlimited impact', zorgImpact.unlimited && zorgImpact.limit === null && zorgImpact.pct === null],
  ['forecast stays finite with unlimited', Number.isFinite(unlimitedForecast.remainingBudget) && Number.isFinite(unlimitedForecast.expectedNet) && unlimitedForecast.unlimitedSpent === overigSpent],
  ['csv export marks unlimited', budgetCsv.includes('Geen limiet') && budgetCsv.includes('Overig')],
  ['csv import restores unlimited', imported >= 7 && csvOverig && categoryMonthlyLimit(csvOverig) === null],
  ['switch unlimited back to limit', switchedBack === 90 && hasMonthlyLimit(overig)],
  ['scope keeps unlimited tracking', scopedSummary.unlimitedCount >= 1 && scopedSummary.spentUnlimited >= 0],
  ['kpi percentages stay finite', Number.isFinite(unlimitedSummary.usedPct) && Number.isFinite(leisureSummary.remaining)]
];

const quarterlyTx = { id: 'q', date: '2026-10-15', recurrence: 'quarterly', amount: 45 };
const quarterlyRec = { nextDate: '2026-10-15', frequency: 'quarterly', amount: 45 };
advanceRecurring(quarterlyRec);
const q4 = periodTotals(seedState(), { type: 'kwartaal', year: 2026, quarter: 4, month: '2026-12' });
const q4Rows = periodTransactions(seedState(), { type: 'kwartaal', year: 2026, quarter: 4, month: '2026-12' });
const yearRows = periodTransactions(seedState(), { type: 'jaar', year: 2026, month: '2026-12' });
const allRows = periodTransactions(seedState(), { type: 'alles', year: 2026, month: '2026-12' });
const q4Tax = periodTaxReserve(seedState(), { type: 'kwartaal', year: 2026, quarter: 4, month: '2026-12' });
const qLiability = seedState().recurring.find((r) => r.name === 'Aansprakelijkheidsverzekering');
const qImpact = recurringBudgetImpact(seedState(), qLiability);
const jsonQ = normalize(JSON.parse(exportJSON(seedState())).data);
const csvTx = exportCSV(seedState());
const csvTxState = seedState();
csvTxState.transactions = [];
const importedTx = importTxCSV(csvTxState, csvTx);
const importedQuarterly = csvTxState.transactions.find((t) => t.description === 'Aansprakelijkheidsverzekering');

checks.push(
  ['quarterly hits january from october', occurrencesInMonth(quarterlyTx, '2027-01').length === 1],
  ['quarterly skips november', occurrencesInMonth(quarterlyTx, '2026-11').length === 0],
  ['quarterly hits october', occurrencesInMonth(quarterlyTx, '2026-10').length === 1],
  ['quarterly monthly equivalent', monthlyEquivalent({ amount: 45, frequency: 'quarterly' }) === 15],
  ['quarterly next date plus 3 months', quarterlyRec.nextDate === '2027-01-15'],
  ['q4 includes quarterly booking', q4Rows.some((r) => r.description === 'Aansprakelijkheidsverzekering' && r.occurrenceDate === '2026-10-15')],
  ['q4 totals include quarter spend', q4.expense > monthTotals(seedState(), '2026-12').expense],
  ['year and all include q4 rows', yearRows.length >= q4Rows.length && allRows.length >= yearRows.length],
  ['quarter btw computed', q4Tax.btwReserve >= 0 && Number.isFinite(q4Tax.btwOut)],
  ['quarterly budget impact uses /3', qImpact.monthly === 15 && qLiability.frequency === 'quarterly'],
  ['json keeps quarterly recurrence', jsonQ.transactions.some((t) => t.recurrence === 'quarterly') && jsonQ.recurring.some((r) => r.frequency === 'quarterly')],
  ['csv export keeps quarterly', csvTx.includes('quarterly')],
  ['csv import restores quarterly', importedTx > 0 && importedQuarterly && importedQuarterly.recurrence === 'quarterly']
);

let failed = 0;
for (const [name, ok] of checks) {
  console.log((ok ? 'ok' : 'FAIL') + '  ' + name);
  if (!ok) failed++;
}
if (failed) {
  console.error(failed + ' checks failed');
  process.exit(1);
}
console.log('all checks passed');
console.log('dec', { income: dec.income, expense: dec.expense, net: dec.net, rows: dec.rows.length });
console.log('forecast', { expectedNet: forecast.expectedNet, upcoming: forecast.upcoming.length });
console.log('worth', worth.total, 'tax', tax.taxReserve);
console.log('budget', { limited: limitedSummary.limitTotal, unlimitedSpent: unlimitedSummary.spentUnlimited });
