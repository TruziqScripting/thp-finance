import './styles.css';
import './tiles.css';
import { MONTHS_SHORT, clamp, esc, euro, euroSigned, formatDate, formatStamp, isoDate, monthLabel, parseAmount, pct, shiftMonth, uid } from './format.js';
import {
  ACCOUNT_TYPES, BTW_RATES, RECUR, SCOPES, accountById, advanceRecurring, bookSalaryAsIncome,
  categoryById, download, emptyState, exportCSV, exportJSON, exportSalaryCSV, filterSalaries,
  loadState, localHasFinanceData, monthForecast, monthTotals, monthTransactions, netWorth,
  normalize, recurringTotals, salaryAlreadyBooked, salaryChartMonths, salaryEmployers,
  salaryKpis, salaryYears, saveState, scopedState, seedState, syncBudgetRows, taxReserve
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
const ROUTES = [...TABS.map((t) => t.id), 'salaris'];

const ICONS = {
  home: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 11.5 12 4l8 7.5"/><path d="M6.5 10.5V20h11V10.5"/></svg>',
  list: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M8 7h12M8 12h12M8 17h12"/><path d="M4 7h.01M4 12h.01M4 17h.01"/></svg>',
  budget: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3.5" y="5" width="17" height="14" rx="2"/><path d="M3.5 10h17M8 15h3"/></svg>',
  goal: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/></svg>',
  note: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M7 4h8l4 4v12H7z"/><path d="M15 4v4h4M9 12h6M9 16h4"/></svg>',
  pay: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3.5" y="6" width="17" height="12" rx="2"/><path d="M3.5 10h17M8 14h3"/></svg>',
  plus: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 5v14M5 12h14"/></svg>',
  chevL: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M15 5 8 12l7 7"/></svg>',
  chevR: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="m9 5 7 7-7 7"/></svg>'
};

let state = loadState();
let route = 'overzicht';
let overviewTab = 'overzicht';
let budgetTab = 'budget';
let txQuery = '';
let txType = 'alles';
let txCat = 'alles';
let noteQuery = '';
let noteTag = 'alles';
let salaryYear = String(new Date().getFullYear());
let salaryEmployer = 'alles';

const app = document.getElementById('app');
const tabbar = document.getElementById('tabbar');
const syncBadge = document.getElementById('syncBadge');
const loginBtn = document.getElementById('loginBtn');

function persist() {
  syncBudgetRows(state);
  saveState(state);
  schedulePush(state);
}
function viewState() { return scopedState(state); }
function cats(kind) { return viewState().categories.filter((c) => !kind || c.kind === kind); }
function catName(id, fallback) {
  const c = categoryById(state, id);
  return c ? c.name : (fallback || 'Onbekend');
}
function scopeLabel(scope) { return scope === 'zakelijk' ? 'Zakelijk' : 'Privé'; }
function defaultScope() { return state.scope === 'zakelijk' ? 'zakelijk' : 'prive'; }

function setMonth(key) {
  state.month = key;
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

function scopeBar() {
  return `<div class="scopebar"><div class="seg">${SCOPES.map((s) => `<button type="button" class="${state.scope === s.id ? 'on' : ''}" data-scope="${s.id}">${s.label}</button>`).join('')}</div></div>`;
}

function renderChrome() {
  const sync = getSyncState();
  syncBadge.textContent = sync.status === 'bezig' ? 'Sync…' : sync.badge;
  syncBadge.classList.toggle('cloud', !!sync.user);
  syncBadge.classList.toggle('busy', sync.status === 'bezig');
  loginBtn.hidden = !!sync.user;
  loginBtn.textContent = 'Inloggen';
}

function renderTabs() {
  tabbar.innerHTML = TABS.map((t) => {
    const active = route === t.id || (t.id === 'overzicht' && route === 'salaris');
    return `<a href="#/${t.id}" class="${active ? 'active' : ''}" data-tab="${t.id}">${ICONS[t.icon]}<span>${t.label}</span></a>`;
  }).join('');
}

function overviewSeg(active) {
  return `<div class="seg" style="margin-bottom:12px">
      <button type="button" class="${active === 'overzicht' ? 'on' : ''}" data-ovtab="overzicht">Overzicht</button>
      <button type="button" class="${active === 'vermogen' ? 'on' : ''}" data-ovtab="vermogen">Vermogen</button>
      <button type="button" class="${active === 'salaris' ? 'on' : ''}" data-ovtab="salaris">Salaris</button>
    </div>`;
}

function render() {
  renderChrome();
  renderTabs();
  const view = ({ overzicht: viewOverview, transacties: viewTx, budget: viewBudget, doelen: viewGoals, notes: viewNotes, salaris: viewSalary })[route] || viewOverview;
  app.innerHTML = `<div class="page">${scopeBar()}${view()}</div>`;
}

function viewOverview() {
  if (overviewTab === 'vermogen') return viewWealth();
  if (route === 'salaris') return viewSalary();
  const t = monthTotals(state);
  const lastSal = filterSalaries(state, { year: 'alles' })[0];
  const save = t.income ? Math.round((t.net / t.income) * 100) : 0;
  const expenseCats = cats('uitgave');
  const budgetTotal = expenseCats.reduce((s, c) => s + (Number(c.budget) || 0), 0);
  const budgetUsed = t.expense;
  const budgetPct = pct(budgetUsed, budgetTotal);
  const maxFlow = Math.max(t.income, t.expense, 1);
  const breakdown = expenseCats
    .map((c) => ({ ...c, spent: t.byCat[c.id] || 0 }))
    .filter((c) => c.spent > 0)
    .sort((a, b) => b.spent - a.spent);
  const recent = t.rows.slice(0, 5);
  const goals = viewState().goals.filter((g) => !g.completed).slice(0, 3);
  const forecast = monthForecast(state);
  const tax = taxReserve(state);
  const showTax = state.scope !== 'prive';

  return `
    <p class="eyebrow">Financiën</p>
    <div class="hub-head"><div><h1 class="h1">Overzicht</h1></div></div>
    ${overviewSeg('overzicht')}
    ${monthBar()}
    <div class="card kpi-wide">
      <span class="eyebrow">Netto saldo</span>
      <strong>${esc(euro(t.net))}</strong>
      <p>${esc(monthLabel(state.month))} · inkomsten min uitgaven${state.scope !== 'alles' ? ' · ' + scopeLabel(state.scope) : ''}</p>
    </div>
    <div class="thp-grid" style="margin-bottom:10px">
      <div class="thp-tile"><span class="thp-tile__icon">${ICONS.list}</span><span class="thp-tile__label">Inkomsten</span><span class="thp-tile__sub">${esc(euro(t.income, 0))}</span></div>
      <div class="thp-tile"><span class="thp-tile__icon">${ICONS.budget}</span><span class="thp-tile__label">Uitgaven</span><span class="thp-tile__sub">${esc(euro(t.expense, 0))}</span></div>
      <div class="thp-tile"><span class="thp-tile__icon">${ICONS.goal}</span><span class="thp-tile__label">Spaarquote</span><span class="thp-tile__sub">${save}%</span></div>
      <div class="thp-tile ${budgetUsed > budgetTotal && budgetTotal ? 'stat alert' : ''}"><span class="thp-tile__icon">${ICONS.home}</span><span class="thp-tile__label">Budget</span><span class="thp-tile__sub">${budgetTotal ? budgetPct + '%' : '—'}</span></div>
    </div>
    <a class="thp-tile thp-tile--wide sal-short" href="#/salaris">
      <span class="thp-tile__icon">${ICONS.pay}</span>
      <span class="sal-short-tx"><span class="thp-tile__label">Salaris</span><span class="thp-tile__sub">${lastSal ? esc(euro(lastSal.netAmount)) + ' · ' + esc(monthLabel(lastSal.payMonth)) + ' · ' + esc(lastSal.employer) : 'Loonstroken, jaaroverzicht en boeken als inkomst'}</span></span>
      <span class="mute small">Open</span>
    </a>
    <button class="btn btn-primary btn-block" type="button" data-act="new-tx">${ICONS.plus} Nieuwe transactie</button>
    <p class="sec">Maandprognose</p>
    <div class="card kpi-wide">
      <span class="eyebrow">Verwacht netto</span>
      <strong>${esc(euro(forecast.expectedNet))}</strong>
      <p>Nu ${esc(euro(t.net))} · nog ${esc(euro(forecast.upIn))} in · ${esc(euro(forecast.upOut))} vaste lasten · ${esc(euro(forecast.remainingBudget))} budget over</p>
    </div>
    ${forecast.upcoming.length ? `<div class="list">${forecast.upcoming.slice(0, 5).map((r) => `<div class="li"><span class="li-ic">${r.type === 'inkomst' ? '+' : '−'}</span><span class="li-tx"><b>${esc(r.name)}</b><small>${esc(formatDate(r.occurrenceDate))} · ${esc(scopeLabel(r.scope))}</small></span><span class="li-meta">${esc(euroSigned(r.amount, r.type))}</span></div>`).join('')}</div>` : ''}
    ${showTax ? `<p class="sec">BTW & belastingreserve</p>
    <div class="card kpi-wide">
      <span class="eyebrow">Zakelijk deze maand</span>
      <strong>${esc(euro(tax.netAfter))}</strong>
      <p>Winst ${esc(euro(tax.profit))} · BTW-reserve ${esc(euro(tax.btwReserve))} · IB ${state.settings.taxReservePct}% = ${esc(euro(tax.taxReserve))}</p>
    </div>` : ''}
    <p class="sec">Cashflow</p>
    <div class="card cash">
      <div class="cash-row"><span>Inkomsten</span><div class="cash-track"><i style="width:${(t.income / maxFlow) * 100}%"></i></div><b>${esc(euro(t.income, 0))}</b></div>
      <div class="cash-row"><span>Uitgaven</span><div class="cash-track out"><i style="width:${(t.expense / maxFlow) * 100}%"></i></div><b>${esc(euro(t.expense, 0))}</b></div>
    </div>
    <p class="sec">Uitgaven per categorie</p>
    <div class="card break">
      ${breakdown.length ? breakdown.map((c) => {
        const p = pct(c.spent, t.expense);
        return `<div class="break-row"><div class="break-top"><b>${esc(c.name)}</b><span>${esc(euro(c.spent))}</span></div><div class="bar"><i style="width:${p}%"></i></div></div>`;
      }).join('') : '<div class="break-row mute">Nog geen uitgaven in deze maand.</div>'}
    </div>
    <p class="sec">Recente transacties</p>
    ${recent.length ? `<div class="list">${recent.map(txRow).join('')}</div>` : empty('Nog geen transacties', 'Voeg je eerste inkomst of uitgave toe.')}
    <p class="sec">Actieve doelen</p>
    ${goals.length ? goals.map(goalCard).join('') : empty('Geen actieve doelen', 'Maak een spaardoel aan onder Doelen.')}
  `;
}

function viewWealth() {
  const w = netWorth(state);
  return `
    <p class="eyebrow">Rekeningen</p>
    <div class="hub-head"><div><h1 class="h1">Vermogen</h1></div>
      <button class="btn btn-primary btn-sm" type="button" data-act="new-acc">${ICONS.plus} Rekening</button></div>
    ${overviewSeg('vermogen')}
    <div class="card kpi-wide">
      <span class="eyebrow">Totale vermogen</span>
      <strong>${esc(euro(w.total))}</strong>
      <p>Bezittingen ${esc(euro(w.assets))} − schulden ${esc(euro(w.liabilities))}</p>
    </div>
    ${w.accounts.length ? w.accounts.map((a) => {
      const type = ACCOUNT_TYPES.find((t) => t.id === a.type);
      return `<article class="card acc-card">
        <div class="acc-top"><div><b>${esc(a.name)}</b><div class="mute small">${esc(type ? type.label : a.type)} · ${esc(scopeLabel(a.scope))}</div></div>
          <span class="badge">${a.liability || a.type === 'schuld' ? 'Schuld' : 'Tegoed'}</span></div>
        <div class="acc-bal" style="margin-top:10px">${esc(euro(a.balance))}</div>
        ${a.notes ? `<p class="mute small" style="margin:6px 0 0">${esc(a.notes)}</p>` : ''}
        <div class="goal-acts">
          <button class="btn btn-primary btn-sm" type="button" data-bal-acc="${esc(a.id)}">Saldo</button>
          <button class="btn btn-outline btn-sm" type="button" data-edit-acc="${esc(a.id)}">Bewerk</button>
          <button class="btn btn-ghost btn-sm" type="button" data-del-acc="${esc(a.id)}">Verwijder</button>
        </div>
      </article>`;
    }).join('') : empty('Nog geen rekeningen', 'Voeg een betaal-, spaar- of zakelijke rekening toe.')}
  `;
}

function amtField(n) {
  return n == null || n === '' ? '' : String(n).replace('.', ',');
}

function yearBar() {
  const years = salaryYears(state);
  return `<div class="chips scroll" role="tablist" aria-label="Jaarfilter">
    <button class="chip ${salaryYear === 'alles' ? 'on' : ''}" type="button" data-salyear="alles">Alle jaren</button>
    ${years.map((y) => `<button class="chip ${salaryYear === y ? 'on' : ''}" type="button" data-salyear="${esc(y)}">${esc(y)}</button>`).join('')}
  </div>`;
}

function salaryChart(months) {
  const max = Math.max(1, ...months.map((m) => Math.max(m.gross, m.net)));
  const w = 360;
  const h = 188;
  const padL = 6;
  const padB = 32;
  const padT = 10;
  const innerW = w - padL * 2;
  const innerH = h - padB - padT;
  const group = innerW / Math.max(months.length, 1);
  const barW = Math.min(9, Math.max(4, group * 0.28));
  const bars = months.map((m, i) => {
    const cx = padL + group * i + group / 2;
    const gh = (m.gross / max) * innerH;
    const nh = (m.net / max) * innerH;
    const gy = padT + innerH - gh;
    const ny = padT + innerH - nh;
    const short = MONTHS_SHORT[Number(m.key.slice(5)) - 1] || m.key.slice(5);
    return `<g>
      <rect class="sal-bar-gross" x="${(cx - barW - 1).toFixed(1)}" y="${gy.toFixed(1)}" width="${barW.toFixed(1)}" height="${Math.max(gh, m.gross ? 2 : 0).toFixed(1)}" rx="2"/>
      <rect class="sal-bar-net" x="${(cx + 1).toFixed(1)}" y="${ny.toFixed(1)}" width="${barW.toFixed(1)}" height="${Math.max(nh, m.net ? 2 : 0).toFixed(1)}" rx="2"/>
      <text class="sal-bar-lbl" x="${cx.toFixed(1)}" y="${h - 8}" text-anchor="middle">${short}</text>
    </g>`;
  }).join('');
  return `<div class="card sal-chart">
    <div class="sal-legend"><span><i class="gross"></i>Bruto</span><span><i class="net"></i>Netto</span></div>
    <svg viewBox="0 0 ${w} ${h}" role="img" aria-label="Bruto versus netto per maand">${bars}</svg>
  </div>`;
}

function salaryCard(s) {
  const booked = salaryAlreadyBooked(state, s);
  const hours = s.hoursWorked != null && s.hourlyRate != null
    ? `${String(s.hoursWorked).replace('.', ',')} u × ${euro(s.hourlyRate)}`
    : '';
  return `<article class="card sal-card">
    <div class="sal-top">
      <div>
        <b>${esc(monthLabel(s.payMonth))}</b>
        <div class="mute small">${esc(s.employer)} · ${esc(scopeLabel(s.scope))} · ${esc(formatDate(s.payDate))}${booked ? ' · geboekt' : ''}</div>
      </div>
      <span class="sal-net">${esc(euro(s.netAmount))}</span>
    </div>
    <div class="sal-meta">
      <span>Bruto ${esc(euro(s.grossAmount))}</span>
      <span>Inhoudingen ${esc(euro(s.taxWithheld))}</span>
      ${hours ? `<span>${esc(hours)}</span>` : ''}
      ${s.holidayAllowance ? `<span>Vakantiegeld ${esc(euro(s.holidayAllowance))}</span>` : ''}
      ${s.bonusAmount ? `<span>Bonus ${esc(euro(s.bonusAmount))}</span>` : ''}
    </div>
    ${s.note ? `<p class="mute small" style="margin:8px 0 0">${esc(s.note)}</p>` : ''}
    <div class="goal-acts">
      ${booked ? '' : `<button class="btn btn-primary btn-sm" type="button" data-book-sal="${esc(s.id)}">Boek als inkomst</button>`}
      <button class="btn btn-outline btn-sm" type="button" data-edit-sal="${esc(s.id)}">Bewerk</button>
      <button class="btn btn-ghost btn-sm" type="button" data-del-sal="${esc(s.id)}">Verwijder</button>
    </div>
  </article>`;
}

function viewSalary() {
  const kpis = salaryKpis(state, salaryYear);
  const months = salaryChartMonths(state, salaryYear);
  const employers = salaryEmployers(state);
  const rows = filterSalaries(state, { year: salaryYear, employer: salaryEmployer });
  const last = kpis.last;
  const yearLabel = salaryYear === 'alles' ? 'alle jaren' : salaryYear;
  return `
    <p class="eyebrow">Loonstroken</p>
    <div class="hub-head"><div><h1 class="h1">Salaris</h1></div>
      <button class="btn btn-primary btn-sm" type="button" data-act="new-sal">${ICONS.plus} Loonstrook</button></div>
    ${overviewSeg('salaris')}
    ${yearBar()}
    <div class="stats sal-kpis">
      <div class="stat">
        <span>Laatste netto salaris</span>
        <b>${last ? esc(euro(last.netAmount)) : '—'}</b>
        <span>${last ? esc(monthLabel(last.payMonth)) + ' · ' + esc(last.employer) : 'Nog geen loonstrook'}</span>
      </div>
      <div class="stat">
        <span>Gemiddeld netto / maand</span>
        <b>${esc(euro(kpis.avgNet))}</b>
        <span>${kpis.monthCount} ${kpis.monthCount === 1 ? 'maand' : 'maanden'} · ${esc(yearLabel)}</span>
      </div>
      <div class="stat">
        <span>Jaartotaal netto</span>
        <b>${esc(euro(kpis.netTotal))}</b>
        <span>Bruto ${esc(euro(kpis.grossTotal))} · netto-ratio ${String(kpis.ratio).replace('.', ',')}%</span>
      </div>
      <div class="stat">
        <span>Vakantiegeld & toeslagen</span>
        <b>${esc(euro(kpis.holidayTotal + kpis.bonusTotal))}</b>
        <span>Vakantiegeld ${esc(euro(kpis.holidayTotal))} · bonus ${esc(euro(kpis.bonusTotal))}</span>
      </div>
    </div>
    <p class="sec">Bruto vs. netto</p>
    ${months.some((m) => m.gross || m.net) ? salaryChart(months) : empty('Nog geen grafiek', 'Voeg loonstroken toe om bruto en netto per maand te zien.')}
    <p class="sec">Salarisoverzicht</p>
    <div class="chips scroll">
      <button class="chip ${salaryEmployer === 'alles' ? 'on' : ''}" type="button" data-salemp="alles">Alle werkgevers</button>
      ${employers.map((name) => `<button class="chip ${salaryEmployer === name ? 'on' : ''}" type="button" data-salemp="${esc(name)}">${esc(name)}</button>`).join('')}
    </div>
    ${rows.length ? rows.map(salaryCard).join('') : empty('Geen loonstroken', 'Pas het jaar of de werkgever aan, of voeg een salaris toe.')}
  `;
}

function txRow(tx) {
  return `<button class="li" type="button" data-edit-tx="${esc(tx.id)}">
    <span class="li-ic">${tx.type === 'inkomst' ? '+' : '−'}</span>
    <span class="li-tx"><b>${esc(tx.description)}</b><small>${esc(catName(tx.categoryId, tx.category))} · ${esc(formatDate(tx.occurrenceDate || tx.date))} · ${esc(scopeLabel(tx.scope))}${tx.recurrence && tx.recurrence !== 'eenmalig' ? ' · ' + esc(tx.recurrence) : ''}</small></span>
    <span class="li-meta tx-amt">${esc(euroSigned(tx.amount, tx.type))}</span>
  </button>`;
}

function viewTx() {
  let rows = monthTransactions(state);
  if (txType !== 'alles') rows = rows.filter((r) => r.type === (txType === 'inkomsten' ? 'inkomst' : 'uitgave'));
  if (txCat !== 'alles') rows = rows.filter((r) => r.categoryId === txCat);
  if (txQuery.trim()) {
    const q = txQuery.trim().toLowerCase();
    rows = rows.filter((r) => (r.description + ' ' + (r.note || '') + ' ' + catName(r.categoryId, r.category)).toLowerCase().includes(q));
  }
  return `
    <p class="eyebrow">Inkomsten & uitgaven</p>
    <div class="hub-head"><div><h1 class="h1">Transacties</h1></div>
      <button class="btn btn-primary btn-sm" type="button" data-act="new-tx">${ICONS.plus} Nieuw</button></div>
    ${monthBar()}
    <input class="search" id="txSearch" type="search" placeholder="Zoek op omschrijving of categorie" value="${esc(txQuery)}">
    <div class="seg" style="margin-bottom:10px">
      ${[['alles', 'Alles'], ['inkomsten', 'Inkomsten'], ['uitgaven', 'Uitgaven']].map(([id, l]) => `<button type="button" class="${txType === id ? 'on' : ''}" data-txtype="${id}">${l}</button>`).join('')}
    </div>
    <div class="chips scroll">
      <button class="chip ${txCat === 'alles' ? 'on' : ''}" type="button" data-txcat="alles">Alle categorieën</button>
      ${cats().map((c) => `<button class="chip ${txCat === c.id ? 'on' : ''}" type="button" data-txcat="${esc(c.id)}">${esc(c.name)}</button>`).join('')}
    </div>
    ${rows.length ? `<div class="list">${rows.map(txRow).join('')}</div>` : empty('Geen transacties', 'Pas de filters aan of voeg een transactie toe.')}
  `;
}

function viewBudget() {
  if (budgetTab === 'vast') return viewRecurring();
  const t = monthTotals(state);
  const expenseCats = cats('uitgave');
  const limit = expenseCats.reduce((s, c) => s + (Number(c.budget) || 0), 0);
  const spent = t.expense;
  const remain = limit - spent;
  const used = pct(spent, limit);
  const over = spent > limit && limit > 0;
  return `
    <p class="eyebrow">Maandbudget</p>
    <div class="hub-head"><div><h1 class="h1">Budget</h1></div>
      <button class="btn btn-outline btn-sm" type="button" data-act="new-cat">Categorie</button></div>
    <div class="seg" style="margin-bottom:12px">
      <button type="button" class="on" data-budtab="budget">Budget</button>
      <button type="button" data-budtab="vast">Vaste lasten</button>
    </div>
    ${monthBar()}
    <div class="card kpi-wide ${over ? 'stat alert' : ''}">
      <span class="eyebrow">Totaal deze maand</span>
      <strong>${esc(euro(spent))} <span style="font-size:18px;opacity:.7">/ ${esc(euro(limit, 0))}</span></strong>
      <p>${over ? 'Over budget · ' : ''}${esc(euro(Math.abs(remain)))} ${remain >= 0 ? 'resterend' : 'te veel'} · ${used}% gebruikt</p>
      <div class="bar ${over ? 'over' : ''}"><i style="width:${clamp(used, 0, 100)}%"></i></div>
    </div>
    ${expenseCats.map((c) => {
      const s = t.byCat[c.id] || 0;
      const lim = Number(c.budget) || 0;
      const p = pct(s, lim);
      const isOver = lim > 0 && s > lim;
      return `<div class="card budget-card">
        <div class="budget-top"><div><b>${esc(c.name)}</b><div class="mute small">${esc(euro(s))} van ${esc(euro(lim))} · ${esc(scopeLabel(c.scope))}</div></div>
          ${isOver ? '<span class="over-flag">Over budget</span>' : `<span class="badge">${p}%</span>`}</div>
        <div class="bar ${isOver ? 'over' : ''}"><i style="width:${clamp(p, 0, 100)}%"></i></div>
        <div class="budget-meta"><span>${isOver ? esc(euro(s - lim)) + ' over' : esc(euro(Math.max(0, lim - s))) + ' over'}</span><span>${p}% gebruikt</span></div>
        <div class="goal-acts">
          <button class="btn btn-outline btn-sm" type="button" data-edit-budget="${esc(c.id)}">Limiet</button>
          <button class="btn btn-ghost btn-sm" type="button" data-del-cat="${esc(c.id)}">Verwijder</button>
        </div>
      </div>`;
    }).join('')}
  `;
}

function viewRecurring() {
  const tot = recurringTotals(state);
  const items = [...viewState().recurring].sort((a, b) => String(a.nextDate).localeCompare(String(b.nextDate)));
  return `
    <p class="eyebrow">Abonnementen</p>
    <div class="hub-head"><div><h1 class="h1">Vaste lasten</h1></div>
      <button class="btn btn-primary btn-sm" type="button" data-act="new-rec">${ICONS.plus} Post</button></div>
    <div class="seg" style="margin-bottom:12px">
      <button type="button" data-budtab="budget">Budget</button>
      <button type="button" class="on" data-budtab="vast">Vaste lasten</button>
    </div>
    <div class="card kpi-wide">
      <span class="eyebrow">Per maand</span>
      <strong>${esc(euro(tot.monthly))}</strong>
      <p>${esc(euro(tot.yearly))} per jaar · inkomsten ${esc(euro(tot.monthlyIn))} / maand</p>
    </div>
    ${items.length ? items.map((r) => `<article class="card rec-card ${r.active === false ? 'paused' : ''}">
      <div class="rec-top"><div><b>${esc(r.name)}</b><div class="mute small">${esc(r.category || catName(r.categoryId))} · ${esc(r.frequency)} · ${esc(scopeLabel(r.scope))}${r.active === false ? ' · gepauzeerd' : ''}</div></div>
        <span class="li-meta">${esc(euroSigned(r.amount, r.type))}</span></div>
      <p class="mute small" style="margin:8px 0 0">Volgende: ${esc(formatDate(r.nextDate))}</p>
      <div class="goal-acts">
        <button class="btn btn-primary btn-sm" type="button" data-log-rec="${esc(r.id)}" ${r.active === false ? 'disabled' : ''}>Boeken</button>
        <button class="btn btn-outline btn-sm" type="button" data-pause-rec="${esc(r.id)}">${r.active === false ? 'Hervat' : 'Pauzeer'}</button>
        <button class="btn btn-outline btn-sm" type="button" data-edit-rec="${esc(r.id)}">Bewerk</button>
        <button class="btn btn-ghost btn-sm" type="button" data-del-rec="${esc(r.id)}">Verwijder</button>
      </div>
    </article>`).join('') : empty('Geen vaste lasten', 'Voeg huur, abonnementen of een vast inkomen toe.')}
  `;
}

function goalCard(g) {
  const p = pct(g.current, g.target);
  return `<article class="card goal">
    <div class="goal-top"><div><h3>${esc(g.title)}</h3><div class="meta">${esc(g.category || 'Doel')} · ${esc(scopeLabel(g.scope))}${g.deadline ? ' · streefdatum ' + esc(formatDate(g.deadline)) : ''}${g.completed ? ' · afgerond' : ''}</div></div>
      <span class="badge ${g.completed ? 'solid' : ''}">${p}%</span></div>
    <div class="break-top"><span class="mute">${esc(euro(g.current))} van ${esc(euro(g.target))}</span><span>${esc(euro(Math.max(0, g.target - g.current)))} te gaan</span></div>
    <div class="bar"><i style="width:${clamp(p, 0, 100)}%"></i></div>
    ${g.note ? `<p class="mute small" style="margin:8px 0 0">${esc(g.note)}</p>` : ''}
    <div class="goal-acts">
      ${g.completed ? '' : `<button class="btn btn-primary btn-sm" type="button" data-deposit="${esc(g.id)}">+ Storten</button>`}
      <button class="btn btn-outline btn-sm" type="button" data-edit-goal="${esc(g.id)}">Bewerk</button>
      ${g.completed ? '' : `<button class="btn btn-ghost btn-sm" type="button" data-complete-goal="${esc(g.id)}">Afronden</button>`}
      <button class="btn btn-ghost btn-sm" type="button" data-del-goal="${esc(g.id)}">Verwijder</button>
    </div>
  </article>`;
}

function viewGoals() {
  const open = viewState().goals.filter((g) => !g.completed);
  const done = viewState().goals.filter((g) => g.completed);
  return `
    <p class="eyebrow">Sparen & plannen</p>
    <div class="hub-head"><div><h1 class="h1">Doelen</h1></div>
      <button class="btn btn-primary btn-sm" type="button" data-act="new-goal">${ICONS.plus} Doel</button></div>
    ${open.length ? open.map(goalCard).join('') : empty('Nog geen doelen', 'Stel een spaardoel in, bijvoorbeeld een buffer of THP-investering.')}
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
      <div class="meta"><span class="mute small">${esc(formatStamp(n.updatedAt))} · ${esc(scopeLabel(n.scope))}</span>${(n.tags || []).map((t) => `<span class="badge soft">${esc(t)}</span>`).join('')}</div>
    </button>`).join('') : empty('Geen notities', 'Schrijf een financiële notitie, idee of herinnering.')}
  `;
}

function empty(title, text) {
  return `<div class="empty"><b>${esc(title)}</b><span>${esc(text)}</span></div>`;
}

function field(label, inner) {
  return `<label class="fl"><span>${label}</span>${inner}</label>`;
}

function scopeField(value) {
  const v = value || defaultScope();
  return field('Scope', `<select name="scope"><option value="prive" ${v === 'prive' ? 'selected' : ''}>Privé</option><option value="zakelijk" ${v === 'zakelijk' ? 'selected' : ''}>Zakelijk</option></select>`);
}

function txForm(tx) {
  const type = tx?.type || 'uitgave';
  const list = state.categories.filter((c) => c.kind === type);
  const rec = tx?.recurrence || 'eenmalig';
  const vat = tx?.btwRate ?? (defaultScope() === 'zakelijk' ? state.settings.defaultVatRate : 0);
  return `
    <span class="sh-t">${tx ? 'Transactie bewerken' : 'Nieuwe transactie'}</span>
    <form class="form" id="txForm" style="padding:0">
      <div class="seg">${[['uitgave', 'Uitgave'], ['inkomst', 'Inkomst']].map(([id, l]) => `<button type="button" class="${type === id ? 'on' : ''}" data-form-type="${id}">${l}</button>`).join('')}</div>
      <input type="hidden" name="type" value="${type}">
      ${field('Bedrag (€)', `<input name="amount" inputmode="decimal" placeholder="0,00" value="${tx ? String(tx.amount).replace('.', ',') : ''}" required>`)}
      ${field('Categorie', `<select name="categoryId">${list.map((c) => `<option value="${esc(c.id)}" ${tx && tx.categoryId === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select>`)}
      ${scopeField(tx?.scope)}
      ${field('Rekening', `<select name="accountId"><option value="">Geen rekening</option>${state.accounts.map((a) => `<option value="${esc(a.id)}" ${tx && tx.accountId === a.id ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}</select>`)}
      ${field('BTW', `<select name="btwRate">${BTW_RATES.map((r) => `<option value="${r}" ${Number(vat) === r ? 'selected' : ''}>${r}%</option>`).join('')}</select>`)}
      ${field('Omschrijving', `<input name="description" maxlength="80" placeholder="Bijv. Albert Heijn" value="${esc(tx?.description || '')}" required>`)}
      ${field('Datum', `<input name="date" type="date" value="${esc(tx?.date || isoDate(new Date()))}" required>`)}
      ${field('Terugkerend', `<select name="recurrence">${RECUR.map((r) => `<option value="${r.id}" ${rec === r.id ? 'selected' : ''}>${r.label}</option>`).join('')}</select>`)}
      ${field('Notitie (optioneel)', `<textarea name="note" placeholder="Extra toelichting">${esc(tx?.note || '')}</textarea>`)}
      <p class="err" id="txErr"></p>
      <button class="btn btn-primary btn-block" type="submit">${tx ? 'Opslaan' : 'Toevoegen'}</button>
      ${tx ? '<button class="btn btn-outline btn-block" type="button" data-del-tx="' + esc(tx.id) + '">Verwijderen</button>' : ''}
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
      scope: fd.get('scope') === 'zakelijk' ? 'zakelijk' : 'prive',
      btwRate: Number(fd.get('btwRate')) || 0,
      accountId: String(fd.get('accountId') || '') || null
    };
    if (tx) Object.assign(state.transactions.find((x) => x.id === tx.id), payload);
    else state.transactions.unshift({ id: uid(), ...payload });
    persist(); closeSheet(); render(); toast(tx ? 'Transactie bijgewerkt' : 'Transactie toegevoegd');
  });
}

