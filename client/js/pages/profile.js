import { h, mount, icon } from '../dom.js';
import { api } from '../api.js';
import { store } from '../store.js';
import { avatar } from '../ui/avatar.js';
import { isOnline } from '../ui/format.js';
import { toast, toastError } from '../ui/toast.js';
import { navigate } from '../router.js';

/** Public profile page at /u/:username. */
export async function renderProfile(root, username) {
  mount(root, h('div', { class: 'center', style: 'height:100%' }, h('span', { class: 'spinner' })));
  let p;
  try { p = await api(`/users/by-username/${encodeURIComponent(username)}`); } catch (e) {
    return mount(root, h('div', { class: 'public' }, h('div', { class: 'page-inner' }, h('div', { class: 'card center' }, icon('user', 32), h('h2', { style: 'margin:10px 0' }, 'Profile unavailable'), h('p', {}, e.message), h('p', { style: 'margin-top:14px' }, h('a', { class: 'btn', href: '/', 'data-link': true }, 'Go to ChatWeaver'))))));
  }
  document.title = `${p.name} on ChatWeaver`;
  const actions = h('div', { class: 'row', style: 'margin-top:18px;flex-wrap:wrap' });
  const draw = () => {
    const rel = p.relationship;
    const act = (label, fn, ghost) => h('button', { class: `btn${ghost ? ' ghost' : ''}`, onclick: async (e) => { e.target.disabled = true; try { await fn(); } catch (err) { toastError(err); } e.target.disabled = false; } }, label);
    const refresh = async () => { p = await api(`/users/by-username/${encodeURIComponent(username)}`); draw(); };
    mount(actions, rel === 'anonymous' ? h('a', { class: 'btn', href: '/', 'data-link': true }, 'Sign in to connect')
      : rel === 'self' ? h('a', { class: 'btn ghost', href: '/settings', 'data-link': true }, 'Edit profile')
      : rel === 'contact' ? act('Message', async () => { const c = await api('/conversations', { method: 'POST', body: { user_id: p.id } }); navigate(`/chats/${c.id}`); })
      : rel === 'sent' ? h('span', { class: 'pill' }, 'Request sent')
      : rel === 'incoming' ? act('Accept request', async () => { await api(`/friend-requests/${p.id}/accept`, { method: 'POST' }); toast('You are now contacts'); await refresh(); })
      : act('Add contact', async () => { await api(`/friend-requests/${p.id}`, { method: 'POST' }); toast('Request sent'); await refresh(); }));
  };
  draw();
  mount(root, h('div', { class: 'public' }, h('div', { style: 'max-width:640px;margin:0 auto' },
    h('a', { href: '/', 'data-link': true, class: 'row small', style: 'margin-bottom:12px' }, icon('back', 18), store.user ? 'Back to ChatWeaver' : 'ChatWeaver'),
    h('article', { class: 'card', style: 'overflow:hidden' }, h('div', { class: 'profile-hero' }),
      h('div', { class: 'profile-body' }, avatar(p, { size: 88 }),
        h('h1', { style: 'margin-top:10px;font-size:26px' }, p.name), h('p', { class: 'muted' }, `@${p.username}`),
        h('p', { class: 'small', style: 'margin-top:6px;color:var(--' + (isOnline(p.last_seen) ? 'ok' : 'muted') + ')' }, isOnline(p.last_seen) ? 'Online now' : 'Last seen recently'),
        p.status ? h('div', { class: 'card', style: 'margin-top:16px;padding:14px;background:var(--surface-2)' }, h('div', { class: 'xs muted', style: 'font-weight:700;letter-spacing:.06em' }, 'ABOUT'), h('p', { style: 'margin-top:4px;white-space:pre-wrap' }, p.status)) : null,
        h('p', { class: 'xs muted', style: 'margin-top:14px' }, `Joined ${new Date(p.created_at).toLocaleDateString([], { month: 'long', year: 'numeric' })}`), actions)))));
}
