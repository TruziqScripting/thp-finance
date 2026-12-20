import { isUuid, isoDate, monthKey, parseISO, shiftMonth, uid } from './format.js';

export const STORE_KEY = 'thp-finance-v1';
export const CONFIG_KEY = 'thp-finance-cloud';

export const RECUR = [
  { id: 'eenmalig', label: 'Eenmalig' },
  { id: 'wekelijks', label: 'Wekelijks' },
  { id: 'maandelijks', label: 'Maandelijks' },
  { id: 'jaarlijks', label: 'Jaarlijks' }
];

export const SCOPES = [
  { id: 'alles', label: 'Alles' },
  { id: 'prive', label: 'Privé' },
  { id: 'zakelijk', label: 'Zakelijk THP' }
];

export const ACCOUNT_TYPES = [
  { id: 'betaal', label: 'Betaalrekening' },
  { id: 'spaar', label: 'Spaarrekening' },
  { id: 'zakelijk', label: 'Zakelijke rekening' },
  { id: 'belegging', label: 'Beleggingen / Crypto' },
  { id: 'schuld', label: 'Schuld' }
];

export const BTW_RATES = [21, 9, 0];

const DEFAULT_EXPENSE = [
  { name: 'Wonen', budget: 1250, scope: 'prive' },
  { name: 'Boodschappen', budget: 420, scope: 'prive' },
  { name: 'Zakelijk / THP', budget: 280, scope: 'zakelijk' },
  { name: 'Vervoer', budget: 140, scope: 'prive' },
  { name: 'Abonnementen', budget: 75, scope: 'prive' },
  { name: 'Vrije tijd', budget: 160, scope: 'prive' },
  { name: 'Overig', budget: 90, scope: 'prive' }
];

const DEFAULT_INCOME = [
  { name: 'Salaris', budget: 0, scope: 'prive' },
  { name: 'THP', budget: 0, scope: 'zakelijk' },
  { name: 'Freelance', budget: 0, scope: 'prive' },
  { name: 'Overig inkomen', budget: 0, scope: 'prive' }
];

function cat(name, kind, budget, scope) {
  return { id: uid(), name, kind, budget: Number(budget) || 0, scope: scope || 'prive' };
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
    { id: uid(), name: 'Zakelijke rekening THP', type: 'zakelijk', balance: 3120.5, scope: 'zakelijk', liability: false, notes: '' },
    { id: uid(), name: 'Beleggingen / Crypto', type: 'belegging', balance: 860, scope: 'prive', liability: false, notes: '' },
    { id: uid(), name: 'Creditcard', type: 'schuld', balance: 214.8, scope: 'prive', liability: true, notes: '' }
  ];
}

export function defaultSettings() {
  return {
    taxReservePct: 35, defaultVatRate: 21, amountsIncludeBtw: true, theme: 'system', currency: 'EUR',
    syncAccountBalances: true, monthStartDay: 1
  };
}

function findCat(categories, name, kind) {
  return categories.find((c) => c.name === name && c.kind === kind) || categories.find((c) => c.kind === kind);
}

function inferScope(item, categories) {
  if (item.scope === 'prive' || item.scope === 'zakelijk') return item.scope;
  const c = (categories || []).find((x) => x.id === item.categoryId);
  if (c && (c.scope === 'zakelijk' || /thp|zakelijk/i.test(c.name))) return 'zakelijk';
  if (/thp|zakelijk/i.test(item.description || item.name || item.title || item.category || '')) return 'zakelijk';
  return 'prive';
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
    salaries: [],
    updatedAt: Date.now()
  };
}

export function budgetsFromCategories(categories) {
  return (categories || []).filter((c) => c.kind === 'uitgave').map((c) => ({
    id: uid(),
    category: c.name,
    scope: c.scope || 'prive',
    monthly_limit: Number(c.budget) || 0
  }));
}

export function applyBudgets(categories, budgets) {
  const next = categories.map((c) => ({ ...c }));
  for (const b of budgets || []) {
    const hit = next.find((c) => c.kind === 'uitgave' && c.name === b.category && (c.scope || 'prive') === (b.scope || 'prive'))
      || next.find((c) => c.kind === 'uitgave' && c.name === b.category);
    if (hit) hit.budget = Number(b.monthly_limit) || 0;
    else next.push({ id: uid(), name: b.category, kind: 'uitgave', budget: Number(b.monthly_limit) || 0, scope: b.scope || 'prive' });
  }
  return next;
}

export function syncBudgetRows(state) {
  const rows = [];
  for (const c of state.categories.filter((x) => x.kind === 'uitgave')) {
    const existing = (state.budgets || []).find((b) => b.category === c.name && (b.scope || 'prive') === (c.scope || 'prive'));
    rows.push({
      id: existing ? existing.id : uid(),
      category: c.name,
      scope: c.scope || 'prive',
      monthly_limit: Number(c.budget) || 0
    });
  }
  state.budgets = rows;
  return rows;
}

