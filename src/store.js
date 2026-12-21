import { isUuid, isoDate, monthKey, parseISO, shiftMonth, uid } from './format.js';

export const STORE_KEY = 'thp-finance-v1';
export const CONFIG_KEY = 'thp-finance-cloud';

export const RECUR = [
  { id: 'eenmalig', label: 'Eenmalig' },
  { id: 'wekelijks', label: 'Wekelijks' },
  { id: 'maandelijks', label: 'Maandelijks' },
  { id: 'quarterly', label: 'Per kwartaal' },
  { id: 'jaarlijks', label: 'Jaarlijks' }
];

export function normalizeRecurrence(value, fallback = 'eenmalig') {
  const s = String(value || fallback).trim().toLowerCase();
  if (s === 'quarterly' || s === 'kwartaal' || s === 'per kwartaal' || s === 'per-kwartaal') return 'quarterly';
  if (RECUR.some((r) => r.id === s)) return s;
  return fallback;
}

export function normalizeTxType(value) {
  const s = String(value || '').trim().toLowerCase();
  if (s === 'inkomst' || s === 'income' || s === 'inkomsten' || s === 'in') return 'inkomst';
  return 'uitgave';
}

export function normalizeTxAmount(value) {
  const n = Math.abs(Number(value) || 0);
  return Number.isFinite(n) ? n : 0;
}

export function recurLabel(value) {
  const id = normalizeRecurrence(value);
  return (RECUR.find((r) => r.id === id) || {}).label || id;
}

export const SCOPES = [
  { id: 'alles', label: 'Alles' }
];

export const PERSONAL_SCOPE = 'prive';

export const ACCOUNT_TYPES = [
  { id: 'betaal', label: 'Betaalrekening' },
  { id: 'spaar', label: 'Spaarrekening' },
  { id: 'zakelijk', label: 'Overige rekening' },
  { id: 'belegging', label: 'Beleggingen / Crypto' },
  { id: 'schuld', label: 'Schuld' }
];

export const BTW_RATES = [21, 9, 0];

export const GOAL_CATEGORIES = ['Sparen', 'Noodfonds', 'Reizen', 'Wonen', 'Auto', 'Investeren', 'Aankoop', 'Overig'];

export function goalCategoryOptions(state, current = '') {
  const names = [
    ...GOAL_CATEGORIES,
    ...((state && state.categories) || []).map((c) => c.name),
    ...((state && state.goals) || []).map((g) => g.category),
    current
  ].map((n) => String(n || '').trim()).filter(Boolean);
  return [...new Set(names)];
}

const DEFAULT_EXPENSE = [
  { name: 'Wonen', budget: 1250, scope: 'prive' },
  { name: 'Boodschappen', budget: 420, scope: 'prive' },
  { name: 'THP', budget: 280, scope: 'prive' },
  { name: 'Vervoer', budget: 140, scope: 'prive' },
  { name: 'Abonnementen', budget: 75, scope: 'prive' },
  { name: 'Vrije tijd', budget: 160, scope: 'prive' },
  { name: 'Overig', budget: 90, scope: 'prive' }
];

const DEFAULT_INCOME = [
  { name: 'Salaris', budget: 0, scope: 'prive' },
  { name: 'THP', budget: 0, scope: 'prive' },
  { name: 'Freelance', budget: 0, scope: 'prive' },
  { name: 'Overig inkomen', budget: 0, scope: 'prive' }
];

export function isUnlimitedLimit(value) {
  if (value === null) return true;
  if (typeof value !== 'string') return false;
  const s = value.trim().toLowerCase();
  return s === 'null' || s === 'geen limiet' || s === 'zonder maandlimiet' || s === 'vrij' || s === 'tracking';
}

export function parseMonthlyLimit(value, fallback = 0) {
  if (isUnlimitedLimit(value)) return null;
  if (value === undefined || value === '') return fallback;
  const n = typeof value === 'number' ? value : Number(String(value).trim().replace(/\s/g, '').replace(',', '.'));
  if (!Number.isFinite(n)) return fallback;
  return Math.round(n * 100) / 100;
}

export function categoryMonthlyLimit(cat) {
  if (!cat) return 0;
  if (cat.kind === 'inkomst') return 0;
  if (cat.monthlyLimit !== undefined) return parseMonthlyLimit(cat.monthlyLimit, parseMonthlyLimit(cat.budget, 0));
  if (cat.monthly_limit !== undefined) return parseMonthlyLimit(cat.monthly_limit, parseMonthlyLimit(cat.budget, 0));
  return parseMonthlyLimit(cat.budget, 0);
}

export function hasMonthlyLimit(cat) {
  return categoryMonthlyLimit(cat) != null;
}

export function setCategoryLimit(cat, limit) {
  if (!cat) return cat;
  const next = cat.kind === 'inkomst' ? 0 : parseMonthlyLimit(limit, 0);
  cat.budget = next;
  cat.monthlyLimit = next;
  return cat;
}

function cat(name, kind, budget, scope) {
  const limit = kind === 'uitgave' ? parseMonthlyLimit(budget, 0) : 0;
  return { id: uid(), name, kind, budget: limit, monthlyLimit: limit, scope: scope || 'prive' };
}

export function defaultCategories() {
  return [
    ...DEFAULT_INCOME.map((c) => cat(c.name, 'inkomst', c.budget, c.scope)),
    ...DEFAULT_EXPENSE.map((c) => cat(c.name, 'uitgave', c.budget, c.scope))
  ];
}

export function defaultAccounts() {
  return [
    { id: uid(), name: 'Betaalrekening', type: 'betaal', balance: 1840.22, scope: 'prive', liability: false, notes: '' },
    { id: uid(), name: 'Spaarrekening', type: 'spaar', balance: 2400, scope: 'prive', liability: false, notes: '' },
    { id: uid(), name: 'THP rekening', type: 'zakelijk', balance: 3120.5, scope: 'prive', liability: false, notes: '' },
    { id: uid(), name: 'Beleggingen / Crypto', type: 'belegging', balance: 860, scope: 'prive', liability: false, notes: '' },
    { id: uid(), name: 'Creditcard', type: 'schuld', balance: 214.8, scope: 'prive', liability: true, notes: '' }
  ];
}

export function defaultSettings() {
  return {
    taxReservePct: 35, defaultVatRate: 21, amountsIncludeBtw: true, theme: 'system', currency: 'EUR',
    syncAccountBalances: true, monthStartDay: 1, splitPreset: null, hiddenCategories: []
  };
}

function hiddenCategoryKey(name, kind) {
  return String(name || '').trim().toLowerCase() + '|' + (kind === 'inkomst' ? 'inkomst' : 'uitgave');
}

export function normalizeHiddenCategories(raw) {
  const seen = new Set();
  const out = [];
  for (const item of Array.isArray(raw) ? raw : []) {
    const name = String(item && item.name || '').trim();
    const kind = item && item.kind === 'inkomst' ? 'inkomst' : (item && item.kind === 'uitgave' ? 'uitgave' : '');
    if (!name || !kind) continue;
    const key = hiddenCategoryKey(name, kind);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ name, kind });
  }
  return out;
}

export function isHiddenCategory(hiddenCategories, name, kind) {
  const key = hiddenCategoryKey(name, kind);
  return normalizeHiddenCategories(hiddenCategories).some((item) => hiddenCategoryKey(item.name, item.kind) === key);
}

export function unhideCategory(state, name, kind) {
  if (!state) return [];
  if (!state.settings) state.settings = defaultSettings();
  const key = hiddenCategoryKey(name, kind);
  state.settings.hiddenCategories = normalizeHiddenCategories(state.settings.hiddenCategories)
    .filter((item) => hiddenCategoryKey(item.name, item.kind) !== key);
  return state.settings.hiddenCategories;
}

function roundMoney(n) {
  return Math.round((Number(n) || 0) * 100) / 100;
}

function normalizeSplitPreset(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const pots = Array.isArray(raw.pots) ? raw.pots.map((p) => ({
    id: String(p && p.id || ''),
    kind: p && p.kind === 'savings' ? 'savings' : 'goal',
    mode: p && p.mode === 'eur' ? 'eur' : 'pct',
    value: roundMoney(p && p.value)
  })).filter((p) => p.id) : [];
  return { amount: roundMoney(raw.amount), pots };
}

function findCat(categories, name, kind) {
  return categories.find((c) => c.name === name && c.kind === kind) || categories.find((c) => c.kind === kind);
}

function inferScope(item) {
  return item && (item.scope === 'zakelijk' || item.scope === 'prive') ? item.scope : PERSONAL_SCOPE;
}

export function personalWrite(item = {}) {
  return { ...item, scope: PERSONAL_SCOPE };
}

export function emptyState() {
  const categories = defaultCategories();
  return {
    version: 2,
    demo: false,
    month: monthKey(new Date()),
    scope: 'alles',
    settings: defaultSettings(),
    categories,
    transactions: [],
    recurring: [],
    accounts: defaultAccounts().map((a) => ({ ...a, balance: 0 })),
    budgets: budgetsFromCategories(categories),
    goals: [],
    notes: [],
    updatedAt: Date.now()
  };
}

export function budgetsFromCategories(categories) {
  return (categories || []).filter((c) => c.kind === 'uitgave').map((c) => {
    const limit = categoryMonthlyLimit(c);
    return {
      id: uid(),
      category: c.name,
      scope: c.scope || 'prive',
      monthly_limit: limit,
      monthlyLimit: limit
    };
  });
}

export function applyBudgets(categories, budgets) {
  const next = categories.map((c) => ({ ...c }));
  for (const b of budgets || []) {
    const hit = next.find((c) => c.kind === 'uitgave' && c.name === b.category && (c.scope || 'prive') === (b.scope || 'prive'))
      || next.find((c) => c.kind === 'uitgave' && c.name === b.category);
    const limit = parseMonthlyLimit(
      b.monthly_limit !== undefined ? b.monthly_limit : (b.monthlyLimit !== undefined ? b.monthlyLimit : b.budget),
      0
    );
    if (hit) setCategoryLimit(hit, limit);
    else next.push({ id: uid(), name: b.category, kind: 'uitgave', budget: limit, monthlyLimit: limit, scope: b.scope || 'prive' });
  }
  return next;
}

function expenseKind(item) {
  return normalizeTxType(item && item.type) === 'inkomst' ? 'inkomst' : 'uitgave';
}

function hasExpenseUsage(txs, recs) {
  return (txs || []).some((t) => expenseKind(t) === 'uitgave')
    || (recs || []).some((r) => expenseKind(r) === 'uitgave');
}

export function rebuildCategories(txs, recs, budgets, hiddenCategories = []) {
  const hidden = normalizeHiddenCategories(hiddenCategories);
  const blocked = (name, kind) => isHiddenCategory(hidden, name, kind);
  const txList = Array.isArray(txs) ? txs : [];
  const recList = Array.isArray(recs) ? recs : [];
  const budgetList = (Array.isArray(budgets) ? budgets : []).filter((b) => !blocked(b && b.category, 'uitgave'));
  const cats = defaultCategories().filter((c) => c.kind === 'inkomst' && !blocked(c.name, c.kind));
  if (!budgetList.length && !hasExpenseUsage(txList, recList)) {
    cats.push(...defaultCategories().filter((c) => c.kind === 'uitgave' && !blocked(c.name, c.kind)));
  }
  const add = (name, kind, scope) => {
    const label = String(name || '').trim();
    if (!label || blocked(label, kind)) return;
    if (!cats.some((c) => c.name === label && c.kind === kind)) {
      cats.push({ id: uid(), name: label, kind, budget: 0, monthlyLimit: 0, scope: scope || PERSONAL_SCOPE });
    }
  };
  for (const t of txList) add(t.category, expenseKind(t), t.scope);
  for (const r of recList) add(r.category, expenseKind(r), r.scope);
  for (const b of budgetList) add(b.category, 'uitgave', b.scope);
  return applyBudgets(cats, budgetList).filter((c) => !blocked(c.name, c.kind));
}

