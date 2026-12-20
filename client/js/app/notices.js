import { h, mount, icon } from '../dom.js';
import { api } from '../api.js';
import { bus } from '../store.js';
import { fullDate } from '../ui/format.js';
import { toast, toastError } from '../ui/toast.js';
import { poll } from '../ui/poll.js';

/** Official notifications (updates and warnings) from administrators. */
export function mountNotices(container) {
  const list = h('div', {});
  mount(container, h('div', { class: 'page' }, h('div', { class: 'page-inner' },
    h('div', { class: 'page-title' }, h('div', {}, h('h1', {}, 'Notices'), h('p', { class: 'muted small' }, 'Official updates from the ChatWeaver team. Read notices disappear after two hours.'))), list)));

  async function load() {
    try {
      const items = await api('/notifications');
      mount(list, items.length ? items.map(card) : h('div', { class: 'card center' }, icon('bell', 28), h('p', { style: 'margin-top:8px' }, "You're all caught up.")));
    } catch (e) { mount(list, h('div', { class: 'center' }, e.message)); }
  }

  function card(n) {
    const box = h('div', { class: `card notice ${n.type}${n.read ? '' : ' unread'}` },
      h('div', { class: 'row' }, h('span', { class: `pill ${n.type}` }, n.type === 'warning' ? 'Warning' : 'Update'), !n.read ? h('span', { class: 'badge' }, 'New') : null, h('span', { class: 'grow' }), h('span', { class: 'xs muted' }, fullDate(n.created_at))),
      h('h3', { style: 'margin:8px 0 4px' }, n.title), h('p', { style: 'white-space:pre-wrap' }, n.content));
    if (n.reply) box.append(h('div', { class: 'reply' }, h('b', { class: 'xs muted' }, 'Your reply'), h('div', {}, n.reply.content)));
    else if (n.allow_replies) {
      const ta = h('textarea', { class: 'textarea', rows: 2, maxlength: 2000, placeholder: 'Reply privately to the admin team…', style: 'min-height:60px;margin-top:10px' });
      const btn = h('button', { class: 'btn sm', style: 'margin-top:8px', onclick: async () => {
        if (!ta.value.trim()) return;
        btn.disabled = true;
        try { await api(`/notifications/${n.id}/reply`, { method: 'POST', body: { content: ta.value } }); toast('Reply sent'); load(); bus.emit('counts'); } catch (e) { btn.disabled = false; toastError(e); }
      } }, icon('send', 16), 'Send reply');
      box.append(ta, btn, h('p', { class: 'hint', style: 'margin-top:6px' }, 'Only you and the administrators can see your reply. You can reply once.'));
    }
    if (!n.read) box.append(h('button', { class: 'btn sm ghost', style: 'margin-top:10px', onclick: async () => { try { await api(`/notifications/${n.id}/read`, { method: 'PATCH' }); load(); bus.emit('counts'); } catch (e) { toastError(e); } } }, icon('check', 16), 'Mark as read'));
    return box;
  }
  return poll(load, 30000);
}
