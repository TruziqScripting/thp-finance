export const MONTHS = ['januari','februari','maart','april','mei','juni','juli','augustus','september','oktober','november','december'];
export const MONTHS_SHORT = ['jan','feb','mrt','apr','mei','jun','jul','aug','sep','okt','nov','dec'];

let displayCurrency = 'EUR';

export function setDisplayCurrency(code) {
  displayCurrency = code || 'EUR';
}

export function euro(n, digits = 2) {
  const v = Number(n) || 0;
  return new Intl.NumberFormat('nl-NL', {
    style: 'currency',
    currency: displayCurrency,
    minimumFractionDigits: digits,
    maximumFractionDigits: digits
  }).format(v);
}

export function euroSigned(n, type) {
  const abs = euro(Math.abs(Number(n) || 0));
  if (type === 'inkomst') return '+ ' + abs;
  if (type === 'uitgave') return '− ' + abs;
  const v = Number(n) || 0;
  return (v > 0 ? '+ ' : v < 0 ? '− ' : '') + euro(Math.abs(v));
}

export function parseAmount(raw) {
  if (typeof raw === 'number') return Number.isFinite(raw) ? Math.round(raw * 100) / 100 : NaN;
  let s = String(raw || '').trim().replace(/\s/g, '').replace('€', '');
  if (!s) return NaN;
  if (s.includes(',') && s.includes('.')) s = s.replace(/\./g, '').replace(',', '.');
  else if (s.includes(',')) s = s.replace(',', '.');
  const n = Number(s);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : NaN;
}

export function monthKey(d = new Date()) {
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
}

export function parseMonth(key) {
  const [y, m] = String(key || monthKey()).split('-').map(Number);
  return { year: y, month: (m || 1) - 1 };
}

export function shiftMonth(key, delta) {
  const { year, month } = parseMonth(key);
  const d = new Date(year, month + delta, 1);
  return monthKey(d);
}

export function monthLabel(key) {
  const { year, month } = parseMonth(key);
  return MONTHS[month] + ' ' + year;
}

export function quarterOf(key) {
  const { year, month } = parseMonth(key);
  return { year, quarter: Math.floor(month / 3) + 1 };
}

export function quarterLabel(year, quarter) {
  return 'Q' + quarter + ' ' + year;
}

export function shiftQuarter(year, quarter, delta) {
  const idx = (Number(year) * 4 + (Number(quarter) - 1)) + Number(delta || 0);
  return { year: Math.floor(idx / 4), quarter: (idx % 4 + 4) % 4 + 1 };
}

export function quarterMonths(year, quarter) {
  const start = (Number(quarter) - 1) * 3 + 1;
  return [0, 1, 2].map((i) => year + '-' + String(start + i).padStart(2, '0'));
}

export function isoDate(d) {
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

export function parseISO(s) {
  const [y, m, d] = String(s || '').split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function formatDate(s) {
  if (!s) return '';
  const d = parseISO(s);
  return d.getDate() + ' ' + MONTHS_SHORT[d.getMonth()] + ' ' + d.getFullYear();
}

export function formatStamp(ts) {
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('nl-NL', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export function uid() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = Math.random() * 16 | 0;
    return (c === 'x' ? r : (r & 0x3 | 0x8)).toString(16);
  });
}

export function isUuid(id) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(id || ''));
}

export function clamp(n, a, b) {
  return Math.min(b, Math.max(a, n));
}

export function pct(part, whole) {
  if (!whole) return 0;
  return Math.round((part / whole) * 100);
}
