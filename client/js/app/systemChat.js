import { h, mount, icon } from '../dom.js';
import { api } from '../api.js';
import { bus } from '../store.js';
import { avatar } from '../ui/avatar.js';
import { fullDate } from '../ui/format.js';
import { navigate } from '../router.js';

/** Read-only thread of official messages from ChatWeaver administrators. */
export function mountSystemChat(container, threadId) {
  const body = h('div', { class: 'msgs' }, h('div', { class: 'center' }, h('span', { class: 'spinner' })));
  mount(container, h('section', { class: 'chat' },
    h('div', { class: 'chat-head' }, h('button', { class: 'icon-btn back', 'aria-label': 'Back', onclick: () => navigate('/chats') }, icon('back')),
      avatar({ name: 'ChatWeaver' }, { system: true }), h('div', {}, h('b', {}, 'ChatWeaver'), h('div', { class: 'sub' }, 'Official messages'))),
    body, h('div', { class: 'strip muted', style: 'justify-content:center' }, 'Only ChatWeaver can send messages in this conversation.')));
  api(`/system-chats/${threadId}/messages`).then((msgs) => {
    mount(body, msgs.length ? msgs.map((m) => h('div', { class: 'msg' }, h('div', { class: 'bubble' }, h('b', {}, m.title), h('div', { class: 'text', style: 'margin-top:4px' }, m.content), h('div', { class: 'foot' }, fullDate(m.created_at))))) : h('div', { class: 'center' }, 'No messages.'));
    body.scrollTop = body.scrollHeight;
    bus.emit('counts'); bus.emit('chats:changed');
  }).catch((e) => mount(body, h('div', { class: 'center' }, e.message)));
  return () => {};
}