export function removeCategory(state, id) {
  if (!state) return null;
  const cat = (state.categories || []).find((c) => c.id === id);
  if (!cat) return null;
  if (!state.settings) state.settings = defaultSettings();
  const hidden = normalizeHiddenCategories(state.settings.hiddenCategories);
  if (!hidden.some((item) => hiddenCategoryKey(item.name, item.kind) === hiddenCategoryKey(cat.name, cat.kind))) {
    hidden.push({ name: cat.name, kind: cat.kind === 'inkomst' ? 'inkomst' : 'uitgave' });
  }
  state.settings.hiddenCategories = hidden;
  state.categories = state.categories.filter((c) => c.id !== id);
  if (cat.kind === 'uitgave') {
    state.budgets = (state.budgets || []).filter((b) => !(
      b.category === cat.name && (b.scope || PERSONAL_SCOPE) === (cat.scope || PERSONAL_SCOPE)
    ));
  }
  syncBudgetRows(state);
  return cat;
}

export function syncBudgetRows(state) {
  const rows = [];
  for (const c of state.categories.filter((x) => x.kind === 'uitgave')) {
    const existing = (state.budgets || []).find((b) => b.category === c.name && (b.scope || 'prive') === (c.scope || 'prive'));
    const limit = categoryMonthlyLimit(c);
    setCategoryLimit(c, limit);
    rows.push({
      id: existing ? existing.id : uid(),
      category: c.name,
      scope: c.scope || 'prive',
      monthly_limit: limit,
      monthlyLimit: limit
    });
  }
  state.budgets = rows;
  return rows;
}

export function localHasFinanceData(state) {
  return !!(state.transactions.length || state.recurring.length || state.goals.length || state.notes.length
    || state.accounts.some((a) => Number(a.balance))
    || state.categories.some((c) => c.kind === 'uitgave' && (categoryMonthlyLimit(c) == null || Number(categoryMonthlyLimit(c)))));
}

export function seedState() {
  const categories = defaultCategories();
  const accounts = defaultAccounts();
  const C = (name, kind) => findCat(categories, name, kind);
  const A = (type) => accounts.find((a) => a.type === type) || accounts[0];
  const tx = (type, amount, catName, description, date, recurrence = 'eenmalig', note = '', extra = {}) => {
    const c = C(catName, type);
    return {
      id: uid(), type, amount, categoryId: c.id, category: c.name, description, date, recurrence, note,
      scope: 'prive', btwRate: 0,
      accountId: extra.accountId || A(c.name === 'THP' && type === 'uitgave' ? 'zakelijk' : 'betaal').id
    };
  };

  const transactions = [
    tx('inkomst', 3250, 'Salaris', 'Salaris december', '2026-12-01', 'maandelijks'),
    tx('inkomst', 850, 'THP', 'THP workshop Heart Pulse', '2026-12-12', 'eenmalig', 'Factuur THP-2026-041'),
    tx('inkomst', 240, 'Freelance', 'Merkadvies studio Noord', '2026-11-18', 'eenmalig'),
    tx('inkomst', 3250, 'Salaris', 'Salaris november', '2026-11-01', 'eenmalig'),
    tx('uitgave', 1150, 'Wonen', 'Huur appartement', '2026-12-01', 'maandelijks'),
    tx('uitgave', 86.4, 'Boodschappen', 'Albert Heijn weekboodschappen', '2026-12-03'),
    tx('uitgave', 54.2, 'Boodschappen', 'Jumbo aanvulling', '2026-12-10'),
    tx('uitgave', 71.15, 'Boodschappen', 'Markt + bakker', '2026-12-17'),
    tx('uitgave', 49, 'Vervoer', 'NS Flex', '2026-12-02', 'maandelijks'),
    tx('uitgave', 38.5, 'Vervoer', 'Tanken', '2026-12-14'),
    tx('uitgave', 12.99, 'Abonnementen', 'Spotify', '2026-12-04', 'maandelijks'),
    tx('uitgave', 2.99, 'Abonnementen', 'iCloud+', '2026-12-06', 'maandelijks'),
    tx('uitgave', 17.99, 'Abonnementen', 'Adobe Fotografie', '2026-12-08', 'maandelijks'),
    tx('uitgave', 129, 'THP', 'THP studiohuur dagdeel', '2026-12-11'),
    tx('uitgave', 64.5, 'THP', 'Printwerk flyers', '2026-12-13'),
    tx('uitgave', 42, 'Vrije tijd', 'Filmhuis + diner', '2026-12-07'),
    tx('uitgave', 78, 'Vrije tijd', 'Concert Melkweg', '2026-12-15'),
    tx('uitgave', 55, 'Vrije tijd', 'Cadeau collega', '2026-12-18'),
    tx('uitgave', 24.95, 'Overig', 'Apotheek', '2026-12-09'),
    tx('uitgave', 45, 'Overig', 'Aansprakelijkheidsverzekering', '2026-10-15', 'quarterly'),
    tx('uitgave', 1150, 'Wonen', 'Huur appartement', '2026-11-01'),
    tx('uitgave', 312.8, 'Boodschappen', 'Boodschappen november', '2026-11-22'),
    tx('uitgave', 49, 'Vervoer', 'NS Flex', '2026-11-02'),
    tx('uitgave', 33.97, 'Abonnementen', 'Abonnementen november', '2026-11-06'),
    tx('uitgave', 90, 'Vrije tijd', 'Weekend weg', '2026-11-20')
  ];

  const recurring = [
    { id: uid(), name: 'Huur appartement', amount: 1150, type: 'uitgave', categoryId: C('Wonen', 'uitgave').id, category: 'Wonen', frequency: 'maandelijks', nextDate: '2027-01-01', scope: 'prive', btwRate: 0, active: true, note: '' },
    { id: uid(), name: 'NS Flex', amount: 49, type: 'uitgave', categoryId: C('Vervoer', 'uitgave').id, category: 'Vervoer', frequency: 'maandelijks', nextDate: '2027-01-02', scope: 'prive', btwRate: 0, active: true, note: '' },
    { id: uid(), name: 'Spotify', amount: 12.99, type: 'uitgave', categoryId: C('Abonnementen', 'uitgave').id, category: 'Abonnementen', frequency: 'maandelijks', nextDate: '2027-01-04', scope: 'prive', btwRate: 0, active: true, note: '' },
    { id: uid(), name: 'iCloud+', amount: 2.99, type: 'uitgave', categoryId: C('Abonnementen', 'uitgave').id, category: 'Abonnementen', frequency: 'maandelijks', nextDate: '2027-01-06', scope: 'prive', btwRate: 0, active: true, note: '' },
    { id: uid(), name: 'Adobe Fotografie', amount: 17.99, type: 'uitgave', categoryId: C('Abonnementen', 'uitgave').id, category: 'Abonnementen', frequency: 'maandelijks', nextDate: '2027-01-08', scope: 'prive', btwRate: 0, active: true, note: 'THP beeld' },
    { id: uid(), name: 'Zorgverzekering', amount: 148.5, type: 'uitgave', categoryId: C('Overig', 'uitgave').id, category: 'Overig', frequency: 'maandelijks', nextDate: '2026-12-28', scope: 'prive', btwRate: 0, active: true, note: 'Nog te verwachten in december' },
    { id: uid(), name: 'Aansprakelijkheidsverzekering', amount: 45, type: 'uitgave', categoryId: C('Overig', 'uitgave').id, category: 'Overig', frequency: 'quarterly', nextDate: '2027-01-15', scope: 'prive', btwRate: 0, active: true, note: 'Per kwartaal' },
    { id: uid(), name: 'Domein + hosting THP', amount: 96, type: 'uitgave', categoryId: C('THP', 'uitgave').id, category: 'THP', frequency: 'jaarlijks', nextDate: '2027-03-01', scope: 'prive', btwRate: 0, active: true, note: '' },
    { id: uid(), name: 'Salaris', amount: 3250, type: 'inkomst', categoryId: C('Salaris', 'inkomst').id, category: 'Salaris', frequency: 'maandelijks', nextDate: '2027-01-01', scope: 'prive', btwRate: 0, active: true, note: '' }
  ];

  const goals = [
    { id: uid(), title: 'Noodbuffer', target: 5000, current: 2400, deadline: '2027-06-01', category: 'Sparen', note: 'Drie maanden vaste lasten.', completed: false, scope: 'prive' },
    { id: uid(), title: 'THP camera-kit', target: 1800, current: 650, deadline: '2027-03-15', category: 'THP', note: 'Body + 35mm voor workshops.', completed: false, scope: 'prive' },
    { id: uid(), title: 'Zomerreis', target: 1200, current: 1200, deadline: '2026-11-30', category: 'Vrije tijd', note: 'Afgerond in november.', completed: true, scope: 'prive' }
  ];

  const now = Date.now();
  const notes = [
    { id: uid(), title: 'Facturen Q4', body: 'Vergeet de THP-facturen van oktober–december niet. Bonnen staan in de map THP.', pinned: true, tags: ['THP', 'deadline'], scope: 'prive', createdAt: now - 86400000 * 4, updatedAt: now - 86400000 * 2 },
    { id: uid(), title: 'Prijs workshop 2027', body: 'Voorstel: € 85 per deelnemer, inclusief werkboek. Check of de studiohuur omhoog gaat.', pinned: false, tags: ['THP', 'idee'], scope: 'prive', createdAt: now - 86400000 * 8, updatedAt: now - 86400000 * 8 },
    { id: uid(), title: 'Decemberreflectie', body: 'Vrije tijd liep deze maand harder dan gepland. Concert + cadeaus. Volgende maand strakker budgetteren.', pinned: false, tags: ['reflectie'], scope: 'prive', createdAt: now - 86400000, updatedAt: now - 3600000 }
  ];

  const budgets = budgetsFromCategories(categories);
  const seeded = {
    version: 2, demo: true, month: '2026-12', scope: 'alles',
    settings: defaultSettings(), categories, transactions, recurring, accounts, budgets, goals, notes, updatedAt: now
  };
  syncRepeatingTransactions(seeded);
  return seeded;
}

export function loadState() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) {
      const seeded = seedState();
      saveState(seeded);
      return seeded;
    }
    const next = normalize(JSON.parse(raw));
    saveState(next);
    return next;
  } catch (e) {
    const seeded = seedState();
    saveState(seeded);
    return seeded;
  }
}

export function saveState(state) {
  state.updatedAt = Date.now();
  localStorage.setItem(STORE_KEY, JSON.stringify(state));
}

function ensureUuid(id) {
  return isUuid(id) ? id : uid();
}