export function localHasFinanceData(state) {
  return !!(state.transactions.length || state.recurring.length || state.goals.length || state.notes.length
    || (state.salaries || []).length
    || state.accounts.some((a) => Number(a.balance))
    || state.categories.some((c) => Number(c.budget)));
}

function salaryRow(partial) {
  const now = Date.now();
  return {
    id: uid(),
    employer: '',
    scope: 'prive',
    payMonth: monthKey(),
    payDate: isoDate(new Date()),
    grossAmount: 0,
    netAmount: 0,
    taxWithheld: 0,
    holidayAllowance: 0,
    bonusAmount: 0,
    hoursWorked: null,
    hourlyRate: null,
    transactionId: null,
    note: '',
    createdAt: now,
    updatedAt: now,
    ...partial
  };
}

export function demoSalaries(transactions = []) {
  const txId = (description) => {
    const hit = (transactions || []).find((t) => t.description === description);
    return hit ? hit.id : null;
  };
  const pulse = (payMonth, payDate, extra = {}) => salaryRow({
    employer: 'Atelier Pulse BV',
    scope: 'prive',
    payMonth,
    payDate,
    grossAmount: 4350,
    netAmount: 3250,
    taxWithheld: 1100,
    hoursWorked: 160,
    hourlyRate: 27.19,
    ...extra
  });
  return [
    pulse('2025-11', '2025-11-25', { note: 'Loonstrook november 2025' }),
    pulse('2025-12', '2025-12-23', { bonusAmount: 500, grossAmount: 4850, netAmount: 3580, taxWithheld: 1270, note: 'Eindejaarsuitkering 2025' }),
    pulse('2026-01', '2026-01-26'),
    pulse('2026-02', '2026-02-25'),
    pulse('2026-03', '2026-03-25'),
    pulse('2026-04', '2026-04-24'),
    pulse('2026-05', '2026-05-22', {
      grossAmount: 7830, netAmount: 5680, taxWithheld: 2150, holidayAllowance: 3480,
      hoursWorked: 152, hourlyRate: 28.62, note: 'Inclusief uitbetaald vakantiegeld (8%)'
    }),
    pulse('2026-06', '2026-06-25'),
    pulse('2026-07', '2026-07-24'),
    pulse('2026-08', '2026-08-25'),
    pulse('2026-09', '2026-09-25'),
    pulse('2026-10', '2026-10-23'),
    pulse('2026-11', '2026-11-25', { transactionId: txId('Salaris november'), note: 'Geboekt als inkomst' }),
    pulse('2026-12', '2026-12-01', {
      transactionId: txId('Salaris december'),
      bonusAmount: 0,
      note: 'Maandelijkse uitbetaling'
    }),
    salaryRow({
      employer: 'THP', scope: 'zakelijk', payMonth: '2026-09', payDate: '2026-09-30',
      grossAmount: 1450, netAmount: 1450, taxWithheld: 0, note: 'Directievergoeding september'
    }),
    salaryRow({
      employer: 'THP', scope: 'zakelijk', payMonth: '2026-11', payDate: '2026-11-28',
      grossAmount: 1450, netAmount: 1450, taxWithheld: 0, bonusAmount: 200, note: 'Directievergoeding november + workshopbonus'
    }),
    salaryRow({
      employer: 'THP', scope: 'zakelijk', payMonth: '2026-12', payDate: '2026-12-18',
      grossAmount: 1450, netAmount: 1450, taxWithheld: 0, note: 'Directievergoeding december'
    })
  ];
}

