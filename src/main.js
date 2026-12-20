import './styles.css';
import './tiles.css';
import { clamp, esc, euro, euroSigned, formatDate, formatStamp, isoDate, monthLabel, parseAmount, pct, quarterLabel, quarterOf, setDisplayCurrency, shiftMonth, shiftQuarter, uid } from './format.js';
import {
  ACCOUNT_TYPES, RECUR, accountById, applyIncomeSplit, bookRecurringThisMonth, unbookRecurringThisMonth,
  budgetSummary, categoryById, categoryMonthlyLimit, categoryReservedMonthly, defaultAccountId, depositToGoal, download, emptyState,
  exportBudgetCSV, exportCSV, exportGoalsCSV, exportJSON, freeToSpend, goalCategoryOptions, goalRemaining, hasMonthlyLimit,
  importBudgetCSV, importGoalsCSV, importTxCSV, loadState, localHasFinanceData, looksLikeBudgetCSV, looksLikeGoalsCSV, looksLikeTxCSV,
  monthCalendarEvents, monthForecast, monthTotals, monthlyEquivalent, netWorth, normalize, normalizeTxType,
  periodTransactions, previewIncomeSplit, recurLabel, recurringBookedInMonth, recurringBudgetImpact, recurringTotals, removeTransaction,
  similarRecurring, storedOutsidePeriod, storedTransactions, suggestedSplitAmount, totalsFromRows, upcomingAnnualRenewals, yearTrend,
  saveRecurring, saveState, saveTransaction,
  scopedState, seedState, setCategoryLimit, removeCategory, removeRecurring, syncBudgetRows, syncRepeatingTransactions,
  unhideCategory
} from './store.js';
import {
  getSyncState, initSync, markPendingUpload, onSync, pullState, pushState, schedulePush,
  signInWithPassword, signOutCloud
} from './sync.js';
import { closeSheet, openSheet, toast, ui } from './ui.js';

const TABS = [
  { id: 'overzicht', label: 'Overzicht', icon: 'home' },
  { id: 'transacties', label: 'Transacties', icon: 'list' },
  { id: 'budget', label: 'Budget', icon: 'budget' },
  { id: 'doelen', label: 'Doelen', icon: 'goal' },
  { id: 'notes', label: 'Notes', icon: 'note' }
];
const ROUTES = TABS.map((t) => t.id);

const ICONS = {
  home: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 11.5 12 4l8 7.5"/><path d="M6.5 10.5V20h11V10.5"/></svg>',
  list: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M8 7h12M8 12h12M8 17h12"/><path d="M4 7h.01M4 12h.01M4 17h.01"/></svg>',
  budget: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3.5" y="5" width="17" height="14" rx="2"/><path d="M3.5 10h17M8 15h3"/></svg>',
  goal: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/></svg>',
  note: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M7 4h8l4 4v12H7z"/><path d="M15 4v4h4M9 12h6M9 16h4"/></svg>',
  plus: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 5v14M5 12h14"/></svg>',
  chevL: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M15 5 8 12l7 7"/></svg>',
  chevR: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="m9 5 7 7-7 7"/></svg>',
  trash: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16"/><path d="M9 7V5h6v2"/><path d="M7 7l1 13h8l1-13"/><path d="M10 11v6M14 11v6"/></svg>'
};

function delSmBtn(id) {
  return `<button class="btn btn-del-sm" type="button" data-del-cat="${esc(id)}">${ICONS.trash}<span>Verwijder</span></button>`;
}

function delBlockBtn(attr, id) {
  return `<button class="btn btn-del btn-block" type="button" ${attr}="${esc(id)}">${ICONS.trash}<span>Verwijderen</span></button>`;
}

function settingsCategoryRows() {
  return state.categories.map((c) => `<div class="li"><span class="li-tx"><b>${esc(c.name)}</b><small>${c.kind === 'inkomst' ? 'Inkomst' : 'Uitgave'}${c.kind === 'uitgave' ? ' · ' + (hasMonthlyLimit(c) ? esc(euro(categoryMonthlyLimit(c))) : 'Geen limiet') : ''}</small></span>
      ${delSmBtn(c.id)}</div>`).join('');
}

let state = loadState();
setDisplayCurrency(state.settings.currency || 'EUR');
let route = 'overzicht';
let overviewTab = 'overzicht';
let budgetTab = 'budget';
let trendYear = Number(String(state.month || '').slice(0, 4)) || new Date().getFullYear();
let trendYearManual = false;
let trendsMode = 'actual';
let calDay = '';
let txQuery = '';
let txType = 'alles';
let txCat = 'alles';
let txPeriod = 'maand';
let txYear = quarterOf(state.month).year;
let txQuarter = quarterOf(state.month).quarter;
let txCatFromBudget = false;
let noteQuery = '';
let noteTag = 'alles';
let goalCat = 'alles';

const app = document.getElementById('app');
const tabbar = document.getElementById('tabbar');
const syncBadge = document.getElementById('syncBadge');
const loginBtn = document.getElementById('loginBtn');
const cloudBanner = document.getElementById('cloudBanner');

function persist() {
  syncRepeatingTransactions(state);
  syncBudgetRows(state);
  setDisplayCurrency(state.settings.currency || 'EUR');
  saveState(state);
  schedulePush(state);
}
function viewState() { return scopedState(state); }
function cats(kind) { return viewState().categories.filter((c) => !kind || c.kind === kind); }
function catName(id, fallback) {
  const c = categoryById(state, id);
  return c ? c.name : (fallback || 'Onbekend');
}
function resetTxFilters() {
  txQuery = '';
  txType = 'alles';
  txCat = 'alles';
  txCatFromBudget = false;
}
function txFiltersActive() {
  return txType !== 'alles' || txCat !== 'alles' || !!txQuery.trim();
}
function isIncomeTx(tx) {
  return normalizeTxType(tx && tx.type) === 'inkomst';
}
function yearFromMonth(month = state.month) {
  return Number(String(month || '').slice(0, 4)) || new Date().getFullYear();
}

function syncTrendYearFromMonth() {
  if (trendYearManual) return;
  trendYear = yearFromMonth();
}

function setMonth(key) {
  state.month = key;
  trendYearManual = false;
  syncTrendYearFromMonth();
  persist();
  render();
}

function monthBar() {
  return `<div class="monthbar">
    <button class="icon-btn" type="button" data-month="-1" aria-label="Vorige maand">${ICONS.chevL}</button>
    <b>${esc(monthLabel(state.month))}</b>
    <button class="icon-btn" type="button" data-month="1" aria-label="Volgende maand">${ICONS.chevR}</button>
  </div>`;
}

function renderChrome() {
  const sync = getSyncState();
  syncBadge.textContent = sync.status === 'bezig' ? 'Sync…' : sync.badge;
  syncBadge.classList.toggle('cloud', !!sync.user);
  syncBadge.classList.toggle('busy', sync.status === 'bezig');
  loginBtn.hidden = !!sync.user;
  loginBtn.textContent = 'Inloggen';
  renderCloudBanner();
}

function renderCloudBanner() {
  if (!cloudBanner) return;
  const sync = getSyncState();
  if (sync.user && sync.pendingUpload) {
    cloudBanner.hidden = false;
    cloudBanner.innerHTML = `<div><b>Lokale data staat nog niet in de cloud</b><span>Je THP-account is leeg. Upload je lokale administratie in één tik.</span></div>
      <button class="btn btn-primary btn-sm" type="button" data-act="upload-local">Lokale data uploaden naar cloud</button>`;
  } else {
    cloudBanner.hidden = true;
    cloudBanner.innerHTML = '';
  }
}

function hitChev() {
  return '<span class="hit-chev" aria-hidden="true">›</span>';
}

function kpiHero({ eyebrow, amount, context, cells, gridClass, hit }) {
  const head = `
    <span class="eyebrow">${esc(eyebrow)}</span>
    <strong class="amt">${amount}</strong>
    ${context ? `<p>${context}</p>` : ''}
  `;
  const headHtml = hit
    ? `<button class="kpi-hero__hit" type="button" data-ov-go="${esc(hit.go)}" aria-label="${esc(hit.label || eyebrow)}">${head}${hitChev()}</button>`
    : head;
  const cellHtml = cells && cells.length
    ? `<div class="kpi-hero__grid ${gridClass || ''}">${cells.map((c) => {
      const inner = `<span>${esc(c.label)}</span><b class="amt">${c.value}</b>`;
      return c.go
        ? `<button class="kpi-hero__cell" type="button" data-ov-go="${esc(c.go)}">${inner}</button>`
        : `<div class="kpi-hero__cell">${inner}</div>`;
    }).join('')}</div>`
    : '';
  return `<div class="card kpi-hero${hit ? ' kpi-hero--nav' : ''}">${headHtml}${cellHtml}</div>`;
}

function renderTabs() {
  tabbar.innerHTML = TABS.map((t) => {
    const active = route === t.id;
    return `<a href="#/${t.id}" class="${active ? 'active' : ''}" data-tab="${t.id}">${ICONS[t.icon]}<span>${t.label}</span></a>`;
  }).join('');
}

function overviewSeg(active) {
  return `<div class="seg seg-3" style="margin-bottom:12px">
      <button type="button" class="${active === 'overzicht' ? 'on' : ''}" data-ovtab="overzicht">Overzicht</button>
      <button type="button" class="${active === 'trends' ? 'on' : ''}" data-ovtab="trends">Trends</button>
      <button type="button" class="${active === 'vermogen' ? 'on' : ''}" data-ovtab="vermogen">Vermogen</button>
    </div>`;
}

function budgetSeg(active) {
  return `<div class="seg seg-3" style="margin-bottom:12px">
      <button type="button" class="${active === 'budget' ? 'on' : ''}" data-budtab="budget">Budget</button>
      <button type="button" class="${active === 'vast' ? 'on' : ''}" data-budtab="vast">Vaste lasten</button>
      <button type="button" class="${active === 'kalender' ? 'on' : ''}" data-budtab="kalender">Kalender</button>
    </div>`;
}

function yearBar(year) {
  return `<div class="monthbar">
    <button class="icon-btn" type="button" data-trend-year="-1" aria-label="Vorig jaar">${ICONS.chevL}</button>
    <b>${esc(String(year))}</b>
    <button class="icon-btn" type="button" data-trend-year="1" aria-label="Volgend jaar">${ICONS.chevR}</button>
  </div>`;
}

function render() {
  renderChrome();
  renderTabs();
  const view = ({ overzicht: viewOverview, transacties: viewTx, budget: viewBudget, doelen: viewGoals, notes: viewNotes })[route] || viewOverview;
  app.innerHTML = `<div class="page">${view()}</div>`;
}

