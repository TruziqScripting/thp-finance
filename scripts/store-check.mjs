import { isUuid, euro, parseAmount } from '../src/format.js';
import {
  bookRecurringThisMonth, bookSalaryAsIncome, depositToGoal, exportSalaryCSV,
  filterSalaries, goalMonthlyNeed, monthForecast, monthTotals, netWorth, occurrencesInMonth,
  recurringBookedInMonth, removeTransaction, salaryChartMonths, salaryKpis, saveTransaction,
  seedState, taxReserve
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
  ['salary csv header', csv.startsWith('"id";"werkgever"') || csv.startsWith('id;werkgever') || csv.includes('werkgever')]
];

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