export function normalize(data) {
  const incoming = data && typeof data === 'object' ? data : {};
  const base = emptyState();
  const next = { ...base, ...incoming };
  const hiddenCategories = normalizeHiddenCategories(incoming.settings && incoming.settings.hiddenCategories);
  const blocked = (name, kind) => isHiddenCategory(hiddenCategories, name, kind);
  const hasStoredCategories = Array.isArray(incoming.categories);
  const hasStoredBudgets = Array.isArray(incoming.budgets);
  const idMap = new Map();
  const remap = (id) => {
    if (!id) return id;
    if (!idMap.has(id)) idMap.set(id, ensureUuid(id));
    return idMap.get(id);
  };
  if (hasStoredCategories && incoming.categories.length) {
    next.categories = incoming.categories;
  } else if (hasStoredCategories || hasStoredBudgets) {
    next.categories = rebuildCategories(
      Array.isArray(incoming.transactions) ? incoming.transactions : [],
      Array.isArray(incoming.recurring) ? incoming.recurring : [],
      hasStoredBudgets ? incoming.budgets : [],
      hiddenCategories
    );
  } else {
    next.categories = defaultCategories().filter((c) => !blocked(c.name, c.kind));
  }
  next.categories = next.categories.filter((c) => !blocked(c.name, c.kind)).map((c) => {
    const kind = c.kind === 'inkomst' ? 'inkomst' : (c.kind || 'uitgave');
    const raw = c.monthlyLimit !== undefined ? c.monthlyLimit
      : (c.monthly_limit !== undefined ? c.monthly_limit : c.budget);
    const limit = kind === 'inkomst' ? 0 : parseMonthlyLimit(raw, 0);
    return {
      ...c,
      id: remap(c.id),
      kind,
      scope: inferScope(c),
      budget: limit,
      monthlyLimit: limit
    };
  });
  next.accounts = Array.isArray(next.accounts) && next.accounts.length ? next.accounts.map((a) => ({
    ...a, id: remap(a.id), scope: inferScope(a), liability: a.liability || a.type === 'schuld', balance: Number(a.balance) || 0, notes: a.notes || ''
  })) : defaultAccounts().map((a) => ({ ...a, balance: next.demo ? a.balance : 0 }));
  next.transactions = (Array.isArray(next.transactions) ? next.transactions : []).map((tx) => {
    const cat = next.categories.find((c) => c.id === tx.categoryId) || next.categories.find((c) => c.name === tx.category);
    return {
      ...tx,
      id: remap(tx.id),
      categoryId: cat ? cat.id : remap(tx.categoryId),
      category: tx.category || (cat && cat.name) || 'Overig',
      accountId: tx.accountId ? remap(tx.accountId) : null,
      scope: inferScope(tx),
      btwRate: Number(tx.btwRate ?? tx.vat_rate) || 0,
      type: normalizeTxType(tx.type),
      amount: normalizeTxAmount(tx.amount),
      recurrence: normalizeRecurrence(tx.recurrence || tx.recurring || 'eenmalig'),
      recurringId: (tx.recurringId || tx.recurring_id) ? remap(tx.recurringId || tx.recurring_id) : null
    };
  });
  next.recurring = (Array.isArray(next.recurring) ? next.recurring : []).map((r) => {
    const cat = next.categories.find((c) => c.id === r.categoryId) || next.categories.find((c) => c.name === r.category);
    return {
      ...r,
      id: remap(r.id),
      categoryId: cat ? cat.id : remap(r.categoryId),
      category: r.category || (cat && cat.name) || 'Overig',
      scope: inferScope(r),
      active: r.active !== false,
      type: normalizeTxType(r.type),
      amount: normalizeTxAmount(r.amount),
      frequency: normalizeRecurrence(r.frequency || 'maandelijks', 'maandelijks'),
      btwRate: Number(r.btwRate) || 0,
      accountId: r.accountId ? remap(r.accountId) : null
    };
  });
  const budgetSource = hasStoredBudgets
    ? incoming.budgets
    : (hasStoredCategories ? [] : (Array.isArray(next.budgets) ? next.budgets : []));
  next.budgets = budgetSource.map((b) => {
    const limit = parseMonthlyLimit(
      b.monthly_limit !== undefined ? b.monthly_limit : (b.monthlyLimit !== undefined ? b.monthlyLimit : b.budget),
      0
    );
    return {
      id: remap(b.id),
      category: b.category || '',
      scope: inferScope(b),
      monthly_limit: limit,
      monthlyLimit: limit
    };
  }).filter((b) => b.category && !blocked(b.category, 'uitgave'));
  if (next.budgets.length) next.categories = applyBudgets(next.categories, next.budgets).filter((c) => !blocked(c.name, c.kind));
  else next.budgets = budgetsFromCategories(next.categories).map((b) => {
    const prev = (Array.isArray(incoming.budgets) ? incoming.budgets : []).find((x) => x.category === b.category && (x.scope || 'prive') === b.scope);
    return prev && isUuid(prev.id) ? { ...b, id: prev.id } : b;
  });
  next.goals = (Array.isArray(next.goals) ? next.goals : []).map((g) => ({ ...g, id: remap(g.id), scope: inferScope(g), category: String(g.category || '').trim(), target: Number(g.target ?? g.target_amount) || 0, current: Number(g.current ?? g.current_amount) || 0, deadline: g.deadline || g.target_date || '' }));
  next.notes = (Array.isArray(next.notes) ? next.notes : []).map((n) => ({
    ...n,
    id: remap(n.id),
    body: n.body || n.content || '',
    tags: Array.isArray(n.tags) ? n.tags : String(n.tag || '').split(',').map((t) => t.trim()).filter(Boolean),
    scope: inferScope(n)
  }));
  delete next.salaries;
  next.settings = { ...defaultSettings(), ...(next.settings || {}) };
  next.settings.taxReservePct = Number(next.settings.taxReservePct ?? next.settings.tax_reserve_rate);
  if (!Number.isFinite(next.settings.taxReservePct)) next.settings.taxReservePct = 35;
  next.settings.defaultVatRate = Number(next.settings.defaultVatRate ?? next.settings.default_vat_rate);
  if (!Number.isFinite(next.settings.defaultVatRate)) next.settings.defaultVatRate = 21;
  next.settings.syncAccountBalances = next.settings.syncAccountBalances !== false;
  next.settings.monthStartDay = Math.min(28, Math.max(1, Number(next.settings.monthStartDay) || 1));
  next.settings.currency = next.settings.currency || 'EUR';
  next.settings.amountsIncludeBtw = next.settings.amountsIncludeBtw !== false;
  next.settings.splitPreset = normalizeSplitPreset(next.settings.splitPreset);
  next.settings.hiddenCategories = hiddenCategories;
  next.month = next.month || monthKey();
  next.scope = ['alles', 'prive', 'zakelijk'].includes(next.scope) ? next.scope : 'alles';
  next.demo = !!next.demo;
  next.version = 2;
  next.updatedAt = next.updatedAt || Date.now();
  if (!next.recurring.length && next.demo) next.recurring = seedState().recurring;
  syncRepeatingTransactions(next);
  return next;
}

export function inScope() {
  return true;
}

export function scopedState(state) {
  return {
    ...state,
    categories: state.categories || [],
    transactions: state.transactions || [],
    recurring: state.recurring || [],
    accounts: state.accounts || [],
    goals: state.goals || [],
    notes: state.notes || []
  };
}

export function defaultAccountId(state) {
  const hit = state.accounts.find((a) => a.type === 'betaal')
    || state.accounts[0]
    || null;
  return hit ? hit.id : null;
}

export function applyTxToBalance(state, tx, factor = 1) {
  if (!state.settings || state.settings.syncAccountBalances === false) return;
  if (!tx || !tx.accountId) return;
  const acc = state.accounts.find((a) => a.id === tx.accountId);
  if (!acc) return;
  const amount = (Number(tx.amount) || 0) * factor;
  const income = normalizeTxType(tx.type) === 'inkomst';
  const delta = (acc.liability || acc.type === 'schuld')
    ? (income ? -amount : amount)
    : (income ? amount : -amount);
  acc.balance = Math.round(((Number(acc.balance) || 0) + delta) * 100) / 100;
}

export function isRepeating(value) {
  const rec = normalizeRecurrence(value, 'eenmalig');
  return rec !== 'eenmalig';
}

function sameAmount(a, b) {
  return Math.abs((Number(a) || 0) - (Number(b) || 0)) < 0.001;
}

function namesAlign(a, b) {
  const left = String(a || '').trim().toLowerCase();
  const right = String(b || '').trim().toLowerCase();
  if (!left || !right) return false;
  return left === right || left.startsWith(right + ' ') || right.startsWith(left + ' ');
}

function repeatingMatch(rec, tx) {
  if (!rec || !tx) return false;
  return namesAlign(rec.name, tx.description)
    && normalizeTxType(rec.type) === normalizeTxType(tx.type)
    && (rec.scope || 'prive') === (tx.scope || 'prive')
    && sameAmount(rec.amount, tx.amount)
    && normalizeRecurrence(rec.frequency, 'maandelijks') === normalizeRecurrence(tx.recurrence, 'eenmalig');
}

function nextDateAfter(dateStr, frequency, today = new Date()) {
  let d = dateStr || isoDate(today);
  const todayIso = isoDate(today);
  let guard = 0;
  while (d <= todayIso && guard++ < 80) d = addFreq(d, frequency);
  return d;
}

function linkedRepeatingTxs(state, recId) {
  return (state.transactions || []).filter((tx) => tx.recurringId === recId && isRepeating(tx.recurrence));
}

function applyTxToRecurring(rec, tx) {
  rec.name = tx.description;
  rec.amount = Number(tx.amount) || 0;
  rec.type = tx.type || 'uitgave';
  rec.categoryId = tx.categoryId;
  rec.category = tx.category;
  rec.scope = tx.scope || 'prive';
  rec.frequency = normalizeRecurrence(tx.recurrence, 'maandelijks');
  rec.btwRate = Number(tx.btwRate) || 0;
  rec.accountId = tx.accountId || rec.accountId || null;
  rec.note = tx.note || rec.note || '';
  rec.active = rec.active !== false;
  if (!rec.nextDate) rec.nextDate = nextDateAfter(tx.date, rec.frequency);
  return rec;
}

function dropOrphanRecurring(state, recId) {
  if (!recId) return;
  if (linkedRepeatingTxs(state, recId).length) return;
  const rec = (state.recurring || []).find((r) => r.id === recId);
  if (!rec) return;
  if (rec.source !== 'transaction') return;
  state.recurring = state.recurring.filter((r) => r.id !== recId);
  (state.transactions || []).forEach((tx) => { if (tx.recurringId === recId) tx.recurringId = null; });
}

export function findMatchingRecurring(state, tx) {
  if (!tx) return null;
  if (tx.recurringId) {
    const linked = (state.recurring || []).find((r) => r.id === tx.recurringId);
    if (linked) return linked;
  }
  return (state.recurring || []).find((r) => repeatingMatch(r, tx)) || null;
}