function viewOverview() {
  if (overviewTab === 'vermogen') return viewWealth();
  if (overviewTab === 'trends') return viewTrends();
  const t = monthTotals(state);
  const save = t.income ? Math.round((t.net / t.income) * 100) : 0;
  const expenseCats = cats('uitgave');
  const budget = budgetSummary(state);
  const budgetTotal = budget.limitTotal;
  const budgetUsed = budget.spentLimited;
  const budgetPct = budget.usedPct;
  const maxFlow = Math.max(t.income, t.expense, 1);
  const breakdown = expenseCats
    .map((c) => ({ ...c, spent: t.byCat[c.id] || 0 }))
    .filter((c) => c.spent > 0)
    .sort((a, b) => b.spent - a.spent);
  if (budget.unknownSpent > 0) {
    breakdown.push({ id: '', name: 'Overig / onbekende categorie', spent: budget.unknownSpent });
  }
  const recent = t.rows.slice(0, 5);
  const allTxCount = storedTransactions(state).length;
  const goals = viewState().goals.filter((g) => !g.completed).slice(0, 3);
  const forecast = monthForecast(state);
  const spend = freeToSpend(state);

  return `
    <p class="eyebrow">Financiën</p>
    <div class="hub-head"><div><h1 class="h1">Overzicht</h1></div></div>
    ${overviewSeg('overzicht')}
    ${monthBar()}
    ${kpiHero({
      eyebrow: 'Netto cashflow',
      amount: esc(euro(t.net)),
      context: esc(monthLabel(state.month)) + ' · inkomsten min uitgaven',
      gridClass: 'kpi-hero__grid--4',
      hit: { go: 'tx', label: 'Netto cashflow, bekijk transacties van deze maand' },
      cells: [
        { label: 'Inkomsten', value: esc(euro(t.income)), go: 'tx-in' },
        { label: 'Uitgaven', value: esc(euro(t.expense)), go: 'tx-out' },
        { label: 'Spaarquote', value: save + '%', go: 'doelen' },
        { label: 'Budget', value: budgetTotal ? budgetPct + '%' : (budget.unlimitedCount ? 'Volgen' : '—'), go: 'budget' }
      ]
    })}
    <div class="act-row">
      <button class="btn btn-primary" type="button" data-act="new-tx">${ICONS.plus} Nieuwe transactie</button>
      <button class="btn btn-outline" type="button" data-act="split-income">Inkomen verdelen</button>
    </div>
    <button class="card kpi-wide hit-card spend-card" type="button" data-ov-go="budget">
      <span class="hit-card__top"><span class="eyebrow">Vrij besteedbaar</span>${hitChev()}</span>
      <strong>${esc(euro(spend.free))}</strong>
      <p class="spend-week amt">${esc(euro(spend.weekly))} / week · gem. ${esc(euro(spend.weeklyAverage))} / week</p>
      <p>Inkomsten ${esc(euro(spend.income))} − vaste & variabele uitgaven ${esc(euro(spend.expenses))}${spend.reserved ? ' · waarvan ' + esc(euro(spend.reserved)) + ' gestort in doelen' : ''}</p>
    </button>
    <p class="sec">Budget</p>
    <button class="card kpi-wide hit-card ${budget.over ? 'stat alert' : ''}" type="button" data-ov-go="budget">
      <span class="hit-card__top"><span class="eyebrow">${budget.limitTotal ? 'Gelimiteerde budgetten' : 'Budgettracking'}</span>${hitChev()}</span>
      <strong>${budget.limitTotal ? esc(euro(budget.spentLimited)) + ' <span style="font-size:18px;opacity:.7">/ ' + esc(euro(budget.limitTotal, 0)) + '</span>' : esc(euro(t.expense))}</strong>
      <p>${budget.over ? 'Over budget · ' : ''}${budget.limitTotal ? esc(euro(Math.abs(budget.remaining))) + (budget.remaining >= 0 ? ' resterend' : ' te veel') + ' · ' + budget.usedPct + '% van de limiet' : 'Geen maandlimiet ingesteld'}${budget.unlimitedCount ? ' · ' + budget.unlimitedCount + ' zonder limiet · ' + esc(euro(budget.spentUnlimited)) + ' gevolgd' : ''}${budget.overCount ? ' · ' + budget.overCount + ' overschreden' : ''}</p>
      ${budget.limitTotal ? `<div class="bar ${budget.over ? 'over' : ''}"><i style="width:${clamp(budget.usedPct, 0, 100)}%"></i></div>` : ''}
    </button>
    <p class="sec">Maandprognose</p>
    <button class="card kpi-wide hit-card" type="button" data-ov-go="kalender">
      <span class="hit-card__top"><span class="eyebrow">Verwacht netto</span>${hitChev()}</span>
      <strong>${esc(euro(forecast.expectedNet))}</strong>
      <p>Nu ${esc(euro(t.net))} · nog ${esc(euro(forecast.upIn))} in · ${esc(euro(forecast.upOut))} vaste lasten · ${esc(euro(forecast.remainingBudget))} budget over${forecast.unlimitedSpent ? ' · ' + esc(euro(forecast.unlimitedSpent)) + ' zonder limiet' : ''} · tik voor de afschrijfkalender</p>
    </button>
    ${forecast.upcoming.length ? `<div class="list">${forecast.upcoming.slice(0, 5).map((r) => `<button class="li" type="button" data-ov-go="kalender"><span class="li-ic">${r.type === 'inkomst' ? '+' : '−'}</span><span class="li-tx"><b>${esc(r.name)}</b><small>${esc(formatDate(r.occurrenceDate))}</small></span><span class="li-meta">${esc(euroSigned(r.amount, r.type))}</span>${hitChev()}</button>`).join('')}</div>` : ''}
    <p class="sec">Cashflow</p>
    <div class="card cash">
      <button class="cash-row" type="button" data-ov-go="tx-in"><span>Inkomsten</span><div class="cash-track"><i style="width:${(t.income / maxFlow) * 100}%"></i></div><b>${esc(euro(t.income))}</b>${hitChev()}</button>
      <button class="cash-row" type="button" data-ov-go="tx-out"><span>Uitgaven</span><div class="cash-track out"><i style="width:${(t.expense / maxFlow) * 100}%"></i></div><b>${esc(euro(t.expense))}</b>${hitChev()}</button>
    </div>
    <p class="sec">Uitgaven per categorie</p>
    <div class="card break">
      ${breakdown.length ? breakdown.map((c) => {
        const p = pct(c.spent, t.expense);
        const catAttr = c.id ? ` data-budget-tx="${esc(c.id)}"` : ' data-goto-all-tx="1"';
        return `<button class="break-row" type="button"${catAttr}><div class="break-top"><b>${esc(c.name)}</b><span>${esc(euro(c.spent))}${hitChev()}</span></div><div class="bar"><i style="width:${p}%"></i></div></button>`;
      }).join('') : '<div class="break-row mute">Nog geen uitgaven in deze maand.</div>'}
    </div>
    <p class="sec">Recente transacties</p>
    ${recent.length ? `<div class="list">${recent.map((tx) => txRow(tx, { showDate: true })).join('')}</div>` : empty('Nog geen transacties', 'Voeg je eerste inkomst of uitgave toe.', 'new-tx', 'Nieuwe transactie')}
    ${allTxCount ? `<button class="btn btn-outline btn-block" type="button" data-goto-all-tx="1">Bekijk alle transacties (${allTxCount})</button>` : ''}
    <p class="sec">Actieve doelen</p>
    ${goals.length ? goals.map((g) => goalCard(g, { overview: true })).join('') : empty('Geen actieve doelen', 'Maak een spaardoel aan onder Doelen.', 'new-goal', 'Nieuw doel')}
  `;
}

function trendModeBar(active) {
  return `<div class="seg trend-mode" role="tablist" aria-label="Trendsmodus">
    <button type="button" role="tab" aria-selected="${active === 'actual'}" class="${active === 'actual' ? 'on' : ''}" data-trends-mode="actual">Echt</button>
    <button type="button" role="tab" aria-selected="${active === 'forecast'}" class="${active === 'forecast' ? 'on' : ''}" data-trends-mode="forecast">Prognose</button>
  </div>`;
}

function trendNetPoints(trend, padL, slot, zeroY, innerH, max, keep) {
  const pts = [];
  trend.months.forEach((m, i) => {
    if (keep && !keep(m, i)) return;
    const x = padL + i * slot + slot / 2;
    const y = zeroY - (Math.max(m.net, 0) / max) * innerH;
    pts.push(x + ',' + y);
  });
  return pts.join(' ');
}

function trendChart(trend) {
  const w = 360;
  const h = 188;
  const padL = 8;
  const padR = 8;
  const padT = 16;
  const padB = 28;
  const innerW = w - padL - padR;
  const innerH = h - padT - padB;
  const max = Math.max(1, ...trend.months.map((m) => Math.max(m.income, m.expense, Math.abs(m.net))));
  const slot = innerW / 12;
  const barW = Math.max(5, slot * 0.28);
  const zeroY = padT + innerH;
  const bars = trend.months.map((m, i) => {
    const x = padL + i * slot;
    const inH = (m.income / max) * innerH;
    const outH = (m.expense / max) * innerH;
    const netY = zeroY - (Math.max(0, m.net) / max) * innerH;
    const forecastClass = m.isForecast ? (m.forecastPartial ? ' is-partial' : ' is-forecast') : '';
    return `<g class="trend-col${forecastClass}" data-trend-month="${esc(m.month)}" role="button" tabindex="0">
      <rect class="trend-hit" x="${x}" y="${padT}" width="${slot}" height="${innerH + padB}" fill="transparent"></rect>
      <rect class="trend-in" x="${x + slot * 0.16}" y="${zeroY - inH}" width="${barW}" height="${Math.max(inH, m.income ? 1.5 : 0)}" rx="2"></rect>
      <rect class="trend-out" x="${x + slot * 0.52}" y="${zeroY - outH}" width="${barW}" height="${Math.max(outH, m.expense ? 1.5 : 0)}" rx="2"></rect>
      <circle class="trend-net" cx="${x + slot / 2}" cy="${m.income || m.expense ? netY : zeroY}" r="2.4"></circle>
      <text class="trend-lab" x="${x + slot / 2}" y="${h - 8}" text-anchor="middle">${esc(m.label)}</text>
    </g>`;
  }).join('');
  const actualPts = trendNetPoints(trend, padL, slot, zeroY, innerH, max, (m) => !m.isForecast);
  const forecastPts = trendNetPoints(trend, padL, slot, zeroY, innerH, max, (m, i) => m.isForecast || (i < 11 && trend.months[i + 1] && trend.months[i + 1].isForecast));
  return `<svg class="trend-chart" viewBox="0 0 ${w} ${h}" role="img" aria-label="Inkomsten en uitgaven per maand in ${trend.year}">
    <line class="trend-axis" x1="${padL}" y1="${zeroY}" x2="${w - padR}" y2="${zeroY}"></line>
    ${actualPts ? `<polyline class="trend-line" fill="none" points="${actualPts}"></polyline>` : ''}
    ${forecastPts ? `<polyline class="trend-line trend-line--forecast" fill="none" points="${forecastPts}"></polyline>` : ''}
    ${bars}
  </svg>`;
}

function viewTrends() {
  syncTrendYearFromMonth();
  const year = trendYear || yearFromMonth();
  const forecast = trendsMode === 'forecast';
  const trend = yearTrend(state, year, { includeForecast: forecast });
  const currentYear = new Date().getFullYear();
  const futureYear = year > currentYear;
  const heroEyebrow = forecast ? 'Verwacht netto' : 'Netto gespaard';
  const heroContext = forecast
    ? (futureYear
      ? year + ' · prognose o.b.v. vaste inkomsten en uitgaven'
      : year + ' · echte transacties + aankomende vaste posten')
    : year + ' · echte transacties, zonder toekomstprojectie';
  const avgHint = forecast
    ? 'Gemiddelde per maand met echte of verwachte bedragen.'
    : 'Gemiddelde per maand met echte transacties.';
  return `
    <p class="eyebrow">Jaaroverzicht</p>
    <div class="hub-head"><div><h1 class="h1">Trends</h1></div></div>
    ${overviewSeg('trends')}
    ${yearBar(year)}
    ${trendModeBar(trendsMode)}
    ${kpiHero({
      eyebrow: heroEyebrow,
      amount: esc(euro(trend.net)),
      context: heroContext,
      gridClass: 'kpi-hero__grid--4',
      cells: [
        { label: 'Totaal in', value: esc(euro(trend.totalIn)) },
        { label: 'Totaal uit', value: esc(euro(trend.totalOut)) },
        { label: 'Spaarquote', value: trend.avgSaveRate + '%' },
        { label: 'Gem. / maand', value: esc(euro(trend.avgPerMonth)) }
      ]
    })}
    <p class="trend-avg-hint">${esc(avgHint)}</p>
    <div class="card trend-card">
      <div class="trend-legend">
        <span><i class="in"></i>Inkomsten</span>
        <span><i class="out"></i>Uitgaven</span>
        <span><i class="net"></i>Netto</span>
        ${forecast ? '<span><i class="forecast"></i>Prognose</span>' : ''}
      </div>
      ${trendChart(trend)}
      ${forecast ? '<p class="trend-forecast-note">Lichtere balken en de stippellijn zijn prognose: echte boekingen plus nog niet geboekte vaste posten.</p>' : ''}
    </div>
    <p class="sec">Per maand</p>
    <div class="list">${trend.months.map((m) => {
      const pill = forecast && m.isForecast
        ? `<span class="trend-pill">${m.forecastPartial ? 'Deels prognose' : 'Prognose'}</span>`
        : '';
      return `<button class="li trend-row" type="button" data-trend-month="${esc(m.month)}">
      <span class="li-tx"><b class="trend-month-name"><span>${esc(monthLabel(m.month))}</span>${pill}</b><small>In ${esc(euro(m.income))} · uit ${esc(euro(m.expense))} · ${m.saveRate}%</small></span>
      <span class="li-meta">${esc(euro(m.net))}</span>${hitChev()}
    </button>`;
    }).join('')}</div>
  `;
}

function monthGridDays(month) {
  const [y, m] = String(month).split('-').map(Number);
  const first = new Date(y, m - 1, 1);
  const last = new Date(y, m, 0).getDate();
  const pad = (first.getDay() + 6) % 7;
  const cells = [];
  for (let i = 0; i < pad; i++) cells.push('');
  for (let d = 1; d <= last; d++) cells.push(month + '-' + String(d).padStart(2, '0'));
  while (cells.length % 7) cells.push('');
  return cells;
}

function viewCalendar() {
  const cal = monthCalendarEvents(state);
  const renewals = upcomingAnnualRenewals(state);
  const days = calDay ? cal.events.filter((e) => e.date === calDay) : cal.events;
  const groups = [];
  for (const event of days) {
    const last = groups[groups.length - 1];
    if (!last || last.date !== event.date) groups.push({ date: event.date, rows: [event] });
    else last.rows.push(event);
  }
  return `
    <p class="eyebrow">Afschrijvingen</p>
    <div class="hub-head"><div><h1 class="h1">Kalender</h1></div></div>
    ${budgetSeg('kalender')}
    ${monthBar()}
    <div class="card cal-card">
      <div class="cal-dow">${['ma', 'di', 'wo', 'do', 'vr', 'za', 'zo'].map((d) => `<span>${d}</span>`).join('')}</div>
      <div class="cal-grid">${monthGridDays(state.month).map((date) => {
        if (!date) return '<span class="cal-day is-empty"></span>';
        const hits = cal.byDate[date] || [];
        const on = calDay === date;
        const today = date === isoDate(new Date());
        return `<button class="cal-day ${on ? 'on' : ''} ${today ? 'today' : ''} ${hits.length ? 'has' : ''}" type="button" data-cal-day="${esc(date)}" aria-label="${esc(formatDate(date))}${hits.length ? ', ' + hits.length + ' posten' : ''}">
          <b>${Number(date.slice(8, 10))}</b>
          <span class="cal-dots">${hits.slice(0, 3).map((e) => `<i class="${e.type === 'inkomst' ? 'in' : 'out'}"></i>`).join('')}</span>
        </button>`;
      }).join('')}</div>
    </div>
    ${calDay ? `<div class="chips" style="margin:10px 0"><button class="chip on" type="button" data-cal-day="">${esc(formatDate(calDay))} ×</button></div>` : ''}
    <p class="sec">Dag-tijdlijn</p>
    ${groups.length ? groups.map((g) => `<section class="tx-group" id="cal-${esc(g.date)}">
      <div class="tx-group__head"><b>${esc(formatDate(g.date))}</b><span>${g.rows.length} ${g.rows.length === 1 ? 'post' : 'posten'}</span></div>
      <div class="list">${g.rows.map((e) => `<button class="li" type="button" data-cal-event="${esc(e.id)}">
        <span class="li-ic">${e.type === 'inkomst' ? '+' : '−'}</span>
        <span class="li-tx"><b>${esc(e.name)}</b>
          <span class="tx-badges">
            <span class="badge soft">${esc(e.category)}</span>
            <span class="badge">${esc(recurLabel(e.frequency))}</span>
            <span class="badge ${e.status === 'geboekt' ? 'solid' : ''}">${e.status === 'geboekt' ? 'Geboekt' : 'Gepland'}</span>
          </span>
        </span>
        <span class="li-meta">${esc(euroSigned(e.amount, e.type))}</span>
      </button>`).join('')}</div>
    </section>`).join('') : empty('Geen vaste posten', calDay ? 'Op deze dag staan geen afschrijvingen of inkomsten.' : 'Er staan deze maand geen vaste lasten of inkomsten in de kalender.')}
    <p class="sec">Jaarlijkse & kwartaalverlengingen</p>
    ${renewals.length ? `<div class="list">${renewals.map((r) => `<button class="li" type="button" data-edit-rec="${esc(r.recurringId)}">
      <span class="li-ic">${r.type === 'inkomst' ? '+' : '−'}</span>
      <span class="li-tx"><b>${esc(r.name)}</b>
        <span class="tx-badges"><span class="badge soft">${esc(r.category)}</span><span class="badge">${esc(recurLabel(r.frequency))}</span><span class="badge soft">${esc(formatDate(r.date))}</span></span>
      </span>
      <span class="li-meta">${esc(euroSigned(r.amount, r.type))}</span>
    </button>`).join('')}</div>` : '<div class="card" style="padding:16px"><p class="mute" style="margin:0">Geen jaarlijkse of kwartaalposten in de komende 12 maanden.</p></div>'}
  `;
}

