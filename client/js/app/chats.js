import { h, mount, icon } from '../dom.js';
import { api } from '../api.js';
import { bus } from '../store.js';
import { avatar } from '../ui/avatar.js';
import { listTime } from '../ui/format.js';
import { popMenu, confirmDialog } from '../ui/modal.js';
import { toastError } from '../ui/toast.js';
import { navigate } from '../router.js';
import { poll } from '../ui/poll.js';

/** The conversation list shown in the left pane. */
export function createChatList() {
  const S = { chats: [], system: [], archived: false, q: '', active: null, loaded: false };
  const list = h('div', { class: 'scroll' });
  const title = h('h2', {}, 'Chats');
  const search = h('input', { class: 'input', placeholder: 'Search conversations', 'aria-label': 'Search conversations' });
  const archiveBtn = h('button', { class: 'icon-btn', title: 'Archived chats', 'aria-label': 'Archived chats', onclick: () => { S.archived = !S.archived; S.loaded = false; load(); } }, icon('archive'));
  const el = h('div', { class: 'list-inner', style: 'display:flex;flex-direction:column;height:100%;min-height:0' },
    h('div', { class: 'pane-head' }, h('div', { class: 'row' }, h('div', { class: 'grow' }, title), archiveBtn,
      h('a', { class: 'icon-btn', href: '/people', 'data-link': true, title: 'Find people', 'aria-label': 'Find people' }, icon('plus'))),
      h('div', { class: 'search' }, icon('search', 18), search)), list);
  search.oninput = () => { S.q = search.value.trim().toLowerCase(); draw(); };

  async function load() {
    try {
      const [chats, system] = await Promise.all([api(`/conversations?archived=${S.archived}`), S.archived ? [] : api('/system-chats')]);
      S.chats = chats; S.system = system; S.loaded = true;
      draw();
    } catch (e) { if (!S.loaded) mount(list, h('div', { class: 'center' }, e.message)); }
  }

  function row(c) {
    const more = h('button', { class: 'icon-btn more', 'aria-label': 'Chat options', onclick: (e) => {
      e.preventDefault(); e.stopPropagation();
      popMenu(more, [
        { label: S.archived ? 'Unarchive' : 'Archive', icon: 'archive', onClick: () => act(`/conversations/${c.id}/${S.archived ? 'unarchive' : 'archive'}`, 'POST') },
        !S.archived && { label: 'Mark as unread', icon: 'chat', onClick: () => act(`/conversations/${c.id}/unread`, 'POST') },
        { label: 'Delete chat', icon: 'trash', danger: true, onClick: async () => { if (await confirmDialog({ title: 'Delete chat?', message: 'This removes the conversation from your list only. The other person keeps their copy.', confirmText: 'Delete', danger: true })) act(`/conversations/${c.id}`, 'DELETE', c.id === S.active); } },
      ]);
    } }, icon('more', 18));
    const unread = c.unread_count || (c.marked_unread ? 1 : 0);
    return h('a', { class: `item${S.active === c.id ? ' on' : ''}`, href: `/chats/${c.id}`, 'data-link': true },
      avatar(c.other_user, { presence: true }),
      h('div', { class: 'grow' }, h('div', { class: 'meta' }, h('span', { class: 'name truncate' }, c.other_user.name), h('span', { class: 'time' }, listTime(c.last_message_at))),
        h('div', { class: 'preview' }, h('span', { class: 'truncate' }, c.last_message || ''), unread ? h('span', { class: 'badge' }, c.unread_count || '') : null)), more);
  }

  async function act(path, method, leave) {
    try { await api(path, { method }); if (leave) navigate('/chats'); await load(); bus.emit('counts'); } catch (e) { toastError(e); }
  }

  function draw() {
    title.textContent = S.archived ? 'Archived' : 'Chats';
    archiveBtn.style.color = S.archived ? 'var(--brand)' : '';
    const match = (c) => !S.q || `${c.other_user.name} ${c.other_user.username} ${c.last_message || ''}`.toLowerCase().includes(S.q);
    const chats = S.chats.filter(match);
    const system = S.system.filter(() => !S.q || 'chatweaver system'.includes(S.q));
    const nodes = [
      ...system.map((t) => h('a', { class: `item${S.active === t.id ? ' on' : ''}`, href: `/system/${t.id}`, 'data-link': true },
        avatar({ name: 'ChatWeaver' }, { system: true }),
        h('div', { class: 'grow' }, h('div', { class: 'meta' }, h('span', { class: 'name' }, 'ChatWeaver'), h('span', { class: 'time' }, listTime(t.last_message_at))),
          h('div', { class: 'preview' }, h('span', { class: 'truncate' }, t.last_message), t.unread_count ? h('span', { class: 'badge' }, t.unread_count) : null)))),
      ...chats.map(row),
    ];
    mount(list, nodes.length ? nodes : h('div', { class: 'center' },
      S.q ? 'No conversations match your search.' : S.archived ? 'No archived chats.' : h('div', {}, h('p', {}, 'No conversations yet.'), h('p', { style: 'margin-top:12px' }, h('a', { class: 'btn sm', href: '/people', 'data-link': true }, 'Find people')))));
  }

  let stopPoll = null;
  bus.on('chats:changed', () => stopPoll && load());
  return {
    el,
    start() { if (!stopPoll) { mount(list, [1, 2, 3, 4].map(() => h('div', { class: 'skeleton' }))); stopPoll = poll(load, 8000); } },
    stop() { stopPoll?.(); stopPoll = null; },
    setActive(id) { S.active = id || null; if (S.loaded) draw(); },
  };
}
