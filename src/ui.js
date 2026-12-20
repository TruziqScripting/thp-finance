export function toast(text) {
  const t = document.getElementById('toast');
  if (!t) return;
  t.textContent = text;
  t.classList.add('show');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => t.classList.remove('show'), 2400);
}

function openDialog(o, kind) {
  if (typeof o === 'string') o = { message: o };
  o = o || {};
  return new Promise((res) => {
    const last = document.activeElement;
    const d = document.createElement('dialog');
    let done = false;
    d.className = 'thp-dialog';
    d.innerHTML = '<form class="thp-dialog__box" method="dialog">' +
      (o.eyebrow ? '<p class="thp-dialog__eyebrow"></p>' : '') +
      '<h2 class="thp-dialog__title"></h2><p class="thp-dialog__body"></p>' +
      (kind === 'prompt' ? '<input class="thp-dialog__input" autocomplete="off">' : '') +
      '<div class="thp-dialog__acts">' +
      (kind === 'alert' ? '' : '<button type="button" class="thp-dialog__btn" data-dlg="cancel"></button>') +
      '<button type="submit" class="thp-dialog__btn thp-dialog__btn--' + (o.danger ? 'danger' : 'primary') + '" data-dlg="ok"></button></div></form>';
    const q = (s) => d.querySelector(s);
    const inp = q('.thp-dialog__input');
    if (o.eyebrow) q('.thp-dialog__eyebrow').textContent = o.eyebrow;
    q('.thp-dialog__title').textContent = o.title || '';
    if (!o.title) q('.thp-dialog__title').hidden = true;
    q('.thp-dialog__body').textContent = o.message || '';
    if (!o.message) q('.thp-dialog__body').hidden = true;
    if (q('[data-dlg=cancel]')) q('[data-dlg=cancel]').textContent = o.cancel || 'Annuleren';
    q('[data-dlg=ok]').textContent = o.confirm || 'OK';
    if (inp) {
      inp.type = o.type || 'text';
      inp.value = o.value || '';
      inp.placeholder = o.placeholder || '';
    }
    const no = kind === 'prompt' ? null : kind === 'alert' ? true : false;
    function fin(v) {
      if (done) return;
      done = true;
      try { if (d.open) d.close(); } catch (e) {}
      d.remove();
      if (last && last.focus) try { last.focus({ preventScroll: true }); } catch (e) {}
      res(v);
    }
    q('form').addEventListener('submit', (e) => { e.preventDefault(); fin(kind === 'prompt' ? inp.value : true); });
    d.addEventListener('cancel', (e) => { e.preventDefault(); fin(no); });
    d.addEventListener('click', (e) => {
      if (e.target === d) return fin(no);
      if (e.target.closest && e.target.closest('[data-dlg=cancel]')) fin(no);
    });
    document.body.appendChild(d);
    if (d.showModal) d.showModal(); else d.setAttribute('open', '');
    (inp || q('[data-dlg=cancel]') || q('[data-dlg=ok]')).focus();
  });
}

export const ui = {
  confirm: (o) => openDialog(o, 'confirm'),
  alert: (o) => openDialog(o, 'alert'),
  prompt: (o) => openDialog(o, 'prompt'),
  toast
};

let sheetScrollY = 0;
let sheetLocked = false;
let sheetCloseTimer = 0;

function lockSheetScroll() {
  if (sheetLocked) return;
  sheetLocked = true;
  sheetScrollY = window.scrollY || window.pageYOffset || document.documentElement.scrollTop || 0;
  document.documentElement.classList.add('sheet-open');
  document.body.classList.add('sheet-open');
  document.body.style.top = '-' + sheetScrollY + 'px';
}

function unlockSheetScroll() {
  if (!sheetLocked && !document.documentElement.classList.contains('sheet-open')) return;
  sheetLocked = false;
  document.documentElement.classList.remove('sheet-open');
  document.body.classList.remove('sheet-open');
  document.body.style.top = '';
  window.scrollTo(0, sheetScrollY);
}

function preventSheetWrapScroll(e) {
  if (!e.target.closest || !e.target.closest('.sheet')) e.preventDefault();
}

export function openSheet(html) {
  clearTimeout(sheetCloseTimer);
  const prev = document.getElementById('sheetWrap');
  if (prev) prev.remove();
  lockSheetScroll();
  const wrap = document.createElement('div');
  wrap.className = 'sheet-wrap';
  wrap.id = 'sheetWrap';
  wrap.innerHTML = '<div class="sheet" role="dialog" aria-modal="true">' + html + '</div>';
  wrap.addEventListener('click', (e) => { if (e.target === wrap) closeSheet(); });
  wrap.addEventListener('touchmove', preventSheetWrapScroll, { passive: false });
  document.body.appendChild(wrap);
  requestAnimationFrame(() => requestAnimationFrame(() => wrap.classList.add('open')));
  const first = wrap.querySelector('input,select,textarea,button');
  if (first) setTimeout(() => first.focus(), 40);
  return wrap;
}

export function closeSheet() {
  const wrap = document.getElementById('sheetWrap');
  if (!wrap) {
    unlockSheetScroll();
    return;
  }
  wrap.classList.remove('open');
  clearTimeout(sheetCloseTimer);
  sheetCloseTimer = setTimeout(() => {
    if (wrap.isConnected) wrap.remove();
    if (!document.getElementById('sheetWrap')) unlockSheetScroll();
  }, 280);
}