function viewWealth() {
  const w = netWorth(state);
  return `
    <p class="eyebrow">Rekeningen</p>
    <div class="hub-head"><div><h1 class="h1">Vermogen</h1></div>
      <button class="btn btn-primary btn-sm" type="button" data-act="new-acc">${ICONS.plus} Rekening</button></div>
    ${overviewSeg('vermogen')}
    ${kpiHero({
      eyebrow: 'Totale vermogen',
      amount: esc(euro(w.total)),
      context: 'Bezittingen min schulden',
      cells: [
        { label: 'Bezittingen', value: esc(euro(w.assets)) },
        { label: 'Schulden', value: esc(euro(w.liabilities)) }
      ]
    })}
    ${w.accounts.length ? w.accounts.map((a) => {
      const type = ACCOUNT_TYPES.find((t) => t.id === a.type);
      return `<article class="card acc-card">
        <div class="acc-top"><div><b>${esc(a.name)}</b><div class="mute small">${esc(type ? type.label : a.type)}</div></div>
          <span class="badge">${a.liability || a.type === 'schuld' ? 'Schuld' : 'Tegoed'}</span></div>
        <div class="acc-bal amt" style="margin-top:10px">${esc(euro(a.balance))}</div>
        ${a.notes ? `<p class="mute small" style="margin:6px 0 0">${esc(a.notes)}</p>` : ''}
        <div class="acc-acts">
          <button class="btn btn-primary btn-sm" type="button" data-bal-acc="${esc(a.id)}">Saldo bijwerken</button>
          <button class="btn btn-outline btn-sm" type="button" data-edit-acc="${esc(a.id)}">Bewerken</button>
        </div>
      </article>`;
    }).join('') : empty('Nog geen rekeningen', 'Voeg een betaal-, spaar- of andere rekening toe.', 'new-acc', 'Rekening toevoegen')}
  `;
}

function txRow(tx, { showDate = false } = {}) {
  const rec = tx.recurrence && tx.recurrence !== 'eenmalig' ? recurLabel(tx.recurrence) : '';
  return `<button class="li" type="button" data-edit-tx="${esc(tx.id)}">
    <span class="li-ic">${isIncomeTx(tx) ? '+' : '−'}</span>
    <span class="li-tx"><b>${esc(tx.description)}</b>
      <span class="tx-badges">
        <span class="badge soft">${esc(catName(tx.categoryId, tx.category))}</span>
        ${rec ? `<span class="badge">${esc(rec)}</span>` : ''}
        ${showDate ? `<span class="badge soft">${esc(formatDate(tx.occurrenceDate || tx.date))}</span>` : ''}
      </span>
    </span>
    <span class="li-meta tx-amt">${esc(euroSigned(tx.amount, tx.type))}</span>
  </button>`;
}

function groupedTxList(rows, periodType) {
  if (!rows.length) return '';
  const byMonth = periodType !== 'maand';
  const groups = [];
  for (const tx of rows) {
    const key = byMonth ? String(tx.occurrenceDate || tx.date || '').slice(0, 7) : String(tx.occurrenceDate || tx.date || '');
    const last = groups[groups.length - 1];
    if (!last || last.key !== key) groups.push({ key, rows: [tx] });
    else last.rows.push(tx);
  }
  return groups.map((g) => {
    const tot = totalsFromRows(g.rows);
    const label = byMonth ? monthLabel(g.key) : formatDate(g.key);
    return `<section class="tx-group">
      <div class="tx-group__head"><b>${esc(label)}</b><span>${esc(euro(tot.net))}</span></div>
      <div class="list">${g.rows.map((tx) => txRow(tx, { showDate: byMonth })).join('')}</div>
    </section>`;
  }).join('');
}

function outsidePeriodBar(period) {
  const out = storedOutsidePeriod(state, period);
  if (!out.count) return '';
  const amount = Math.round((out.income + out.expense) * 100) / 100;
  const noun = out.count === 1 ? 'transactie' : 'transacties';
  const upcoming = out.upcoming[0];
  const earlier = out.earlier[0];
  const jump = upcoming || earlier;
  let jumpBtn = '';
  if (jump) {
    const month = String(jump.date || '').slice(0, 7);
    if (period.type === 'maand' && month) {
      jumpBtn = `<button class="btn btn-outline btn-sm" type="button" data-goto-month="${esc(month)}">Bekijk ${esc(monthLabel(month))}</button>`;
    } else if (period.type === 'kwartaal' && month) {
      const q = quarterOf(month);
      jumpBtn = `<button class="btn btn-outline btn-sm" type="button" data-goto-quarter="${q.quarter}" data-goto-year="${q.year}">Bekijk ${esc(quarterLabel(q.year, q.quarter))}</button>`;
    } else if (period.type === 'jaar' && month) {
      jumpBtn = `<button class="btn btn-outline btn-sm" type="button" data-goto-year="${esc(month.slice(0, 4))}">Bekijk ${esc(month.slice(0, 4))}</button>`;
    }
  }
  const hint = upcoming
    ? 'Inclusief aankomende posten buiten deze periode.'
    : 'Deze opgeslagen posten vallen buiten de gekozen periode.';
  return `<div class="info-bar">
    <div><b>${out.count} ${noun} buiten deze periode · ${esc(euro(amount))}</b><span>${hint} Inkomsten ${esc(euro(out.income))} · uitgaven ${esc(euro(out.expense))}.</span></div>
    <div class="info-bar__acts">
      ${jumpBtn}
      <button class="btn btn-primary btn-sm" type="button" data-txperiod="alles">Bekijk alles</button>
    </div>
  </div>`;
}

function currentTxPeriod() {
  const q = quarterOf(state.month);
  return {
    type: txPeriod,
    month: state.month,
    year: txYear || q.year,
    quarter: txQuarter || q.quarter
  };
}

function txPeriodBar() {
  const period = currentTxPeriod();
  if (txPeriod === 'maand') return monthBar();
  if (txPeriod === 'kwartaal') {
    return `<div class="monthbar">
      <button class="icon-btn" type="button" data-quarter="-1" aria-label="Vorig kwartaal">${ICONS.chevL}</button>
      <b>${esc(quarterLabel(period.year, period.quarter))}</b>
      <button class="icon-btn" type="button" data-quarter="1" aria-label="Volgend kwartaal">${ICONS.chevR}</button>
    </div>
    <div class="chips" style="margin-bottom:12px">
      ${[1, 2, 3, 4].map((q) => `<button class="chip ${period.quarter === q ? 'on' : ''}" type="button" data-setq="${q}">Q${q}</button>`).join('')}
    </div>`;
  }
  if (txPeriod === 'jaar') {
    return `<div class="monthbar">
      <button class="icon-btn" type="button" data-year="-1" aria-label="Vorig jaar">${ICONS.chevL}</button>
      <b>${esc(String(period.year))}</b>
      <button class="icon-btn" type="button" data-year="1" aria-label="Volgend jaar">${ICONS.chevR}</button>
    </div>`;
  }
  return `<p class="mute small" style="margin:0 0 12px">Alle periodes · totalen over de hele administratie</p>`;
}

function viewTx() {
  const period = currentTxPeriod();
  const periodRows = periodTransactions(state, period);
  const totals = totalsFromRows(periodRows);
  let rows = periodRows;
  if (txType !== 'alles') rows = rows.filter((r) => normalizeTxType(r.type) === (txType === 'inkomsten' ? 'inkomst' : 'uitgave'));
  if (txCat !== 'alles') rows = rows.filter((r) => r.categoryId === txCat);
  if (txQuery.trim()) {
    const q = txQuery.trim().toLowerCase();
    rows = rows.filter((r) => (r.description + ' ' + (r.note || '') + ' ' + catName(r.categoryId, r.category)).toLowerCase().includes(q));
  }
  const shown = totalsFromRows(rows);
  const filtered = txFiltersActive();
  const periodName = txPeriod === 'kwartaal' ? quarterLabel(period.year, period.quarter)
    : txPeriod === 'jaar' ? String(period.year)
    : txPeriod === 'alles' ? 'Alles'
    : monthLabel(state.month);
  const catLabel = txCat === 'alles' ? '' : catName(txCat, 'Onbekend');
  const typeLabel = txType === 'inkomsten' ? 'Inkomsten' : txType === 'uitgaven' ? 'Uitgaven' : '';
  return `
    <p class="eyebrow">Inkomsten & uitgaven</p>
    <div class="hub-head"><div><h1 class="h1">Transacties</h1></div>
      <button class="btn btn-primary btn-sm" type="button" data-act="new-tx">${ICONS.plus} Nieuw</button></div>
    ${kpiHero({
      eyebrow: filtered ? 'Getoonde transacties' : 'Netto cashflow',
      amount: esc(euro(shown.net)),
      context: esc(periodName) + ' · ' + shown.rows.length + ' transacties' + (filtered ? ' · periode ' + esc(euro(totals.net)) : ''),
      cells: [
        { label: 'Inkomsten', value: esc(euro(shown.income)) },
        { label: 'Uitgaven', value: esc(euro(shown.expense)) }
      ]
    })}
    ${outsidePeriodBar(period)}
    <div class="filterbar">
      <div class="seg">
        ${[['maand', 'Maand'], ['kwartaal', 'Kwartaal'], ['jaar', 'Jaar'], ['alles', 'Alles']].map(([id, l]) => `<button type="button" class="${txPeriod === id ? 'on' : ''}" data-txperiod="${id}">${l}</button>`).join('')}
      </div>
      ${txPeriodBar()}
      <div class="seg">
        ${[['alles', 'Alles'], ['inkomsten', 'Inkomsten'], ['uitgaven', 'Uitgaven']].map(([id, l]) => `<button type="button" class="${txType === id ? 'on' : ''}" data-txtype="${id}">${l}</button>`).join('')}
      </div>
      <input class="search" id="txSearch" type="search" placeholder="Zoek op omschrijving of categorie" value="${esc(txQuery)}">
      ${filtered ? `<div class="chips filter-pills">
        ${txType !== 'alles' ? `<button class="chip on" type="button" data-txtype="alles">${esc(typeLabel)} ×</button>` : ''}
        ${txCat !== 'alles' ? `<button class="chip on" type="button" data-txcat="alles">Categorie: ${esc(catLabel)} ×</button>` : ''}
        ${txQuery.trim() ? `<button class="chip on" type="button" data-clear-txquery="1">Zoek: ${esc(txQuery.trim())} ×</button>` : ''}
        <button class="chip" type="button" data-reset-txfilters="1">Reset filters</button>
      </div>` : ''}
      <div class="chips scroll">
        <button class="chip ${txCat === 'alles' ? 'on' : ''}" type="button" data-txcat="alles">Alle categorieën</button>
        ${cats().map((c) => `<button class="chip ${txCat === c.id ? 'on' : ''}" type="button" data-txcat="${esc(c.id)}">${esc(c.name)}</button>`).join('')}
      </div>
    </div>
    ${rows.length ? groupedTxList(rows, txPeriod) : empty('Geen transacties', 'Pas de filters aan of voeg een transactie toe.', 'new-tx', 'Nieuwe transactie')}
  `;
}

