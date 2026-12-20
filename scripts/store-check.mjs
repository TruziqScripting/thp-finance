import { isUuid, euro, parseAmount } from '../src/format.js';
import {
  advanceRecurring, bookRecurringThisMonth, unbookRecurringThisMonth, budgetSummary, categoryMonthlyLimit, depositToGoal,
  exportBudgetCSV, exportCSV, exportGoalsCSV, exportJSON, goalCategoryOptions, goalRemaining, hasMonthlyLimit,
  importBudgetCSV, importGoalsCSV, importTxCSV, monthForecast, monthTotals, monthlyEquivalent, netWorth, normalize, occurrencesInMonth,
  normalizeTxAmount, normalizeTxType, parseMonthlyLimit, periodTotals, periodTransactions, recurringBookedInMonth, recurringBudgetImpact,
  storedTransactions, storedOutsidePeriod, categoryReservedMonthly, similarRecurring,
  emptyState, rebuildCategories, removeCategory, removeTransaction, saveRecurring, saveTransaction, seedState, setCategoryLimit, syncBudgetRows, unhideCategory,
  syncRepeatingTransactions, freeToSpend, monthCalendarEvents, upcomingAnnualRenewals,
  yearTrend, applyIncomeSplit, previewIncomeSplit, suggestedSplitAmount, remainingWeeksInMonth
} from '../src/store.js';

const state = seedState();
const dec = monthTotals(state, '2026-12');
const nov = monthTotals(state, '2026-11');
const decPay = state.transactions.find((t) => t.description === 'Salaris december');
const weekly = { ...decPay, recurrence: 'wekelijks', date: '2026-12-01' };
const forecast = monthForecast(state, '2026-12', new Date('2026-12-19'));
const worth = netWorth(state);
const ids = [
  ...state.categories, ...state.transactions, ...state.accounts, ...state.recurring,
  ...state.goals, ...state.notes, ...state.budgets
].map((x) => x.id);
const payAccount = state.accounts.find((a) => a.type === 'betaal');
const beforeManual = payAccount.balance;
const rent = state.recurring.find((r) => r.name === 'Zorgverzekering');
const rentTx = bookRecurringThisMonth(state, rent, '2026-12');
const rentAgain = bookRecurringThisMonth(state, rent, '2026-12');
const goal = state.goals.find((g) => g.title === 'Noodbuffer');
const remain = goalRemaining(goal);
const deposited = depositToGoal(state, goal, 50, { recordTx: true, accountId: payAccount.id });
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
  ['monthly repeating income in january', occurrencesInMonth(decPay, '2027-01').length === 1],
  ['weekly expands', occurrencesInMonth(weekly, '2026-12').length >= 4],
  ['leisure over budget', (dec.byCat[state.categories.find((c) => c.name === 'Vrije tijd').id] || 0) > 160],
  ['all ids are uuid', ids.every(isUuid)],
  ['forecast has upcoming', forecast.upcoming.length > 0],
  ['net worth positive', worth.total > 0],
  ['demo stays personal', state.transactions.every((t) => t.scope === 'prive' && !t.btwRate) && !state.categories.some((c) => /zakelijk/i.test(c.name))],
  ['booked income stays a normal transaction', !!decPay && decPay.type === 'inkomst' && decPay.category === 'Salaris'],
  ['book recurring once', !!rentTx && !rentAgain && recurringBookedInMonth(state, rent, '2026-12')],
  ['goal remaining is total leftover', remain === 2600],
  ['goal deposit records tx', !!deposited && !!deposited.tx && goal.current >= 2450],
  ['manual tx changes balance', payAccount.balance < beforeManual],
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
  ['booking vaste last does not create another', !!zorgBook && zorgBook.recurringId === zorgBookItem.id && bookedState.recurring.length === zorgCount]
);

const unbookState = seedState();
const unbookZorg = unbookState.recurring.find((r) => r.name === 'Zorgverzekering');
const unbookAcc = unbookState.accounts.find((a) => a.type === 'betaal');
const unbookBalBefore = unbookAcc.balance;
const unbookNextBefore = unbookZorg.nextDate;
const unbookTxCountBefore = unbookState.transactions.length;
const unbookBooked = bookRecurringThisMonth(unbookState, unbookZorg, '2026-12');
const unbookBalAfterBook = unbookAcc.balance;
const unbookNextAfterBook = unbookZorg.nextDate;
const unbookRemoved = unbookRecurringThisMonth(unbookState, unbookZorg, '2026-12');
const unbookBalAfterUndo = unbookAcc.balance;
const unbookNextAfterUndo = unbookZorg.nextDate;
const unbookTxCountAfterUndo = unbookState.transactions.length;
const unbookStillBooked = recurringBookedInMonth(unbookState, unbookZorg, '2026-12');
const unbookAgain = unbookRecurringThisMonth(unbookState, unbookZorg, '2026-12');
const unbookRebook = bookRecurringThisMonth(unbookState, unbookZorg, '2026-12');