export function syncRepeatingTransaction(state, tx, previous = null) {
  if (!tx) return null;
  if (!isRepeating(tx.recurrence)) {
    if (previous && isRepeating(previous.recurrence) && previous.recurringId) {
      tx.recurringId = null;
      dropOrphanRecurring(state, previous.recurringId);
    }
    return null;
  }
  let rec = findMatchingRecurring(state, tx);
  if (!rec && previous && previous.recurringId) {
    rec = (state.recurring || []).find((r) => r.id === previous.recurringId) || null;
  }
  if (!rec) {
    rec = {
      id: uid(),
      name: tx.description,
      amount: Number(tx.amount) || 0,
      type: tx.type || 'uitgave',
      categoryId: tx.categoryId,
      category: tx.category,
      frequency: normalizeRecurrence(tx.recurrence, 'maandelijks'),
      nextDate: nextDateAfter(tx.date, tx.recurrence),
      scope: tx.scope || 'prive',
      btwRate: Number(tx.btwRate) || 0,
      active: true,
      note: tx.note || '',
      accountId: tx.accountId || null,
      source: 'transaction'
    };
    state.recurring.unshift(rec);
  } else {
    const keepName = !previous && namesAlign(rec.name, tx.description) ? rec.name : null;
    applyTxToRecurring(rec, tx);
    if (keepName) rec.name = keepName;
  }
  tx.recurringId = rec.id;
  if (previous && previous.recurringId && previous.recurringId !== rec.id) dropOrphanRecurring(state, previous.recurringId);
  return rec;
}

export function syncRepeatingTransactions(state) {
  if (!state) return [];
  state.recurring = Array.isArray(state.recurring) ? state.recurring : [];
  for (const tx of state.transactions || []) {
    if (isRepeating(tx.recurrence)) syncRepeatingTransaction(state, tx);
    else if (tx.recurringId && !(state.recurring || []).some((r) => r.id === tx.recurringId)) tx.recurringId = null;
  }
  return state.recurring;
}

export function saveRecurring(state, payload, existing) {
  let rec = existing;
  if (rec) Object.assign(rec, payload);
  else {
    rec = { id: uid(), active: true, source: 'manual', ...payload };
    state.recurring.unshift(rec);
  }
  for (const tx of linkedRepeatingTxs(state, rec.id)) {
    tx.description = rec.name;
    tx.amount = rec.amount;
    tx.type = rec.type || 'uitgave';
    tx.categoryId = rec.categoryId;
    tx.category = rec.category;
    tx.scope = rec.scope || 'prive';
    tx.recurrence = normalizeRecurrence(rec.frequency, 'maandelijks');
    tx.note = rec.note || tx.note || '';
    tx.btwRate = rec.btwRate || 0;
    if (rec.accountId) tx.accountId = rec.accountId;
  }
  return rec;
}

export function removeRecurring(state, id) {
  const rec = (state.recurring || []).find((r) => r.id === id);
  if (!rec) return null;
  for (const tx of state.transactions || []) {
    if (tx.recurringId !== id) continue;
    if (isRepeating(tx.recurrence)) tx.recurrence = 'eenmalig';
    tx.recurringId = null;
  }
  state.recurring = state.recurring.filter((r) => r.id !== id);
  return rec;
}

export function saveTransaction(state, payload, existing) {
  payload = {
    ...payload,
    type: normalizeTxType(payload && payload.type),
    amount: normalizeTxAmount(payload && payload.amount),
    scope: PERSONAL_SCOPE,
    btwRate: 0
  };
  const previous = existing ? { ...existing } : null;
  if (existing) {
    applyTxToBalance(state, existing, -1);
    Object.assign(existing, payload);
    applyTxToBalance(state, existing, 1);
    syncRepeatingTransaction(state, existing, previous);
    return existing;
  }
  const tx = { id: uid(), recurringId: payload.recurringId || null, ...payload };
  state.transactions.unshift(tx);
  applyTxToBalance(state, tx, 1);
  syncRepeatingTransaction(state, tx);
  return tx;
}

export function removeTransaction(state, id) {
  const tx = state.transactions.find((x) => x.id === id);
  if (!tx) return null;
  applyTxToBalance(state, tx, -1);
  state.transactions = state.transactions.filter((x) => x.id !== id);
  if (tx.recurringId) dropOrphanRecurring(state, tx.recurringId);
  return tx;
}

export function periodBounds(month, startDay = 1) {
  const [y, m] = String(month || monthKey()).split('-').map(Number);
  const day = Math.min(28, Math.max(1, Number(startDay) || 1));
  if (day === 1) return { start: month + '-01', end: isoDate(new Date(y, m, 0)) };
  return { start: isoDate(new Date(y, m - 1, day)), end: isoDate(new Date(y, m, day - 1)) };
}

export function recurringBookedInMonth(state, rec, month = state.month) {
  if (!rec) return false;
  const { start, end } = periodBounds(month, state.settings && state.settings.monthStartDay);
  return (state.transactions || []).some((tx) => {
    const dates = occurrencesInMonth(tx, month).concat(occurrencesInMonth(tx, shiftMonth(month, 1))).map((r) => r.occurrenceDate);
    const inPeriod = dates.some((d) => d >= start && d <= end) || (tx.date >= start && tx.date <= end);
    if (!inPeriod) return false;
    if (tx.recurringId && tx.recurringId === rec.id) return true;
    if (isRepeating(tx.recurrence) && repeatingMatch(rec, tx)) return true;
    return tx.description === rec.name && Math.abs((Number(tx.amount) || 0) - (Number(rec.amount) || 0)) < 0.001;
  });
}

export function bookedRecurringTransaction(state, rec, month = state.month) {
  if (!rec) return null;
  const { start, end } = periodBounds(month, state.settings && state.settings.monthStartDay);
  const inPeriod = (tx) => {
    const d = String(tx.date || '');
    return d >= start && d <= end;
  };
  const rows = (state.transactions || []).filter(inPeriod);
  return rows.find((tx) => tx.recurringId === rec.id && !isRepeating(tx.recurrence))
    || rows.find((tx) => tx.recurringId === rec.id)
    || rows.find((tx) => (
      tx.description === rec.name
      && Math.abs((Number(tx.amount) || 0) - (Number(rec.amount) || 0)) < 0.001
      && normalizeTxType(tx.type) === normalizeTxType(rec.type)
    ))
    || null;
}

export function bookRecurringThisMonth(state, rec, month = state.month) {
  if (!rec || rec.active === false || recurringBookedInMonth(state, rec, month)) return null;
  const { start, end } = periodBounds(month, state.settings && state.settings.monthStartDay);
  const today = isoDate(new Date());
  let date = rec.nextDate;
  if (!date || date < start || date > end) date = today >= start && today <= end ? today : start;
  const previousNextDate = rec.nextDate || '';
  const tx = saveTransaction(state, {
    type: rec.type || 'uitgave',
    amount: rec.amount,
    categoryId: rec.categoryId,
    category: rec.category,
    description: rec.name,
    date,
    recurrence: 'eenmalig',
    note: rec.note || '',
    scope: rec.scope || 'prive',
    btwRate: rec.btwRate || 0,
    accountId: rec.accountId || defaultAccountId(state, rec.scope),
    recurringId: rec.id
  });
  rec.nextDateBeforeBook = previousNextDate;
  let guard = 0;
  while (rec.nextDate && rec.nextDate <= end && guard++ < 24) advanceRecurring(rec);
  return tx;
}

export function unbookRecurringThisMonth(state, rec, month = state.month) {
  if (!rec) return null;
  const tx = bookedRecurringTransaction(state, rec, month);
  if (!tx) return null;
  const { start, end } = periodBounds(month, state.settings && state.settings.monthStartDay);
  const bookedDate = tx.date;
  const previousNextDate = rec.nextDateBeforeBook;
  const removed = removeTransaction(state, tx.id);
  if (!removed) return null;
  if (previousNextDate) {
    rec.nextDate = previousNextDate;
  } else if (!isRepeating(removed.recurrence) && bookedDate >= start && bookedDate <= end && rec.nextDate && rec.nextDate > end) {
    rec.nextDate = bookedDate;
  }
  delete rec.nextDateBeforeBook;
  return removed;
}

export function goalRemaining(goal) {
  return Math.max(0, (Number(goal && goal.target) || 0) - (Number(goal && goal.current) || 0));
}

export function depositToGoal(state, goal, amount, opts = {}) {
  const n = Math.round((Number(amount) || 0) * 100) / 100;
  if (!(n > 0) || !goal) return null;
  goal.current = Math.round(((Number(goal.current) || 0) + n) * 100) / 100;
  if (goal.current >= goal.target) goal.completed = true;
  if (!opts.recordTx) return { goal, tx: null };
  const wanted = String(goal.category || '').trim();
  let cat = wanted
    ? state.categories.find((c) => c.kind === 'uitgave' && c.name.toLowerCase() === wanted.toLowerCase())
    : null;
  if (!cat && wanted) {
    cat = { id: uid(), name: wanted, kind: 'uitgave', budget: 0, monthlyLimit: 0, scope: PERSONAL_SCOPE };
    state.categories.push(cat);
  }
  if (!cat) {
    cat = state.categories.find((c) => c.kind === 'uitgave' && /spaar|doel/i.test(c.name))
      || state.categories.find((c) => c.kind === 'uitgave' && c.name === 'Overig');
  }
  if (!cat) {
    cat = { id: uid(), name: 'Sparen', kind: 'uitgave', budget: 0, monthlyLimit: 0, scope: PERSONAL_SCOPE };
    state.categories.push(cat);
  }
  const sourceId = opts.accountId || defaultAccountId(state, goal.scope);
  const tx = saveTransaction(state, {
    type: 'uitgave',
    amount: n,
    categoryId: cat.id,
    category: cat.name,
    description: 'Storting · ' + goal.title,
    date: isoDate(new Date()),
    recurrence: 'eenmalig',
    note: opts.note || '',
    scope: goal.scope || 'prive',
    btwRate: 0,
    accountId: sourceId,
    recurringId: null
  });
  if (opts.savingsAccountId && opts.savingsAccountId !== sourceId) {
    const sav = state.accounts.find((a) => a.id === opts.savingsAccountId);
    if (sav) sav.balance = Math.round(((Number(sav.balance) || 0) + n) * 100) / 100;
  }
  return { goal, tx };
}

function daysInMonth(year, month) {
  return new Date(year, month + 1, 0).getDate();
}

export function occurrencesInMonth(tx, month) {
  const [y, m] = month.split('-').map(Number);
  const monthIndex = m - 1;
  const start = parseISO(tx.date);
  const monthStart = new Date(y, monthIndex, 1);
  const monthEnd = new Date(y, monthIndex, daysInMonth(y, monthIndex));
  const rec = tx.recurrence || 'eenmalig';
  const hit = (d) => ({ ...tx, occurrenceDate: isoDate(d), occurrenceId: tx.id + '@' + isoDate(d) });

  if (rec === 'eenmalig') {
    return start.getFullYear() === y && start.getMonth() === monthIndex ? [hit(start)] : [];
  }
  if (start > monthEnd) return [];
  if (rec === 'maandelijks') {
    const day = Math.min(start.getDate(), daysInMonth(y, monthIndex));
    const d = new Date(y, monthIndex, day);
    return d < start ? [] : [hit(d)];
  }
  if (rec === 'jaarlijks') {
    if (start.getMonth() !== monthIndex) return [];
    const day = Math.min(start.getDate(), daysInMonth(y, monthIndex));
    const d = new Date(y, monthIndex, day);
    return d < start ? [] : [hit(d)];
  }
  if (rec === 'quarterly') {
    const diff = (y - start.getFullYear()) * 12 + (monthIndex - start.getMonth());
    if (diff < 0 || diff % 3 !== 0) return [];
    const day = Math.min(start.getDate(), daysInMonth(y, monthIndex));
    const d = new Date(y, monthIndex, day);
    return d < start ? [] : [hit(d)];
  }
  if (rec === 'wekelijks') {
    const out = [];
    const d = new Date(start);
    while (d < monthStart) d.setDate(d.getDate() + 7);
    while (d <= monthEnd) {
      out.push(hit(new Date(d)));
      d.setDate(d.getDate() + 7);
    }
    return out;
  }
  return [];
}