function viewBudget() {
  if (budgetTab === 'vast') return viewRecurring();
  if (budgetTab === 'kalender') return viewCalendar();
  const t = monthTotals(state);
  const prev = monthTotals(state, shiftMonth(state.month, -1));
  const expenseCats = cats('uitgave');
  const budget = budgetSummary(state);
  return `
    <p class="eyebrow">Maandbudget</p>
    <div class="hub-head"><div><h1 class="h1">Budget</h1></div>
      <button class="btn btn-outline btn-sm" type="button" data-act="new-cat">Categorie</button></div>
    ${budgetSeg('budget')}
    ${monthBar()}
    <div class="card kpi-wide ${budget.over ? 'stat alert' : ''}">
      <span class="eyebrow">${budget.limitTotal ? 'Gelimiteerde budgetten' : 'Totaal deze maand'}</span>
      <strong>${budget.limitTotal ? esc(euro(budget.spentLimited)) + ' <span style="font-size:18px;opacity:.7">/ ' + esc(euro(budget.limitTotal, 0)) + '</span>' : esc(euro(t.expense))}</strong>
      <p>${budget.over ? 'Over budget · ' : ''}${budget.limitTotal ? esc(euro(Math.abs(budget.remaining))) + ' ' + (budget.remaining >= 0 ? 'resterend' : 'te veel') + ' · ' + budget.usedPct + '% gebruikt' : 'Uitgaven worden gevolgd zonder maandelijks plafond'}${budget.unlimitedCount ? ' · ' + budget.unlimitedCount + ' zonder limiet · ' + esc(euro(budget.spentUnlimited)) + ' uitgegeven' : ''}${budget.overCount ? ' · ' + budget.overCount + ' overschreden' : ''}</p>
      ${budget.limitTotal ? `<div class="bar ${budget.over ? 'over' : ''}"><i style="width:${clamp(budget.usedPct, 0, 100)}%"></i></div>` : ''}
    </div>
    ${budget.unknownSpent > 0 ? `<div class="card budget-card budget-card--track">
        <div class="budget-top"><div><b>Overig / onbekende categorie</b><div class="mute small">${esc(euro(budget.unknownSpent))} uitgegeven · categorie ontbreekt of is verwijderd</div></div>
          <span class="badge">Geen limiet</span></div>
        <div class="bar bar-track"><i style="width:${clamp(pct(budget.unknownSpent, t.expense), 0, 100)}%"></i></div>
        <div class="budget-meta"><span>${pct(budget.unknownSpent, t.expense)}% van uitgaven</span><span>Telt mee in het maandtotaal</span></div>
      </div>` : ''}
    ${expenseCats.length ? expenseCats.map((c) => {
      const s = t.byCat[c.id] || 0;
      const reserved = Math.round(categoryReservedMonthly(state, c.id) * 100) / 100;
      if (!hasMonthlyLimit(c)) {
        const share = pct(s, t.expense);
        const prevSpent = prev.byCat[c.id] || 0;
        const delta = Math.round((s - prevSpent) * 100) / 100;
        const trend = !prevSpent && !s ? 'Nog geen uitgaven deze maand'
          : !prevSpent ? 'Nog geen vergelijking met vorige maand'
          : delta === 0 ? 'Gelijk aan vorige maand'
          : delta > 0 ? euro(delta) + ' meer dan vorige maand'
          : euro(Math.abs(delta)) + ' minder dan vorige maand';
        return `<div class="card budget-card budget-card--track">
        <button class="budget-hit" type="button" data-budget-tx="${esc(c.id)}">
        <div class="budget-top"><div><b>${esc(c.name)}</b><div class="mute small">${esc(euro(s))} uitgegeven</div></div>
          <span class="badge">Geen limiet</span></div>
        ${reserved ? `<p class="budget-reserved">Vastgelegd ${esc(euro(reserved))} / maand · geen limiet</p>` : ''}
        <div class="bar bar-track"><i style="width:${clamp(share, 0, 100)}%"></i></div>
        <div class="budget-meta"><span>${share}% van uitgaven</span><span>${esc(trend)} · tik voor transacties</span></div>
        </button>
        <div class="goal-acts">
          <button class="btn btn-outline btn-sm" type="button" data-edit-budget="${esc(c.id)}">Bewerken</button>
        </div>
      </div>`;
      }
      const lim = categoryMonthlyLimit(c) || 0;
      const p = pct(s, lim);
      const isOver = lim > 0 && s > lim;
      const reservedPct = lim > 0 ? pct(reserved, lim) : 0;
      return `<div class="card budget-card">
        <button class="budget-hit" type="button" data-budget-tx="${esc(c.id)}">
        <div class="budget-top"><div><b>${esc(c.name)}</b><div class="mute small">${esc(euro(s))} van ${esc(euro(lim))}</div></div>
          ${isOver ? '<span class="over-flag">Over budget</span>' : `<span class="badge">${p}%</span>`}</div>
        <p class="budget-reserved">${reserved ? 'Vastgelegd ' + esc(euro(reserved)) + ' van ' + esc(euro(lim)) + ' maandlimiet · ' + reservedPct + '%' : 'Geen vaste lasten vastgelegd van ' + esc(euro(lim))}</p>
        <div class="bar ${isOver ? 'over' : ''}"><i style="width:${clamp(p, 0, 100)}%"></i></div>
        <div class="budget-meta"><span>${isOver ? esc(euro(s - lim)) + ' over' : esc(euro(Math.max(0, lim - s))) + ' over'}</span><span>${p}% gebruikt · tik voor transacties</span></div>
        </button>
        <div class="goal-acts">
          <button class="btn btn-outline btn-sm" type="button" data-edit-budget="${esc(c.id)}">Bewerken</button>
        </div>
      </div>`;
    }).join('') : empty('Geen budgetcategorieën', 'Voeg een uitgavencategorie toe om je maandbudget te volgen.', 'new-cat', 'Categorie toevoegen')}
  `;
}

function viewRecurring() {
  const tot = recurringTotals(state);
  const items = [...viewState().recurring].sort((a, b) => String(a.nextDate).localeCompare(String(b.nextDate)));
  return `
    <p class="eyebrow">Abonnementen</p>
    <div class="hub-head"><div><h1 class="h1">Vaste lasten</h1></div>
      <button class="btn btn-primary btn-sm" type="button" data-act="new-rec">${ICONS.plus} Post</button></div>
    ${budgetSeg('vast')}
    ${kpiHero({
      eyebrow: 'Maandtotaal vaste lasten',
      amount: esc(euro(tot.monthly)),
      context: 'Kwartaal- en jaarposten omgerekend per maand · ' + esc(euro(tot.yearly)) + ' per jaar · inkomsten ' + esc(euro(tot.monthlyIn)) + ' / maand',
      cells: [
        { label: 'Per jaar', value: esc(euro(tot.yearly)) },
        { label: 'Inkomsten / maand', value: esc(euro(tot.monthlyIn)) }
      ]
    })}
    ${items.length ? items.map((r) => {
      const booked = recurringBookedInMonth(state, r, state.month);
      const cat = categoryById(state, r.categoryId);
      const impact = recurringBudgetImpact(state, r);
      const similar = similarRecurring(state, r);
      const monthly = monthlyEquivalent(r);
      const budgetNote = r.type !== 'inkomst' && cat
        ? (impact.unlimited
          ? `Geen limiet · geplande uitgave ${esc(euro(impact.monthly))} / maand in ${esc(cat.name)}`
          : `Budget ${esc(cat.name)}: ${esc(euro(impact.monthly))} / maand van ${esc(euro(impact.limit))}`)
        : 'Telt mee in de maandprognose';
      return `<article class="card rec-card ${r.active === false ? 'paused' : ''} ${similar.length ? 'similar' : ''}">
      <button class="budget-hit" type="button" data-edit-rec="${esc(r.id)}">
      <div class="rec-top"><div><b>${esc(r.name)}</b>
        <div class="tx-badges">
          <span class="badge soft">${esc(r.category || catName(r.categoryId))}</span>
          <span class="badge">${esc(recurLabel(r.frequency))}</span>
          ${r.active === false ? '<span class="badge soft">Gepauzeerd</span>' : ''}
          ${booked ? '<span class="badge solid">Geboekt</span>' : ''}
        </div></div>
        <span class="li-meta rec-month">${esc(euroSigned(r.amount, r.type))}</span></div>
      <p class="mute small" style="margin:8px 0 0">Volgende: ${esc(formatDate(r.nextDate))} · ${esc(euro(monthly))} / maand · ${budgetNote}</p>
      ${similar.length ? `<p class="rec-similar">Vergelijkbaar met ${esc(similar.map((s) => s.name).join(', '))} · tik om te bewerken</p>` : ''}
      </button>
      <div class="goal-acts">
        ${booked
          ? `<button class="btn btn-outline btn-sm" type="button" data-unbook-rec="${esc(r.id)}">Ongedaan maken</button>`
          : `<button class="btn btn-primary btn-sm" type="button" data-log-rec="${esc(r.id)}" ${r.active === false ? 'disabled' : ''}>Boek deze maand</button>`}
        <button class="btn btn-outline btn-sm" type="button" data-pause-rec="${esc(r.id)}">${r.active === false ? 'Hervat' : 'Pauzeer'}</button>
        <button class="btn btn-outline btn-sm" type="button" data-edit-rec="${esc(r.id)}">Bewerken</button>
      </div>
    </article>`;
    }).join('') : empty('Geen vaste lasten', 'Voeg huur, abonnementen of een vast inkomen toe.', 'new-rec', 'Post toevoegen')}
  `;
}

function goalCard(g, opts = {}) {
  const p = pct(g.current, g.target);
  const remain = goalRemaining(g);
  const body = `<div class="goal-top"><div><h3>${esc(g.title)}</h3><div class="meta">Totaaldoel ${esc(euro(g.target))}${g.deadline ? ' · streefdatum ' + esc(formatDate(g.deadline)) : ''}${g.completed ? ' · afgerond' : ''}</div></div>
      <span class="goal-badges"><span class="badge">${esc(g.category || 'Overig')}</span><span class="badge ${g.completed ? 'solid' : ''}">${p}%</span></span></div>
    <div class="break-top"><span class="mute amt">${esc(euro(g.current))} gespaard</span><span class="amt">${esc(euro(remain))} resterend</span></div>
    <div class="bar"><i style="width:${clamp(p, 0, 100)}%"></i></div>
    ${g.note ? `<p class="mute small" style="margin:8px 0 0">${esc(g.note)}</p>` : ''}`;
  return `<article class="card goal">
    ${opts.overview ? `<button class="goal-hit" type="button" data-ov-go="doelen">${body}${hitChev()}</button>` : body}
    <div class="goal-acts">
      ${g.completed ? '' : `<button class="btn btn-primary btn-sm" type="button" data-deposit="${esc(g.id)}">Storten</button>`}
      <button class="btn btn-outline btn-sm" type="button" data-edit-goal="${esc(g.id)}">Bewerken</button>
      ${g.completed ? '' : `<button class="btn btn-ghost btn-sm" type="button" data-complete-goal="${esc(g.id)}">Afronden</button>`}
    </div>
  </article>`;
}

function viewGoals() {
  const cats = [...new Set(viewState().goals.map((g) => g.category).filter(Boolean))];
  const match = (g) => goalCat === 'alles' || (g.category || 'Overig') === goalCat;
  const open = viewState().goals.filter((g) => !g.completed && match(g));
  const done = viewState().goals.filter((g) => g.completed && match(g));
  return `
    <p class="eyebrow">Sparen & plannen</p>
    <div class="hub-head"><div><h1 class="h1">Doelen</h1></div>
      <button class="btn btn-primary btn-sm" type="button" data-act="new-goal">${ICONS.plus} Doel</button></div>
    <button class="btn btn-outline btn-block" type="button" data-act="split-income" style="margin-bottom:12px">Inkomen verdelen</button>
    <div class="chips scroll">
      <button class="chip ${goalCat === 'alles' ? 'on' : ''}" type="button" data-goalcat="alles">Alle categorieën</button>
      ${cats.map((c) => `<button class="chip ${goalCat === c ? 'on' : ''}" type="button" data-goalcat="${esc(c)}">${esc(c)}</button>`).join('')}
    </div>
    ${open.length ? open.map(goalCard).join('') : empty('Nog geen doelen', goalCat === 'alles' ? 'Stel een spaardoel in, bijvoorbeeld een buffer of reis.' : 'Geen doelen in deze categorie.', 'new-goal', 'Doel toevoegen')}
    ${done.length ? `<p class="sec">Afgerond</p>${done.map(goalCard).join('')}` : ''}
  `;
}

function viewNotes() {
  const tags = [...new Set(viewState().notes.flatMap((n) => n.tags || []))];
  let notes = [...viewState().notes].sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt - a.updatedAt);
  if (noteTag !== 'alles') notes = notes.filter((n) => (n.tags || []).includes(noteTag));
  if (noteQuery.trim()) {
    const q = noteQuery.trim().toLowerCase();
    notes = notes.filter((n) => (n.title + ' ' + n.body + ' ' + (n.tags || []).join(' ')).toLowerCase().includes(q));
  }
  return `
    <p class="eyebrow">Ideeën & herinneringen</p>
    <div class="hub-head"><div><h1 class="h1">Notes</h1></div>
      <button class="btn btn-primary btn-sm" type="button" data-act="new-note">${ICONS.plus} Notitie</button></div>
    <input class="search" id="noteSearch" type="search" placeholder="Zoek in notities" value="${esc(noteQuery)}">
    <div class="chips scroll">
      <button class="chip ${noteTag === 'alles' ? 'on' : ''}" type="button" data-ntag="alles">Alles</button>
      ${tags.map((t) => `<button class="chip ${noteTag === t ? 'on' : ''}" type="button" data-ntag="${esc(t)}">${esc(t)}</button>`).join('')}
    </div>
    ${notes.length ? notes.map((n) => `<button class="card note ${n.pinned ? 'pinned' : ''}" type="button" data-edit-note="${esc(n.id)}">
      <h3>${n.pinned ? 'Vastgezet · ' : ''}${esc(n.title || 'Zonder titel')}</h3>
      <p>${esc(n.body || '')}</p>
      <div class="meta"><span class="mute small">${esc(formatStamp(n.updatedAt))}</span>${(n.tags || []).map((t) => `<span class="badge soft">${esc(t)}</span>`).join('')}</div>
    </button>`).join('') : empty('Geen notities', 'Schrijf een financiële notitie, idee of herinnering.', 'new-note', 'Notitie schrijven')}
  `;
}

function empty(title, text, act, label) {
  return `<div class="empty"><b>${esc(title)}</b><span>${esc(text)}</span>${act ? `<button class="btn btn-primary btn-sm" type="button" data-act="${esc(act)}">${esc(label || 'Toevoegen')}</button>` : ''}</div>`;
}

