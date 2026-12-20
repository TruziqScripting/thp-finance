import { isUuid, euro, parseAmount } from '../src/format.js';
import {
  advanceRecurring, bookRecurringThisMonth, bookSalaryAsIncome, budgetSummary, categoryMonthlyLimit, depositToGoal,
  exportBudgetCSV, exportCSV, exportGoalsCSV, exportJSON, exportSalaryCSV, filterSalaries, goalCategoryOptions, goalRemaining, hasMonthlyLimit,
  importBudgetCSV, importGoalsCSV, importTxCSV, monthForecast, monthTotals, monthlyEquivalent, netWorth, normalize, occurrencesInMonth,
  normalizeTxAmount, normalizeTxType, parseMonthlyLimit, periodTotals, periodTransactions, recurringBookedInMonth, recurringBudgetImpact,
  storedTransactions,
  removeTransaction, salaryChartMonths, salaryKpis, saveTransaction, seedState, setCategoryLimit, syncBudgetRows,
  syncRepeatingTransactions
} from '../src/store.js';

const state = seedState();
const dec = monthTotals(state, '2026-12');
const nov = monthTotals(state, '2026-11');
const salary = state.transactions.find((t) => t.description === 'Salaris december');
const weekly = { ...salary, recurrence: 'wekelijks', date: '2026-12-01' };
const forecast = monthForecast(state, '2026-12', new Date('2026-12-19'));
const worth = netWorth(state);
const ids = [
  ...state.categories, ...state.transactions, ...state.accounts, ...state.recurring,
  ...state.goals, ...state.notes, ...state.budgets, ...state.salaries
].map((x) => x.id);
const kpis = salaryKpis(state, '2026');
const chart = salaryChartMonths(state, '2026');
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
const remain = goalRemaining(goal);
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
  ['demo stays personal', state.transactions.every((t) => t.scope === 'prive' && !t.btwRate) && !state.categories.some((c) => /zakelijk/i.test(c.name))],
  ['demo salaries exist', state.salaries.length >= 12],
  ['salary newest first', newest && newest.payMonth === '2026-12'],
  ['2026 salary year total', kpis.netTotal > 30000],
  ['salary average includes all rows', kpis.avgNet > 3000],
  ['salary chart has 12 months', chart.length === 12 && chart[4].gross > chart[0].gross],
  ['holiday allowance in may', state.salaries.some((s) => s.payMonth === '2026-05' && s.holidayAllowance > 3000)],
  ['book salary once', !!booked && booked.type === 'inkomst' && booked.category === 'Salaris' && !bookedAgain],
  ['salary booking updates balance', Math.abs(afterBook - (beforeBal + booked.amount)) < 0.001],
  ['deleting salary tx restores balance', Math.abs(afterUndo - beforeBal) < 0.001],
  ['book recurring once', !!rentTx && !rentAgain && recurringBookedInMonth(state, rent, '2026-12')],
  ['goal remaining is total leftover', remain === 2600],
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
  ['year includes q4 rows', yearRows.length >= q4Rows.length],
  ['alles lists each stored transaction once', allRows.length === seedState().transactions.length],
  ['quarter totals computed', Number.isFinite(q4.net) && q4.rows.length > 0],
  ['quarterly budget impact uses /3', qImpact.monthly === 15 && qLiability.frequency === 'quarterly'],
  ['json keeps quarterly recurrence', jsonQ.transactions.some((t) => t.recurrence === 'quarterly') && jsonQ.recurring.some((r) => r.frequency === 'quarterly')],
  ['csv export keeps quarterly', csvTx.includes('quarterly')],
  ['csv import restores quarterly', importedTx > 0 && importedQuarterly && importedQuarterly.recurrence === 'quarterly']
);