function decorateOccurrence(tx, occurrenceDate) {
  const date = occurrenceDate || tx.date;
  return {
    ...tx,
    type: normalizeTxType(tx.type),
    amount: normalizeTxAmount(tx.amount),
    occurrenceDate: date,
    occurrenceId: (tx.id || '') + '@' + date
  };
}

function sortOccurrences(rows) {
  return rows.sort((a, b) => (a.occurrenceDate < b.occurrenceDate ? 1 : a.occurrenceDate > b.occurrenceDate ? -1 : 0));
}

function exactTxMatch(a, b) {
  return namesAlign(a.description, b.description)
    && normalizeTxType(a.type) === normalizeTxType(b.type)
    && sameAmount(normalizeTxAmount(a.amount), normalizeTxAmount(b.amount));
}

function sameBooking(a, b) {
  if (!a || !b || a.id === b.id) return false;
  if (a.recurringId && b.recurringId && a.recurringId === b.recurringId) return true;
  const linked = !!(a.recurringId || b.recurringId || isRepeating(a.recurrence) || isRepeating(b.recurrence));
  return linked && exactTxMatch(a, b);
}

function preferStored(a, b) {
  const aRep = isRepeating(a.recurrence);
  const bRep = isRepeating(b.recurrence);
  if (aRep && !bRep) return b;
  if (!aRep && bRep) return a;
  return String(a.date || '') >= String(b.date || '') ? a : b;
}

function collapseMonthDuplicates(list) {
  const kept = [];
  for (const tx of list || []) {
    const idx = kept.findIndex((k) => sameBooking(k, tx));
    if (idx < 0) kept.push(tx);
    else kept[idx] = preferStored(kept[idx], tx);
  }
  return kept;
}

function budgetMonthForDate(date, startDay) {
  const d = String(date || '');
  const ym = d.slice(0, 7);
  if (!/^\d{4}-\d{2}$/.test(ym)) return ym;
  const { start, end } = periodBounds(ym, startDay);
  if (d >= start && d <= end) return ym;
  if (d < start) return shiftMonth(ym, -1);
  return shiftMonth(ym, 1);
}

function collapseStoredByPeriod(list, startDay) {
  const groups = new Map();
  for (const tx of list || []) {
    const key = budgetMonthForDate(tx.date, startDay);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(tx);
  }
  return [...groups.values()].flatMap((group) => collapseMonthDuplicates(group));
}

function storedInBounds(transactions, start, end) {
  return (transactions || []).filter((tx) => {
    const d = String(tx.date || '');
    return d >= start && d <= end;
  });
}

function monthAlreadyBooked(transactions, candidate, month, startDay) {
  const { start, end } = periodBounds(month, startDay);
  return storedInBounds(transactions, start, end).some((tx) => sameBooking(tx, candidate));
}

function collectPeriodOccurrences(state, months, start, end, { allowSyntheticAfter = null } = {}) {
  const startDay = Number(state.settings && state.settings.monthStartDay) || 1;
  const txs = scopedState(state).transactions;
  const stored = collapseStoredByPeriod(storedInBounds(txs, start, end), startDay);
  const seen = new Set();
  const rows = [];
  for (const tx of stored) {
    const row = decorateOccurrence(tx, tx.date);
    seen.add(row.occurrenceId);
    rows.push(row);
  }
  for (const tx of txs) {
    if (!isRepeating(tx.recurrence)) continue;
    for (const month of months) {
      if (allowSyntheticAfter && month > allowSyntheticAfter) continue;
      for (const occ of occurrencesInMonth(tx, month)) {
        if (occ.occurrenceDate < start || occ.occurrenceDate > end) continue;
        if (String(occ.occurrenceDate) === String(tx.date)) continue;
        const row = decorateOccurrence(tx, occ.occurrenceDate);
        if (seen.has(row.occurrenceId)) continue;
        const occMonth = budgetMonthForDate(occ.occurrenceDate, startDay);
        if (monthAlreadyBooked(txs, tx, occMonth, startDay)) continue;
        const occBounds = periodBounds(occMonth, startDay);
        if (rows.some((kept) => kept.occurrenceDate >= occBounds.start
          && kept.occurrenceDate <= occBounds.end
          && sameBooking(kept, tx))) continue;
        seen.add(row.occurrenceId);
        rows.push(row);
      }
    }
  }
  return sortOccurrences(rows);
}

export function monthTransactions(state, month = state.month) {
  const startDay = Number(state.settings && state.settings.monthStartDay) || 1;
  const { start, end } = periodBounds(month, startDay);
  const months = startDay === 1 ? [month] : [month, shiftMonth(month, 1)];
  return collectPeriodOccurrences(state, months, start, end);
}

export function categoryById(state, id) {
  return state.categories.find((c) => c.id === id);
}

export function accountById(state, id) {
  return state.accounts.find((a) => a.id === id);
}

export function totalsFromRows(rows) {
  let income = 0;
  let expense = 0;
  const byCat = {};
  const normalized = [];
  for (const tx of rows || []) {
    const type = normalizeTxType(tx.type);
    const amount = normalizeTxAmount(tx.amount);
    const row = { ...tx, type, amount };
    normalized.push(row);
    if (type === 'inkomst') income += amount;
    else {
      expense += amount;
      const key = row.categoryId || '__unknown__';
      byCat[key] = (byCat[key] || 0) + amount;
    }
  }
  income = Math.round(income * 100) / 100;
  expense = Math.round(expense * 100) / 100;
  return { income, expense, net: Math.round((income - expense) * 100) / 100, byCat, rows: normalized };
}

export function unknownExpenseSpend(state, totals) {
  const known = new Set((state.categories || []).filter((c) => c.kind === 'uitgave').map((c) => c.id));
  let spent = 0;
  const rows = [];
  for (const tx of (totals && totals.rows) || []) {
    if (normalizeTxType(tx.type) !== 'uitgave') continue;
    if (tx.categoryId && known.has(tx.categoryId)) continue;
    spent += normalizeTxAmount(tx.amount);
    rows.push(tx);
  }
  return { spent: Math.round(spent * 100) / 100, rows };
}

export function monthTotals(state, month = state.month) {
  return totalsFromRows(monthTransactions(state, month));
}

export function periodRange(period = {}) {
  const type = period.type || 'maand';
  const month = period.month || monthKey();
  const year = Number(period.year) || Number(String(month).slice(0, 4));
  const quarter = Math.min(4, Math.max(1, Number(period.quarter) || Math.floor((Number(String(month).slice(5, 7)) - 1) / 3) + 1));
  if (type === 'alles') return { type, start: '0000-01-01', end: '9999-12-31', year, quarter, month, label: 'Alles' };
  if (type === 'jaar') return { type, start: year + '-01-01', end: year + '-12-31', year, quarter, month, label: String(year) };
  if (type === 'kwartaal') {
    const startMonth = (quarter - 1) * 3 + 1;
    const endMonth = startMonth + 2;
    const endDay = daysInMonth(year, endMonth - 1);
    return {
      type, year, quarter, month,
      start: year + '-' + String(startMonth).padStart(2, '0') + '-01',
      end: year + '-' + String(endMonth).padStart(2, '0') + '-' + String(endDay).padStart(2, '0'),
      label: 'Q' + quarter + ' ' + year
    };
  }
  const bounds = periodBounds(month, period.startDay || 1);
  return { type: 'maand', ...bounds, year, quarter, month, label: month };
}

export function storedTransactions(state) {
  return sortOccurrences(scopedState(state).transactions.map((tx) => decorateOccurrence(tx, tx.date)));
}

export function storedOutsidePeriod(state, period = {}) {
  const range = periodRange({
    ...period,
    startDay: Number(state.settings && state.settings.monthStartDay) || 1,
    month: period.month || state.month
  });
  if (range.type === 'alles') {
    return { rows: [], count: 0, income: 0, expense: 0, net: 0, upcoming: [], earlier: [], range };
  }
  const rows = storedTransactions(state).filter((tx) => {
    const d = String(tx.date || '');
    return d < range.start || d > range.end;
  });
  const upcoming = rows.filter((tx) => String(tx.date || '') > range.end);
  const earlier = rows.filter((tx) => String(tx.date || '') < range.start);
  const totals = totalsFromRows(rows);
  return {
    rows,
    count: rows.length,
    income: totals.income,
    expense: totals.expense,
    net: totals.net,
    upcoming,
    earlier,
    range
  };
}

export function categoryReservedMonthly(state, categoryId) {
  const total = scopedState(state).recurring
    .filter((r) => r.active !== false && r.categoryId === categoryId && normalizeTxType(r.type) !== 'inkomst')
    .reduce((sum, r) => sum + monthlyEquivalent(r), 0);
  return Math.round(total * 100) / 100;
}

function similarAmount(a, b) {
  const left = Number(a) || 0;
  const right = Number(b) || 0;
  if (Math.abs(left - right) < 0.05) return true;
  const max = Math.max(Math.abs(left), Math.abs(right), 1);
  return Math.abs(left - right) / max <= 0.08;
}

export function similarRecurring(state, rec) {
  if (!rec) return [];
  return scopedState(state).recurring.filter((other) => {
    if (!other || other.id === rec.id) return false;
    if (normalizeTxType(other.type) !== normalizeTxType(rec.type)) return false;
    const nameHit = namesAlign(rec.name, other.name);
    const sameCat = !!(other.categoryId && rec.categoryId && other.categoryId === rec.categoryId);
    const amountHit = similarAmount(other.amount, rec.amount)
      || similarAmount(monthlyEquivalent(other), monthlyEquivalent(rec));
    return nameHit || (sameCat && amountHit);
  });
}

export function periodTransactions(state, period = {}) {
  const range = periodRange({ ...period, startDay: Number(state.settings && state.settings.monthStartDay) || 1, month: period.month || state.month });
  if (range.type === 'maand') return monthTransactions(state, range.month);
  if (range.type === 'alles') return storedTransactions(state);
  const months = [];
  if (range.type === 'jaar') {
    for (let m = 1; m <= 12; m++) months.push(range.year + '-' + String(m).padStart(2, '0'));
  } else {
    const startMonth = (range.quarter - 1) * 3 + 1;
    for (let i = 0; i < 3; i++) months.push(range.year + '-' + String(startMonth + i).padStart(2, '0'));
  }
  return collectPeriodOccurrences(state, months, range.start, range.end, { allowSyntheticAfter: monthKey(new Date()) });
}

export function periodTotals(state, period = {}) {
  return totalsFromRows(periodTransactions(state, period));
}

