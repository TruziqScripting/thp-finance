import { createClient } from '@supabase/supabase-js';
import { isUuid } from './format.js';
import {
  applyBudgets, defaultCategories, loadCloudConfig, localHasFinanceData, normalize, normalizeRecurrence, parseMonthlyLimit, syncBudgetRows
} from './store.js';

const AUTH_STORAGE_KEY = 'thpm-auth';

let client = null;
let status = 'lokaal';
let lastError = '';
let user = null;
let pendingUpload = false;
let sharedAuthBound = false;
let applyingSharedAuth = false;
const listeners = new Set();

function emit() {
  for (const fn of listeners) fn(getSyncState());
}

export function onSync(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function getSyncState() {
  return {
    status,
    lastError,
    user,
    configured: !!getClient(),
    pendingUpload,
    badge: user ? 'THP Cloud' : 'Lokaal'
  };
}

function setStatus(next, err = '') {
  status = next;
  lastError = err;
  emit();
}

export function getClient() {
  const cfg = loadCloudConfig();
  if (!cfg.supabaseUrl || !cfg.supabaseKey) {
    client = null;
    return null;
  }
  if (!client || client.__url !== cfg.supabaseUrl) {
    client = createClient(cfg.supabaseUrl, cfg.supabaseKey, {
      auth: {
        flowType: 'pkce',
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
        storageKey: AUTH_STORAGE_KEY
      }
    });
    client.__url = cfg.supabaseUrl;
    bindSharedAuthSync();
  }
  return client;
}

function parseSharedSession(raw) {
  if (!raw) return null;
  try {
    const session = JSON.parse(raw);
    if (session && session.access_token && session.refresh_token) return session;
  } catch {}
  return null;
}

async function syncFromSharedStorage(raw) {
  const sb = getClient();
  if (!sb || applyingSharedAuth) return;
  applyingSharedAuth = true;
  try {
    if (raw && !parseSharedSession(raw)) return;
    const shared = parseSharedSession(raw);
    if (!shared) {
      try { await sb.auth.signOut({ scope: 'local' }); } catch {}
      user = null;
      pendingUpload = false;
      setStatus('lokaal');
      return;
    }
    const { data } = await sb.auth.getSession();
    const current = data.session;
    if (current && current.access_token === shared.access_token && current.refresh_token === shared.refresh_token) {
      user = current.user || shared.user || null;
      if (user && status === 'lokaal') setStatus('cloud');
      else emit();
      return;
    }
    const applied = await sb.auth.setSession({
      access_token: shared.access_token,
      refresh_token: shared.refresh_token
    });
    if (applied.error) {
      const again = await sb.auth.getSession();
      user = again.data.session ? again.data.session.user : null;
      if (!user) {
        pendingUpload = false;
        setStatus('lokaal');
      } else emit();
      return;
    }
    user = applied.data.session ? applied.data.session.user : null;
    if (!user) {
      pendingUpload = false;
      setStatus('lokaal');
    } else if (status !== 'bezig') setStatus('cloud');
    else emit();
  } finally {
    applyingSharedAuth = false;
  }
}

function bindSharedAuthSync() {
  if (sharedAuthBound || typeof window === 'undefined') return;
  sharedAuthBound = true;
  window.addEventListener('storage', (event) => {
    if (event.storageArea && event.storageArea !== localStorage) return;
    if (event.key !== AUTH_STORAGE_KEY && event.key !== null) return;
    const raw = event.key === null ? localStorage.getItem(AUTH_STORAGE_KEY) : event.newValue;
    syncFromSharedStorage(raw);
  });
}

function authMessage(error, fallback) {
  const msg = (error && error.message) || '';
  if (/invalid login credentials|invalid_credentials|invalid email or password/i.test(msg)) {
    return 'Onjuist e-mailadres of wachtwoord.';
  }
  if (/email not confirmed/i.test(msg)) return 'Dit e-mailadres is nog niet bevestigd.';
  if (/signups not allowed|user not found/i.test(msg)) return 'Dit e-mailadres hoort niet bij een THP-account.';
  if (/rate|too many|seconds/i.test(msg)) return 'Even wachten en daarna opnieuw proberen.';
  if (/expired|invalid/i.test(msg)) return 'Onjuist e-mailadres of wachtwoord.';
  return fallback || 'Inloggen mislukt.';
}

export async function initSync() {
  const sb = getClient();
  if (!sb) {
    user = null;
    setStatus('lokaal');
    return getSyncState();
  }
  bindSharedAuthSync();
  const { data } = await sb.auth.getSession();
  user = data.session ? data.session.user : null;
  sb.auth.onAuthStateChange((_evt, session) => {
    user = session ? session.user : null;
    if (!user) {
      pendingUpload = false;
      setStatus('lokaal');
    } else emit();
  });
  setStatus(user ? 'cloud' : 'lokaal');
  return getSyncState();
}

export async function signInWithPassword(email, password) {
  const sb = getClient();
  if (!sb) throw new Error('THP Cloud is niet geconfigureerd.');
  const { data, error } = await sb.auth.signInWithPassword({ email, password });
  if (error) throw new Error(authMessage(error, 'Onjuist e-mailadres of wachtwoord.'));
  user = data.user;
  setStatus('cloud');
  return data;
}

export async function signOutCloud() {
  const sb = getClient();
  if (sb) await sb.auth.signOut();
  user = null;
  pendingUpload = false;
  setStatus('lokaal');
}

function catName(state, item) {
  if (item.category) return item.category;
  const c = (state.categories || []).find((x) => x.id === item.categoryId);
  return (c && c.name) || 'Overig';
}

function num(v) {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

function monthlyLimitValue(v) {
  return parseMonthlyLimit(v, 0);
}

function dateOnly(v) {
  return v ? String(v).slice(0, 10) : null;
}

function stamp(v) {
  if (!v) return new Date().toISOString();
  if (typeof v === 'number') return new Date(v).toISOString();
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString();
}

function rowUser(uid, obj) {
  return { ...obj, user_id: uid, updated_at: new Date().toISOString() };
}

async function upsert(sb, table, rows, onConflict = 'id') {
  if (!rows.length) return;
  const { error } = await sb.from(table).upsert(rows, { onConflict });
  if (error) throw error;
}

async function pruneMissing(sb, uid, table, ids) {
  const { data, error } = await sb.from(table).select('id').eq('user_id', uid);
  if (error) throw error;
  const keep = new Set(ids);
  const extra = (data || []).map((r) => r.id).filter((id) => !keep.has(id));
  if (extra.length) {
    const del = await sb.from(table).delete().eq('user_id', uid).in('id', extra);
    if (del.error) throw del.error;
  }
}

export async function pushState(state) {
  const sb = getClient();
  if (!sb || !user) return getSyncState();
  setStatus('bezig');
  const uid = user.id;
  try {
    syncBudgetRows(state);
    const theme = (typeof window !== 'undefined' && window.thpThemeIsDark && window.thpThemeIsDark()) ? 'dark' : (state.settings.theme || 'system');
    const settings = {
      user_id: uid,
      tax_reserve_rate: num(state.settings.taxReservePct) || 35,
      default_vat_rate: num(state.settings.defaultVatRate) || 21,
      theme: state.settings.theme || theme,
      currency: state.settings.currency || 'EUR',
      updated_at: new Date().toISOString()
    };
    const accs = state.accounts.map((a) => rowUser(uid, {
      id: a.id, name: a.name, type: a.type || 'betaal', scope: a.scope || 'prive',
      balance: num(a.balance), notes: a.notes || ''
    }));
    const txs = state.transactions.map((t) => rowUser(uid, {
      id: t.id, type: t.type, scope: t.scope || 'prive', amount: num(t.amount),
      category: catName(state, t), description: t.description, date: t.date,
      recurring: normalizeRecurrence(t.recurrence || t.recurring || 'eenmalig'), vat_rate: num(t.btwRate),
      account_id: t.accountId && isUuid(t.accountId) ? t.accountId : null, note: t.note || ''
    }));
    const buds = (state.budgets || []).map((b) => rowUser(uid, {
      id: b.id, category: b.category, scope: b.scope || 'prive',
      monthly_limit: monthlyLimitValue(b.monthly_limit !== undefined ? b.monthly_limit : b.monthlyLimit)
    }));
    const recs = state.recurring.map((r) => rowUser(uid, {
      id: r.id, name: r.name, type: r.type || 'uitgave', scope: r.scope || 'prive',
      category: catName(state, r), amount: num(r.amount), frequency: normalizeRecurrence(r.frequency || 'maandelijks', 'maandelijks'),
      next_date: r.nextDate, active: r.active !== false, note: r.note || ''
    }));
    const goals = state.goals.map((g) => rowUser(uid, {
      id: g.id, title: g.title, scope: g.scope || 'prive', target_amount: num(g.target),
      current_amount: num(g.current), target_date: g.deadline || null, category: g.category || '',
      note: g.note || '', completed: !!g.completed
    }));
    const notes = state.notes.map((n) => rowUser(uid, {
      id: n.id, title: n.title || 'Zonder titel', content: n.body || n.content || '',
      tag: (n.tags || []).join(', ') || (n.scope === 'zakelijk' ? 'THP' : ''),
      pinned: !!n.pinned, created_at: stamp(n.createdAt)
    }));
    const txIds = new Set(txs.map((t) => t.id));
    const salaries = (state.salaries || []).map((s) => rowUser(uid, {
      id: s.id,
      employer: s.employer || '',
      scope: s.scope === 'zakelijk' ? 'zakelijk' : 'prive',
      pay_month: s.payMonth,
      pay_date: s.payDate,
      gross_amount: num(s.grossAmount),
      net_amount: num(s.netAmount),
      tax_withheld: num(s.taxWithheld),
      holiday_allowance: num(s.holidayAllowance),
      bonus_amount: num(s.bonusAmount),
      hours_worked: s.hoursWorked == null || s.hoursWorked === '' ? null : num(s.hoursWorked),
      hourly_rate: s.hourlyRate == null || s.hourlyRate === '' ? null : num(s.hourlyRate),
      transaction_id: s.transactionId && isUuid(s.transactionId) && txIds.has(s.transactionId) ? s.transactionId : null,
      note: s.note || '',
      created_at: stamp(s.createdAt)
    }));

    const settingsRes = await sb.from('finance_settings').upsert(settings, { onConflict: 'user_id' });
    if (settingsRes.error) throw settingsRes.error;
    await upsert(sb, 'finance_accounts', accs);
    await upsert(sb, 'finance_transactions', txs);
    await upsert(sb, 'finance_budgets', buds);
    await upsert(sb, 'finance_recurring', recs);
    await upsert(sb, 'finance_goals', goals);
    await upsert(sb, 'finance_notes', notes);
    await upsert(sb, 'finance_salaries', salaries);

    await pruneMissing(sb, uid, 'finance_salaries', salaries.map((c) => c.id));
    await pruneMissing(sb, uid, 'finance_transactions', txs.map((c) => c.id));
    await pruneMissing(sb, uid, 'finance_accounts', accs.map((c) => c.id));
    await pruneMissing(sb, uid, 'finance_budgets', buds.map((c) => c.id));
    await pruneMissing(sb, uid, 'finance_recurring', recs.map((c) => c.id));
    await pruneMissing(sb, uid, 'finance_goals', goals.map((c) => c.id));
    await pruneMissing(sb, uid, 'finance_notes', notes.map((c) => c.id));
    pendingUpload = false;
    setStatus('cloud');
  } catch (e) {
    setStatus('fout', e.message || 'Synchroniseren mislukt');
  }
  return getSyncState();
}

function rebuildCategories(txs, recs, budgets) {
  const cats = defaultCategories();
  const add = (name, kind, scope) => {
    if (!name) return;
    if (!cats.some((c) => c.name === name && c.kind === kind)) {
      cats.push({ id: crypto.randomUUID(), name, kind, budget: 0, monthlyLimit: 0, scope: scope || 'prive' });
    }
  };
  for (const t of txs) add(t.category, t.type === 'inkomst' ? 'inkomst' : 'uitgave', t.scope);
  for (const r of recs) add(r.category, r.type === 'inkomst' ? 'inkomst' : 'uitgave', r.scope);
  for (const b of budgets) add(b.category, 'uitgave', b.scope);
  return applyBudgets(cats, budgets);
}

export async function pullState(localState) {
  const sb = getClient();
  if (!sb || !user) return { state: null, empty: true };
  setStatus('bezig');
  const uid = user.id;
  try {
    const [settings, accs, txs, buds, recs, goals, notes, salaries] = await Promise.all([
      sb.from('finance_settings').select('*').eq('user_id', uid).maybeSingle(),
      sb.from('finance_accounts').select('*').eq('user_id', uid),
      sb.from('finance_transactions').select('*').eq('user_id', uid),
      sb.from('finance_budgets').select('*').eq('user_id', uid),
      sb.from('finance_recurring').select('*').eq('user_id', uid),
      sb.from('finance_goals').select('*').eq('user_id', uid),
      sb.from('finance_notes').select('*').eq('user_id', uid),
      sb.from('finance_salaries').select('*').eq('user_id', uid)
    ]);
    for (const r of [settings, accs, txs, buds, recs, goals, notes, salaries]) if (r.error) throw r.error;
    const empty = !(accs.data || []).length && !(txs.data || []).length && !(buds.data || []).length
      && !(recs.data || []).length && !(goals.data || []).length && !(notes.data || []).length
      && !(salaries.data || []).length && !settings.data;
    if (empty) {
      pendingUpload = localHasFinanceData(localState || { transactions: [], recurring: [], goals: [], notes: [], salaries: [], accounts: [], categories: [] });
      setStatus('cloud');
      return { state: null, empty: true };
    }
    const budgets = (buds.data || []).map((b) => {
      const limit = monthlyLimitValue(b.monthly_limit);
      return { id: b.id, category: b.category, scope: b.scope, monthly_limit: limit, monthlyLimit: limit };
    });
    const transactions = (txs.data || []).map((t) => ({
      id: t.id, type: t.type, amount: num(t.amount), category: t.category, description: t.description,
      date: dateOnly(t.date), recurrence: normalizeRecurrence(t.recurring || 'eenmalig'), note: t.note || '',
      scope: t.scope, btwRate: num(t.vat_rate), accountId: t.account_id || null,
      recurringId: ((localState && localState.transactions) || []).find((x) => x.id === t.id)?.recurringId || null
    }));
    const recurring = (recs.data || []).map((r) => ({
      id: r.id, name: r.name, amount: num(r.amount), type: r.type, category: r.category,
      frequency: normalizeRecurrence(r.frequency || 'maandelijks', 'maandelijks'), nextDate: dateOnly(r.next_date), scope: r.scope,
      active: r.active !== false, note: r.note || '',
      accountId: ((localState && localState.recurring) || []).find((x) => x.id === r.id)?.accountId || null
    }));
    const categories = rebuildCategories(transactions, recurring, budgets);
    const localNotes = (localState && localState.notes) || [];
    const state = normalize({
      demo: false,
      month: (localState && localState.month) || undefined,
      scope: (localState && localState.scope) || 'alles',
      settings: {
        taxReservePct: settings.data ? num(settings.data.tax_reserve_rate) : 35,
        defaultVatRate: settings.data ? num(settings.data.default_vat_rate) : 21,
        amountsIncludeBtw: localState && localState.settings ? localState.settings.amountsIncludeBtw !== false : true,
        syncAccountBalances: localState && localState.settings ? localState.settings.syncAccountBalances !== false : true,
        monthStartDay: localState && localState.settings ? localState.settings.monthStartDay || 1 : 1,
        theme: settings.data ? settings.data.theme : 'system',
        currency: settings.data ? settings.data.currency : 'EUR'
      },
      categories,
      budgets,
      accounts: (accs.data || []).map((a) => ({
        id: a.id, name: a.name, type: a.type, balance: num(a.balance), scope: a.scope,
        liability: a.type === 'schuld', notes: a.notes || ''
      })),
      transactions,
      recurring,
      goals: (goals.data || []).map((g) => ({
        id: g.id, title: g.title, target: num(g.target_amount), current: num(g.current_amount),
        deadline: dateOnly(g.target_date) || '', category: g.category || '', note: g.note || '',
        scope: g.scope, completed: !!g.completed
      })),
      notes: (notes.data || []).map((n) => {
        const prev = localNotes.find((x) => x.id === n.id);
        const tags = String(n.tag || '').split(',').map((t) => t.trim()).filter(Boolean);
        return {
          id: n.id, title: n.title, body: n.content || '', pinned: !!n.pinned, tags,
          scope: prev ? prev.scope : (/thp|zakelijk/i.test((n.tag || '') + ' ' + n.title) ? 'zakelijk' : 'prive'),
          createdAt: Date.parse(n.created_at) || Date.now(),
          updatedAt: Date.parse(n.updated_at) || Date.now()
        };
      }),
      salaries: (salaries.data || []).map((s) => ({
        id: s.id,
        employer: s.employer || '',
        scope: s.scope === 'zakelijk' ? 'zakelijk' : 'prive',
        payMonth: s.pay_month,
        payDate: dateOnly(s.pay_date),
        grossAmount: num(s.gross_amount),
        netAmount: num(s.net_amount),
        taxWithheld: num(s.tax_withheld),
        holidayAllowance: num(s.holiday_allowance),
        bonusAmount: num(s.bonus_amount),
        hoursWorked: s.hours_worked == null ? null : num(s.hours_worked),
        hourlyRate: s.hourly_rate == null ? null : num(s.hourly_rate),
        transactionId: s.transaction_id || null,
        note: s.note || '',
        createdAt: Date.parse(s.created_at) || Date.now(),
        updatedAt: Date.parse(s.updated_at) || Date.now()
      }))
    });
    if (settings.data && settings.data.theme && typeof window !== 'undefined' && window.thpTheme) {
      if (settings.data.theme === 'dark') window.thpTheme(true);
      else if (settings.data.theme === 'light') window.thpTheme(false);
    }
    pendingUpload = false;
    setStatus('cloud');
    return { state, empty: false };
  } catch (e) {
    setStatus('fout', e.message || 'Ophalen mislukt');
    return { state: null, empty: false, error: e.message };
  }
}

let pushTimer = 0;
export function schedulePush(state) {
  if (!user || pendingUpload) return;
  clearTimeout(pushTimer);
  pushTimer = setTimeout(() => { pushState(state); }, 700);
}

export function markPendingUpload(on) {
  pendingUpload = !!on;
  emit();
}