export function seedState() {
  const categories = defaultCategories();
  const accounts = defaultAccounts();
  const C = (name, kind) => findCat(categories, name, kind);
  const A = (type, scope) => accounts.find((a) => a.type === type && a.scope === scope) || accounts[0];
  const tx = (type, amount, catName, description, date, recurrence = 'eenmalig', note = '', extra = {}) => {
    const c = C(catName, type);
    const scope = extra.scope || c.scope || 'prive';
    return {
      id: uid(), type, amount, categoryId: c.id, category: c.name, description, date, recurrence, note,
      scope, btwRate: extra.btwRate ?? (scope === 'zakelijk' ? 21 : 0),
      accountId: extra.accountId || A(scope === 'zakelijk' ? 'zakelijk' : 'betaal', scope).id
    };
  };

  const transactions = [
    tx('inkomst', 3250, 'Salaris', 'Salaris december', '2026-12-01', 'maandelijks'),
    tx('inkomst', 850, 'THP', 'THP workshop Heart Pulse', '2026-12-12', 'eenmalig', 'Factuur THP-2026-041', { btwRate: 21 }),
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
    tx('uitgave', 17.99, 'Abonnementen', 'Adobe Fotografie', '2026-12-08', 'maandelijks', '', { scope: 'zakelijk', btwRate: 21 }),
    tx('uitgave', 129, 'Zakelijk / THP', 'THP studiohuur dagdeel', '2026-12-11', 'eenmalig', '', { btwRate: 21 }),
    tx('uitgave', 64.5, 'Zakelijk / THP', 'Printwerk flyers', '2026-12-13', 'eenmalig', '', { btwRate: 21 }),
    tx('uitgave', 42, 'Vrije tijd', 'Filmhuis + diner', '2026-12-07'),
    tx('uitgave', 78, 'Vrije tijd', 'Concert Melkweg', '2026-12-15'),
    tx('uitgave', 55, 'Vrije tijd', 'Cadeau collega', '2026-12-18'),
    tx('uitgave', 24.95, 'Overig', 'Apotheek', '2026-12-09', 'eenmalig', '', { btwRate: 9 }),
    tx('uitgave', 1150, 'Wonen', 'Huur appartement', '2026-11-01'),
    tx('uitgave', 312.8, 'Boodschappen', 'Boodschappen november', '2026-11-22'),
    tx('uitgave', 49, 'Vervoer', 'NS Flex', '2026-11-02'),
    tx('uitgave', 33.97, 'Abonnementen', 'Abonnementen november', '2026-11-06'),
    tx('uitgave', 90, 'Vrije tijd', 'Weekend weg', '2026-11-20')
  ];

  const recurring = [
    { id: uid(), name: 'Huur appartement', amount: 1150, type: 'uitgave', categoryId: C('Wonen', 'uitgave').id, category: 'Wonen', frequency: 'maandelijks', nextDate: '2027-01-01', scope: 'prive', btwRate: 0, active: true, note: '' },
    { id: uid(), name: 'NS Flex', amount: 49, type: 'uitgave', categoryId: C('Vervoer', 'uitgave').id, category: 'Vervoer', frequency: 'maandelijks', nextDate: '2027-01-02', scope: 'prive', btwRate: 9, active: true, note: '' },
    { id: uid(), name: 'Spotify', amount: 12.99, type: 'uitgave', categoryId: C('Abonnementen', 'uitgave').id, category: 'Abonnementen', frequency: 'maandelijks', nextDate: '2027-01-04', scope: 'prive', btwRate: 21, active: true, note: '' },
    { id: uid(), name: 'iCloud+', amount: 2.99, type: 'uitgave', categoryId: C('Abonnementen', 'uitgave').id, category: 'Abonnementen', frequency: 'maandelijks', nextDate: '2027-01-06', scope: 'prive', btwRate: 21, active: true, note: '' },
    { id: uid(), name: 'Adobe Fotografie', amount: 17.99, type: 'uitgave', categoryId: C('Abonnementen', 'uitgave').id, category: 'Abonnementen', frequency: 'maandelijks', nextDate: '2027-01-08', scope: 'zakelijk', btwRate: 21, active: true, note: 'THP beeld' },
    { id: uid(), name: 'Zorgverzekering', amount: 148.5, type: 'uitgave', categoryId: C('Overig', 'uitgave').id, category: 'Overig', frequency: 'maandelijks', nextDate: '2026-12-28', scope: 'prive', btwRate: 0, active: true, note: 'Nog te verwachten in december' },
    { id: uid(), name: 'Domein + hosting THP', amount: 96, type: 'uitgave', categoryId: C('Zakelijk / THP', 'uitgave').id, category: 'Zakelijk / THP', frequency: 'jaarlijks', nextDate: '2027-03-01', scope: 'zakelijk', btwRate: 21, active: true, note: '' },
    { id: uid(), name: 'Salaris', amount: 3250, type: 'inkomst', categoryId: C('Salaris', 'inkomst').id, category: 'Salaris', frequency: 'maandelijks', nextDate: '2027-01-01', scope: 'prive', btwRate: 0, active: true, note: '' }
  ];

  const goals = [
    { id: uid(), title: 'Noodbuffer', target: 5000, current: 2400, deadline: '2027-06-01', category: 'Sparen', note: 'Drie maanden vaste lasten.', completed: false, scope: 'prive' },
    { id: uid(), title: 'THP camera-kit', target: 1800, current: 650, deadline: '2027-03-15', category: 'Zakelijk / THP', note: 'Body + 35mm voor workshops.', completed: false, scope: 'zakelijk' },
    { id: uid(), title: 'Zomerreis', target: 1200, current: 1200, deadline: '2026-11-30', category: 'Vrije tijd', note: 'Afgerond in november.', completed: true, scope: 'prive' }
  ];

  const now = Date.now();
  const notes = [
    { id: uid(), title: 'BTW-aangifte Q4', body: 'Vergeet de THP-facturen van oktober–december niet. Bonnen staan in de map Zakelijk.', pinned: true, tags: ['THP', 'deadline'], scope: 'zakelijk', createdAt: now - 86400000 * 4, updatedAt: now - 86400000 * 2 },
    { id: uid(), title: 'Prijs workshop 2027', body: 'Voorstel: € 85 per deelnemer, inclusief werkboek. Check of de studiohuur omhoog gaat.', pinned: false, tags: ['THP', 'idee'], scope: 'zakelijk', createdAt: now - 86400000 * 8, updatedAt: now - 86400000 * 8 },
    { id: uid(), title: 'Decemberreflectie', body: 'Vrije tijd liep deze maand harder dan gepland. Concert + cadeaus. Volgende maand strakker budgetteren.', pinned: false, tags: ['reflectie'], scope: 'prive', createdAt: now - 86400000, updatedAt: now - 3600000 }
  ];

  const budgets = budgetsFromCategories(categories);
  const salaries = demoSalaries(transactions);
  return {
    version: 2, demo: true, month: '2026-12', scope: 'alles',
    settings: defaultSettings(), categories, transactions, recurring, accounts, budgets, goals, notes, salaries, updatedAt: now
  };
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
  const base = emptyState();
  const next = { ...base, ...(data || {}) };
  const idMap = new Map();
  const remap = (id) => {
    if (!id) return id;
    if (!idMap.has(id)) idMap.set(id, ensureUuid(id));
    return idMap.get(id);
  };
  next.categories = Array.isArray(next.categories) && next.categories.length ? next.categories : defaultCategories();
  next.categories = next.categories.map((c) => ({ ...c, id: remap(c.id), scope: c.scope || (/thp|zakelijk/i.test(c.name) ? 'zakelijk' : 'prive'), budget: Number(c.budget) || 0 }));
  next.accounts = Array.isArray(next.accounts) && next.accounts.length ? next.accounts.map((a) => ({
    ...a, id: remap(a.id), scope: a.scope || (a.type === 'zakelijk' ? 'zakelijk' : 'prive'), liability: a.liability || a.type === 'schuld', balance: Number(a.balance) || 0, notes: a.notes || ''
  })) : defaultAccounts().map((a) => ({ ...a, balance: next.demo ? a.balance : 0 }));
  next.transactions = (Array.isArray(next.transactions) ? next.transactions : []).map((tx) => {
    const cat = next.categories.find((c) => c.id === tx.categoryId) || next.categories.find((c) => c.name === tx.category);
    return {
      ...tx,
      id: remap(tx.id),
      categoryId: cat ? cat.id : remap(tx.categoryId),
      category: tx.category || (cat && cat.name) || 'Overig',
      accountId: tx.accountId ? remap(tx.accountId) : null,
      scope: inferScope(tx, next.categories),
      btwRate: Number(tx.btwRate ?? tx.vat_rate) || 0,
      amount: Number(tx.amount) || 0,
      recurrence: tx.recurrence || tx.recurring || 'eenmalig',
      recurringId: tx.recurringId || tx.recurring_id || null
    };
  });
  next.recurring = (Array.isArray(next.recurring) ? next.recurring : []).map((r) => {
    const cat = next.categories.find((c) => c.id === r.categoryId) || next.categories.find((c) => c.name === r.category);
    return {
      ...r,
      id: remap(r.id),
      categoryId: cat ? cat.id : remap(r.categoryId),
      category: r.category || (cat && cat.name) || 'Overig',
      scope: inferScope(r, next.categories),
      active: r.active !== false,
      amount: Number(r.amount) || 0,
      btwRate: Number(r.btwRate) || 0,
      accountId: r.accountId ? remap(r.accountId) : null
    };
  });
  next.budgets = (Array.isArray(next.budgets) ? next.budgets : []).map((b) => ({
    id: remap(b.id),
    category: b.category || '',
    scope: b.scope === 'zakelijk' ? 'zakelijk' : 'prive',
    monthly_limit: Number(b.monthly_limit) || 0
  })).filter((b) => b.category);
  if (next.budgets.length) next.categories = applyBudgets(next.categories, next.budgets);
  else next.budgets = budgetsFromCategories(next.categories).map((b) => {
    const prev = (Array.isArray(data && data.budgets) ? data.budgets : []).find((x) => x.category === b.category && (x.scope || 'prive') === b.scope);
    return prev && isUuid(prev.id) ? { ...b, id: prev.id } : b;
  });
  next.goals = (Array.isArray(next.goals) ? next.goals : []).map((g) => ({ ...g, id: remap(g.id), scope: inferScope(g, next.categories), target: Number(g.target ?? g.target_amount) || 0, current: Number(g.current ?? g.current_amount) || 0, deadline: g.deadline || g.target_date || '' }));
  next.notes = (Array.isArray(next.notes) ? next.notes : []).map((n) => ({
    ...n,
    id: remap(n.id),
    body: n.body || n.content || '',
    tags: Array.isArray(n.tags) ? n.tags : String(n.tag || '').split(',').map((t) => t.trim()).filter(Boolean),
    scope: inferScope(n, next.categories)
  }));
  const hadSalaries = Array.isArray(data && data.salaries);
  const salarySource = hadSalaries ? data.salaries : (next.demo ? demoSalaries(next.transactions) : []);
  next.salaries = salarySource.map((s) => ({
    id: remap(s.id),
    employer: String(s.employer || '').trim(),
    scope: s.scope === 'zakelijk' ? 'zakelijk' : 'prive',
    payMonth: String(s.payMonth || s.pay_month || monthKey()).slice(0, 7),
    payDate: String(s.payDate || s.pay_date || '').slice(0, 10),
    grossAmount: Number(s.grossAmount ?? s.gross_amount) || 0,
    netAmount: Number(s.netAmount ?? s.net_amount) || 0,
    taxWithheld: Number(s.taxWithheld ?? s.tax_withheld) || 0,
    holidayAllowance: Number(s.holidayAllowance ?? s.holiday_allowance) || 0,
    bonusAmount: Number(s.bonusAmount ?? s.bonus_amount) || 0,
    hoursWorked: s.hoursWorked == null && s.hours_worked == null ? null : (Number(s.hoursWorked ?? s.hours_worked) || 0),
    hourlyRate: s.hourlyRate == null && s.hourly_rate == null ? null : (Number(s.hourlyRate ?? s.hourly_rate) || 0),
    transactionId: (s.transactionId || s.transaction_id) ? remap(s.transactionId || s.transaction_id) : null,
    note: s.note || '',
    createdAt: typeof s.createdAt === 'number' ? s.createdAt : (Date.parse(s.created_at || s.createdAt) || Date.now()),
    updatedAt: typeof s.updatedAt === 'number' ? s.updatedAt : (Date.parse(s.updated_at || s.updatedAt) || Date.now())
  })).filter((s) => s.employer && /^\d{4}-\d{2}$/.test(s.payMonth));
  next.settings = { ...defaultSettings(), ...(next.settings || {}) };
  next.settings.taxReservePct = Number(next.settings.taxReservePct ?? next.settings.tax_reserve_rate);
  if (!Number.isFinite(next.settings.taxReservePct)) next.settings.taxReservePct = 35;
  next.settings.defaultVatRate = Number(next.settings.defaultVatRate ?? next.settings.default_vat_rate);
  if (!Number.isFinite(next.settings.defaultVatRate)) next.settings.defaultVatRate = 21;
  next.settings.syncAccountBalances = next.settings.syncAccountBalances !== false;
  next.settings.monthStartDay = Math.min(28, Math.max(1, Number(next.settings.monthStartDay) || 1));
  next.settings.currency = next.settings.currency || 'EUR';
  next.settings.amountsIncludeBtw = next.settings.amountsIncludeBtw !== false;
  next.month = next.month || monthKey();
  next.scope = ['alles', 'prive', 'zakelijk'].includes(next.scope) ? next.scope : 'alles';
  next.demo = !!next.demo;
  next.version = 2;
  next.updatedAt = next.updatedAt || Date.now();
  if (!next.recurring.length && next.demo) next.recurring = seedState().recurring;
  return next;
}