const linkedSeed = seedState();
const seedRecCount = linkedSeed.recurring.length;
const huurTx = linkedSeed.transactions.find((t) => t.description === 'Huur appartement' && t.recurrence === 'maandelijks');
const huurRec = linkedSeed.recurring.find((r) => r.name === 'Huur appartement');
const orphan = seedState();
orphan.recurring = orphan.recurring.filter((r) => r.name !== 'Spotify');
orphan.transactions.forEach((t) => { if (t.description === 'Spotify') t.recurringId = null; });
syncRepeatingTransactions(orphan);
const spotifyBackfill = orphan.recurring.filter((r) => r.name === 'Spotify');
const created = seedState();
const beforeCreate = created.recurring.length;
const netflixCat = created.categories.find((c) => c.name === 'Abonnementen' && c.kind === 'uitgave');
const netflix = saveTransaction(created, {
  type: 'uitgave', amount: 15.99, categoryId: netflixCat.id, category: 'Abonnementen',
  description: 'Netflix', date: '2026-12-11', recurrence: 'maandelijks', note: '',
  scope: 'prive', btwRate: 21, accountId: null
});
const afterCreate = created.recurring.filter((r) => r.name === 'Netflix');
const createdCountAfterAdd = created.recurring.length;
const createdLink = netflix.recurringId;
saveTransaction(created, { ...netflix, amount: 17.99 }, netflix);
const afterEdit = created.recurring.filter((r) => r.name === 'Netflix');
const forecastLinked = monthForecast(created, '2027-01', new Date('2026-12-19'));
const upcomingNetflix = forecastLinked.upcoming.filter((r) => r.name === 'Netflix');
const janNetflix = monthTotals(created, '2027-01').rows.some((r) => r.description === 'Netflix');
const bookedState = seedState();
const zorgBookItem = bookedState.recurring.find((r) => r.name === 'Zorgverzekering');
const zorgCount = bookedState.recurring.length;
const zorgBook = bookRecurringThisMonth(bookedState, zorgBookItem, '2026-12');
saveTransaction(created, { ...netflix, recurrence: 'eenmalig' }, netflix);
const afterOnce = created.recurring.filter((r) => r.name === 'Netflix');
const onceTx = saveTransaction(created, {
  type: 'uitgave', amount: 9.99, categoryId: netflixCat.id, category: 'Abonnementen',
  description: 'Disney+', date: '2026-12-12', recurrence: 'quarterly', note: '',
  scope: 'prive', btwRate: 21, accountId: null
});
const disneyRec = created.recurring.find((r) => r.name === 'Disney+');
removeTransaction(created, onceTx.id);
const disneyGone = !created.recurring.some((r) => r.name === 'Disney+');

checks.push(
  ['seed links repeating tx to vaste last', !!huurTx && !!huurRec && huurTx.recurringId === huurRec.id && seedRecCount === linkedSeed.recurring.length],
  ['backfill existing repeating tx without duplicate', spotifyBackfill.length === 1 && orphan.transactions.find((t) => t.description === 'Spotify').recurringId === spotifyBackfill[0].id],
  ['new repeating tx appears in vaste lasten', afterCreate.length === 1 && createdCountAfterAdd === beforeCreate + 1 && createdLink === afterCreate[0].id],
  ['edit repeating tx updates linked vaste last', afterEdit.length === 1 && afterEdit[0].amount === 17.99],
  ['forecast does not double count linked repeating tx', janNetflix && upcomingNetflix.length === 0 && Number.isFinite(forecastLinked.expectedNet)],
  ['booking vaste last does not create another', !!zorgBook && zorgBook.recurringId === zorgBookItem.id && bookedState.recurring.length === zorgCount],
  ['switching repeating tx to eenmalig removes auto vaste last', afterOnce.length === 0 && netflix.recurrence === 'eenmalig'],
  ['deleting repeating tx removes auto vaste last', !!disneyRec && disneyGone],
  ['goal card uses total remaining', goalRemaining({ target: 5000, current: 2400 }) === 2600]
);

const legacy = normalize({
  categories: [{ id: '11111111-1111-4111-8111-111111111111', name: 'Studio', kind: 'uitgave', budget: 40, scope: 'zakelijk' }],
  transactions: [{
    id: '22222222-2222-4222-8222-222222222222', type: 'uitgave', amount: 12, category: 'Studio',
    description: 'Oude zakelijke rij', date: '2026-12-02', recurrence: 'eenmalig', scope: 'zakelijk', btwRate: 21
  }],
  budgets: [], recurring: [], accounts: [], goals: [], notes: [], salaries: []
});
const savedPersonal = seedState();
const personalTx = saveTransaction(savedPersonal, {
  type: 'uitgave', amount: 8, categoryId: savedPersonal.categories.find((c) => c.name === 'Overig').id,
  category: 'Overig', description: 'Nieuwe persoonlijke rij', date: '2026-12-18', recurrence: 'eenmalig',
  note: '', scope: 'zakelijk', btwRate: 21, accountId: null
});
const personalCsv = exportCSV(savedPersonal);
const personalJson = exportJSON(savedPersonal);

