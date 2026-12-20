import { h, icon } from '../dom.js';

/** Open a modal. `body` is a node; `actions` is an array of nodes for the footer. Returns close(). */
export function modal({ title, body, actions = [], onClose, wide }) {
  const close = () => { overlay.remove(); document.removeEventListener('keydown', onKey); onClose?.(); };
  const onKey = (e) => e.key === 'Escape' && close();
  const overlay = h('div', { class: 'overlay', onmousedown: (e) => e.target === overlay && close() },
    h('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': title, style: wide ? 'max-width:640px' : '' },
      h('div', { class: 'modal-head' }, h('h2', {}, title), h('button', { class: 'icon-btn', 'aria-label': 'Close', onclick: close }, icon('x'))),
      h('div', { class: 'modal-body' }, body),
      actions.length ? h('div', { class: 'modal-foot' }, actions) : null));
  document.addEventListener('keydown', onKey);
  document.body.append(overlay);
  return close;
}

export function confirmDialog({ title, message, confirmText = 'Confirm', danger = false }) {
  return new Promise((resolve) => {
    let done = false;
    const finish = (v) => { if (!done) { done = true; resolve(v); } close(); };
    const close = modal({
      title, body: h('p', { class: 'muted', style: 'padding-bottom:6px' }, message), onClose: () => finish(false),
      actions: [h('button', { class: 'btn ghost', onclick: () => finish(false) }, 'Cancel'), h('button', { class: `btn ${danger ? 'danger' : ''}`, onclick: () => finish(true) }, confirmText)],
    });
  });
}

/** Small popup menu anchored to an element. items: [{label, icon, danger, onClick}] */
export function popMenu(anchor, items) {
  document.querySelectorAll('.menu').forEach((m) => m.remove());
  const rect = anchor.getBoundingClientRect();
  const menu = h('div', { class: 'menu', role: 'menu' }, items.filter(Boolean).map((it) =>
    h('button', { class: it.danger ? 'danger' : '', role: 'menuitem', onclick: () => { menu.remove(); it.onClick(); } }, it.icon ? icon(it.icon, 18) : null, it.label)));
  document.body.append(menu);
  const w = menu.offsetWidth, hh = menu.offsetHeight;
  menu.style.left = `${Math.max(8, Math.min(rect.right - w, innerWidth - w - 8))}px`;
  menu.style.top = `${rect.bottom + hh + 8 > innerHeight ? Math.max(8, rect.top - hh - 4) : rect.bottom + 4}px`;
  const off = (e) => { if (!menu.contains(e.target)) { menu.remove(); document.removeEventListener('pointerdown', off, true); } };
  setTimeout(() => document.addEventListener('pointerdown', off, true));
}