export function inScope(item, scope) {
  return !scope || scope === 'alles' || (item.scope || 'prive') === scope;
}

export function scopedState(state, scope = state.scope) {
  return {
    ...state,
    categories: state.categories.filter((c) => inScope(c, scope)),
    transactions: state.transactions.filter((t) => inScope(t, scope)),
    recurring: state.recurring.filter((r) => inScope(r, scope)),
    accounts: state.accounts.filter((a) => inScope(a, scope)),
    goals: state.goals.filter((g) => inScope(g, scope)),
    notes: state.notes.filter((n) => inScope(n, scope)),
    salaries: (state.salaries || []).filter((s) => inScope(s, scope))
  };
}

export function salaryYears(state) {
  const years = new Set((state.salaries || []).map((s) => String(s.payMonth || '').slice(0, 4)).filter((y) => /^\d{4}$/.test(y)));
  years.add(String(new Date().getFullYear()));
  return [...years].sort((a, b) => b.localeCompare(a));
}

export function salaryEmployers(state, scope = state.scope) {
  return [...new Set((state.salaries || []).filter((s) => inScope(s, scope)).map((s) => s.employer).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'nl'));
}

export function filterSalaries(state, { year = 'alles', employer = 'alles', scope = state.scope } = {}) {
  return (state.salaries || [])
    .filter((s) => inScope(s, scope))
    .filter((s) => year === 'alles' || String(s.payMonth || '').startsWith(String(year)))
    .filter((s) => employer === 'alles' || s.employer === employer)
    .sort((a, b) => String(b.payMonth).localeCompare(String(a.payMonth)) || String(b.payDate).localeCompare(String(a.payDate)));
}