function goalForm(g) {
  return `
    <span class="sh-t">${g ? 'Doel bewerken' : 'Nieuw doel'}</span>
    <form class="form" id="goalForm" style="padding:0">
      ${field('Titel', `<input name="title" maxlength="60" value="${esc(g?.title || '')}" required>`)}
      ${scopeField(g?.scope)}
      ${field('Doelbedrag (€)', `<input name="target" inputmode="decimal" value="${g ? String(g.target).replace('.', ',') : ''}" required>`)}
      ${field('Huidig bedrag (€)', `<input name="current" inputmode="decimal" value="${g ? String(g.current).replace('.', ',') : '0'}" required>`)}
      ${field('Streefdatum', `<input name="deadline" type="date" value="${esc(g?.deadline || '')}">`)}
      ${field('Categorie / notitie', `<input name="category" maxlength="40" value="${esc(g?.category || '')}" placeholder="Bijv. Sparen">`)}
      ${field('Toelichting', `<textarea name="note">${esc(g?.note || '')}</textarea>`)}
      <p class="err" id="goalErr"></p>
      <button class="btn btn-primary btn-block" type="submit">${g ? 'Opslaan' : 'Toevoegen'}</button>
      <button class="btn btn-ghost btn-block" type="button" data-close-sheet>Annuleren</button>
    </form>`;
}