export function budgetSummary(state, month = state.month) {
  const totals = monthTotals(state, month);
  const cats = scopedState(state).categories.filter((c) => c.kind === 'uitgave');
  let limitTotal = 0;
  let spentLimited = 0;
  let spentUnlimited = 0;
  let limitedCount = 0;
  let unlimitedCount = 0;
  let overCount = 0;
  for (const c of cats) {
    const spent = totals.byCat[c.id] || 0;
    const limit = categoryMonthlyLimit(c);
    if (limit == null) {
      unlimitedCount += 1;
      spentUnlimited += spent;
    } else {
      limitedCount += 1;
      limitTotal += limit;
      spentLimited += spent;
      if (limit > 0 && spent > limit) overCount += 1;
    }
  }
  const unknown = unknownExpenseSpend(state, totals);
  const remaining = limitTotal - spentLimited;
  const usedPct = limitTotal > 0 ? Math.round((spentLimited / limitTotal) * 100) : 0;
  return {
    totals,
    cats,
    limitTotal,
    spentLimited,
    spentUnlimited,
    limitedCount,
    unlimitedCount,
    overCount,
    remaining,
    usedPct,
    unknownSpent: unknown.spent,
    unknownRows: unknown.rows,
    over: limitTotal > 0 && spentLimited > limitTotal,
    allUnlimited: limitedCount === 0 && unlimitedCount > 0
  };
}

export function recurringBudgetImpact(state, rec) {
  const cat = rec ? categoryById(state, rec.categoryId) : null;
  const amount = Number(rec && rec.amount) || 0;
  const monthly = rec ? monthlyEquivalent(rec) : amount;
  const limit = cat ? categoryMonthlyLimit(cat) : 0;
  if (!cat || (rec && rec.type === 'inkomst')) {
    return { cat, amount, monthly, limit: 0, unlimited: false, pct: 0, label: 'Telt mee in de maandprognose' };
  }
  if (limit == null) {
    return {
      cat, amount, monthly, limit: null, unlimited: true, pct: null,
      label: 'Geen limiet · geplande uitgave ' + amount
    };
  }
  return {
    cat, amount, monthly, limit, unlimited: false,
    pct: limit > 0 ? Math.round((monthly / limit) * 100) : 0,
    label: 'Budget ' + cat.name
  };
}

export function monthlyEquivalent(item) {
  const n = Number(item.amount) || 0;
  const freq = normalizeRecurrence(item.frequency || item.recurrence || 'maandelijks', 'maandelijks');
  if (freq === 'wekelijks') return n * 52 / 12;
  if (freq === 'jaarlijks') return n / 12;
  if (freq === 'quarterly') return n / 3;
  return n;
}

export function recurringTotals(state) {
  const items = scopedState(state).recurring.filter((r) => r.active !== false);
  const monthly = items.reduce((s, r) => s + (r.type === 'inkomst' ? 0 : monthlyEquivalent(r)), 0);
  const monthlyIn = items.reduce((s, r) => s + (r.type === 'inkomst' ? monthlyEquivalent(r) : 0), 0);
  return { items, monthly, yearly: monthly * 12, monthlyIn, yearlyIn: monthlyIn * 12 };
}

function addMonthsSafe(dateStr, count) {
  const d = parseISO(dateStr);
  const day = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() + count);
  d.setDate(Math.min(day, daysInMonth(d.getFullYear(), d.getMonth())));
  return isoDate(d);
}

function addFreq(dateStr, frequency) {
  const freq = normalizeRecurrence(frequency, 'maandelijks');
  if (freq === 'wekelijks') {
    const d = parseISO(dateStr);
    d.setDate(d.getDate() + 7);
    return isoDate(d);
  }
  if (freq === 'jaarlijks') return addMonthsSafe(dateStr, 12);
  if (freq === 'quarterly') return addMonthsSafe(dateStr, 3);
  return addMonthsSafe(dateStr, 1);
}

function prevFreq(dateStr, frequency) {
  const freq = normalizeRecurrence(frequency, 'maandelijks');
  if (freq === 'wekelijks') {
    const d = parseISO(dateStr);
    d.setDate(d.getDate() - 7);
    return isoDate(d);
  }
  if (freq === 'jaarlijks') return addMonthsSafe(dateStr, -12);
  if (freq === 'quarterly') return addMonthsSafe(dateStr, -3);
  return addMonthsSafe(dateStr, -1);
}

function recurringDatesInRange(rec, start, end) {
  if (!rec || !rec.nextDate || !start || !end) return [];
  let d = rec.nextDate;
  let guard = 0;
  while (d > end && guard++ < 80) d = prevFreq(d, rec.frequency);
  while (d < start && guard++ < 120) d = addFreq(d, rec.frequency);
  const dates = [];
  while (d <= end && guard++ < 160) {
    if (d >= start) dates.push(d);
    d = addFreq(d, rec.frequency);
  }
  return dates;
}

export function advanceRecurring(item) {
  item.nextDate = addFreq(item.nextDate, item.frequency);
  return item;
}

export function upcomingRecurring(state, month = state.month, today = new Date()) {
  const [y, m] = month.split('-').map(Number);
  const monthStart = new Date(y, m - 1, 1);
  const monthEnd = new Date(y, m, 0);
  const todayIso = isoDate(today);
  const current = monthKey(today) === month;
  const past = month < monthKey(today);
  if (past) return [];
  const out = [];
  for (const item of scopedState(state).recurring) {
    if (item.active === false) continue;
    let d = item.nextDate;
    let guard = 0;
    while (d < isoDate(monthStart) && guard++ < 60) d = addFreq(d, item.frequency);
    while (d <= isoDate(monthEnd) && guard++ < 80) {
      if (!current || d > todayIso) out.push({ ...item, occurrenceDate: d });
      d = addFreq(d, item.frequency);
    }
  }
  return out.sort((a, b) => a.occurrenceDate.localeCompare(b.occurrenceDate));
}

export function monthForecast(state, month = state.month, today = new Date()) {
  const totals = monthTotals(state, month);
  const upcoming = upcomingRecurring(state, month, today).filter((r) => !recurringBookedInMonth(state, r, month));
  let upIn = 0;
  let upOut = 0;
  for (const r of upcoming) {
    if (r.type === 'inkomst') upIn += r.amount;
    else upOut += r.amount;
  }
  const expenseCats = scopedState(state).categories.filter((c) => c.kind === 'uitgave');
  const remainingBudget = expenseCats.reduce((s, c) => {
    const limit = categoryMonthlyLimit(c);
    if (limit == null) return s;
    return s + Math.max(0, limit - (totals.byCat[c.id] || 0));
  }, 0);
  const unlimitedSpent = expenseCats.reduce((s, c) => (
    categoryMonthlyLimit(c) == null ? s + (totals.byCat[c.id] || 0) : s
  ), 0);
  const expectedNet = totals.net + upIn - upOut;
  const conservativeNet = expectedNet - remainingBudget;
  return { totals, upcoming, upIn, upOut, remainingBudget, unlimitedSpent, expectedNet, conservativeNet };
}

export function remainingDaysInMonth(month, today = new Date()) {
  const { start, end } = periodBounds(month, 1);
  const todayIso = isoDate(today);
  const last = Number(String(end).slice(8, 10)) || 1;
  if (todayIso < start) return last;
  if (todayIso > end) return 0;
  return last - Number(todayIso.slice(8, 10)) + 1;
}

export function remainingWeeksInMonth(month, today = new Date()) {
  const days = remainingDaysInMonth(month, today);
  const span = days > 0 ? days : 1;
  return Math.max(1, Math.ceil(span / 7));
}

export function weeksInMonth(month) {
  const [y, m] = String(month || monthKey()).split('-').map(Number);
  const days = daysInMonth(y, (m || 1) - 1);
  return Math.max(1, days / 7);
}

export function goalDepositsInMonth(state, month = state.month) {
  const startDay = Number(state.settings && state.settings.monthStartDay) || 1;
  const { start, end } = periodBounds(month, startDay);
  const rows = (state.transactions || []).filter((tx) => {
    const d = String(tx.date || '');
    return d >= start && d <= end
      && normalizeTxType(tx.type) === 'uitgave'
      && /^Storting\s·\s/i.test(String(tx.description || ''));
  });
  const total = roundMoney(rows.reduce((s, tx) => s + normalizeTxAmount(tx.amount), 0));
  return { total, rows };
}

export function freeToSpend(state, month = state.month, today = new Date()) {
  const forecast = monthForecast(state, month, today);
  const incomeActual = forecast.totals.income;
  const expenseActual = forecast.totals.expense;
  const incomeUpcoming = roundMoney(forecast.upIn);
  const expenseUpcoming = roundMoney(forecast.upOut);
  const income = roundMoney(incomeActual + incomeUpcoming);
  const expenses = roundMoney(expenseActual + expenseUpcoming);
  const deposits = goalDepositsInMonth(state, month);
  const reservedInExpenses = deposits.total;
  const reservedExtra = 0;
  const reserved = roundMoney(reservedInExpenses + reservedExtra);
  const free = roundMoney(income - expenses - reservedExtra);
  const remainingWeeks = remainingWeeksInMonth(month, today);
  const monthWeeks = weeksInMonth(month);
  const weekly = roundMoney(free / remainingWeeks);
  const weeklyAverage = roundMoney(free / monthWeeks);
  return {
    month,
    income,
    incomeActual,
    incomeUpcoming,
    expenses,
    expenseActual,
    expenseUpcoming,
    reserved,
    reservedInExpenses,
    reservedExtra,
    free,
    remainingWeeks,
    monthWeeks,
    weekly,
    weeklyAverage,
    remainingDays: remainingDaysInMonth(month, today)
  };
}

function calendarEventFromRecurring(rec, date, bookedTx) {
  return {
    id: (rec && rec.id ? rec.id : (bookedTx && bookedTx.id) || '') + '@' + date,
    date,
    name: (rec && rec.name) || (bookedTx && bookedTx.description) || 'Post',
    amount: normalizeTxAmount((rec && rec.amount) != null ? rec.amount : bookedTx && bookedTx.amount),
    type: normalizeTxType((rec && rec.type) || (bookedTx && bookedTx.type)),
    category: (rec && rec.category) || (bookedTx && bookedTx.category) || 'Overig',
    categoryId: (rec && rec.categoryId) || (bookedTx && bookedTx.categoryId) || null,
    frequency: normalizeRecurrence((rec && rec.frequency) || (bookedTx && bookedTx.recurrence) || 'maandelijks', 'maandelijks'),
    status: bookedTx ? 'geboekt' : 'gepland',
    recurringId: rec ? rec.id : (bookedTx && bookedTx.recurringId) || null,
    txId: bookedTx ? bookedTx.id : null,
    note: (rec && rec.note) || (bookedTx && bookedTx.note) || ''
  };
}

export function monthCalendarEvents(state, month = state.month) {
  const startDay = Number(state.settings && state.settings.monthStartDay) || 1;
  const { start, end } = periodBounds(month, startDay);
  const events = [];
  const seen = new Set();
  for (const rec of scopedState(state).recurring) {
    const bookedTx = bookedRecurringTransaction(state, rec, month);
    const booked = !!bookedTx || recurringBookedInMonth(state, rec, month);
    if (rec.active === false && !booked) continue;
    let dates = recurringDatesInRange(rec, start, end);
    if (bookedTx && bookedTx.date >= start && bookedTx.date <= end && !dates.includes(bookedTx.date)) {
      dates = dates.concat(bookedTx.date).sort();
    }
    if (!dates.length && bookedTx && bookedTx.date >= start && bookedTx.date <= end) dates = [bookedTx.date];
    for (const date of dates) {
      const tx = bookedTx && (dates.length === 1 || bookedTx.date === date) ? bookedTx : (booked && dates.length === 1 ? bookedTx : null);
      const event = calendarEventFromRecurring(rec, date, tx || (booked && date === (bookedTx && bookedTx.date) ? bookedTx : null));
      if (booked && !event.txId && bookedTx) {
        event.status = date === bookedTx.date || dates.length === 1 ? 'geboekt' : event.status;
        if (event.status === 'geboekt') event.txId = bookedTx.id;
      }
      if (seen.has(event.id)) continue;
      seen.add(event.id);
      events.push(event);
    }
  }
  events.sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name));
  const byDate = {};
  for (const event of events) {
    if (!byDate[event.date]) byDate[event.date] = [];
    byDate[event.date].push(event);
  }
  return { month, start, end, events, byDate, days: Object.keys(byDate).sort() };
}

