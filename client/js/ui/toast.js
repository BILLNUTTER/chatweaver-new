import { h } from '../dom.js';

export function toast(message, type = 'info') {
  const el = h('div', { class: `toast ${type === 'error' ? 'error' : ''}`, role: 'status' }, message);
  document.getElementById('toasts').append(el);
  setTimeout(() => el.remove(), type === 'error' ? 5000 : 3000);
}
export const toastError = (err) => toast(err?.message || 'Something went wrong.', 'error');