function accountOptions(selected, scope) {
  const list = state.accounts.filter((a) => !scope || scope === 'alles' || a.scope === scope || true);
  return `<option value="">Geen rekening</option>${list.map((a) => `<option value="${esc(a.id)}" ${selected === a.id ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}`;
}

function field(label, inner) {
  return `<label class="fl"><span>${label}</span>${inner}</label>`;
}

function txForm(tx) {
  const type = tx?.type || 'uitgave';
  const list = state.categories.filter((c) => c.kind === type);
  const rec = tx?.recurrence || 'eenmalig';
  return `
    <span class="sh-t">${tx ? 'Transactie bewerken' : 'Nieuwe transactie'}</span>
    <form class="form" id="txForm" style="padding:0">
      <div class="seg">${[['uitgave', 'Uitgave'], ['inkomst', 'Inkomst']].map(([id, l]) => `<button type="button" class="${type === id ? 'on' : ''}" data-form-type="${id}">${l}</button>`).join('')}</div>
      <input type="hidden" name="type" value="${type}">
      ${field('Bedrag (€)', `<input name="amount" inputmode="decimal" placeholder="0,00" value="${tx ? String(tx.amount).replace('.', ',') : ''}" required>`)}
      ${field('Categorie', `<select name="categoryId">${list.map((c) => `<option value="${esc(c.id)}" ${tx && tx.categoryId === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select>`)}
      ${field('Rekening', `<select name="accountId">${accountOptions(tx?.accountId || defaultAccountId(state))}</select>`)}
      <label class="set-row"><span><b>Saldo bijwerken</b><small>Past de gekoppelde rekening en Vermogen aan</small></span>
        <span class="switch"><input type="checkbox" name="syncBal" ${state.settings.syncAccountBalances !== false ? 'checked' : ''}><i></i></span></label>
      ${field('Omschrijving', `<input name="description" maxlength="80" placeholder="Bijv. Albert Heijn" value="${esc(tx?.description || '')}" required>`)}
      ${field('Datum', `<input name="date" type="date" value="${esc(tx?.date || isoDate(new Date()))}" required>`)}
      ${field('Terugkerend', `<select name="recurrence">${RECUR.map((r) => `<option value="${r.id}" ${rec === r.id ? 'selected' : ''}>${r.label}</option>`).join('')}</select>`)}
      ${field('Notitie (optioneel)', `<textarea name="note" placeholder="Extra toelichting">${esc(tx?.note || '')}</textarea>`)}
      <p class="err" id="txErr"></p>
      <button class="btn btn-primary btn-block" type="submit">${tx ? 'Opslaan' : 'Toevoegen'}</button>
      ${tx ? delBlockBtn('data-del-tx', tx.id) : ''}
      <button class="btn btn-ghost btn-block" type="button" data-close-sheet>Annuleren</button>
    </form>`;
}

function openTx(tx) {
  const wrap = openSheet(txForm(tx));
  wrap.querySelectorAll('[data-form-type]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const type = btn.dataset.formType;
      wrap.querySelector('[name=type]').value = type;
      wrap.querySelectorAll('[data-form-type]').forEach((b) => b.classList.toggle('on', b === btn));
      const sel = wrap.querySelector('[name=categoryId]');
      sel.innerHTML = state.categories.filter((c) => c.kind === type).map((c) => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('');
    });
  });
  wrap.querySelector('#txForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const amount = parseAmount(fd.get('amount'));
    const description = String(fd.get('description') || '').trim();
    const err = wrap.querySelector('#txErr');
    if (!(amount > 0) || !description) { err.textContent = 'Vul een geldig bedrag en een omschrijving in.'; return; }
    const categoryId = String(fd.get('categoryId'));
    const cat = categoryById(state, categoryId);
    const payload = {
      type: fd.get('type') === 'inkomst' ? 'inkomst' : 'uitgave',
      amount,
      categoryId,
      category: cat ? cat.name : 'Overig',
      description,
      date: String(fd.get('date')),
      recurrence: String(fd.get('recurrence') || 'eenmalig'),
      note: String(fd.get('note') || '').trim(),
      scope: 'prive',
      btwRate: 0,
      accountId: String(fd.get('accountId') || '') || null
    };
    const prevSync = state.settings.syncAccountBalances !== false;
    state.settings.syncAccountBalances = !!fd.get('syncBal');
    const existing = tx ? state.transactions.find((x) => x.id === tx.id) : null;
    saveTransaction(state, payload, existing);
    state.settings.syncAccountBalances = prevSync;
    persist(); closeSheet(); render(); toast(tx ? 'Transactie bijgewerkt' : 'Transactie toegevoegd');
  });
}

function goalForm(g) {
  const current = String(g?.category || 'Sparen').trim() || 'Sparen';
  const options = goalCategoryOptions(state, current);
  const known = options.includes(current);
  return `
    <span class="sh-t">${g ? 'Doel bewerken' : 'Nieuw doel'}</span>
    <form class="form" id="goalForm" style="padding:0">
      ${field('Titel', `<input name="title" maxlength="60" value="${esc(g?.title || '')}" required>`)}
      ${field('Categorie', `<select name="category">${options.map((c) => `<option value="${esc(c)}" ${current === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}<option value="__custom__" ${known ? '' : 'selected'}>Andere categorie…</option></select>`)}
      ${field('Eigen categorie', `<input name="customCategory" maxlength="40" value="${known ? '' : esc(current)}" placeholder="Bijv. Muziek" ${known ? 'disabled' : ''}>`)}
      ${field('Doelbedrag (€)', `<input name="target" inputmode="decimal" value="${g ? String(g.target).replace('.', ',') : ''}" required>`)}
      ${field('Huidig bedrag (€)', `<input name="current" inputmode="decimal" value="${g ? String(g.current).replace('.', ',') : '0'}" required>`)}
      ${field('Streefdatum', `<input name="deadline" type="date" value="${esc(g?.deadline || '')}">`)}
      ${field('Toelichting', `<textarea name="note">${esc(g?.note || '')}</textarea>`)}
      <p class="err" id="goalErr"></p>
      <button class="btn btn-primary btn-block" type="submit">${g ? 'Opslaan' : 'Toevoegen'}</button>
      ${g ? delBlockBtn('data-del-goal', g.id) : ''}
      <button class="btn btn-ghost btn-block" type="button" data-close-sheet>Annuleren</button>
    </form>`;
}

function openGoal(g) {
  const wrap = openSheet(goalForm(g));
  const catSel = wrap.querySelector('[name=category]');
  const custom = wrap.querySelector('[name=customCategory]');
  catSel?.addEventListener('change', () => {
    const other = catSel.value === '__custom__';
    if (custom) {
      custom.disabled = !other;
      if (other) custom.focus();
    }
  });
  wrap.querySelector('#goalForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const title = String(fd.get('title') || '').trim();
    const target = parseAmount(fd.get('target'));
    const current = parseAmount(fd.get('current'));
    const picked = String(fd.get('category') || '').trim();
    const category = (picked === '__custom__' ? String(custom?.value || '') : picked).trim() || 'Overig';
    const err = wrap.querySelector('#goalErr');
    if (!title || !(target > 0) || !(current >= 0)) { err.textContent = 'Vul een titel en geldige bedragen in.'; return; }
    if (picked === '__custom__' && !String(custom?.value || '').trim()) { err.textContent = 'Vul een eigen categorie in.'; return; }
    const payload = { title, target, current, deadline: String(fd.get('deadline') || ''), category, note: String(fd.get('note') || '').trim(), completed: current >= target, scope: 'prive' };
    if (g) Object.assign(state.goals.find((x) => x.id === g.id), payload);
    else state.goals.unshift({ id: uid(), ...payload });
    persist(); closeSheet(); render(); toast(g ? 'Doel bijgewerkt' : 'Doel toegevoegd');
  });
}

function noteForm(n) {
  return `
    <span class="sh-t">${n ? 'Notitie bewerken' : 'Nieuwe notitie'}</span>
    <form class="form" id="noteForm" style="padding:0">
      ${field('Titel', `<input name="title" maxlength="80" value="${esc(n?.title || '')}" required>`)}
      ${field('Tekst', `<textarea name="body" required>${esc(n?.body || '')}</textarea>`)}
      ${field('Tags (komma’s)', `<input name="tags" value="${esc((n?.tags || []).join(', '))}" placeholder="THP, idee">`)}
      <label class="set-row"><span><b>Vastzetten</b><small>Bovenaan in de lijst</small></span>
        <span class="switch"><input type="checkbox" name="pinned" ${n?.pinned ? 'checked' : ''}><i></i></span></label>
      <p class="err" id="noteErr"></p>
      <button class="btn btn-primary btn-block" type="submit">${n ? 'Opslaan' : 'Toevoegen'}</button>
      ${n ? `<button class="btn btn-outline btn-block" type="button" data-pin-note="${esc(n.id)}">${n.pinned ? 'Losmaken' : 'Vastzetten'}</button>
      ${delBlockBtn('data-del-note', n.id)}` : ''}
      <button class="btn btn-ghost btn-block" type="button" data-close-sheet>Annuleren</button>
    </form>`;
}

function openNote(n) {
  const wrap = openSheet(noteForm(n));
  wrap.querySelector('#noteForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const title = String(fd.get('title') || '').trim();
    const body = String(fd.get('body') || '').trim();
    if (!title || !body) { wrap.querySelector('#noteErr').textContent = 'Vul een titel en tekst in.'; return; }
    const tags = String(fd.get('tags') || '').split(',').map((t) => t.trim()).filter(Boolean);
    const pinned = !!fd.get('pinned');
    const scope = 'prive';
    const now = Date.now();
    if (n) Object.assign(state.notes.find((x) => x.id === n.id), { title, body, tags, pinned, scope, updatedAt: now });
    else state.notes.unshift({ id: uid(), title, body, tags, pinned, scope, createdAt: now, updatedAt: now });
    persist(); closeSheet(); render(); toast('Notitie opgeslagen');
  });
}

function recForm(r) {
  const type = r?.type || 'uitgave';
  const list = state.categories.filter((c) => c.kind === type);
  return `
    <span class="sh-t">${r ? 'Vaste last bewerken' : 'Nieuwe vaste last'}</span>
    <form class="form" id="recForm" style="padding:0">
      <div class="seg">${[['uitgave', 'Uitgave'], ['inkomst', 'Inkomst']].map(([id, l]) => `<button type="button" class="${type === id ? 'on' : ''}" data-rec-type="${id}">${l}</button>`).join('')}</div>
      <input type="hidden" name="type" value="${type}">
      ${field('Naam', `<input name="name" maxlength="60" value="${esc(r?.name || '')}" required>`)}
      ${field('Bedrag (€)', `<input name="amount" inputmode="decimal" value="${r ? String(r.amount).replace('.', ',') : ''}" required>`)}
      ${field('Categorie', `<select name="categoryId">${list.map((c) => `<option value="${esc(c.id)}" ${r && r.categoryId === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select>`)}
      ${field('Frequentie', `<select name="frequency">${RECUR.filter((x) => x.id !== 'eenmalig').map((x) => `<option value="${x.id}" ${(r?.frequency || 'maandelijks') === x.id ? 'selected' : ''}>${x.label}</option>`).join('')}</select>`)}
      ${field('Volgende datum', `<input name="nextDate" type="date" value="${esc(r?.nextDate || isoDate(new Date()))}" required>`)}
      ${field('Rekening', `<select name="accountId">${accountOptions(r?.accountId || defaultAccountId(state))}</select>`)}
      ${field('Notitie', `<textarea name="note">${esc(r?.note || '')}</textarea>`)}
      <p class="err" id="recErr"></p>
      <button class="btn btn-primary btn-block" type="submit">${r ? 'Opslaan' : 'Toevoegen'}</button>
      ${r ? delBlockBtn('data-del-rec', r.id) : ''}
      <button class="btn btn-ghost btn-block" type="button" data-close-sheet>Annuleren</button>
    </form>`;
}

function openRec(r) {
  const wrap = openSheet(recForm(r));
  wrap.querySelectorAll('[data-rec-type]').forEach((btn) => {
    btn.addEventListener('click', () => {
      wrap.querySelector('[name=type]').value = btn.dataset.recType;
      wrap.querySelectorAll('[data-rec-type]').forEach((b) => b.classList.toggle('on', b === btn));
      wrap.querySelector('[name=categoryId]').innerHTML = state.categories.filter((c) => c.kind === btn.dataset.recType).map((c) => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('');
    });
  });
  wrap.querySelector('#recForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const name = String(fd.get('name') || '').trim();
    const amount = parseAmount(fd.get('amount'));
    if (!name || !(amount > 0)) { wrap.querySelector('#recErr').textContent = 'Vul een naam en geldig bedrag in.'; return; }
    const categoryId = String(fd.get('categoryId'));
    const cat = categoryById(state, categoryId);
    const payload = {
      name, amount, type: fd.get('type') === 'inkomst' ? 'inkomst' : 'uitgave',
      categoryId, category: cat ? cat.name : 'Overig',
      scope: 'prive',
      frequency: String(fd.get('frequency') || 'maandelijks'),
      nextDate: String(fd.get('nextDate')),
      note: String(fd.get('note') || '').trim(),
      active: r ? r.active !== false : true,
      accountId: String(fd.get('accountId') || '') || null,
      btwRate: 0
    };
    saveRecurring(state, payload, r ? state.recurring.find((x) => x.id === r.id) : null);
    persist(); closeSheet(); render(); toast(r ? 'Vaste last bijgewerkt' : 'Vaste last toegevoegd');
  });
}

function accForm(a) {
  return `
    <span class="sh-t">${a ? 'Rekening bewerken' : 'Nieuwe rekening'}</span>
    <form class="form" id="accForm" style="padding:0">
      ${field('Naam', `<input name="name" maxlength="60" value="${esc(a?.name || '')}" required>`)}
      ${field('Type', `<select name="type">${ACCOUNT_TYPES.map((t) => `<option value="${t.id}" ${(a?.type || 'betaal') === t.id ? 'selected' : ''}>${t.label}</option>`).join('')}</select>`)}
      ${field('Saldo (€)', `<input name="balance" inputmode="decimal" value="${a ? String(a.balance).replace('.', ',') : '0'}" required>`)}
      ${field('Notitie', `<textarea name="notes">${esc(a?.notes || '')}</textarea>`)}
      <p class="err" id="accErr"></p>
      <button class="btn btn-primary btn-block" type="submit">${a ? 'Opslaan' : 'Toevoegen'}</button>
      ${a ? delBlockBtn('data-del-acc', a.id) : ''}
      <button class="btn btn-ghost btn-block" type="button" data-close-sheet>Annuleren</button>
    </form>`;
}

function openAcc(a) {
  const wrap = openSheet(accForm(a));
  wrap.querySelector('#accForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const name = String(fd.get('name') || '').trim();
    const balance = parseAmount(fd.get('balance'));
    if (!name || !Number.isFinite(balance)) { wrap.querySelector('#accErr').textContent = 'Vul een naam en geldig saldo in.'; return; }
    const type = String(fd.get('type') || 'betaal');
    const payload = { name, type, scope: 'prive', balance, notes: String(fd.get('notes') || '').trim(), liability: type === 'schuld' };
    if (a) Object.assign(state.accounts.find((x) => x.id === a.id), payload);
    else state.accounts.push({ id: uid(), ...payload });
    persist(); closeSheet(); render(); toast(a ? 'Rekening bijgewerkt' : 'Rekening toegevoegd');
  });
}

function openLogin() {
  const wrap = openSheet(`
    <span class="sh-t">Inloggen met THP-account</span>
    <p class="login-lead">Gebruik hetzelfde THP-account als bij THP OS en THP Members. De app blijft lokaal bruikbaar zonder account.</p>
    <form class="form" id="pwForm" style="padding:0" autocomplete="on">
      ${field('E-mailadres', `<input name="email" type="email" inputmode="email" autocomplete="email" autocapitalize="off" spellcheck="false" required placeholder="naam@voorbeeld.nl">`)}
      ${field('Wachtwoord', `<input name="password" type="password" autocomplete="current-password" required>`)}
      <p class="err" id="loginErr"></p>
      <button class="btn btn-primary btn-block" type="submit">Inloggen</button>
      <button class="btn btn-ghost btn-block" type="button" data-close-sheet>Annuleren</button>
    </form>`);
  const emailOk = (email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  wrap.querySelector('#pwForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const email = String(fd.get('email') || '').trim().toLowerCase();
    const password = String(fd.get('password') || '');
    const err = wrap.querySelector('#loginErr');
    if (!emailOk(email)) { err.textContent = 'Vul een geldig e-mailadres in.'; return; }
    if (!password) { err.textContent = 'Vul je wachtwoord in.'; return; }
    const btn = e.target.querySelector('[type=submit]');
    btn.disabled = true; btn.textContent = 'Inloggen'; err.textContent = '';
    try {
      await signInWithPassword(email, password);
      closeSheet();
      await afterLogin();
      toast('Ingelogd met THP-account');
    } catch (ex) {
      err.textContent = ex.message || 'Onjuist e-mailadres of wachtwoord.';
      btn.disabled = false; btn.textContent = 'Inloggen';
    }
  });
  const emailInput = wrap.querySelector('[name=email]');
  if (emailInput) setTimeout(() => emailInput.focus(), 40);
}

async function afterLogin() {
  const pulled = await pullState(state);
  if (pulled.state) {
    state = pulled.state;
    saveState(state);
  } else if (pulled.empty && localHasFinanceData(state)) {
    markPendingUpload(true);
  }
  render();
}

function openSettings() {
  const dark = window.thpThemeIsDark && window.thpThemeIsDark();
  const sync = getSyncState();
  openSheet(`
    <span class="sh-t">Instellingen</span>
    <div class="set-row"><span><b>Donkere modus</b><small>Licht of donker, THP-monochroom</small></span>
      <span class="switch"><input id="themeSwitch" type="checkbox" ${dark ? 'checked' : ''}><i></i></span></div>
    <p class="sec">THP Cloud</p>
    <div class="set-row"><span><b>${sync.user ? 'THP Cloud' : 'Lokaal'}</b><small>${sync.user ? esc(sync.user.email || 'Ingelogd') : 'Nog niet gekoppeld aan je THP-account'}</small></span>
      <span class="badge ${sync.user ? 'solid' : ''}">${sync.user ? 'THP Cloud' : 'Lokaal'}</span></div>
    ${sync.lastError ? `<p class="err">${esc(sync.lastError)}</p>` : ''}
    ${sync.user ? '' : '<button class="btn btn-primary btn-block" type="button" data-act="login">Inloggen met THP-account</button>'}
    ${sync.user && sync.pendingUpload ? '<button class="btn btn-primary btn-block" type="button" data-act="upload-local">Lokale data uploaden naar cloud</button>' : ''}
    ${sync.user ? '<button class="btn btn-outline btn-block" type="button" data-act="sync-now">Synchroniseren naar cloud</button><button class="btn btn-ghost btn-block" type="button" data-act="pull-cloud">Ophalen uit cloud</button><button class="btn btn-outline btn-block" type="button" data-act="logout">Uitloggen</button>' : ''}
    <form class="form" id="taxForm" style="padding:0 0 8px">
      ${field('Valuta', `<select name="currency">${['EUR', 'USD', 'GBP'].map((c) => `<option value="${c}" ${state.settings.currency === c ? 'selected' : ''}>${c}</option>`).join('')}</select>`)}
      ${field('Maand begint op dag', `<input name="monthStart" inputmode="numeric" value="${state.settings.monthStartDay || 1}">`)}
      <label class="set-row"><span><b>Saldo bijwerken bij transacties</b><small>Rekeningen en Vermogen lopen automatisch mee</small></span>
        <span class="switch"><input type="checkbox" name="syncBal" ${state.settings.syncAccountBalances !== false ? 'checked' : ''}><i></i></span></label>
      <button class="btn btn-outline btn-block" type="submit">Instellingen opslaan</button>
    </form>
    <p class="sec">Categorieën</p>
    <div class="list" id="settingsCatList">${settingsCategoryRows()}</div>
    <button class="btn btn-outline btn-block" type="button" data-act="new-cat">Categorie toevoegen</button>
    <div class="set-row"><span><b>Voorbeelddata</b><small>${state.demo ? 'Voorbeelddata is geladen' : 'De app is leeg of zelf gevuld'}</small></span></div>
    <button class="btn btn-outline btn-block" type="button" data-act="load-demo">Laad voorbeelddata</button>
    <button class="btn btn-outline btn-block" type="button" data-act="clear-app">Begin met lege app</button>
    <p class="sec">Back-up</p>
    <button class="btn btn-primary btn-block" type="button" data-act="export-json">Exporteer alles als JSON</button>
    <button class="btn btn-outline btn-block" type="button" data-act="import-json">Importeer JSON-back-up</button>
    <button class="btn btn-outline btn-block" type="button" data-act="export-csv">Exporteer transacties als CSV</button>
    <button class="btn btn-outline btn-block" type="button" data-act="export-budget-csv">Exporteer budgetten als CSV</button>
    <button class="btn btn-outline btn-block" type="button" data-act="export-goal-csv">Exporteer doelen als CSV</button>
    <button class="btn btn-outline btn-block" type="button" data-act="import-csv">Importeer CSV (budgetten of transacties)</button>
    <input class="file-hidden" id="importFile" type="file" accept="application/json,.json,text/csv,.csv">
    <button class="btn btn-ghost btn-block" type="button" data-close-sheet>Sluiten</button>
  `);
  document.getElementById('themeSwitch')?.addEventListener('change', (e) => {
    window.thpTheme(e.target.checked);
    state.settings.theme = e.target.checked ? 'dark' : 'light';
    persist();
    toast(e.target.checked ? 'Donkere modus' : 'Lichte modus');
  });
  document.getElementById('taxForm')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const start = Number(fd.get('monthStart'));
    if (!(start >= 1) || start > 28) { toast('Kies een maandstart tussen 1 en 28'); return; }
    state.settings.currency = String(fd.get('currency') || 'EUR');
    state.settings.monthStartDay = start;
    state.settings.syncAccountBalances = !!fd.get('syncBal');
    persist(); closeSheet(); render(); toast('Instellingen opgeslagen');
  });
}