export function upcomingAnnualRenewals(state, today = new Date(), monthsAhead = 12) {
  const todayIso = isoDate(today);
  const horizonDate = parseISO(todayIso);
  horizonDate.setMonth(horizonDate.getMonth() + Math.max(1, Number(monthsAhead) || 12));
  const horizon = isoDate(horizonDate);
  const out = [];
  for (const rec of scopedState(state).recurring) {
    if (rec.active === false) continue;
    const freq = normalizeRecurrence(rec.frequency, 'maandelijks');
    if (freq !== 'jaarlijks' && freq !== 'quarterly') continue;
    let d = rec.nextDate;
    let guard = 0;
    while (d && d < todayIso && guard++ < 40) d = addFreq(d, freq);
    while (d && d <= horizon && guard++ < 60) {
      out.push({
        id: rec.id + '@' + d,
        recurringId: rec.id,
        name: rec.name,
        amount: normalizeTxAmount(rec.amount),
        type: normalizeTxType(rec.type),
        category: rec.category || 'Overig',
        frequency: freq,
        date: d,
        note: rec.note || ''
      });
      d = addFreq(d, freq);
    }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name));
}

function storedMonthTotals(state, month) {
  const startDay = Number(state.settings && state.settings.monthStartDay) || 1;
  const { start, end } = periodBounds(month, startDay);
  return totalsFromRows(storedInBounds(scopedState(state).transactions, start, end).map((tx) => decorateOccurrence(tx, tx.date)));
}

function resolveYearTrendOptions(options) {
  if (options instanceof Date) return { today: options, includeForecast: false };
  if (options && typeof options === 'object') {
    return {
      today: options.today instanceof Date ? options.today : new Date(),
      includeForecast: options.includeForecast === true
    };
  }
  return { today: new Date(), includeForecast: false };
}

function recurringStoredInMonth(state, rec, month) {
  return !!bookedRecurringTransaction(state, rec, month);
}

function recurringCandidate(rec) {
  return {
    id: 'recurring:' + (rec && rec.id || ''),
    recurringId: rec && rec.id || null,
    description: rec && rec.name || '',
    type: rec && rec.type,
    amount: rec && rec.amount,
    recurrence: rec && rec.frequency,
    scope: rec && rec.scope
  };
}

function recurringCoveredByRows(rows, rec) {
  if (!rec) return false;
  const candidate = recurringCandidate(rec);
  return (rows || []).some((tx) => {
    if (!tx) return false;
    if (tx.recurringId && rec.id && tx.recurringId === rec.id) return true;
    if (sameBooking(tx, candidate)) return true;
    if (repeatingMatch(rec, tx)) return true;
    return namesAlign(rec.name, tx.description)
      && normalizeTxType(rec.type) === normalizeTxType(tx.type)
      && sameAmount(rec.amount, tx.amount)
      && !!(tx.recurringId || isRepeating(tx.recurrence));
  });
}

function projectedRecurringRows(state, month, today, remainingOnly, monthRows) {
  const coveredRows = monthRows || monthTotals(state, month).rows;
  if (remainingOnly) {
    return upcomingRecurring(state, month, today).filter((rec) => (
      rec.active !== false
      && !recurringBookedInMonth(state, rec, month)
      && !recurringCoveredByRows(coveredRows, rec)
    ));
  }
  const startDay = Number(state.settings && state.settings.monthStartDay) || 1;
  const { start, end } = periodBounds(month, startDay);
  const rows = [];
  for (const rec of scopedState(state).recurring) {
    if (!rec || rec.active === false) continue;
    if (recurringCoveredByRows(coveredRows, rec)) continue;
    if (recurringStoredInMonth(state, rec, month)) continue;
    for (const date of recurringDatesInRange(rec, start, end)) {
      rows.push({ ...rec, occurrenceDate: date });
    }
  }
  return rows;
}

function sumProjectedRecurring(rows) {
  let income = 0;
  let expense = 0;
  for (const rec of rows || []) {
    const amount = normalizeTxAmount(rec.amount);
    if (normalizeTxType(rec.type) === 'inkomst') income += amount;
    else expense += amount;
  }
  return { income: roundMoney(income), expense: roundMoney(expense) };
}

export function yearTrend(state, year, options = {}) {
  const { today, includeForecast } = resolveYearTrendOptions(options);
  const y = Number(year) || Number(String(state.month || monthKey()).slice(0, 4));
  const current = monthKey(today);
  const months = [];
  let totalIn = 0;
  let totalOut = 0;
  for (let m = 1; m <= 12; m++) {
    const key = y + '-' + String(m).padStart(2, '0');
    const future = key > current;
    const past = key < current;
    const totals = (!includeForecast && future) ? storedMonthTotals(state, key) : monthTotals(state, key);
    const actualIncome = totals.income;
    const actualExpense = totals.expense;
    let projectedIncome = 0;
    let projectedExpense = 0;
    let projectedCount = 0;
    if (includeForecast && !past) {
      const projected = sumProjectedRecurring(projectedRecurringRows(state, key, today, key === current, totals.rows));
      projectedIncome = projected.income;
      projectedExpense = projected.expense;
      projectedCount = (projectedIncome || projectedExpense) ? 1 : 0;
    }
    const income = roundMoney(actualIncome + projectedIncome);
    const expense = roundMoney(actualExpense + projectedExpense);
    const net = roundMoney(income - expense);
    const saveRate = income ? Math.round((net / income) * 100) : 0;
    const hasProjected = projectedIncome > 0 || projectedExpense > 0;
    totalIn += income;
    totalOut += expense;
    months.push({
      month: key,
      label: ['jan', 'feb', 'mrt', 'apr', 'mei', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec'][m - 1],
      income,
      expense,
      net,
      saveRate,
      savingsRate: saveRate,
      actualIncome,
      actualExpense,
      projectedIncome,
      projectedExpense,
      isForecast: includeForecast && (hasProjected || future),
      forecastPartial: includeForecast && key === current && hasProjected,
      hasData: totals.rows.length > 0 || actualIncome > 0 || actualExpense > 0 || hasProjected,
      rows: totals.rows.length + projectedCount
    });
  }
  totalIn = roundMoney(totalIn);
  totalOut = roundMoney(totalOut);
  const net = roundMoney(totalIn - totalOut);
  const active = months.filter((row) => row.hasData);
  const avgSaveRate = totalIn ? Math.round((net / totalIn) * 100) : 0;
  const avgPerMonth = roundMoney(net / (active.length || 12));
  return {
    year: y,
    includeForecast,
    months,
    totalIn,
    totalOut,
    totalIncome: totalIn,
    totalExpense: totalOut,
    net,
    avgSaveRate,
    savingsRate: avgSaveRate,
    avgPerMonth,
    activeMonths: active.length
  };
}

export function suggestedSplitAmount(state, month = state.month) {
  const totals = monthTotals(state, month);
  if (totals.income > 0) return Math.max(0, roundMoney(totals.income - totals.expense));
  const lastIncome = storedTransactions(state).find((tx) => normalizeTxType(tx.type) === 'inkomst');
  if (lastIncome && lastIncome.amount > 0) return roundMoney(lastIncome.amount);
  const preset = state.settings && state.settings.splitPreset;
  if (preset && preset.amount > 0) return roundMoney(preset.amount);
  return 2500;
}

export function splitPotAmount(total, pot) {
  const amount = roundMoney(total);
  const value = roundMoney(pot && pot.value);
  if (pot && pot.mode === 'eur') return Math.max(0, value);
  return roundMoney(Math.max(0, amount) * Math.max(0, value) / 100);
}

export function previewIncomeSplit(amount, pots) {
  const total = roundMoney(amount);
  const rows = (pots || []).map((pot) => ({
    ...pot,
    euro: splitPotAmount(total, pot)
  }));
  const allocated = roundMoney(rows.reduce((s, row) => s + row.euro, 0));
  return { amount: total, pots: rows, allocated, remaining: roundMoney(total - allocated) };
}

export function applyIncomeSplit(state, payload = {}) {
  const preview = previewIncomeSplit(payload.amount, payload.pots);
  if (!(preview.amount > 0) || !(preview.allocated > 0) || preview.remaining < -0.001) return null;
  const pay = state.accounts.find((a) => a.type === 'betaal') || state.accounts[0] || null;
  const results = [];
  for (const pot of preview.pots) {
    if (!(pot.euro > 0)) continue;
    if (pot.kind === 'savings') {
      const sav = state.accounts.find((a) => a.id === pot.id && a.type === 'spaar');
      if (!sav || !pay || sav.id === pay.id) continue;
      pay.balance = roundMoney((Number(pay.balance) || 0) - pot.euro);
      sav.balance = roundMoney((Number(sav.balance) || 0) + pot.euro);
      results.push({ kind: 'savings', id: sav.id, amount: pot.euro });
      continue;
    }
    const goal = (state.goals || []).find((g) => g.id === pot.id);
    if (!goal || goal.completed) continue;
    depositToGoal(state, goal, pot.euro, { recordTx: false });
    if (pay) pay.balance = roundMoney((Number(pay.balance) || 0) - pot.euro);
    results.push({ kind: 'goal', id: goal.id, amount: pot.euro });
  }
  if (!results.length) return null;
  state.settings = state.settings || defaultSettings();
  state.settings.splitPreset = normalizeSplitPreset({
    amount: preview.amount,
    pots: preview.pots.map((p) => ({ id: p.id, kind: p.kind, mode: p.mode, value: p.value }))
  });
  return { ...preview, results, payAccountId: pay ? pay.id : null };
}

function splitBtw(amount, rate, include) {
  const r = Number(rate) || 0;
  const gross = Number(amount) || 0;
  if (!r) return { net: gross, btw: 0, gross };
  if (include) {
    const net = gross / (1 + r / 100);
    return { net, btw: gross - net, gross };
  }
  const btw = gross * r / 100;
  return { net: gross, btw, gross: gross + btw };
}

export function taxReserveFromRows(state, rows) {
  const include = state.settings.amountsIncludeBtw !== false;
  let incomeNet = 0;
  let expenseNet = 0;
  let btwOut = 0;
  let btwIn = 0;
  for (const tx of rows || []) {
    const s = splitBtw(tx.amount, tx.btwRate, include);
    if (tx.type === 'inkomst') { incomeNet += s.net; btwOut += s.btw; }
    else { expenseNet += s.net; btwIn += s.btw; }
  }
  const btwReserve = Math.max(0, btwOut - btwIn);
  const profit = incomeNet - expenseNet;
  const taxReserveAmt = Math.max(0, profit) * ((Number(state.settings.taxReservePct) || 0) / 100);
  return {
    incomeNet, expenseNet, btwOut, btwIn, btwReserve, profit, taxReserve: taxReserveAmt,
    netAfter: profit - btwReserve - taxReserveAmt
  };
}

export function taxReserve(state, month = state.month) {
  const zakelijk = { ...state, scope: 'zakelijk' };
  return taxReserveFromRows(state, monthTransactions(zakelijk, month));
}

export function periodTaxReserve(state, period = {}) {
  const zakelijk = { ...state, scope: 'zakelijk' };
  return taxReserveFromRows(state, periodTransactions(zakelijk, period));
}

export function netWorth(state) {
  const accounts = scopedState(state).accounts;
  let assets = 0;
  let liabilities = 0;
  for (const a of accounts) {
    if (a.liability || a.type === 'schuld') liabilities += Math.abs(Number(a.balance) || 0);
    else assets += Number(a.balance) || 0;
  }
  return { accounts, assets, liabilities, total: assets - liabilities };
}

function personalExportRow(row, vat = false) {
  if (!row || typeof row !== 'object') return row;
  const next = { ...row, scope: PERSONAL_SCOPE };
  if (vat) next.btwRate = 0;
  return next;
}

export function exportJSON(state) {
  const data = {
    ...state,
    scope: 'alles',
    categories: (state.categories || []).map((c) => personalExportRow(c)),
    accounts: (state.accounts || []).map((a) => personalExportRow(a)),
    transactions: (state.transactions || []).map((t) => personalExportRow(t, true)),
    recurring: (state.recurring || []).map((r) => personalExportRow(r, true)),
    budgets: (state.budgets || []).map((b) => personalExportRow(b)),
    goals: (state.goals || []).map((g) => personalExportRow(g)),
    notes: (state.notes || []).map((n) => personalExportRow(n))
  };
  delete data.salaries;
  if (data.settings) {
    data.settings = { ...data.settings };
    delete data.settings.taxReservePct;
    delete data.settings.defaultVatRate;
    delete data.settings.amountsIncludeBtw;
  }
  return JSON.stringify({ app: 'thp-finance', exportedAt: new Date().toISOString(), data }, null, 2);
}

function csvEscape(value) {
  return '"' + String(value ?? '').replace(/"/g, '""') + '"';
}

function csvLine(cells) {
  return cells.map(csvEscape).join(';');
}

function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  const src = String(text || '').replace(/^\uFEFF/, '');
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') { cell += '"'; i++; }
        else quoted = false;
      } else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ';') { row.push(cell); cell = ''; }
    else if (ch === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
    else if (ch !== '\r') cell += ch;
  }
  if (cell.length || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((c) => String(c).trim()));
}