function openGoal(g) {
  const wrap = openSheet(goalForm(g));
  wrap.querySelector('#goalForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const title = String(fd.get('title') || '').trim();
    const target = parseAmount(fd.get('target'));
    const current = parseAmount(fd.get('current'));
    const err = wrap.querySelector('#goalErr');
    if (!title || !(target > 0) || !(current >= 0)) { err.textContent = 'Vul een titel en geldige bedragen in.'; return; }
    const payload = { title, target, current, deadline: String(fd.get('deadline') || ''), category: String(fd.get('category') || '').trim(), note: String(fd.get('note') || '').trim(), completed: current >= target, scope: fd.get('scope') === 'zakelijk' ? 'zakelijk' : 'prive' };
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
      ${scopeField(n?.scope)}
      ${field('Tekst', `<textarea name="body" required>${esc(n?.body || '')}</textarea>`)}
      ${field('Tags (komma’s)', `<input name="tags" value="${esc((n?.tags || []).join(', '))}" placeholder="THP, idee">`)}
      <label class="set-row"><span><b>Vastzetten</b><small>Bovenaan in de lijst</small></span>
        <span class="switch"><input type="checkbox" name="pinned" ${n?.pinned ? 'checked' : ''}><i></i></span></label>
      <p class="err" id="noteErr"></p>
      <button class="btn btn-primary btn-block" type="submit">${n ? 'Opslaan' : 'Toevoegen'}</button>
      ${n ? `<button class="btn btn-outline btn-block" type="button" data-pin-note="${esc(n.id)}">${n.pinned ? 'Losmaken' : 'Vastzetten'}</button>
      <button class="btn btn-ghost btn-block" type="button" data-del-note="${esc(n.id)}">Verwijderen</button>` : ''}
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
    const scope = fd.get('scope') === 'zakelijk' ? 'zakelijk' : 'prive';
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
      ${scopeField(r?.scope)}
      ${field('Frequentie', `<select name="frequency">${RECUR.filter((x) => x.id !== 'eenmalig').map((x) => `<option value="${x.id}" ${(r?.frequency || 'maandelijks') === x.id ? 'selected' : ''}>${x.label}</option>`).join('')}</select>`)}
      ${field('Volgende datum', `<input name="nextDate" type="date" value="${esc(r?.nextDate || isoDate(new Date()))}" required>`)}
      ${field('Notitie', `<textarea name="note">${esc(r?.note || '')}</textarea>`)}
      <p class="err" id="recErr"></p>
      <button class="btn btn-primary btn-block" type="submit">${r ? 'Opslaan' : 'Toevoegen'}</button>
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
      scope: fd.get('scope') === 'zakelijk' ? 'zakelijk' : 'prive',
      frequency: String(fd.get('frequency') || 'maandelijks'),
      nextDate: String(fd.get('nextDate')),
      note: String(fd.get('note') || '').trim(),
      active: r ? r.active !== false : true,
      btwRate: (fd.get('scope') === 'zakelijk' ? state.settings.defaultVatRate : 0)
    };
    if (r) Object.assign(state.recurring.find((x) => x.id === r.id), payload);
    else state.recurring.unshift({ id: uid(), ...payload });
    persist(); closeSheet(); render(); toast(r ? 'Vaste last bijgewerkt' : 'Vaste last toegevoegd');
  });
}