function limitFields(limit, { expense = true } = {}) {
  if (!expense) return '';
  const unlimited = limit == null;
  return `
    <label class="set-row limit-toggle">
      <span><b>Zonder maandlimiet</b><small>Uitgaven worden bijgehouden zonder maandelijks plafond</small></span>
      <span class="switch"><input type="checkbox" name="unlimited" ${unlimited ? 'checked' : ''}><i></i></span>
    </label>
    <label class="fl" id="limitField">
      <span>Maandlimiet (€)</span>
      <input name="budget" inputmode="decimal" value="${unlimited ? '' : String(limit).replace('.', ',')}" ${unlimited ? 'disabled' : 'required'} placeholder="${unlimited ? 'Geen limiet' : '0,00'}">
    </label>
    <p class="mute small limit-help" id="limitHelp">${unlimited ? 'Uitgaven worden bijgehouden zonder maandelijks plafond.' : 'Stel een maandelijks plafond in voor deze categorie.'}</p>`;
}

function bindLimitToggle(wrap) {
  const box = wrap.querySelector('[name=unlimited]');
  const input = wrap.querySelector('[name=budget]');
  const help = wrap.querySelector('#limitHelp');
  const fieldWrap = wrap.querySelector('#limitField');
  if (!box || !input) return;
  const sync = () => {
    const on = box.checked;
    input.disabled = on;
    if (on) {
      input.removeAttribute('required');
      input.placeholder = 'Geen limiet';
    } else {
      input.setAttribute('required', '');
      input.placeholder = '0,00';
      if (!String(input.value || '').trim()) input.value = '50';
    }
    if (help) help.textContent = on
      ? 'Uitgaven worden bijgehouden zonder maandelijks plafond.'
      : 'Stel een maandelijks plafond in voor deze categorie.';
    if (fieldWrap) fieldWrap.classList.toggle('is-disabled', on);
  };
  box.addEventListener('change', sync);
  sync();
}

function readLimitFromForm(wrap) {
  const box = wrap.querySelector('[name=unlimited]');
  if (box && box.checked) return null;
  const input = wrap.querySelector('[name=budget]');
  return parseAmount(input ? input.value : '');
}

function openBudget(cat) {
  const wrap = openSheet(`
    <span class="sh-t">Budget bewerken</span>
    <form class="form" id="budForm" style="padding:0">
      ${field('Categorie', `<input name="name" maxlength="40" value="${esc(cat.name)}" required>`)}
      ${limitFields(categoryMonthlyLimit(cat))}
      <p class="err" id="budErr"></p>
      <button class="btn btn-primary btn-block" type="submit">Opslaan</button>
      ${delBlockBtn('data-del-cat', cat.id)}
      <button class="btn btn-ghost btn-block" type="button" data-close-sheet>Annuleren</button>
    </form>`);
  bindLimitToggle(wrap);
  wrap.querySelector('#budForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const name = String(fd.get('name') || '').trim();
    const limit = readLimitFromForm(wrap);
    if (!name || (limit != null && !(limit >= 0))) { wrap.querySelector('#budErr').textContent = 'Vul een naam en geldig bedrag in, of kies zonder maandlimiet.'; return; }
    const prev = cat.name;
    cat.name = name;
    setCategoryLimit(cat, limit);
    cat.scope = 'prive';
    state.transactions.forEach((tx) => { if (tx.categoryId === cat.id) tx.category = name; });
    state.recurring.forEach((r) => { if (r.categoryId === cat.id) r.category = name; });
    if (prev !== name) state.budgets.forEach((b) => { if (b.category === prev) b.category = name; });
    persist(); closeSheet(); render(); toast('Budget bijgewerkt');
  });
}

function openCategory(kind = 'uitgave') {
  const wrap = openSheet(`
    <span class="sh-t">Nieuwe categorie</span>
    <form class="form" id="catForm" style="padding:0">
      ${field('Naam', `<input name="name" maxlength="40" placeholder="Bijv. Gezondheid" required>`)}
      ${field('Soort', `<select name="kind"><option value="uitgave" ${kind === 'uitgave' ? 'selected' : ''}>Uitgave</option><option value="inkomst" ${kind === 'inkomst' ? 'selected' : ''}>Inkomst</option></select>`)}
      <div id="catLimitFields">${limitFields(50, { expense: kind !== 'inkomst' })}</div>
      <p class="err" id="catErr"></p>
      <button class="btn btn-primary btn-block" type="submit">Toevoegen</button>
      <button class="btn btn-ghost btn-block" type="button" data-close-sheet>Annuleren</button>
    </form>`);
  bindLimitToggle(wrap);
  wrap.querySelector('[name=kind]')?.addEventListener('change', (e) => {
    const expense = e.target.value !== 'inkomst';
    const holder = wrap.querySelector('#catLimitFields');
    if (holder) holder.innerHTML = limitFields(50, { expense });
    bindLimitToggle(wrap);
  });
  wrap.querySelector('#catForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const name = String(fd.get('name') || '').trim();
    const expense = fd.get('kind') !== 'inkomst';
    const limit = expense ? readLimitFromForm(wrap) : 0;
    if (!name) { wrap.querySelector('#catErr').textContent = 'Vul een naam in.'; return; }
    if (expense && limit != null && !(limit >= 0)) { wrap.querySelector('#catErr').textContent = 'Vul een geldig bedrag in, of kies zonder maandlimiet.'; return; }
    const kind = expense ? 'uitgave' : 'inkomst';
    unhideCategory(state, name, kind);
    state.categories.push({
      id: uid(), name, kind,
      budget: expense ? limit : 0, monthlyLimit: expense ? limit : 0,
      scope: 'prive'
    });
    persist(); closeSheet(); render(); toast('Categorie toegevoegd');
  });
}