export function exportCSV(state) {
  const header = ['id', 'type', 'bedrag', 'categorie', 'omschrijving', 'datum', 'terugkerend', 'notitie'];
  const lines = [header.join(';')];
  for (const tx of state.transactions) {
    const cat = categoryById(state, tx.categoryId);
    const cells = [tx.id, tx.type, String(tx.amount).replace('.', ','), cat ? cat.name : '', tx.description, tx.date, tx.recurrence || 'eenmalig', tx.note || ''];
    lines.push(csvLine(cells));
  }
  return lines.join('\n');
}

export function exportBudgetCSV(state) {
  syncBudgetRows(state);
  const header = ['id', 'categorie', 'maandlimiet'];
  const lines = [header.join(';')];
  for (const b of state.budgets || []) {
    const limit = parseMonthlyLimit(b.monthly_limit !== undefined ? b.monthly_limit : b.monthlyLimit, 0);
    lines.push(csvLine([
      b.id,
      b.category,
      limit == null ? 'Geen limiet' : String(limit).replace('.', ',')
    ]));
  }
  return lines.join('\n');
}

export function importBudgetCSV(state, text) {
  const rows = parseCsv(text);
  if (!rows.length) return 0;
  const header = rows[0].map((h) => String(h || '').trim().toLowerCase());
  const catIdx = header.findIndex((h) => h === 'categorie' || h === 'category');
  const scopeIdx = header.findIndex((h) => h === 'scope');
  const limitIdx = header.findIndex((h) => h === 'maandlimiet' || h === 'monthly_limit' || h === 'monthlylimit' || h === 'limiet');
  if (catIdx < 0 || limitIdx < 0) return 0;
  let updated = 0;
  for (const row of rows.slice(1)) {
    const name = String(row[catIdx] || '').trim();
    if (!name) continue;
    const limit = parseMonthlyLimit(row[limitIdx], 0);
    let cat = state.categories.find((c) => c.kind === 'uitgave' && c.name === name);
    if (!cat) {
      cat = { id: uid(), name, kind: 'uitgave', budget: limit, monthlyLimit: limit, scope: PERSONAL_SCOPE };
      state.categories.push(cat);
    } else setCategoryLimit(cat, limit);
    updated++;
  }
  syncBudgetRows(state);
  return updated;
}

export function looksLikeBudgetCSV(text) {
  const first = String(text || '').split(/\r?\n/)[0] || '';
  return /maandlimiet|monthly_limit|monthlylimit/i.test(first) && /categorie|category/i.test(first);
}

export function looksLikeTxCSV(text) {
  const first = String(text || '').split(/\r?\n/)[0] || '';
  return /terugkerend|recurrence|recurring/i.test(first) && /omschrijving|description/i.test(first);
}

export function importTxCSV(state, text) {
  const rows = parseCsv(text);
  if (!rows.length) return 0;
  const header = rows[0].map((h) => String(h || '').trim().toLowerCase());
  const idx = (names) => header.findIndex((h) => names.includes(h));
  const idIdx = idx(['id']);
  const typeIdx = idx(['type']);
  const amountIdx = idx(['bedrag', 'amount']);
  const catIdx = idx(['categorie', 'category']);
  const descIdx = idx(['omschrijving', 'description']);
  const dateIdx = idx(['datum', 'date']);
  const recIdx = idx(['terugkerend', 'recurrence', 'recurring']);
  const scopeIdx = idx(['scope']);
  const btwIdx = idx(['btw', 'vat', 'vat_rate']);
  const noteIdx = idx(['notitie', 'note']);
  if (amountIdx < 0 || descIdx < 0 || dateIdx < 0) return 0;
  let updated = 0;
  for (const row of rows.slice(1)) {
    const description = String(row[descIdx] || '').trim();
    const date = String(row[dateIdx] || '').slice(0, 10);
    const amount = Number(String(row[amountIdx] || '').replace(',', '.')) || 0;
    if (!description || !date || !(amount > 0)) continue;
    const catName = String(catIdx >= 0 ? row[catIdx] : 'Overig').trim() || 'Overig';
    const type = normalizeTxType(typeIdx >= 0 ? row[typeIdx] : 'uitgave');
    let cat = state.categories.find((c) => c.kind === type && c.name === catName)
      || state.categories.find((c) => c.name === catName);
    if (!cat) {
      cat = { id: uid(), name: catName, kind: type, budget: type === 'uitgave' ? 0 : 0, monthlyLimit: 0, scope: 'prive' };
      state.categories.push(cat);
    }
    const payload = {
      type,
      amount,
      categoryId: cat.id,
      category: cat.name,
      description,
      date,
      recurrence: normalizeRecurrence(recIdx >= 0 ? row[recIdx] : 'eenmalig'),
      note: noteIdx >= 0 ? String(row[noteIdx] || '') : '',
      scope: PERSONAL_SCOPE,
      btwRate: 0,
      accountId: null
    };
    const id = idIdx >= 0 ? String(row[idIdx] || '') : '';
    const existing = id ? state.transactions.find((tx) => tx.id === id) : null;
    if (existing) Object.assign(existing, payload);
    else state.transactions.unshift({ id: isUuid(id) ? id : uid(), recurringId: null, ...payload });
    updated++;
  }
  syncRepeatingTransactions(state);
  return updated;
}

export function exportGoalsCSV(state) {
  const header = ['id', 'titel', 'categorie', 'doelbedrag', 'huidig', 'streefdatum', 'afgerond', 'notitie'];
  const lines = [header.join(';')];
  for (const g of state.goals || []) {
    lines.push(csvLine([
      g.id, g.title, g.category || '',
      String(g.target).replace('.', ','), String(g.current).replace('.', ','),
      g.deadline || '', g.completed ? 'ja' : 'nee', g.note || ''
    ]));
  }
  return lines.join('\n');
}

export function looksLikeGoalsCSV(text) {
  const first = String(text || '').split(/\r?\n/)[0] || '';
  return /titel|title/i.test(first) && /categorie|category/i.test(first) && /doelbedrag|target/i.test(first);
}

export function importGoalsCSV(state, text) {
  const rows = parseCsv(text);
  if (!rows.length) return 0;
  const header = rows[0].map((h) => String(h || '').trim().toLowerCase());
  const idx = (names) => header.findIndex((h) => names.includes(h));
  const idIdx = idx(['id']);
  const titleIdx = idx(['titel', 'title']);
  const catIdx = idx(['categorie', 'category']);
  const targetIdx = idx(['doelbedrag', 'target', 'target_amount']);
  const currentIdx = idx(['huidig', 'current', 'current_amount']);
  const dateIdx = idx(['streefdatum', 'deadline', 'target_date']);
  const doneIdx = idx(['afgerond', 'completed']);
  const noteIdx = idx(['notitie', 'note']);
  if (titleIdx < 0 || targetIdx < 0) return 0;
  let updated = 0;
  for (const row of rows.slice(1)) {
    const title = String(row[titleIdx] || '').trim();
    const target = Number(String(row[targetIdx] || '').replace(',', '.')) || 0;
    if (!title || !(target > 0)) continue;
    const current = Number(String(currentIdx >= 0 ? row[currentIdx] : 0).replace(',', '.')) || 0;
    const payload = {
      title,
      category: catIdx >= 0 ? String(row[catIdx] || '').trim() : '',
      target,
      current,
      deadline: dateIdx >= 0 ? String(row[dateIdx] || '').slice(0, 10) : '',
      completed: doneIdx >= 0 ? /^(ja|true|1)$/i.test(String(row[doneIdx] || '')) : current >= target,
      note: noteIdx >= 0 ? String(row[noteIdx] || '') : '',
      scope: PERSONAL_SCOPE
    };
    const id = idIdx >= 0 ? String(row[idIdx] || '') : '';
    const existing = id ? (state.goals || []).find((g) => g.id === id) : (state.goals || []).find((g) => g.title === title);
    if (existing) Object.assign(existing, payload);
    else state.goals.unshift({ id: isUuid(id) ? id : uid(), ...payload });
    updated++;
  }
  return updated;
}

export function download(filename, text, type) {
  const blob = new Blob([text], { type });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 800);
}

export function loadCloudConfig() {
  const fromFile = (typeof window !== 'undefined' && window.THP_FINANCE_CONFIG) || {};
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(CONFIG_KEY) || '{}'); } catch (e) {}
  return {
    supabaseUrl: (fromFile.supabaseUrl || saved.supabaseUrl || '').trim(),
    supabaseKey: (fromFile.supabaseKey || saved.supabaseKey || '').trim()
  };
}

export function saveCloudConfig(cfg) {
  localStorage.setItem(CONFIG_KEY, JSON.stringify({
    supabaseUrl: (cfg.supabaseUrl || '').trim(),
    supabaseKey: (cfg.supabaseKey || '').trim()
  }));
}