export function salaryKpis(state, year = 'alles', scope = state.scope) {
  const rows = filterSalaries(state, { year, scope, employer: 'alles' });
  const last = rows[0] || null;
  const netTotal = rows.reduce((s, r) => s + (Number(r.netAmount) || 0), 0);
  const grossTotal = rows.reduce((s, r) => s + (Number(r.grossAmount) || 0), 0);
  const holidayTotal = rows.reduce((s, r) => s + (Number(r.holidayAllowance) || 0), 0);
  const bonusTotal = rows.reduce((s, r) => s + (Number(r.bonusAmount) || 0), 0);
  const byMonth = {};
  for (const r of rows) byMonth[r.payMonth] = (byMonth[r.payMonth] || 0) + (Number(r.netAmount) || 0);
  const months = Object.keys(byMonth);
  const avgNet = months.length ? months.reduce((s, m) => s + byMonth[m], 0) / months.length : 0;
  const ratio = grossTotal ? Math.round((netTotal / grossTotal) * 1000) / 10 : 0;
  return { rows, last, netTotal, grossTotal, holidayTotal, bonusTotal, avgNet, ratio, monthCount: months.length };
}

export function salaryChartMonths(state, year = 'alles', scope = state.scope) {
  const rows = filterSalaries(state, { year, scope, employer: 'alles' });
  if (year !== 'alles') {
    return Array.from({ length: 12 }, (_, i) => {
      const key = year + '-' + String(i + 1).padStart(2, '0');
      const hit = rows.filter((r) => r.payMonth === key);
      return {
        key,
        gross: hit.reduce((s, r) => s + (Number(r.grossAmount) || 0), 0),
        net: hit.reduce((s, r) => s + (Number(r.netAmount) || 0), 0)
      };
    });
  }
  const keys = [...new Set(rows.map((r) => r.payMonth))].sort();
  const sliced = keys.slice(-12);
  return sliced.map((key) => {
    const hit = rows.filter((r) => r.payMonth === key);
    return {
      key,
      gross: hit.reduce((s, r) => s + (Number(r.grossAmount) || 0), 0),
      net: hit.reduce((s, r) => s + (Number(r.netAmount) || 0), 0)
    };
  });
}