checks.push(
  ['legacy zakelijk row stays visible', legacy.transactions.some((t) => t.description === 'Oude zakelijke rij')],
  ['new writes stay personal', personalTx.scope === 'prive' && personalTx.btwRate === 0],
  ['csv export has no scope or btw columns', !/scope|btw/i.test(personalCsv.split('\n')[0])],
  ['json export has no zakelijk noise', !/"scope": "zakelijk"|btwRate": 21|taxReservePct/i.test(personalJson)]
);

const goalState = seedState();
const travel = goalState.goals.find((g) => g.title === 'THP camera-kit');
travel.category = 'Aankoop';
const goalOpts = goalCategoryOptions(goalState, 'Aankoop');
const goalCsv = exportGoalsCSV(goalState);
const goalImport = seedState();
goalImport.goals = [];
const importedGoals = importGoalsCSV(goalImport, goalCsv);
const importedTravel = goalImport.goals.find((g) => g.title === 'THP camera-kit');
const depositGoal = goalState.goals.find((g) => g.title === 'Noodbuffer');
depositGoal.category = 'Noodfonds';
const depositResult = depositToGoal(goalState, depositGoal, 25, { recordTx: true, accountId: goalState.accounts[0].id });
const jsonGoals = normalize(JSON.parse(exportJSON(goalState)).data);

checks.push(
  ['goal category options include defaults and own cats', goalOpts.includes('Sparen') && goalOpts.includes('Reizen') && goalOpts.includes('Wonen') && goalOpts.includes('Aankoop')],
  ['goal csv keeps category', goalCsv.includes('categorie') && goalCsv.includes('Aankoop')],
  ['goal csv import restores category', importedGoals >= 3 && importedTravel && importedTravel.category === 'Aankoop'],
  ['deposit uses goal category', !!depositResult && depositResult.tx && depositResult.tx.category === 'Noodfonds'],
  ['json keeps goal category', jsonGoals.goals.some((g) => g.title === 'THP camera-kit' && g.category === 'Aankoop')]
);

const allesState = seedState();
const allesRows = periodTransactions(allesState, { type: 'alles', year: 2026, month: '2026-12' });
const allesTotals = periodTotals(allesState, { type: 'alles', year: 2026, month: '2026-12' });
const storedIncome = allesState.transactions.filter((t) => t.type === 'inkomst').reduce((s, t) => s + t.amount, 0);
const storedExpense = allesState.transactions.filter((t) => t.type === 'uitgave').reduce((s, t) => s + t.amount, 0);
const salaryAlles = allesRows.filter((r) => r.description === 'Salaris december');
const expenseAlles = periodTransactions(allesState, { type: 'alles', year: 2026, month: '2026-12' }).filter((r) => r.type === 'uitgave');
const storedExpenses = allesState.transactions.filter((t) => t.type === 'uitgave');

const dupState = seedState();
const netflixCatDup = dupState.categories.find((c) => c.name === 'Abonnementen' && c.kind === 'uitgave');
const repeatingNetflix = saveTransaction(dupState, {
  type: 'uitgave', amount: 15.99, categoryId: netflixCatDup.id, category: 'Abonnementen',
  description: 'Netflix', date: '2026-12-11', recurrence: 'maandelijks', note: '',
  scope: 'prive', btwRate: 0, accountId: null
});
saveTransaction(dupState, {
  type: 'uitgave', amount: 15.99, categoryId: netflixCatDup.id, category: 'Abonnementen',
  description: 'Netflix', date: '2026-12-20', recurrence: 'eenmalig', note: 'Geboekte vaste last',
  scope: 'prive', btwRate: 0, accountId: null, recurringId: repeatingNetflix.recurringId
});
const dupMonth = monthTotals(dupState, '2026-12');
const dupNetflix = dupMonth.rows.filter((r) => r.description === 'Netflix');
const dupExpenseSum = dupMonth.rows.filter((r) => r.type === 'uitgave').reduce((s, r) => s + r.amount, 0);

const unknownState = seedState();
unknownState.transactions.push({
  id: '33333333-3333-4333-8333-333333333333',
  type: 'expense',
  amount: -42.5,
  categoryId: 'verwijderd-cat',
  category: 'Verdwenen',
  description: 'Onbekende uitgave',
  date: '2026-12-19',
  recurrence: 'eenmalig',
  note: '',
  scope: 'prive'
});
unknownState.transactions.push({
  id: '44444444-4444-4444-8444-444444444444',
  type: 'income',
  amount: '100',
  categoryId: unknownState.categories.find((c) => c.name === 'Salaris').id,
  category: 'Salaris',
  description: 'Losse income-rij',
  date: '2026-12-21',
  recurrence: 'eenmalig',
  note: '',
  scope: 'prive'
});
const unknownMonth = monthTotals(unknownState, '2026-12');
const unknownExpenseSum = unknownMonth.rows.filter((r) => r.type === 'uitgave').reduce((s, r) => s + r.amount, 0);
const unknownBudget = budgetSummary(unknownState, '2026-12');
const unknownCatSpent = unknownBudget.cats.reduce((s, c) => s + (unknownMonth.byCat[c.id] || 0), 0) + (unknownBudget.unknownSpent || 0);
const txMonthExpense = periodTotals(unknownState, { type: 'maand', month: '2026-12' }).expense;
const overviewExpense = monthTotals(unknownState, unknownState.month).expense;

const futureYear = periodTransactions(seedState(), { type: 'jaar', year: 2027, month: '2026-12' });
const currentMonth = new Date().toISOString().slice(0, 7);
const futureSynth = futureYear.filter((r) => String(r.occurrenceDate) !== String(r.date) && String(r.occurrenceDate).slice(0, 7) > currentMonth);

const multiMonth = seedState();
const allVisible = storedTransactions(multiMonth);
const multiExpenses = multiMonth.transactions.filter((t) => t.type === 'uitgave');
const monthsSeen = new Set(multiMonth.transactions.map((t) => t.date.slice(0, 7)));
const catsSeen = new Set(multiExpenses.map((t) => t.category));

checks.push(
  ['alles counts each stored tx once', allesRows.length === allesState.transactions.length && new Set(allesRows.map((r) => r.id)).size === allesState.transactions.length],
  ['alles does not multiply repeating salary', salaryAlles.length === 1],
  ['alles totals equal stored sums', Math.abs(allesTotals.income - storedIncome) < 0.001 && Math.abs(allesTotals.expense - storedExpense) < 0.001],
  ['alles newest first', allesRows.every((r, i) => i === 0 || allesRows[i - 1].occurrenceDate >= r.occurrenceDate)],
  ['no double count repeating plus booked vaste last', dupNetflix.length === 1 && Math.abs(dupMonth.expense - dupExpenseSum) < 0.001],
  ['month expense equals listed expenses', Math.abs(unknownMonth.expense - unknownExpenseSum) < 0.001],
  ['unknown category stays in month expense', unknownMonth.rows.some((r) => r.description === 'Onbekende uitgave') && unknownBudget.unknownSpent === 42.5],
  ['budget category sum equals month expense', Math.abs(unknownCatSpent - unknownMonth.expense) < 0.001],
  ['transacties and overzicht share month expense', Math.abs(txMonthExpense - overviewExpense) < 0.001 && Math.abs(overviewExpense - unknownMonth.expense) < 0.001],
  ['income alias and negative amount normalize', unknownMonth.rows.some((r) => r.description === 'Losse income-rij' && r.type === 'inkomst' && r.amount === 100) && normalizeTxType('expense') === 'uitgave' && normalizeTxAmount(-12.5) === 12.5],
  ['year skips synthetic months after current month', futureSynth.length === 0],
  ['all stored expenses visible under alles', expenseAlles.length === storedExpenses.length && storedExpenses.every((tx) => expenseAlles.some((r) => r.id === tx.id))],
  ['stored helper keeps every expense across months and cats', multiExpenses.every((tx) => allVisible.some((r) => r.id === tx.id)) && monthsSeen.size >= 2 && catsSeen.size >= 3]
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
console.log('worth', worth.total);
console.log('budget', { limited: limitedSummary.limitTotal, unlimitedSpent: unlimitedSummary.spentUnlimited });