function openDeposit(g) {
  const wrap = openSheet(`
    <span class="sh-t">Storten / bijwerken</span>
    <form class="form" id="depForm" style="padding:0">
      <p class="login-lead">${esc(g.title)} · nu ${esc(euro(g.current))} van ${esc(euro(g.target))}</p>
      ${field('Bedrag (€)', `<input name="amount" inputmode="decimal" placeholder="0,00" required>`)}
      ${field('Huidig bedrag (€)', `<input name="current" inputmode="decimal" value="${String(g.current).replace('.', ',')}">`)}
      <label class="set-row"><span><b>Vastleggen als spaartransactie</b><small>Boekt een uitgave en past rekeningen aan</small></span>
        <span class="switch"><input type="checkbox" name="recordTx" checked><i></i></span></label>
      ${field('Bronrekening', `<select name="accountId">${accountOptions(defaultAccountId(state, g.scope))}</select>`)}
      ${field('Spaarrekening (optioneel)', `<select name="savingsAccountId"><option value="">Niet bijboeken op spaarrekening</option>${state.accounts.filter((a) => a.type === 'spaar').map((a) => `<option value="${esc(a.id)}">${esc(a.name)}</option>`).join('')}</select>`)}
      <p class="err" id="depErr"></p>
      <button class="btn btn-primary btn-block" type="submit">Opslaan</button>
      <button class="btn btn-ghost btn-block" type="button" data-close-sheet>Annuleren</button>
    </form>`);
  wrap.querySelector('#depForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const amount = parseAmount(fd.get('amount'));
    const current = parseAmount(fd.get('current'));
    if (Number.isFinite(current) && current >= 0 && !(amount > 0)) {
      g.current = current;
      g.completed = g.current >= g.target;
      persist(); closeSheet(); render(); toast('Doel bijgewerkt');
      return;
    }
    if (!(amount > 0)) { wrap.querySelector('#depErr').textContent = 'Vul een storting of een nieuw huidig bedrag in.'; return; }
    depositToGoal(state, g, amount, {
      recordTx: !!fd.get('recordTx'),
      accountId: String(fd.get('accountId') || '') || null,
      savingsAccountId: String(fd.get('savingsAccountId') || '') || null
    });
    persist(); closeSheet(); render(); toast('Storting bijgeschreven');
  });
}

function splitDraftPots() {
  const preset = state.settings && state.settings.splitPreset;
  const pots = [];
  for (const g of (state.goals || []).filter((goal) => !goal.completed)) {
    const prev = preset && (preset.pots || []).find((p) => p.id === g.id && p.kind !== 'savings');
    pots.push({ id: g.id, kind: 'goal', title: g.title, mode: prev && prev.mode === 'eur' ? 'eur' : 'pct', value: prev ? prev.value : 0 });
  }
  for (const a of (state.accounts || []).filter((acc) => acc.type === 'spaar')) {
    const prev = preset && (preset.pots || []).find((p) => p.id === a.id && p.kind === 'savings');
    pots.push({ id: a.id, kind: 'savings', title: a.name, mode: prev && prev.mode === 'eur' ? 'eur' : 'pct', value: prev ? prev.value : 0 });
  }
  return pots;
}

function splitAmountFieldValue(amount) {
  return String(amount).replace('.', ',');
}

function splitNetSummaryHtml() {
  const totals = monthTotals(state);
  const leftover = Math.max(0, Math.round((totals.income - totals.expense) * 100) / 100);
  return `<p class="split-net" id="splitNet">Inkomen ${esc(euro(totals.income))} − Uitgaven ${esc(euro(totals.expense))} = ${esc(euro(leftover))} over</p>`;
}

function splitSheetHtml(amount, pots) {
  const preview = previewIncomeSplit(amount, pots);
  return `
    <span class="sh-t">Inkomen verdelen</span>
    <p class="login-lead">Verdeel een bedrag over je doelen en spaarrekening. Dit is een interne storting: doelen en rekeningen wijzigen, zonder extra uitgave in je maandtotalen.</p>
    <form class="form" id="splitForm" style="padding:0">
      ${field('Te verdelen bedrag (€)', `<input name="amount" inputmode="decimal" value="${esc(splitAmountFieldValue(amount))}" required>`)}
      ${splitNetSummaryHtml()}
      <div class="split-pots">${pots.length ? pots.map((p) => {
        const row = preview.pots.find((x) => x.id === p.id) || { euro: 0 };
        return `<div class="split-pot" data-split-pot="${esc(p.id)}" data-kind="${esc(p.kind)}">
          <div class="split-pot__top"><b>${esc(p.title)}</b><span class="amt" data-split-euro>${esc(euro(row.euro))}</span></div>
          <div class="split-pot__row">
            <div class="seg split-mode">
              <button type="button" class="${p.mode !== 'eur' ? 'on' : ''}" data-split-mode="pct">%</button>
              <button type="button" class="${p.mode === 'eur' ? 'on' : ''}" data-split-mode="eur">€</button>
            </div>
            <input name="val-${esc(p.id)}" inputmode="decimal" value="${p.value ? esc(String(p.value).replace('.', ',')) : ''}" placeholder="${p.mode === 'eur' ? '0,00' : '0'}">
          </div>
        </div>`;
      }).join('') : '<p class="mute">Maak eerst een doel of spaarrekening aan.</p>'}</div>
      <div class="split-sum">
        <div><span>Totaal verdeeld</span><b class="amt" id="splitAllocated">${esc(euro(preview.allocated))}</b></div>
        <div><span>Resterend op betaalrekening</span><b class="amt" id="splitRemain">${esc(euro(preview.remaining))}</b></div>
      </div>
      <p class="err" id="splitErr"></p>
      <button class="btn btn-primary btn-block" type="submit" ${pots.length ? '' : 'disabled'}>Verdeling toepassen</button>
      <button class="btn btn-outline btn-block" type="button" data-split-reset>Resetten</button>
      <button class="btn btn-ghost btn-block" type="button" data-close-sheet>Annuleren</button>
    </form>`;
}

function readSplitForm(wrap) {
  const amount = parseAmount(wrap.querySelector('[name=amount]') && wrap.querySelector('[name=amount]').value);
  const pots = [...wrap.querySelectorAll('[data-split-pot]')].map((el) => {
    const id = el.dataset.splitPot;
    const kind = el.dataset.kind === 'savings' ? 'savings' : 'goal';
    const mode = el.querySelector('[data-split-mode].on')?.dataset.splitMode === 'eur' ? 'eur' : 'pct';
    const value = parseAmount(el.querySelector('input') && el.querySelector('input').value);
    return { id, kind, mode, value: Number.isFinite(value) ? value : 0 };
  });
  return { amount: Number.isFinite(amount) ? amount : 0, pots };
}

function refreshSplitPreview(wrap) {
  const draft = readSplitForm(wrap);
  const preview = previewIncomeSplit(draft.amount, draft.pots);
  wrap.querySelectorAll('[data-split-pot]').forEach((el) => {
    const row = preview.pots.find((p) => p.id === el.dataset.splitPot);
    const euroEl = el.querySelector('[data-split-euro]');
    if (euroEl) euroEl.textContent = euro(row ? row.euro : 0);
  });
  const alloc = wrap.querySelector('#splitAllocated');
  const remain = wrap.querySelector('#splitRemain');
  if (alloc) alloc.textContent = euro(preview.allocated);
  if (remain) remain.textContent = euro(preview.remaining);
  return preview;
}

function resetSplitSheet(wrap) {
  wrap.querySelectorAll('[data-split-pot] input').forEach((input) => {
    input.value = '';
    input.placeholder = '0';
  });
  wrap.querySelectorAll('[data-split-pot]').forEach((pot) => {
    pot.querySelectorAll('[data-split-mode]').forEach((btn) => {
      btn.classList.toggle('on', btn.dataset.splitMode === 'pct');
    });
  });
  const amountInput = wrap.querySelector('[name=amount]');
  if (amountInput) amountInput.value = splitAmountFieldValue(suggestedSplitAmount(state));
  const err = wrap.querySelector('#splitErr');
  if (err) err.textContent = '';
  state.settings = state.settings || {};
  state.settings.splitPreset = null;
  persist();
  refreshSplitPreview(wrap);
}

function openSplitSheet() {
  const amount = suggestedSplitAmount(state);
  const pots = splitDraftPots();
  const wrap = openSheet(splitSheetHtml(amount, pots));
  wrap.querySelector('#splitForm')?.addEventListener('input', () => refreshSplitPreview(wrap));
  wrap.querySelectorAll('[data-split-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const pot = btn.closest('[data-split-pot]');
      pot.querySelectorAll('[data-split-mode]').forEach((b) => b.classList.toggle('on', b === btn));
      const input = pot.querySelector('input');
      if (input) input.placeholder = btn.dataset.splitMode === 'eur' ? '0,00' : '0';
      refreshSplitPreview(wrap);
    });
  });
  wrap.querySelector('[data-split-reset]')?.addEventListener('click', () => resetSplitSheet(wrap));
  wrap.querySelector('#splitForm')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const draft = readSplitForm(wrap);
    const preview = previewIncomeSplit(draft.amount, draft.pots);
    const err = wrap.querySelector('#splitErr');
    if (!(draft.amount > 0)) { err.textContent = 'Vul een geldig te verdelen bedrag in.'; return; }
    if (!(preview.allocated > 0)) { err.textContent = 'Kies minstens één potje met een percentage of bedrag.'; return; }
    if (preview.remaining < -0.001) { err.textContent = 'De verdeling is hoger dan het te verdelen bedrag.'; return; }
    const result = applyIncomeSplit(state, draft);
    if (!result) { err.textContent = 'Verdeling toepassen is niet gelukt.'; return; }
    persist(); closeSheet(); render(); toast('Inkomen verdeeld over je potjes');
  });
}

function openCalEvent(eventId) {
  const event = monthCalendarEvents(state).events.find((e) => e.id === eventId);
  if (!event) return;
  if (event.txId) {
    const tx = state.transactions.find((x) => x.id === event.txId);
    if (tx) { openTx(tx); return; }
  }
  const rec = state.recurring.find((r) => r.id === event.recurringId);
  if (!rec) return;
  const wrap = openSheet(`
    <span class="sh-t">${esc(event.name)}</span>
    <p class="login-lead">${esc(formatDate(event.date))} · ${esc(euroSigned(event.amount, event.type))} · ${event.status === 'geboekt' ? 'Geboekt' : 'Gepland'}</p>
    ${event.status !== 'geboekt' ? `<button class="btn btn-primary btn-block" type="button" data-log-rec="${esc(rec.id)}" ${rec.active === false ? 'disabled' : ''}>Boek deze maand</button>` : ''}
    <button class="btn btn-outline btn-block" type="button" data-edit-rec="${esc(rec.id)}">Bewerken</button>
    <button class="btn btn-ghost btn-block" type="button" data-close-sheet>Sluiten</button>
  `);
  wrap.querySelector('[data-edit-rec]')?.addEventListener('click', () => { closeSheet(); openRec(rec); });
}