export function salaryAlreadyBooked(state, salary) {
  if (!salary) return false;
  if (salary.transactionId && state.transactions.some((t) => t.id === salary.transactionId)) return true;
  return (state.salaries || []).some((s) => s.id !== salary.id && s.payMonth === salary.payMonth && s.employer === salary.employer && s.transactionId && state.transactions.some((t) => t.id === s.transactionId));
}

export function defaultAccountId(state, scope) {
  const want = scope === 'zakelijk' ? 'zakelijk' : 'betaal';
  const hit = state.accounts.find((a) => a.scope === (scope || 'prive') && a.type === want)
    || state.accounts.find((a) => a.scope === (scope || 'prive'))
    || null;
  return hit ? hit.id : null;
}

export function applyTxToBalance(state, tx, factor = 1) {
  if (!state.settings || state.settings.syncAccountBalances === false) return;
  if (!tx || !tx.accountId) return;
  const acc = state.accounts.find((a) => a.id === tx.accountId);
  if (!acc) return;
  const amount = (Number(tx.amount) || 0) * factor;
  const income = tx.type === 'inkomst';
  const delta = (acc.liability || acc.type === 'schuld')
    ? (income ? -amount : amount)
    : (income ? amount : -amount);
  acc.balance = Math.round(((Number(acc.balance) || 0) + delta) * 100) / 100;
}

export function saveTransaction(state, payload, existing) {
  if (existing) {
    applyTxToBalance(state, existing, -1);
    Object.assign(existing, payload);
    applyTxToBalance(state, existing, 1);
    return existing;
  }
  const tx = { id: uid(), recurringId: null, ...payload };
  state.transactions.unshift(tx);
  applyTxToBalance(state, tx, 1);
  return tx;
}

export function removeTransaction(state, id) {
  const tx = state.transactions.find((x) => x.id === id);
  if (!tx) return null;
  applyTxToBalance(state, tx, -1);
  state.transactions = state.transactions.filter((x) => x.id !== id);
  (state.salaries || []).forEach((sal) => { if (sal.transactionId === id) sal.transactionId = null; });
  return tx;
}

export function bookSalaryAsIncome(state, salary, accountId) {
  if (!salary || salaryAlreadyBooked(state, salary)) return null;
  const amount = Number(salary.netAmount) || 0;
  if (!(amount > 0)) return null;
  let cat = state.categories.find((c) => c.kind === 'inkomst' && c.name === 'Salaris');
  if (!cat) {
    cat = { id: uid(), name: 'Salaris', kind: 'inkomst', budget: 0, scope: salary.scope || 'prive' };
    state.categories.push(cat);
  }
  const tx = saveTransaction(state, {
    type: 'inkomst',
    amount,
    categoryId: cat.id,
    category: 'Salaris',
    description: 'Salaris ' + salary.payMonth + (salary.employer ? ' · ' + salary.employer : ''),
    date: salary.payDate || (salary.payMonth + '-01'),
    recurrence: 'eenmalig',
    note: salary.note || '',
    scope: salary.scope === 'zakelijk' ? 'zakelijk' : 'prive',
    btwRate: 0,
    accountId: accountId || defaultAccountId(state, salary.scope),
    recurringId: null
  });
  salary.transactionId = tx.id;
  salary.updatedAt = Date.now();
  return tx;
}