checks.push(
  ['book recurring changes account balance', !!unbookBooked && unbookBalAfterBook === Math.round((unbookBalBefore - 148.5) * 100) / 100],
  ['book recurring advances next date', unbookNextAfterBook === '2027-01-28'],
  ['unbook removes booked transaction', !!unbookRemoved && unbookRemoved.id === unbookBooked.id && unbookTxCountAfterUndo === unbookTxCountBefore && !unbookState.transactions.some((t) => t.id === unbookBooked.id)],
  ['unbook restores account balance', unbookBalAfterUndo === unbookBalBefore],
  ['unbook restores next date', unbookNextAfterUndo === unbookNextBefore],
  ['unbook clears booked status', !unbookStillBooked && !unbookAgain],
  ['rebook after unbook works', !!unbookRebook && recurringBookedInMonth(unbookState, unbookZorg, '2026-12')],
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
  budgets: [], recurring: [], accounts: [], goals: [], notes: []
});
const leftoverKey = 'salar' + 'ies';
const oldBackup = normalize({
  categories: [{ id: '11111111-1111-4111-8111-111111111111', name: 'Salaris', kind: 'inkomst', budget: 0, scope: 'prive' }],
  transactions: [{
    id: '55555555-5555-4555-8555-555555555555', type: 'inkomst', amount: 3250, category: 'Salaris',
    description: 'Salaris december', date: '2026-12-01', recurrence: 'eenmalig', scope: 'prive'
  }],
  budgets: [], recurring: [], accounts: [], goals: [], notes: [],
  [leftoverKey]: [{ id: '66666666-6666-4666-8666-666666666666', employer: 'Oud', payMonth: '2026-12', netAmount: 3250 }]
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
  ['old backup leftover key is ignored', oldBackup.transactions.some((t) => t.description === 'Salaris december' && t.amount === 3250) && !(leftoverKey in oldBackup)],
  ['json export omits leftover payroll key', !(leftoverKey in JSON.parse(exportJSON(seedState())).data)],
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
const decPayAlles = allesRows.filter((r) => r.description === 'Salaris december');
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
  ['alles does not multiply repeating income', decPayAlles.length === 1],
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

const outsideSeed = seedState();
const outsideDec = storedOutsidePeriod(outsideSeed, { type: 'maand', month: '2026-12' });
const reservedWonen = categoryReservedMonthly(outsideSeed, outsideSeed.categories.find((c) => c.name === 'Wonen' && c.kind === 'uitgave').id);
const reservedAbbo = categoryReservedMonthly(outsideSeed, outsideSeed.categories.find((c) => c.name === 'Abonnementen' && c.kind === 'uitgave').id);
const similarSeed = seedState();
const spotifyRec = similarSeed.recurring.find((r) => r.name === 'Spotify');
similarSeed.recurring.push({
  id: '77777777-7777-4777-8777-777777777777',
  name: 'Spotify Family',
  amount: 12.99,
  type: 'uitgave',
  categoryId: spotifyRec.categoryId,
  category: 'Abonnementen',
  frequency: 'maandelijks',
  nextDate: '2027-01-04',
  scope: 'prive',
  active: true
});
const similarHits = similarRecurring(similarSeed, spotifyRec);

checks.push(
  ['outside december lists stored rows from other months', outsideDec.count > 0 && outsideDec.rows.every((tx) => String(tx.date).slice(0, 7) !== '2026-12')],
  ['outside december totals match hidden stored amounts', Math.abs((outsideDec.income + outsideDec.expense) - outsideDec.rows.reduce((s, tx) => s + tx.amount, 0)) < 0.001],
  ['wonen reserved monthly equals rent', reservedWonen === 1150],
  ['abonnementen reserved monthly sums seed posts', Math.abs(reservedAbbo - (12.99 + 2.99 + 17.99)) < 0.001],
  ['similar recurring finds comparable spotify post', similarHits.some((r) => r.name === 'Spotify Family')]
);

const featureToday = new Date('2026-12-20');
const featureSeed = seedState();
const spend = freeToSpend(featureSeed, '2026-12', featureToday);
const spendForecast = monthForecast(featureSeed, '2026-12', featureToday);
const calDec = monthCalendarEvents(featureSeed, '2026-12');
const renewals = upcomingAnnualRenewals(featureSeed, featureToday);
const trend2026 = yearTrend(featureSeed, 2026, featureToday);
const trendDec = trend2026.months.find((m) => m.month === '2026-12');
const decTotals = monthTotals(featureSeed, '2026-12');
const trendJan2027 = yearTrend(featureSeed, 2027, featureToday).months[0];
const splitSeed = seedState();
const splitGoal = splitSeed.goals.find((g) => g.title === 'Noodbuffer');
const splitPay = splitSeed.accounts.find((a) => a.type === 'betaal');
const splitSav = splitSeed.accounts.find((a) => a.type === 'spaar');
const splitExpenseBefore = monthTotals(splitSeed, '2026-12').expense;
const splitGoalBefore = splitGoal.current;
const splitPayBefore = splitPay.balance;
const splitSavBefore = splitSav.balance;
const splitPreview = previewIncomeSplit(2000, [
  { id: splitGoal.id, kind: 'goal', mode: 'pct', value: 10 },
  { id: splitSav.id, kind: 'savings', mode: 'eur', value: 250 }
]);
const splitApplied = applyIncomeSplit(splitSeed, {
  amount: 2000,
  pots: [
    { id: splitGoal.id, kind: 'goal', mode: 'pct', value: 10 },
    { id: splitSav.id, kind: 'savings', mode: 'eur', value: 250 }
  ]
});
const splitRound = normalize(JSON.parse(JSON.stringify(splitSeed)));
const splitNet = Math.max(0, Math.round((decTotals.income - decTotals.expense) * 100) / 100);
const overspentSeed = seedState();
const overspentPay = overspentSeed.accounts.find((a) => a.type === 'betaal');
overspentSeed.transactions.push({
  id: 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee',
  type: 'uitgave',
  amount: decTotals.income,
  categoryId: overspentSeed.categories.find((c) => c.kind === 'uitgave').id,
  category: 'Overig',
  description: 'Extra uitgave boven inkomen',
  date: '2026-12-19',
  recurrence: 'eenmalig',
  note: '',
  scope: 'prive',
  btwRate: 0,
  accountId: overspentPay.id
});
const overspentTotals = monthTotals(overspentSeed, '2026-12');
const resetPresetSeed = seedState();
const resetPresetGoal = resetPresetSeed.goals.find((g) => g.title === 'Noodbuffer');
const resetPresetSav = resetPresetSeed.accounts.find((a) => a.type === 'spaar');
applyIncomeSplit(resetPresetSeed, {
  amount: 2000,
  pots: [
    { id: resetPresetGoal.id, kind: 'goal', mode: 'pct', value: 10 },
    { id: resetPresetSav.id, kind: 'savings', mode: 'eur', value: 250 }
  ]
});
const resetPresetBefore = resetPresetSeed.settings.splitPreset;
resetPresetSeed.settings.splitPreset = null;
const resetPresetRound = normalize(JSON.parse(JSON.stringify(resetPresetSeed)));

checks.push(
  ['free to spend uses actual plus upcoming income and expenses', spend.income === spendForecast.totals.income + spendForecast.upIn && spend.expenses === Math.round((spendForecast.totals.expense + spendForecast.upOut) * 100) / 100],
  ['free to spend remaining weeks at least 1', spend.remainingWeeks >= 1 && remainingWeeksInMonth('2026-12', featureToday) === 2],
  ['free to spend weekly is free divided by remaining weeks', Math.abs(spend.weekly - Math.round((spend.free / spend.remainingWeeks) * 100) / 100) < 0.001],
  ['free to spend weekly average uses month weeks', Math.abs(spend.weeklyAverage - Math.round((spend.free / spend.monthWeeks) * 100) / 100) < 0.001],
  ['calendar december has booked rent and planned insurance', calDec.events.some((e) => e.name === 'Huur appartement' && e.status === 'geboekt' && e.date === '2026-12-01') && calDec.events.some((e) => e.name === 'Zorgverzekering' && e.status === 'gepland' && e.date === '2026-12-28')],
  ['calendar groups events by date', calDec.byDate['2026-12-01'] && calDec.byDate['2026-12-01'].length >= 2],
  ['annual renewals include yearly and quarterly posts', renewals.some((r) => r.name === 'Domein + hosting THP' && r.frequency === 'jaarlijks') && renewals.some((r) => r.name === 'Aansprakelijkheidsverzekering' && r.frequency === 'quarterly')],
  ['year trend december matches month totals', trendDec && trendDec.income === decTotals.income && trendDec.expense === decTotals.expense && trendDec.net === decTotals.net],
  ['year trend totals match month sums', Math.abs(trend2026.totalIn - trend2026.months.reduce((s, m) => s + m.income, 0)) < 0.001 && Math.abs(trend2026.net - (trend2026.totalIn - trend2026.totalOut)) < 0.001],
  ['year trend skips synthetic future january', trendJan2027.income === 0 && trendJan2027.expense === 0 && trendJan2027.rows === 0],
  ['year trend exposes average save rate and monthly average', Number.isFinite(trend2026.avgSaveRate) && Number.isFinite(trend2026.avgPerMonth)],
  ['split preview converts percent and euro pots', splitPreview.allocated === 450 && splitPreview.remaining === 1550 && splitPreview.pots[0].euro === 200],
  ['split apply credits goal without expense inflation', !!splitApplied && splitGoal.current === splitGoalBefore + 200 && monthTotals(splitSeed, '2026-12').expense === splitExpenseBefore],
  ['split apply transfers checking to savings', splitPay.balance === Math.round((splitPayBefore - 450) * 100) / 100 && splitSav.balance === Math.round((splitSavBefore + 250) * 100) / 100],
  ['split preset survives local normalize', splitRound.settings.splitPreset && splitRound.settings.splitPreset.amount === 2000 && splitRound.settings.splitPreset.pots.length === 2],
  ['suggested split amount uses month income minus expenses', suggestedSplitAmount(featureSeed, '2026-12') === splitNet && splitNet === Math.max(0, decTotals.net) && splitNet < decTotals.income],
  ['suggested split amount floors at 0 when expenses cover income', overspentTotals.income > 0 && overspentTotals.expense >= overspentTotals.income && suggestedSplitAmount(overspentSeed, '2026-12') === 0],
  ['resetting splitPreset stays empty after normalize', !!resetPresetBefore && resetPresetBefore.pots.length === 2 && resetPresetRound.settings.splitPreset == null]
);

const forecastToday = new Date('2026-12-20');
const forecastSeed = seedState();
const actual2026 = yearTrend(forecastSeed, 2026, { today: forecastToday, includeForecast: false });
const forecast2026 = yearTrend(forecastSeed, 2026, { today: forecastToday, includeForecast: true });
const actualDec = actual2026.months.find((m) => m.month === '2026-12');
const forecastDec = forecast2026.months.find((m) => m.month === '2026-12');
const actualNov = actual2026.months.find((m) => m.month === '2026-11');
const forecastNov = forecast2026.months.find((m) => m.month === '2026-11');
const decForecastLive = monthForecast(forecastSeed, '2026-12', forecastToday);
const bookedForecastSeed = seedState();
const bookedZorgTrend = bookedForecastSeed.recurring.find((r) => r.name === 'Zorgverzekering');
bookRecurringThisMonth(bookedForecastSeed, bookedZorgTrend, '2026-12');
const bookedForecastDec = yearTrend(bookedForecastSeed, 2026, { today: forecastToday, includeForecast: true }).months.find((m) => m.month === '2026-12');
const bookedActualDec = yearTrend(bookedForecastSeed, 2026, { today: forecastToday, includeForecast: false }).months.find((m) => m.month === '2026-12');
const novToday = new Date('2026-11-15');
const sameYearFuture = yearTrend(seedState(), 2026, { today: novToday, includeForecast: true });
const sameYearActual = yearTrend(seedState(), 2026, { today: novToday, includeForecast: false });
const decAsFuture = sameYearFuture.months.find((m) => m.month === '2026-12');
const decAsFutureActual = sameYearActual.months.find((m) => m.month === '2026-12');
const forecast2027Seed = seedState();
const forecast2027 = yearTrend(forecast2027Seed, 2027, { today: forecastToday, includeForecast: true });
const actual2027 = yearTrend(forecast2027Seed, 2027, { today: forecastToday, includeForecast: false });
const jan2027 = forecast2027.months.find((m) => m.month === '2027-01');
const mar2027 = forecast2027.months.find((m) => m.month === '2027-03');
const apr2027 = forecast2027.months.find((m) => m.month === '2027-04');
const feb2027 = forecast2027.months.find((m) => m.month === '2027-02');
const monthlyOut2027 = 1150 + 49 + 12.99 + 2.99 + 17.99 + 148.5;
const bookedJanSeed = seedState();
const janSalaryCat = bookedJanSeed.categories.find((c) => c.name === 'Salaris' && c.kind === 'inkomst');
saveTransaction(bookedJanSeed, {
  type: 'inkomst', amount: 3250, categoryId: janSalaryCat.id, category: 'Salaris',
  description: 'Salaris', date: '2027-01-01', recurrence: 'eenmalig', note: '',
  scope: 'prive', btwRate: 0, accountId: null,
  recurringId: bookedJanSeed.recurring.find((r) => r.name === 'Salaris').id
});
const janAfterBook = yearTrend(bookedJanSeed, 2027, { today: forecastToday, includeForecast: true }).months.find((m) => m.month === '2027-01');

checks.push(
  ['year trend actual mode stays without forecast', actual2026.includeForecast === false && actualDec.projectedIncome === 0 && actualDec.projectedExpense === 0 && actualDec.isForecast === false],
  ['year trend forecast december adds unbooked insurance once', forecastDec.actualExpense === actualDec.expense && Math.abs(forecastDec.projectedExpense - 148.5) < 0.001 && Math.abs(forecastDec.expense - (actualDec.expense + 148.5)) < 0.001],
  ['year trend forecast december matches month forecast totals', Math.abs(forecastDec.income - (decForecastLive.totals.income + decForecastLive.upIn)) < 0.001 && Math.abs(forecastDec.expense - (decForecastLive.totals.expense + decForecastLive.upOut)) < 0.001],
  ['year trend forecast december is partial', forecastDec.isForecast === true && forecastDec.forecastPartial === true && forecastDec.hasData === true],
  ['year trend past november stays actual without projection', forecastNov.income === actualNov.income && forecastNov.expense === actualNov.expense && forecastNov.projectedIncome === 0 && forecastNov.projectedExpense === 0 && forecastNov.isForecast === false],
  ['year trend booking insurance removes december projection', bookedForecastDec.projectedExpense === 0 && bookedForecastDec.expense === bookedActualDec.expense && bookedForecastDec.forecastPartial === false],
  ['year trend future december in same year uses stored plus planned posts', decAsFuture.actualIncome === decAsFutureActual.income && decAsFuture.projectedExpense >= 148.5 && decAsFuture.isForecast === true && decAsFuture.income >= decAsFutureActual.income],
  ['year trend actual 2027 stays empty without stored rows', actual2027.months.every((m) => m.income === 0 && m.expense === 0 && m.rows === 0)],
  ['year trend 2027 january keeps repeating posts in actual and adds only unbooked insurance', jan2027.actualIncome === 3250 && jan2027.projectedIncome === 0 && Math.abs(jan2027.actualExpense - 1277.97) < 0.001 && Math.abs(jan2027.projectedExpense - 148.5) < 0.001 && Math.abs(jan2027.expense - (1277.97 + 148.5)) < 0.001 && jan2027.isForecast === true],
  ['year trend 2027 march includes yearly domain hosting', Math.abs(mar2027.actualExpense - 1232.97) < 0.001 && Math.abs(mar2027.projectedExpense - (148.5 + 96)) < 0.001 && Math.abs(mar2027.expense - (monthlyOut2027 + 96)) < 0.001],
  ['year trend 2027 april includes quarterly insurance once', Math.abs(apr2027.actualExpense - 1277.97) < 0.001 && Math.abs(apr2027.projectedExpense - 148.5) < 0.001 && Math.abs(apr2027.expense - (monthlyOut2027 + 45)) < 0.001],
  ['year trend 2027 february skips quarterly and yearly posts', Math.abs(feb2027.actualExpense - 1232.97) < 0.001 && Math.abs(feb2027.projectedExpense - 148.5) < 0.001 && Math.abs(feb2027.expense - monthlyOut2027) < 0.001 && feb2027.projectedIncome === 0 && feb2027.actualIncome === 3250],
  ['year trend 2027 booked salary is not double counted', janAfterBook.actualIncome === 3250 && janAfterBook.projectedIncome === 0 && janAfterBook.income === 3250],
  ['year trend forecast kpis follow projected months', forecast2027.totalIncome === forecast2027.months.reduce((s, m) => s + m.income, 0) && forecast2027.activeMonths === 12 && Number.isFinite(forecast2027.avgPerMonth) && forecast2027.savingsRate === forecast2027.avgSaveRate],
  ['year trend keeps date argument compatible', yearTrend(forecastSeed, 2026, forecastToday).net === actual2026.net]
);

const alignToday = new Date('2026-12-20');
const alignState = emptyState();
alignState.month = '2026-12';
const alignSalaris = alignState.categories.find((c) => c.name === 'Salaris' && c.kind === 'inkomst');
const alignOverigInkomen = alignState.categories.find((c) => c.name === 'Overig inkomen' && c.kind === 'inkomst');
const alignWonen = alignState.categories.find((c) => c.name === 'Wonen' && c.kind === 'uitgave');
const alignVervoer = alignState.categories.find((c) => c.name === 'Vervoer' && c.kind === 'uitgave');
const alignOverig = alignState.categories.find((c) => c.name === 'Overig' && c.kind === 'uitgave');
saveTransaction(alignState, {
  type: 'inkomst', amount: 2800, categoryId: alignSalaris.id, category: 'Salaris',
  description: 'Werk', date: '2026-12-24', recurrence: 'maandelijks', note: '',
  scope: 'prive', btwRate: 0, accountId: null
});
saveTransaction(alignState, {
  type: 'inkomst', amount: 120, categoryId: alignOverigInkomen.id, category: 'Overig inkomen',
  description: 'Zorgtoeslag', date: '2026-12-20', recurrence: 'maandelijks', note: '',
  scope: 'prive', btwRate: 0, accountId: null
});
saveTransaction(alignState, {
  type: 'uitgave', amount: 145, categoryId: alignOverig.id, category: 'Overig',
  description: 'CZ Zorg', date: '2026-12-01', recurrence: 'maandelijks', note: '',
  scope: 'prive', btwRate: 0, accountId: null
});
saveTransaction(alignState, {
  type: 'uitgave', amount: 62, categoryId: alignVervoer.id, category: 'Vervoer',
  description: 'AllianzDirect', date: '2026-12-03', recurrence: 'maandelijks', note: '',
  scope: 'prive', btwRate: 0, accountId: null
});
saveRecurring(alignState, {
  name: 'Auto Tanken', amount: 80, type: 'uitgave', categoryId: alignVervoer.id, category: 'Vervoer',
  frequency: 'maandelijks', nextDate: '2027-01-10', scope: 'prive', btwRate: 0, active: true, note: ''
});
const alignDecTotals = monthTotals(alignState, '2026-12');
const alignDecActual = yearTrend(alignState, 2026, { today: alignToday, includeForecast: false }).months.find((m) => m.month === '2026-12');
const alignJanTotals = monthTotals(alignState, '2027-01');
const alignFebTotals = monthTotals(alignState, '2027-02');
const alignJanForecast = yearTrend(alignState, 2027, { today: alignToday, includeForecast: true }).months.find((m) => m.month === '2027-01');
const alignJanActual = yearTrend(alignState, 2027, { today: alignToday, includeForecast: false }).months.find((m) => m.month === '2027-01');
const alignFebActual = yearTrend(alignState, 2027, { today: alignToday, includeForecast: false }).months.find((m) => m.month === '2027-02');
const alignRepeatingCovered = ['Werk', 'Zorgtoeslag', 'CZ Zorg', 'AllianzDirect'].every((name) => alignJanTotals.rows.some((row) => row.description === name));
const alignHasAutoTankenTx = alignJanTotals.rows.some((row) => row.description === 'Auto Tanken');
const alignHasAutoTankenRec = alignState.recurring.some((rec) => rec.name === 'Auto Tanken');
const alignJanStoredOnly = alignJanActual.income === 0 && alignJanActual.expense === 0 && alignJanActual.rows === 0;
const alignFebStoredOnly = alignFebActual.income === 0 && alignFebActual.expense === 0 && alignFebActual.rows === 0;

checks.push(
  ['year trend actual current month still matches month totals', alignDecActual && alignDecActual.income === alignDecTotals.income && alignDecActual.expense === alignDecTotals.expense && alignDecActual.net === alignDecTotals.net],
  ['year trend actual future months include only stored transactions', alignJanStoredOnly && alignFebStoredOnly && alignRepeatingCovered && alignJanTotals.income === 2920 && alignJanTotals.expense === 207 && alignFebTotals.income === 2920 && alignFebTotals.expense === 207],
  ['year trend actual 2027 january skips repeating posts from earlier months', alignJanActual.income === 0 && alignJanActual.expense === 0 && !alignHasAutoTankenTx],
  ['year trend forecast 2027 does not double count repeating posts already in month totals', alignJanForecast.actualIncome === alignJanTotals.income && alignJanForecast.actualExpense === alignJanTotals.expense && alignJanForecast.projectedIncome === 0 && Math.abs(alignJanForecast.projectedExpense - 80) < 0.001],
  ['year trend forecast 2027 adds recurring-only Auto Tanken once', alignHasAutoTankenRec && Math.abs(alignJanForecast.income - alignJanTotals.income) < 0.001 && Math.abs(alignJanForecast.expense - (alignJanTotals.expense + 80)) < 0.001]
);

const expenseCatNames = (rows) => (rows || []).filter((c) => c.kind === 'uitgave').map((c) => c.name);
const incomeCatNames = (rows) => (rows || []).filter((c) => c.kind === 'inkomst').map((c) => c.name);
const budgetCatNames = (rows) => (rows || []).map((b) => b.category);

const unusedBudgets = emptyState();
unusedBudgets.demo = false;
syncBudgetRows(unusedBudgets);
const unusedVervoer = unusedBudgets.categories.find((c) => c.name === 'Vervoer' && c.kind === 'uitgave');
const unusedWonen = unusedBudgets.categories.find((c) => c.name === 'Wonen' && c.kind === 'uitgave');
removeCategory(unusedBudgets, unusedVervoer.id);
removeCategory(unusedBudgets, unusedWonen.id);
const unusedLocal = normalize(JSON.parse(JSON.stringify(unusedBudgets)));
const unusedPulledCats = rebuildCategories(unusedBudgets.transactions, unusedBudgets.recurring, unusedBudgets.budgets);
const unusedPulled = normalize({
  demo: false,
  categories: unusedPulledCats,
  budgets: unusedBudgets.budgets,
  transactions: unusedBudgets.transactions,
  recurring: unusedBudgets.recurring,
  accounts: unusedBudgets.accounts,
  goals: [],
  notes: []
});
const unusedBudgetsOnly = normalize({
  demo: false,
  budgets: unusedBudgets.budgets,
  transactions: [],
  recurring: [],
  accounts: unusedBudgets.accounts,
  goals: [],
  notes: []
});
const unusedAfterPush = { ...unusedPulled, categories: unusedPulled.categories.map((c) => ({ ...c })), budgets: unusedPulled.budgets.map((b) => ({ ...b })) };
syncBudgetRows(unusedAfterPush);

const usedDeleted = emptyState();
usedDeleted.demo = false;
syncBudgetRows(usedDeleted);
usedDeleted.transactions = [{
  id: '88888888-8888-4888-8888-888888888888',
  type: 'uitgave', amount: 1150, category: 'Wonen', description: 'Huur appartement',
  date: '2026-12-01', recurrence: 'eenmalig', note: '', scope: 'prive'
}];
usedDeleted.recurring = [{
  id: '99999999-9999-4999-8999-999999999999',
  name: 'Huur appartement', amount: 1150, type: 'uitgave', category: 'Wonen',
  frequency: 'maandelijks', nextDate: '2027-01-01', scope: 'prive', active: true
}];
const usedBudgets = usedDeleted.budgets.filter((b) => b.category !== 'Wonen' && b.category !== 'Vervoer');
const usedCats = rebuildCategories(usedDeleted.transactions, usedDeleted.recurring, usedBudgets);
const usedPulled = normalize({
  demo: false,
  categories: usedCats,
  budgets: usedBudgets,
  transactions: usedDeleted.transactions,
  recurring: usedDeleted.recurring,
  accounts: usedDeleted.accounts,
  goals: [],
  notes: []
});

const fallbackCats = rebuildCategories([], [], []);
const incomeOnlyPull = rebuildCategories(
  [{ type: 'inkomst', category: 'Salaris', amount: 10 }],
  [],
  unusedBudgets.budgets
);

checks.push(
  ['deleted unused Vervoer stays gone after local normalize', !expenseCatNames(unusedLocal.categories).includes('Vervoer') && !budgetCatNames(unusedLocal.budgets).includes('Vervoer')],
  ['deleted unused Wonen stays gone after local normalize', !expenseCatNames(unusedLocal.categories).includes('Wonen') && !budgetCatNames(unusedLocal.budgets).includes('Wonen')],
  ['rebuildCategories keeps remaining cloud budgets without restoring defaults', expenseCatNames(unusedPulledCats).includes('Boodschappen') && !expenseCatNames(unusedPulledCats).includes('Wonen') && !expenseCatNames(unusedPulledCats).includes('Vervoer')],
  ['pull roundtrip keeps deleted Wonen and Vervoer gone', !expenseCatNames(unusedPulled.categories).includes('Wonen') && !expenseCatNames(unusedPulled.categories).includes('Vervoer') && !budgetCatNames(unusedPulled.budgets).includes('Wonen') && !budgetCatNames(unusedPulled.budgets).includes('Vervoer')],
  ['normalize with stored budgets does not restore deleted defaults', !expenseCatNames(unusedBudgetsOnly.categories).includes('Wonen') && !expenseCatNames(unusedBudgetsOnly.categories).includes('Vervoer')],
  ['push after pull does not rewrite deleted budgets', !budgetCatNames(unusedAfterPush.budgets).includes('Wonen') && !budgetCatNames(unusedAfterPush.budgets).includes('Vervoer')],
  ['used Wonen category stays when txs and vaste lasten still refer to it', expenseCatNames(usedCats).includes('Wonen') && expenseCatNames(usedPulled.categories).includes('Wonen')],
  ['used Wonen does not restore other deleted defaults', !expenseCatNames(usedCats).includes('Vervoer') && !expenseCatNames(usedPulled.categories).includes('Vervoer')],
  ['empty cloud still falls back to default expense budgets', expenseCatNames(fallbackCats).includes('Wonen') && expenseCatNames(fallbackCats).includes('Vervoer') && expenseCatNames(fallbackCats).includes('Overig')],
  ['income defaults stay available after budget pull', incomeCatNames(unusedPulled.categories).includes('Salaris') && incomeCatNames(incomeOnlyPull).includes('Freelance') && incomeCatNames(incomeOnlyPull).includes('Salaris')]
);

const hiddenSeed = seedState();
hiddenSeed.demo = false;
const hiddenFreelance = hiddenSeed.categories.find((c) => c.name === 'Freelance' && c.kind === 'inkomst');
const hiddenWonen = hiddenSeed.categories.find((c) => c.name === 'Wonen' && c.kind === 'uitgave');
const hiddenFreelanceUsed = hiddenSeed.transactions.some((t) => t.category === 'Freelance');
const hiddenWonenUsed = hiddenSeed.transactions.some((t) => t.category === 'Wonen');
removeCategory(hiddenSeed, hiddenFreelance.id);
removeCategory(hiddenSeed, hiddenWonen.id);
const hiddenAfterDelete = hiddenSeed.settings.hiddenCategories || [];
const hiddenHasFreelance = hiddenAfterDelete.some((c) => c.name === 'Freelance' && c.kind === 'inkomst');
const hiddenHasWonen = hiddenAfterDelete.some((c) => c.name === 'Wonen' && c.kind === 'uitgave');
const hiddenCatsAfterDelete = hiddenSeed.categories.map((c) => ({ name: c.name, kind: c.kind }));
const hiddenBudgetsAfterDelete = hiddenSeed.budgets.map((b) => b.category);
removeCategory(hiddenSeed, hiddenSeed.categories.find((c) => c.name === 'Salaris' && c.kind === 'inkomst').id);
hiddenSeed.settings.hiddenCategories.push({ name: 'freelance', kind: 'inkomst' });
const hiddenNormalized = normalize(JSON.parse(JSON.stringify(hiddenSeed)));
const hiddenFreelanceCount = (hiddenNormalized.settings.hiddenCategories || []).filter((c) => String(c.name).toLowerCase() === 'freelance' && c.kind === 'inkomst').length;
const hiddenRebuilt = rebuildCategories(
  hiddenSeed.transactions,
  hiddenSeed.recurring,
  hiddenSeed.budgets,
  hiddenSeed.settings.hiddenCategories
);
const hiddenPullBudgets = [
  ...hiddenSeed.budgets,
  { id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', category: 'Wonen', scope: 'prive', monthly_limit: 1250, monthlyLimit: 1250 }
];
const hiddenPullCats = rebuildCategories(
  hiddenSeed.transactions,
  hiddenSeed.recurring,
  hiddenPullBudgets,
  hiddenSeed.settings.hiddenCategories
);
const hiddenPulled = normalize({
  demo: false,
  categories: hiddenPullCats,
  budgets: hiddenPullBudgets,
  transactions: hiddenSeed.transactions,
  recurring: hiddenSeed.recurring,
  accounts: hiddenSeed.accounts,
  settings: { hiddenCategories: hiddenSeed.settings.hiddenCategories },
  goals: [],
  notes: []
});
unhideCategory(hiddenSeed, 'freelance', 'inkomst');
hiddenSeed.categories.push({
  id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
  name: 'Freelance', kind: 'inkomst', budget: 0, monthlyLimit: 0, scope: 'prive'
});
const hiddenAfterReadd = hiddenSeed.settings.hiddenCategories || [];

checks.push(
  ['deleting Freelance records hiddenCategories', hiddenFreelanceUsed && hiddenHasFreelance && !incomeCatNames(hiddenCatsAfterDelete).includes('Freelance')],
  ['deleting used Wonen records hiddenCategories and drops its budget', hiddenWonenUsed && hiddenHasWonen && !expenseCatNames(hiddenCatsAfterDelete).includes('Wonen') && !hiddenBudgetsAfterDelete.includes('Wonen') && !expenseCatNames(hiddenNormalized.categories).includes('Wonen') && !budgetCatNames(hiddenNormalized.budgets).includes('Wonen')],
  ['hiddenCategories normalize deduplicates name and kind case-insensitively', hiddenFreelanceCount === 1],
  ['rebuildCategories does not restore hidden Freelance or Wonen', !incomeCatNames(hiddenRebuilt).includes('Freelance') && !expenseCatNames(hiddenRebuilt).includes('Wonen') && incomeCatNames(hiddenRebuilt).includes('THP')],
  ['cloud pull keeps hidden categories gone even if leftover budgets or transactions mention them', !incomeCatNames(hiddenPulled.categories).includes('Freelance') && !expenseCatNames(hiddenPulled.categories).includes('Wonen') && !budgetCatNames(hiddenPulled.budgets).includes('Wonen')],
  ['re-adding Freelance clears it from hiddenCategories', !hiddenAfterReadd.some((c) => String(c.name).toLowerCase() === 'freelance' && c.kind === 'inkomst') && hiddenAfterReadd.some((c) => c.name === 'Wonen' && c.kind === 'uitgave')]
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