function parseRoute() {
  const h = (location.hash || '#/overzicht').replace(/^#\/?/, '');
  route = ROUTES.includes(h) ? h : 'overzicht';
  if (h && !ROUTES.includes(h)) {
    overviewTab = 'overzicht';
    history.replaceState(null, '', '#/overzicht');
  }
}

function goRoute(id) {
  if (route === id) render();
  else location.hash = '#/' + id;
}

function goFromOverview(dest) {
  if (dest === 'tx' || dest === 'tx-in' || dest === 'tx-out') {
    resetTxFilters();
    txPeriod = 'maand';
    txType = dest === 'tx-in' ? 'inkomsten' : dest === 'tx-out' ? 'uitgaven' : 'alles';
    txCat = 'alles';
    txCatFromBudget = false;
    goRoute('transacties');
    return;
  }
  if (dest === 'budget' || dest === 'vast' || dest === 'kalender') {
    budgetTab = dest === 'vast' ? 'vast' : dest === 'kalender' ? 'kalender' : 'budget';
    goRoute('budget');
    return;
  }
  if (dest === 'doelen') goRoute('doelen');
}

document.getElementById('settingsBtn').addEventListener('click', openSettings);
loginBtn.addEventListener('click', openLogin);
syncBadge.addEventListener('click', () => { if (getSyncState().user) openSettings(); else openLogin(); });

document.body.addEventListener('click', async (e) => {
  const t = e.target.closest('button,a,[data-trend-month]');
  if (!t) return;
  if (t.dataset.tab === 'transacties') {
    txCat = 'alles';
    txCatFromBudget = false;
    if (route === 'transacties' && (location.hash || '#/transacties') === '#/transacties') {
      render();
    }
  } else if (t.dataset.tab) {
    txCatFromBudget = false;
  }
  if (t.dataset.closeSheet != null) { closeSheet(); return; }
  if (t.dataset.month) { calDay = ''; setMonth(shiftMonth(state.month, Number(t.dataset.month))); return; }
  if (t.dataset.trendYear) {
    trendYearManual = true;
    trendYear = (trendYear || yearFromMonth()) + Number(t.dataset.trendYear);
    render();
    return;
  }
  if (t.dataset.trendsMode) {
    trendsMode = t.dataset.trendsMode === 'forecast' ? 'forecast' : 'actual';
    render();
    return;
  }
  if (t.dataset.trendMonth) {
    trendYearManual = false;
    state.month = t.dataset.trendMonth;
    syncTrendYearFromMonth();
    overviewTab = 'overzicht';
    persist();
    goRoute('overzicht');
    return;
  }
  if (t.dataset.calDay != null) {
    calDay = calDay === t.dataset.calDay ? '' : t.dataset.calDay;
    render();
    const target = calDay ? document.getElementById('cal-' + calDay) : document.querySelector('.cal-card');
    if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    return;
  }
  if (t.dataset.calEvent) { openCalEvent(t.dataset.calEvent); return; }
  if (t.dataset.txperiod) {
    txPeriod = t.dataset.txperiod;
    const q = quarterOf(state.month);
    txYear = q.year;
    txQuarter = q.quarter;
    render();
    return;
  }
  if (t.dataset.gotoMonth) {
    txPeriod = 'maand';
    setMonth(t.dataset.gotoMonth);
    return;
  }
  if (t.dataset.gotoQuarter) {
    txPeriod = 'kwartaal';
    txQuarter = Number(t.dataset.gotoQuarter) || 1;
    txYear = Number(t.dataset.gotoYear) || quarterOf(state.month).year;
    render();
    return;
  }
  if (t.dataset.gotoYear && !t.dataset.gotoQuarter) {
    txPeriod = 'jaar';
    txYear = Number(t.dataset.gotoYear) || quarterOf(state.month).year;
    render();
    return;
  }
  if (t.dataset.clearTxquery) {
    txQuery = '';
    render();
    return;
  }
  if (t.dataset.gotoAllTx) {
    resetTxFilters();
    txPeriod = 'alles';
    if (route === 'transacties') render();
    else location.hash = '#/transacties';
    return;
  }
  if (t.dataset.resetTxfilters) {
    resetTxFilters();
    render();
    return;
  }
  if (t.dataset.quarter) {
    const next = shiftQuarter(txYear, txQuarter, Number(t.dataset.quarter));
    txYear = next.year;
    txQuarter = next.quarter;
    render();
    return;
  }
  if (t.dataset.setq) { txQuarter = Number(t.dataset.setq) || 1; render(); return; }
  if (t.dataset.year) { txYear = (txYear || quarterOf(state.month).year) + Number(t.dataset.year); render(); return; }
  if (t.dataset.ovtab) {
    overviewTab = t.dataset.ovtab;
    render();
    return;
  }
  if (t.dataset.budtab) { budgetTab = t.dataset.budtab; if (budgetTab !== 'kalender') calDay = ''; render(); return; }
  if (t.dataset.ovGo) { goFromOverview(t.dataset.ovGo); return; }
  if (t.dataset.act === 'new-tx') { openTx(null); return; }
  if (t.dataset.act === 'split-income') { openSplitSheet(); return; }
  if (t.dataset.act === 'new-goal') { openGoal(null); return; }
  if (t.dataset.act === 'new-note') { openNote(null); return; }
  if (t.dataset.act === 'new-cat') { openCategory('uitgave'); return; }
  if (t.dataset.budgetTx) {
    txCat = t.dataset.budgetTx;
    txType = 'uitgaven';
    txPeriod = 'maand';
    txQuery = '';
    txCatFromBudget = true;
    if (route === 'transacties') render();
    else location.hash = '#/transacties';
    return;
  }
  if (t.dataset.act === 'new-rec') { openRec(null); return; }
  if (t.dataset.act === 'new-acc') { openAcc(null); return; }
  if (t.dataset.act === 'login') { closeSheet(); openLogin(); return; }
  if (t.dataset.editTx) { openTx(state.transactions.find((x) => x.id === t.dataset.editTx)); return; }
  if (t.dataset.editGoal) { openGoal(state.goals.find((x) => x.id === t.dataset.editGoal)); return; }
  if (t.dataset.editNote) { openNote(state.notes.find((x) => x.id === t.dataset.editNote)); return; }
  if (t.dataset.editBudget) { openBudget(categoryById(state, t.dataset.editBudget)); return; }
  if (t.dataset.editRec) { openRec(state.recurring.find((x) => x.id === t.dataset.editRec)); return; }
  if (t.dataset.editAcc) { openAcc(state.accounts.find((x) => x.id === t.dataset.editAcc)); return; }
  if (t.dataset.txtype) { txType = t.dataset.txtype; render(); return; }
  if (t.dataset.txcat) { txCat = t.dataset.txcat; if (txCat === 'alles') txCatFromBudget = false; render(); return; }
  if (t.dataset.goalcat) { goalCat = t.dataset.goalcat; render(); return; }
  if (t.dataset.ntag) { noteTag = t.dataset.ntag; render(); return; }
  if (t.dataset.balAcc) {
    const a = accountById(state, t.dataset.balAcc);
    const raw = await ui.prompt({ title: 'Saldo bijwerken', message: a.name, placeholder: '0,00', value: String(a.balance).replace('.', ','), confirm: 'Opslaan' });
    if (raw == null) return;
    const n = parseAmount(raw);
    if (!Number.isFinite(n)) { toast('Ongeldig bedrag'); return; }
    a.balance = n; persist(); render(); toast('Saldo bijgewerkt');
    return;
  }
  if (t.dataset.logRec) {
    const r = state.recurring.find((x) => x.id === t.dataset.logRec);
    if (!r || r.active === false) { toast('Deze post is gepauzeerd'); return; }
    if (recurringBookedInMonth(state, r, state.month)) { toast('Deze post is deze maand al geboekt'); return; }
    const tx = bookRecurringThisMonth(state, r, state.month);
    if (!tx) { toast('Boeken mislukt'); return; }
    persist(); if (t.closest('.sheet')) closeSheet(); render(); toast('Geboekt voor deze maand');
    return;
  }
  if (t.dataset.unbookRec) {
    const r = state.recurring.find((x) => x.id === t.dataset.unbookRec);
    if (!r) { toast('Vaste last niet gevonden'); return; }
    const tx = unbookRecurringThisMonth(state, r, state.month);
    if (!tx) { toast('Geen boeking om ongedaan te maken'); return; }
    persist(); render(); toast('Boeking ongedaan gemaakt');
    return;
  }
  if (t.dataset.pauseRec) {
    const r = state.recurring.find((x) => x.id === t.dataset.pauseRec);
    r.active = r.active === false;
    persist(); render(); toast(r.active ? 'Hervat' : 'Gepauzeerd');
    return;
  }
  if (t.dataset.deposit) {
    const g = state.goals.find((x) => x.id === t.dataset.deposit);
    if (g) openDeposit(g);
    return;
  }
  if (t.dataset.completeGoal) {
    const g = state.goals.find((x) => x.id === t.dataset.completeGoal);
    g.completed = true; g.current = Math.max(g.current, g.target);
    persist(); render(); toast('Doel afgerond');
    return;
  }
  if (t.dataset.delGoal) {
    if (await ui.confirm({ title: 'Doel verwijderen?', message: 'Dit doel verdwijnt uit je overzicht.', confirm: 'Verwijderen', danger: true })) {
      state.goals = state.goals.filter((x) => x.id !== t.dataset.delGoal);
      persist(); if (t.closest('.sheet form')) closeSheet(); render(); toast('Doel verwijderd');
    }
    return;
  }
  if (t.dataset.delTx) {
    if (await ui.confirm({ title: 'Transactie verwijderen?', message: 'Deze transactie wordt definitief verwijderd.', confirm: 'Verwijderen', danger: true })) {
      removeTransaction(state, t.dataset.delTx);
      persist(); closeSheet(); render(); toast('Transactie verwijderd');
    }
    return;
  }
  if (t.dataset.delNote) {
    if (await ui.confirm({ title: 'Notitie verwijderen?', message: 'Deze notitie wordt verwijderd.', confirm: 'Verwijderen', danger: true })) {
      state.notes = state.notes.filter((x) => x.id !== t.dataset.delNote);
      persist(); closeSheet(); render(); toast('Notitie verwijderd');
    }
    return;
  }
  if (t.dataset.delRec) {
    if (await ui.confirm({ title: 'Vaste last verwijderen?', message: 'Deze post verdwijnt uit je vaste lasten.', confirm: 'Verwijderen', danger: true })) {
      removeRecurring(state, t.dataset.delRec);
      persist(); if (t.closest('.sheet form')) closeSheet(); render(); toast('Vaste last verwijderd');
    }
    return;
  }
  if (t.dataset.delAcc) {
    if (await ui.confirm({ title: 'Rekening verwijderen?', message: 'Gekoppelde transacties blijven staan, zonder rekening.', confirm: 'Verwijderen', danger: true })) {
      state.accounts = state.accounts.filter((x) => x.id !== t.dataset.delAcc);
      state.transactions.forEach((tx) => { if (tx.accountId === t.dataset.delAcc) tx.accountId = null; });
      persist(); if (t.closest('.sheet form')) closeSheet(); render(); toast('Rekening verwijderd');
    }
    return;
  }
  if (t.dataset.pinNote) {
    const n = state.notes.find((x) => x.id === t.dataset.pinNote);
    n.pinned = !n.pinned; n.updatedAt = Date.now();
    persist(); closeSheet(); render(); toast(n.pinned ? 'Notitie vastgezet' : 'Notitie losgemaakt');
    return;
  }
  if (t.dataset.delCat) {
    const c = categoryById(state, t.dataset.delCat);
    if (await ui.confirm({ title: 'Categorie verwijderen?', message: c.name + ' verdwijnt. Bestaande transacties blijven staan.', confirm: 'Verwijderen', danger: true })) {
      removeCategory(state, c.id);
      persist();
      if (t.closest('.sheet form')) closeSheet();
      else {
        const list = t.closest('.sheet') && t.closest('.sheet').querySelector('#settingsCatList');
        if (list) list.innerHTML = settingsCategoryRows();
        else t.closest('.li')?.remove();
      }
      render(); toast('Categorie verwijderd');
    }
    return;
  }
  if (t.dataset.act === 'load-demo') {
    if (await ui.confirm({ title: 'Voorbeelddata laden?', message: 'Huidige gegevens worden vervangen door Nederlandse voorbeelddata.', confirm: 'Laden' })) {
      state = seedState(); persist(); closeSheet(); render(); toast('Voorbeelddata geladen');
    }
    return;
  }
  if (t.dataset.act === 'clear-app') {
    if (await ui.confirm({ title: 'Lege app starten?', message: 'Alle transacties, doelen en notities worden gewist. Standaardcategorieën blijven staan.', confirm: 'Wissen', danger: true })) {
      const month = state.month;
      state = emptyState(); state.month = month; persist(); closeSheet(); render(); toast('App geleegd');
    }
    return;
  }
  if (t.dataset.act === 'export-json') {
    download('thp-finance-backup.json', exportJSON(state), 'application/json');
    toast('JSON geëxporteerd');
    return;
  }
  if (t.dataset.act === 'export-csv') {
    download('thp-finance-transacties.csv', exportCSV(state), 'text/csv;charset=utf-8');
    toast('CSV geëxporteerd');
    return;
  }
  if (t.dataset.act === 'export-budget-csv') {
    download('thp-finance-budgetten.csv', exportBudgetCSV(state), 'text/csv;charset=utf-8');
    toast('Budget-CSV geëxporteerd');
    return;
  }
  if (t.dataset.act === 'export-goal-csv') {
    download('thp-finance-doelen.csv', exportGoalsCSV(state), 'text/csv;charset=utf-8');
    toast('Doelen-CSV geëxporteerd');
    return;
  }
  if (t.dataset.act === 'import-json' || t.dataset.act === 'import-csv') {
    document.getElementById('importFile')?.click();
    return;
  }
  if (t.dataset.act === 'upload-local') {
    const res = await pushState(state);
    if (res.status === 'fout') toast(res.lastError || 'Uploaden mislukt');
    else { closeSheet(); render(); toast('Lokale data staat in THP Cloud'); }
    return;
  }
  if (t.dataset.act === 'sync-now') {
    const res = await pushState(state);
    if (res.status === 'fout') toast(res.lastError || 'Synchroniseren mislukt');
    else { closeSheet(); render(); toast('Lokale data gesynchroniseerd naar THP Cloud'); }
    return;
  }
  if (t.dataset.act === 'pull-cloud') {
    if (!(await ui.confirm({ title: 'Ophalen uit cloud?', message: 'Lokale wijzigingen worden vervangen door de data in THP Cloud.', confirm: 'Ophalen' }))) return;
    const pulled = await pullState(state);
    if (pulled.state) {
      state = pulled.state;
      saveState(state);
      closeSheet(); render(); toast('Data opgehaald uit THP Cloud');
    } else if (pulled.empty) {
      closeSheet(); render(); toast('THP Cloud is nog leeg');
    } else {
      toast(pulled.error || getSyncState().lastError || 'Ophalen mislukt');
    }
    return;
  }
  if (t.dataset.act === 'logout') {
    await signOutCloud();
    closeSheet(); render(); toast('Uitgelogd. Data blijft lokaal staan.');
  }
});

document.body.addEventListener('change', async (e) => {
  if (e.target.id === 'importFile' && e.target.files && e.target.files[0]) {
    try {
      const file = e.target.files[0];
      const text = await file.text();
      if (/\.csv$/i.test(file.name) || looksLikeBudgetCSV(text) || looksLikeTxCSV(text) || looksLikeGoalsCSV(text)) {
        if (looksLikeBudgetCSV(text)) {
          const count = importBudgetCSV(state, text);
          if (!count) throw new Error('csv');
          persist(); closeSheet(); render(); toast(count + ' budgetten geïmporteerd');
        } else if (looksLikeGoalsCSV(text)) {
          const count = importGoalsCSV(state, text);
          if (!count) throw new Error('csv');
          persist(); closeSheet(); render(); toast(count + ' doelen geïmporteerd');
        } else {
          const count = importTxCSV(state, text);
          if (!count) throw new Error('csv');
          persist(); closeSheet(); render(); toast(count + ' transacties geïmporteerd');
        }
      } else {
        const parsed = JSON.parse(text);
        state = normalize(parsed.data || parsed);
        persist(); closeSheet(); render(); toast('Back-up geïmporteerd');
      }
    } catch (err) {
      toast('Importeren mislukt');
    }
    e.target.value = '';
  }
});

document.body.addEventListener('input', (e) => {
  if (e.target.id === 'txSearch') { txQuery = e.target.value; const keep = e.target.selectionStart; render(); const el = document.getElementById('txSearch'); if (el) { el.focus(); el.setSelectionRange(keep, keep); } }
  if (e.target.id === 'noteSearch') { noteQuery = e.target.value; const keep = e.target.selectionStart; render(); const el = document.getElementById('noteSearch'); if (el) { el.focus(); el.setSelectionRange(keep, keep); } }
});

window.addEventListener('hashchange', () => {
  const prev = route;
  parseRoute();
  if (route === 'transacties' && prev !== 'transacties' && !txCatFromBudget) txCat = 'alles';
  txCatFromBudget = false;
  render();
  window.scrollTo(0, 0);
});
window.addEventListener('scroll', () => { document.documentElement.classList.toggle('is-scrolled', window.scrollY > 4); }, { passive: true });
window.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeSheet(); });

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => { navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {}); });
}

let cloudUserId = null;
onSync(async (sync) => {
  renderChrome();
  const id = sync.user ? sync.user.id : null;
  if (id && id !== cloudUserId) {
    cloudUserId = id;
    await afterLogin();
  }
  if (!id) cloudUserId = null;
  renderCloudBanner();
});

async function boot() {
  parseRoute();
  if (!location.hash) location.hash = '#/overzicht';
  render();
  await initSync();
  if (getSyncState().user) {
    cloudUserId = getSyncState().user.id;
    await afterLogin();
  } else renderChrome();
}

boot();