export function syncLinkedSalaryTx(state, salary, accountId) {
  if (!salary || !salary.transactionId) return null;
  const tx = state.transactions.find((t) => t.id === salary.transactionId);
  if (!tx) {
    salary.transactionId = null;
    return null;
  }
  return saveTransaction(state, {
    ...tx,
    amount: Number(salary.netAmount) || 0,
    date: salary.payDate || tx.date,
    scope: salary.scope === 'zakelijk' ? 'zakelijk' : 'prive',
    description: 'Salaris ' + salary.payMonth + (salary.employer ? ' · ' + salary.employer : ''),
    note: salary.note || '',
    accountId: accountId || tx.accountId || defaultAccountId(state, salary.scope)
  }, tx);
}

export function removeSalary(state, id, dropTx = true) {
  const sal = (state.salaries || []).find((s) => s.id === id);
  if (!sal) return;
  if (dropTx && sal.transactionId) removeTransaction(state, sal.transactionId);
  state.salaries = state.salaries.filter((s) => s.id !== id);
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
    return tx.description === rec.name && Math.abs((Number(tx.amount) || 0) - (Number(rec.amount) || 0)) < 0.001;
  });
}

export function bookRecurringThisMonth(state, rec, month = state.month) {
  if (!rec || rec.active === false || recurringBookedInMonth(state, rec, month)) return null;
  const { start, end } = periodBounds(month, state.settings && state.settings.monthStartDay);
  const today = isoDate(new Date());
  let date = rec.nextDate;
  if (!date || date < start || date > end) date = today >= start && today <= end ? today : start;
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
  let guard = 0;
  while (rec.nextDate && rec.nextDate <= end && guard++ < 24) advanceRecurring(rec);
  return tx;
}

export function goalMonthlyNeed(goal, today = new Date()) {
  const remain = Math.max(0, (Number(goal.target) || 0) - (Number(goal.current) || 0));
  if (!remain) return 0;
  if (!goal.deadline) return remain;
  const end = parseISO(goal.deadline);
  const days = Math.max(1, Math.ceil((end - today) / 86400000));
  return Math.round((remain / Math.max(1, days / 30.44)) * 100) / 100;
}