function accForm(a) {
  return `
    <span class="sh-t">${a ? 'Rekening bewerken' : 'Nieuwe rekening'}</span>
    <form class="form" id="accForm" style="padding:0">
      ${field('Naam', `<input name="name" maxlength="60" value="${esc(a?.name || '')}" required>`)}
      ${field('Type', `<select name="type">${ACCOUNT_TYPES.map((t) => `<option value="${t.id}" ${(a?.type || 'betaal') === t.id ? 'selected' : ''}>${t.label}</option>`).join('')}</select>`)}
      ${scopeField(a?.scope)}
      ${field('Saldo (€)', `<input name="balance" inputmode="decimal" value="${a ? String(a.balance).replace('.', ',') : '0'}" required>`)}
      ${field('Notitie', `<textarea name="notes">${esc(a?.notes || '')}</textarea>`)}
      <p class="err" id="accErr"></p>
      <button class="btn btn-primary btn-block" type="submit">${a ? 'Opslaan' : 'Toevoegen'}</button>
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
    const payload = { name, type, scope: fd.get('scope') === 'zakelijk' || type === 'zakelijk' ? 'zakelijk' : 'prive', balance, notes: String(fd.get('notes') || '').trim(), liability: type === 'schuld' };
    if (a) Object.assign(state.accounts.find((x) => x.id === a.id), payload);
    else state.accounts.push({ id: uid(), ...payload });
    persist(); closeSheet(); render(); toast(a ? 'Rekening bijgewerkt' : 'Rekening toegevoegd');
  });
}

function salaryForm(s) {
  const month = s?.payMonth || state.month || isoDate(new Date()).slice(0, 7);
  const booked = s ? salaryAlreadyBooked(state, s) : false;
  return `
    <span class="sh-t">${s ? 'Loonstrook bewerken' : 'Nieuwe loonstrook'}</span>
    <form class="form" id="salForm" style="padding:0">
      ${field('Werkgever / bron', `<input name="employer" maxlength="80" value="${esc(s?.employer || '')}" placeholder="Bijv. Atelier Pulse BV" required>`)}
      ${scopeField(s?.scope)}
      ${field('Maand', `<input name="payMonth" type="month" value="${esc(month)}" required>`)}
      ${field('Uitbetalingsdatum', `<input name="payDate" type="date" value="${esc(s?.payDate || month + '-25')}" required>`)}
      ${field('Bruto (€)', `<input name="grossAmount" inputmode="decimal" placeholder="0,00" value="${s ? amtField(s.grossAmount) : ''}" required>`)}
      ${field('Netto (€)', `<input name="netAmount" inputmode="decimal" placeholder="0,00" value="${s ? amtField(s.netAmount) : ''}" required>`)}
      ${field('Loonheffing / inhoudingen (€)', `<input name="taxWithheld" inputmode="decimal" placeholder="0,00" value="${s ? amtField(s.taxWithheld) : ''}">`)}
      <div class="sal-help">
        <button class="btn btn-outline btn-sm" type="button" data-sal-tax>Inhoudingen uit bruto − netto</button>
        <button class="btn btn-outline btn-sm" type="button" data-sal-gross>Bruto uit uren × uurloon</button>
        <button class="btn btn-outline btn-sm" type="button" data-sal-holiday>+8% vakantiegeld</button>
      </div>
      ${field('Vakantiegeld (€)', `<input name="holidayAllowance" inputmode="decimal" placeholder="0,00" value="${s ? amtField(s.holidayAllowance) : '0'}">`)}
      ${field('Bonus / toeslagen (€)', `<input name="bonusAmount" inputmode="decimal" placeholder="0,00" value="${s ? amtField(s.bonusAmount) : '0'}">`)}
      ${field('Gewerkte uren (optioneel)', `<input name="hoursWorked" inputmode="decimal" placeholder="Bijv. 160" value="${s && s.hoursWorked != null ? amtField(s.hoursWorked) : ''}">`)}
      ${field('Uurloon (optioneel)', `<input name="hourlyRate" inputmode="decimal" placeholder="Bijv. 27,19" value="${s && s.hourlyRate != null ? amtField(s.hourlyRate) : ''}">`)}
      ${field('Notitie', `<textarea name="note" placeholder="Extra toelichting">${esc(s?.note || '')}</textarea>`)}
      ${booked ? '<p class="mute small">Deze loonstrook is al geboekt als inkomst.</p>' : `<label class="set-row"><span><b>Ook boeken als inkomst</b><small>Maakt een transactie in categorie Salaris</small></span>
        <span class="switch"><input type="checkbox" name="bookIncome" ${s ? '' : 'checked'}><i></i></span></label>`}
      <p class="err" id="salErr"></p>
      <button class="btn btn-primary btn-block" type="submit">${s ? 'Opslaan' : 'Toevoegen'}</button>
      ${s ? '<button class="btn btn-outline btn-block" type="button" data-del-sal="' + esc(s.id) + '">Verwijderen</button>' : ''}
      <button class="btn btn-ghost btn-block" type="button" data-close-sheet>Annuleren</button>
    </form>`;
}

function fillSalaryHelpers(form, taxManual) {
  const grossEl = form.querySelector('[name=grossAmount]');
  const netEl = form.querySelector('[name=netAmount]');
  const taxEl = form.querySelector('[name=taxWithheld]');
  const hoursEl = form.querySelector('[name=hoursWorked]');
  const rateEl = form.querySelector('[name=hourlyRate]');
  const holidayEl = form.querySelector('[name=holidayAllowance]');
  const gross = parseAmount(grossEl.value);
  const net = parseAmount(netEl.value);
  if (!taxManual.current && Number.isFinite(gross) && Number.isFinite(net)) {
    taxEl.value = amtField(Math.max(0, Math.round((gross - net) * 100) / 100));
  }
  return { grossEl, netEl, taxEl, hoursEl, rateEl, holidayEl };
}

function openSalary(s) {
  const wrap = openSheet(salaryForm(s));
  const form = wrap.querySelector('#salForm');
  const taxManual = { current: false };
  const recalcTax = () => fillSalaryHelpers(form, taxManual);
  form.querySelector('[name=grossAmount]').addEventListener('input', recalcTax);
  form.querySelector('[name=netAmount]').addEventListener('input', recalcTax);
  form.querySelector('[name=taxWithheld]').addEventListener('input', () => { taxManual.current = true; });
  form.querySelector('[name=hoursWorked]').addEventListener('input', () => {
    const hours = parseAmount(form.querySelector('[name=hoursWorked]').value);
    const rate = parseAmount(form.querySelector('[name=hourlyRate]').value);
    const grossEl = form.querySelector('[name=grossAmount]');
    if (Number.isFinite(hours) && Number.isFinite(rate) && hours > 0 && rate > 0 && !String(grossEl.value || '').trim()) {
      grossEl.value = amtField(Math.round(hours * rate * 100) / 100);
      recalcTax();
    }
  });
  form.querySelector('[name=hourlyRate]').addEventListener('input', () => {
    form.querySelector('[name=hoursWorked]').dispatchEvent(new Event('input'));
  });
  wrap.querySelector('[data-sal-tax]').addEventListener('click', () => {
    taxManual.current = false;
    recalcTax();
  });
  wrap.querySelector('[data-sal-gross]').addEventListener('click', () => {
    const hours = parseAmount(form.querySelector('[name=hoursWorked]').value);
    const rate = parseAmount(form.querySelector('[name=hourlyRate]').value);
    if (!(hours > 0) || !(rate > 0)) { wrap.querySelector('#salErr').textContent = 'Vul uren en uurloon in om bruto te berekenen.'; return; }
    form.querySelector('[name=grossAmount]').value = amtField(Math.round(hours * rate * 100) / 100);
    wrap.querySelector('#salErr').textContent = '';
    recalcTax();
  });
  wrap.querySelector('[data-sal-holiday]').addEventListener('click', () => {
    const gross = parseAmount(form.querySelector('[name=grossAmount]').value);
    if (!(gross > 0)) { wrap.querySelector('#salErr').textContent = 'Vul eerst een bruto bedrag in.'; return; }
    form.querySelector('[name=holidayAllowance]').value = amtField(Math.round(gross * 0.08 * 100) / 100);
    wrap.querySelector('#salErr').textContent = '';
  });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const fd = new FormData(form);
    const employer = String(fd.get('employer') || '').trim();
    const payMonth = String(fd.get('payMonth') || '');
    const payDate = String(fd.get('payDate') || '');
    const grossAmount = parseAmount(fd.get('grossAmount'));
    const netAmount = parseAmount(fd.get('netAmount'));
    let taxWithheld = parseAmount(fd.get('taxWithheld'));
    const holidayAllowance = parseAmount(fd.get('holidayAllowance') || '0');
    const bonusAmount = parseAmount(fd.get('bonusAmount') || '0');
    const hoursRaw = String(fd.get('hoursWorked') || '').trim();
    const rateRaw = String(fd.get('hourlyRate') || '').trim();
    const hoursWorked = hoursRaw ? parseAmount(hoursRaw) : null;
    const hourlyRate = rateRaw ? parseAmount(rateRaw) : null;
    const err = wrap.querySelector('#salErr');
    if (!employer || !/^\d{4}-\d{2}$/.test(payMonth) || !payDate) { err.textContent = 'Vul werkgever, maand en uitbetalingsdatum in.'; return; }
    if (!(grossAmount >= 0) || !(netAmount > 0)) { err.textContent = 'Vul een geldig bruto- en nettobedrag in.'; return; }
    if (!Number.isFinite(taxWithheld)) taxWithheld = Math.max(0, Math.round((grossAmount - netAmount) * 100) / 100);
    if (!(holidayAllowance >= 0) || !(bonusAmount >= 0)) { err.textContent = 'Vul geldige bedragen voor vakantiegeld en bonus in.'; return; }
    if (hoursWorked != null && !(hoursWorked >= 0)) { err.textContent = 'Vul geldige gewerkte uren in.'; return; }
    if (hourlyRate != null && !(hourlyRate >= 0)) { err.textContent = 'Vul een geldig uurloon in.'; return; }
    const payload = {
      employer,
      scope: fd.get('scope') === 'zakelijk' ? 'zakelijk' : 'prive',
      payMonth,
      payDate,
      grossAmount,
      netAmount,
      taxWithheld,
      holidayAllowance,
      bonusAmount,
      hoursWorked,
      hourlyRate,
      note: String(fd.get('note') || '').trim(),
      updatedAt: Date.now()
    };
    let row;
    if (s) {
      row = state.salaries.find((x) => x.id === s.id);
      Object.assign(row, payload);
    } else {
      row = { id: uid(), transactionId: null, createdAt: Date.now(), ...payload };
      state.salaries.unshift(row);
    }
    if (fd.get('bookIncome') && !salaryAlreadyBooked(state, row)) bookSalaryAsIncome(state, row);
    persist(); closeSheet(); render(); toast(s ? 'Loonstrook bijgewerkt' : 'Loonstrook toegevoegd');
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
    ${sync.user ? '<button class="btn btn-outline btn-block" type="button" data-act="sync-now">Nu synchroniseren</button><button class="btn btn-outline btn-block" type="button" data-act="logout">Uitloggen</button>' : ''}
    <div class="set-row"><span><b>Belastingreserve</b><small>Percentage van zakelijke winst</small></span></div>
    <form class="form" id="taxForm" style="padding:0 0 8px">
      ${field('Reserve %', `<input name="tax" inputmode="decimal" value="${String(state.settings.taxReservePct).replace('.', ',')}">`)}
      ${field('Standaard BTW', `<select name="vat">${BTW_RATES.map((r) => `<option value="${r}" ${Number(state.settings.defaultVatRate) === r ? 'selected' : ''}>${r}%</option>`).join('')}</select>`)}
      <button class="btn btn-outline btn-block" type="submit">Tarieven opslaan</button>
    </form>
    <div class="set-row"><span><b>Voorbeelddata</b><small>${state.demo ? 'Voorbeelddata is geladen' : 'De app is leeg of zelf gevuld'}</small></span></div>
    <button class="btn btn-outline btn-block" type="button" data-act="load-demo">Laad voorbeelddata</button>
    <button class="btn btn-outline btn-block" type="button" data-act="clear-app">Begin met lege app</button>
    <p class="sec">Back-up</p>
    <button class="btn btn-primary btn-block" type="button" data-act="export-json">Exporteer alles als JSON</button>
    <button class="btn btn-outline btn-block" type="button" data-act="import-json">Importeer JSON-back-up</button>
    <button class="btn btn-outline btn-block" type="button" data-act="export-csv">Exporteer transacties als CSV</button>
    <button class="btn btn-outline btn-block" type="button" data-act="export-sal-csv">Exporteer salarisoverzicht als CSV</button>
    <input class="file-hidden" id="importFile" type="file" accept="application/json,.json">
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
    const tax = parseAmount(fd.get('tax'));
    if (!(tax >= 0) || tax > 100) { toast('Vul een percentage tussen 0 en 100 in'); return; }
    state.settings.taxReservePct = tax;
    state.settings.defaultVatRate = Number(fd.get('vat')) || 21;
    persist(); closeSheet(); render(); toast('Tarieven opgeslagen');
  });
}

function openBudget(cat) {
  const wrap = openSheet(`
    <span class="sh-t">Budget ${esc(cat.name)}</span>
    <form class="form" id="budForm" style="padding:0">
      ${field('Maandlimiet (€)', `<input name="budget" inputmode="decimal" value="${String(cat.budget).replace('.', ',')}" required>`)}
      <p class="err" id="budErr"></p>
      <button class="btn btn-primary btn-block" type="submit">Opslaan</button>
      <button class="btn btn-ghost btn-block" type="button" data-close-sheet>Annuleren</button>
    </form>`);
  wrap.querySelector('#budForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const n = parseAmount(new FormData(e.target).get('budget'));
    if (!(n >= 0)) { wrap.querySelector('#budErr').textContent = 'Vul een geldig bedrag in.'; return; }
    cat.budget = n; persist(); closeSheet(); render(); toast('Budget bijgewerkt');
  });
}

async function addCategory() {
  const name = await ui.prompt({ title: 'Nieuwe categorie', message: 'Naam van de uitgavencategorie', placeholder: 'Bijv. Gezondheid', confirm: 'Toevoegen' });
  if (!name || !name.trim()) return;
  state.categories.push({ id: uid(), name: name.trim(), kind: 'uitgave', budget: 50, scope: defaultScope() });
  persist(); render(); toast('Categorie toegevoegd');
}

function parseRoute() {
  const h = (location.hash || '#/overzicht').replace(/^#\/?/, '');
  route = ROUTES.includes(h) ? h : 'overzicht';
  if (route === 'salaris') overviewTab = 'salaris';
  else if (route === 'overzicht' && overviewTab === 'salaris') overviewTab = 'overzicht';
}

document.getElementById('settingsBtn').addEventListener('click', openSettings);
loginBtn.addEventListener('click', openLogin);
syncBadge.addEventListener('click', () => { if (getSyncState().user) openSettings(); else openLogin(); });

document.body.addEventListener('click', async (e) => {
  const t = e.target.closest('button,a');
  if (!t) return;
  if (t.dataset.closeSheet != null) { closeSheet(); return; }
  if (t.dataset.month) { setMonth(shiftMonth(state.month, Number(t.dataset.month))); return; }
  if (t.dataset.scope) { state.scope = t.dataset.scope; persist(); render(); return; }
  if (t.dataset.ovtab) {
    const tab = t.dataset.ovtab;
    if (tab === 'salaris') { location.hash = '#/salaris'; return; }
    overviewTab = tab;
    if (route === 'salaris') { location.hash = '#/overzicht'; return; }
    render();
    return;
  }
  if (t.dataset.salyear) { salaryYear = t.dataset.salyear; render(); return; }
  if (t.dataset.salemp) { salaryEmployer = t.dataset.salemp; render(); return; }
  if (t.dataset.budtab) { budgetTab = t.dataset.budtab; render(); return; }
  if (t.dataset.act === 'new-tx') { openTx(null); return; }
  if (t.dataset.act === 'new-goal') { openGoal(null); return; }
  if (t.dataset.act === 'new-note') { openNote(null); return; }
  if (t.dataset.act === 'new-cat') { addCategory(); return; }
  if (t.dataset.act === 'new-rec') { openRec(null); return; }
  if (t.dataset.act === 'new-acc') { openAcc(null); return; }
  if (t.dataset.act === 'new-sal') { openSalary(null); return; }
  if (t.dataset.act === 'login') { closeSheet(); openLogin(); return; }
  if (t.dataset.editTx) { openTx(state.transactions.find((x) => x.id === t.dataset.editTx)); return; }
  if (t.dataset.editGoal) { openGoal(state.goals.find((x) => x.id === t.dataset.editGoal)); return; }
  if (t.dataset.editNote) { openNote(state.notes.find((x) => x.id === t.dataset.editNote)); return; }
  if (t.dataset.editBudget) { openBudget(categoryById(state, t.dataset.editBudget)); return; }
  if (t.dataset.editRec) { openRec(state.recurring.find((x) => x.id === t.dataset.editRec)); return; }
  if (t.dataset.editAcc) { openAcc(state.accounts.find((x) => x.id === t.dataset.editAcc)); return; }
  if (t.dataset.editSal) { openSalary(state.salaries.find((x) => x.id === t.dataset.editSal)); return; }
  if (t.dataset.bookSal) {
    const sal = state.salaries.find((x) => x.id === t.dataset.bookSal);
    if (!sal) return;
    if (salaryAlreadyBooked(state, sal)) { toast('Deze maand is al geboekt als inkomst'); return; }
    const tx = bookSalaryAsIncome(state, sal);
    if (!tx) { toast('Boeken mislukt. Controleer het nettobedrag.'); return; }
    persist(); render(); toast('Geboekt als inkomst');
    return;
  }
  if (t.dataset.txtype) { txType = t.dataset.txtype; render(); return; }
  if (t.dataset.txcat) { txCat = t.dataset.txcat; render(); return; }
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
    state.transactions.unshift({
      id: uid(), type: r.type || 'uitgave', amount: r.amount, categoryId: r.categoryId, category: r.category || catName(r.categoryId),
      description: r.name, date: isoDate(new Date()), recurrence: 'eenmalig', note: r.note || '', scope: r.scope || 'prive',
      btwRate: r.btwRate || 0, accountId: null
    });
    advanceRecurring(r);
    persist(); render(); toast('Geboekt als transactie');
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
    const raw = await ui.prompt({ title: 'Storten', message: 'Bedrag om toe te voegen aan ' + g.title, placeholder: '0,00', confirm: 'Storten' });
    if (raw == null) return;
    const n = parseAmount(raw);
    if (!(n > 0)) { toast('Ongeldig bedrag'); return; }
    g.current = Math.round((g.current + n) * 100) / 100;
    if (g.current >= g.target) g.completed = true;
    persist(); render(); toast('Storting bijgeschreven');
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
      persist(); render(); toast('Doel verwijderd');
    }
    return;
  }
  if (t.dataset.delTx) {
    if (await ui.confirm({ title: 'Transactie verwijderen?', message: 'Deze transactie wordt definitief verwijderd.', confirm: 'Verwijderen', danger: true })) {
      state.transactions = state.transactions.filter((x) => x.id !== t.dataset.delTx);
      (state.salaries || []).forEach((sal) => { if (sal.transactionId === t.dataset.delTx) sal.transactionId = null; });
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
      state.recurring = state.recurring.filter((x) => x.id !== t.dataset.delRec);
      persist(); render(); toast('Vaste last verwijderd');
    }
    return;
  }
  if (t.dataset.delSal) {
    if (await ui.confirm({ title: 'Loonstrook verwijderen?', message: 'Deze salarisregel verdwijnt. Een gekoppelde inkomst blijft staan.', confirm: 'Verwijderen', danger: true })) {
      state.salaries = state.salaries.filter((x) => x.id !== t.dataset.delSal);
      persist(); closeSheet(); render(); toast('Loonstrook verwijderd');
    }
    return;
  }
  if (t.dataset.delAcc) {
    if (await ui.confirm({ title: 'Rekening verwijderen?', message: 'Gekoppelde transacties blijven staan, zonder rekening.', confirm: 'Verwijderen', danger: true })) {
      state.accounts = state.accounts.filter((x) => x.id !== t.dataset.delAcc);
      state.transactions.forEach((tx) => { if (tx.accountId === t.dataset.delAcc) tx.accountId = null; });
      persist(); render(); toast('Rekening verwijderd');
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
      state.categories = state.categories.filter((x) => x.id !== c.id);
      persist(); render(); toast('Categorie verwijderd');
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
    if (await ui.confirm({ title: 'Lege app starten?', message: 'Alle transacties, salarissen, doelen en notities worden gewist. Standaardcategorieën blijven staan.', confirm: 'Wissen', danger: true })) {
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
  if (t.dataset.act === 'export-sal-csv') {
    download('thp-finance-salaris.csv', exportSalaryCSV(state), 'text/csv;charset=utf-8');
    toast('Salaris-CSV geëxporteerd');
    return;
  }
  if (t.dataset.act === 'import-json') {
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
    const pulled = await pullState(state);
    if (pulled.state) { state = pulled.state; saveState(state); }
    else if (!pulled.empty) await pushState(state);
    closeSheet(); render(); toast(getSyncState().status === 'fout' ? (getSyncState().lastError || 'Sync mislukt') : 'Gesynchroniseerd');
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
      const text = await e.target.files[0].text();
      const parsed = JSON.parse(text);
      state = normalize(parsed.data || parsed);
      persist(); closeSheet(); render(); toast('Back-up geïmporteerd');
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

window.addEventListener('hashchange', () => { parseRoute(); render(); window.scrollTo(0, 0); });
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
