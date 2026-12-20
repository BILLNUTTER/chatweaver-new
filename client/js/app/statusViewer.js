import { h, icon } from '../dom.js';
import { api, mediaUrl } from '../api.js';
import { avatar } from '../ui/avatar.js';
import { hhmm } from '../ui/format.js';

const DURATION = 5000;

/** Full-screen story viewer. `statuses` are shown oldest first. */
export function openViewer({ user, statuses, own, onDelete, onSeen }) {
  let i = 0, elapsed = 0, paused = false, timer = null, ready = false;
  const bars = h('div', { class: 'bars' }, statuses.map(() => h('span', {}, h('i'))));
  const body = h('div', { class: 'viewer-body' });
  const del = own ? h('button', { class: 'icon-btn', style: 'color:#fff', 'aria-label': 'Delete update', onclick: async () => { paused = true; await onDelete(statuses[i]); close(); } }, icon('trash')) : null;
  const when = h('div', { class: 'xs', style: 'opacity:.7' });
  const frame = h('div', { class: 'viewer-frame' },
    h('div', { class: 'viewer-top' }, bars, h('div', { class: 'row' }, avatar(user, { size: 36 }), h('div', { class: 'grow' }, h('b', {}, own ? 'My updates' : user.name), when), del,
      h('button', { class: 'icon-btn', style: 'color:#fff', 'aria-label': 'Close', onclick: () => close() }, icon('x')))),
    body,
    h('div', { class: 'viewer-tap' }, h('div', { onclick: () => go(-1) }), h('div', { onclick: () => go(1) })));
  const root = h('div', { class: 'viewer', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Status viewer' }, frame);
  frame.addEventListener('pointerdown', () => (paused = true));
  frame.addEventListener('pointerup', () => (paused = false));
  frame.addEventListener('pointerleave', () => (paused = false));
  const onKey = (e) => { if (e.key === 'Escape') close(); if (e.key === 'ArrowRight') go(1); if (e.key === 'ArrowLeft') go(-1); };
  document.addEventListener('keydown', onKey);
  document.body.append(root);

  function close() { clearInterval(timer); document.removeEventListener('keydown', onKey); root.remove(); }
  function go(d) {
    const n = i + d;
    if (n >= statuses.length) return close();
    if (n < 0) return;
    show(n);
  }
  function paint() {
    [...bars.children].forEach((b, k) => { b.firstChild.style.width = k < i ? '100%' : k === i ? `${Math.min(100, (elapsed / DURATION) * 100)}%` : '0'; });
  }
  async function show(n) {
    i = n; elapsed = 0; ready = false; paint();
    const s = statuses[i];
    when.textContent = hhmm(s.created_at);
    if (!own) { api(`/statuses/${s.id}/view`, { method: 'POST' }).then(() => onSeen?.(s)).catch(() => {}); }
    if (s.type === 'text') { body.replaceChildren(s.text); ready = true; return; }
    body.replaceChildren(h('span', { class: 'spinner' }));
    try {
      const url = await mediaUrl(s.media_url.split('/').at(-1));
      if (statuses[i] !== s) return;
      if (s.type === 'image') { const img = h('img', { src: url, alt: 'Status' }); img.onload = () => (ready = true); body.replaceChildren(img); }
      else { const a = h('audio', { src: url, controls: true, autoplay: true }); a.onended = () => go(1); a.onplaying = () => (paused = false); body.replaceChildren(h('div', {}, icon('mic', 56), h('div', { style: 'font-size:18px;margin:14px 0' }, 'Audio update'), a)); ready = 'audio'; }
    } catch { body.replaceChildren(h('p', { style: 'font-size:16px' }, 'This update could not be loaded.')); ready = true; }
  }
  timer = setInterval(() => {
    if (!ready || paused || ready === 'audio') return;
    elapsed += 50; paint();
    if (elapsed >= DURATION) go(1);
  }, 50);
  show(0);
}
