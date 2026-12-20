import { h, mount, icon } from '../dom.js';
import { api } from '../api.js';
import { bus } from '../store.js';
import { avatar } from '../ui/avatar.js';
import { toast, toastError } from '../ui/toast.js';
import { navigate } from '../router.js';

/** People: discover users, manage contacts and friend requests. */
export function mountPeople(container) {
  const S = { tab: 'discover', q: '', data: { discover: [], contacts: [], requests: [] } };
  const list = h('div', { class: 'card list-card' });
  const seg = h('div', { class: 'seg', role: 'tablist' });
  const search = h('input', { class: 'input', placeholder: 'Search by name or username', 'aria-label': 'Search people' });
  mount(container, h('div', { class: 'page' }, h('div', { class: 'page-inner' },
    h('div', { class: 'page-title' }, h('h1', {}, 'People')),
    seg, h('div', { class: 'search', style: 'margin:0 0 14px' }, icon('search', 18), search), list)));

  let timer;
  search.oninput = () => { S.q = search.value.trim(); clearTimeout(timer); timer = setTimeout(load, 250); };

  async function load() {
    try {
      const [contacts, requests] = await Promise.all([api('/contacts'), api('/friend-requests')]);
      S.data.contacts = contacts; S.data.requests = requests;
      if (S.tab === 'discover') S.data.discover = await api(`/users?q=${encodeURIComponent(S.q)}`);
      draw();
    } catch (e) { mount(list, h('div', { class: 'center' }, e.message)); }
  }

  const run = async (fn, okMsg) => { try { const r = await fn(); if (okMsg) toast(okMsg(r)); await load(); bus.emit('counts'); } catch (e) { toastError(e); } };

  function actions(u) {
    const rel = u.relationship || (S.tab === 'contacts' ? 'contact' : S.tab === 'requests' ? 'incoming' : 'none');
    const msg = h('button', { class: 'btn sm', onclick: async () => { try { const c = await api('/conversations', { method: 'POST', body: { user_id: u.id } }); navigate(`/chats/${c.id}`); } catch (e) { toastError(e); } } }, icon('chat', 16), 'Message');
    if (rel === 'contact') return [msg, h('button', { class: 'icon-btn', title: 'Remove contact', 'aria-label': 'Remove contact', onclick: () => run(() => api(`/friend-requests/${u.id}`, { method: 'DELETE' }), () => 'Contact removed') }, icon('trash', 18))];
    if (rel === 'incoming') return [h('button', { class: 'btn sm', onclick: () => run(() => api(`/friend-requests/${u.id}/accept`, { method: 'POST' }), () => `You and ${u.name} are now contacts`) }, 'Accept'),
      h('button', { class: 'btn sm ghost', onclick: () => run(() => api(`/friend-requests/${u.id}`, { method: 'DELETE' })) }, 'Decline')];
    if (rel === 'sent') return [h('button', { class: 'btn sm ghost', onclick: () => run(() => api(`/friend-requests/${u.id}`, { method: 'DELETE' }), () => 'Request cancelled') }, 'Cancel request')];
    return [h('button', { class: 'btn sm', onclick: () => run(() => api(`/friend-requests/${u.id}`, { method: 'POST' }), (r) => (r.status === 'accepted' ? 'You are now contacts' : 'Request sent')) }, icon('plus', 16), 'Add')];
  }

  function draw() {
    mount(seg, [['discover', 'Discover'], ['contacts', `Contacts (${S.data.contacts.length})`], ['requests', 'Requests']].map(([k, label]) =>
      h('button', { class: S.tab === k ? 'on' : '', role: 'tab', onclick: () => { S.tab = k; draw(); if (k === 'discover') load(); } }, label,
        k === 'requests' && S.data.requests.length ? h('span', { class: 'badge', style: 'margin-left:6px' }, S.data.requests.length) : null)));
    search.parentElement.classList.toggle('hidden', S.tab === 'requests');
    const q = S.q.toLowerCase();
    const rows = (S.tab === 'discover' ? S.data.discover : S.data[S.tab]).filter((u) => S.tab === 'discover' || !q || `${u.name} ${u.username}`.toLowerCase().includes(q));
    const empty = { discover: 'No people found.', contacts: 'No contacts yet. Use Discover to add people.', requests: 'No pending requests.' }[S.tab];
    mount(list, rows.length ? rows.map((u) => h('div', { class: 'person' },
      h('a', { href: `/u/${u.username}`, 'data-link': true, style: 'display:flex;gap:12px;align-items:center;flex:1;min-width:0;color:inherit;text-decoration:none' },
        avatar(u, { presence: true }), h('div', { class: 'grow' }, h('b', { class: 'truncate', style: 'display:block' }, u.name), h('span', { class: 'muted small' }, `@${u.username}`))),
      h('div', { class: 'row' }, actions(u)))) : h('div', { class: 'center' }, empty));
  }

  draw(); load();
  return () => clearTimeout(timer);
}