export function depositToGoal(state, goal, amount, opts = {}) {
  const n = Math.round((Number(amount) || 0) * 100) / 100;
  if (!(n > 0) || !goal) return null;
  goal.current = Math.round(((Number(goal.current) || 0) + n) * 100) / 100;
  if (goal.current >= goal.target) goal.completed = true;
  if (!opts.recordTx) return { goal, tx: null };
  let cat = state.categories.find((c) => c.kind === 'uitgave' && /spaar|doel/i.test(c.name))
    || state.categories.find((c) => c.kind === 'uitgave' && c.name === 'Overig');
  if (!cat) {
    cat = { id: uid(), name: 'Sparen', kind: 'uitgave', budget: 0, scope: goal.scope || 'prive' };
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

export function monthTransactions(state, month = state.month) {
  const startDay = Number(state.settings && state.settings.monthStartDay) || 1;
  const { start, end } = periodBounds(month, startDay);
  const months = startDay === 1 ? [month] : [month, shiftMonth(month, 1)];
  const seen = new Set();
  return scopedState(state).transactions
    .flatMap((tx) => months.flatMap((m) => occurrencesInMonth(tx, m)))
    .filter((tx) => {
      if (tx.occurrenceDate < start || tx.occurrenceDate > end) return false;
      if (seen.has(tx.occurrenceId)) return false;
      seen.add(tx.occurrenceId);
      return true;
    })
    .sort((a, b) => (a.occurrenceDate < b.occurrenceDate ? 1 : a.occurrenceDate > b.occurrenceDate ? -1 : 0));
}

export function categoryById(state, id) {
  return state.categories.find((c) => c.id === id);
}

export function accountById(state, id) {
  return state.accounts.find((a) => a.id === id);
}

export function monthTotals(state, month = state.month) {
  const rows = monthTransactions(state, month);
  let income = 0;
  let expense = 0;
  const byCat = {};
  for (const tx of rows) {
    if (tx.type === 'inkomst') income += tx.amount;
    else expense += tx.amount;
    if (tx.type === 'uitgave') byCat[tx.categoryId] = (byCat[tx.categoryId] || 0) + tx.amount;
  }
  return { income, expense, net: income - expense, byCat, rows };
}

export function monthlyEquivalent(item) {
  const n = Number(item.amount) || 0;
  if (item.frequency === 'wekelijks' || item.recurrence === 'wekelijks') return n * 52 / 12;
  if (item.frequency === 'jaarlijks' || item.recurrence === 'jaarlijks') return n / 12;
  return n;
}

export function recurringTotals(state) {
  const items = scopedState(state).recurring.filter((r) => r.active !== false);
  const monthly = items.reduce((s, r) => s + (r.type === 'inkomst' ? 0 : monthlyEquivalent(r)), 0);
  const monthlyIn = items.reduce((s, r) => s + (r.type === 'inkomst' ? monthlyEquivalent(r) : 0), 0);
  return { items, monthly, yearly: monthly * 12, monthlyIn, yearlyIn: monthlyIn * 12 };
}

function addFreq(dateStr, frequency) {
  const d = parseISO(dateStr);
  if (frequency === 'wekelijks') d.setDate(d.getDate() + 7);
  else if (frequency === 'jaarlijks') d.setFullYear(d.getFullYear() + 1);
  else d.setMonth(d.getMonth() + 1);
  return isoDate(d);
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
  const salaryBooked = totals.rows.some((tx) => tx.type === 'inkomst' && (tx.category === 'Salaris' || /salaris/i.test(tx.description || '')));
  const salaryUpcoming = upcoming.some((r) => r.type === 'inkomst' && /salaris/i.test(r.name || ''));
  const kpis = salaryKpis(state, String(month).slice(0, 4), state.scope);
  const salaryHint = kpis.last ? Number(kpis.last.netAmount) || 0 : Number(kpis.avgNet) || 0;
  let salaryIn = 0;
  if (!salaryBooked && !salaryUpcoming && salaryHint > 0 && month >= monthKey(today)) salaryIn = salaryHint;
  upIn += salaryIn;
  const expenseCats = scopedState(state).categories.filter((c) => c.kind === 'uitgave');
  const remainingBudget = expenseCats.reduce((s, c) => s + Math.max(0, (Number(c.budget) || 0) - (totals.byCat[c.id] || 0)), 0);
  const expectedNet = totals.net + upIn - upOut;
  const conservativeNet = expectedNet - remainingBudget;
  return { totals, upcoming, upIn, upOut, remainingBudget, expectedNet, conservativeNet, salaryIn, salaryBooked };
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

export function taxReserve(state, month = state.month) {
  const zakelijk = { ...state, scope: 'zakelijk' };
  const rows = monthTransactions(zakelijk, month);
  const include = state.settings.amountsIncludeBtw !== false;
  let incomeNet = 0;
  let expenseNet = 0;
  let btwOut = 0;
  let btwIn = 0;
  for (const tx of rows) {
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

export function exportJSON(state) {
  return JSON.stringify({ app: 'thp-finance', exportedAt: new Date().toISOString(), data: state }, null, 2);
}

export function exportCSV(state) {
  const header = ['id', 'type', 'bedrag', 'categorie', 'omschrijving', 'datum', 'terugkerend', 'scope', 'btw', 'notitie'];
  const lines = [header.join(';')];
  for (const tx of state.transactions) {
    const cat = categoryById(state, tx.categoryId);
    const cells = [tx.id, tx.type, String(tx.amount).replace('.', ','), cat ? cat.name : '', tx.description, tx.date, tx.recurrence || 'eenmalig', tx.scope || 'prive', tx.btwRate || 0, tx.note || ''];
    lines.push(cells.map((c) => '"' + String(c).replace(/"/g, '""') + '"').join(';'));
  }
  return lines.join('\n');
}

export function exportSalaryCSV(state) {
  const header = ['id', 'werkgever', 'scope', 'maand', 'uitbetaaldatum', 'bruto', 'netto', 'loonheffing', 'vakantiegeld', 'bonus', 'uren', 'uurloon', 'transactie_id', 'notitie'];
  const lines = [header.join(';')];
  const rows = [...(state.salaries || [])].sort((a, b) => String(b.payMonth).localeCompare(String(a.payMonth)) || String(b.payDate).localeCompare(String(a.payDate)));
  for (const s of rows) {
    const cells = [
      s.id, s.employer, s.scope || 'prive', s.payMonth, s.payDate,
      String(s.grossAmount).replace('.', ','), String(s.netAmount).replace('.', ','),
      String(s.taxWithheld).replace('.', ','), String(s.holidayAllowance).replace('.', ','),
      String(s.bonusAmount).replace('.', ','),
      s.hoursWorked == null ? '' : String(s.hoursWorked).replace('.', ','),
      s.hourlyRate == null ? '' : String(s.hourlyRate).replace('.', ','),
      s.transactionId || '', s.note || ''
    ];
    lines.push(cells.map((c) => '"' + String(c).replace(/"/g, '""') + '"').join(';'));
  }
  return lines.join('\n');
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
