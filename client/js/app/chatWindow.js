import { h, mount, icon } from '../dom.js';
import { api, uploadMedia } from '../api.js';
import { store, bus } from '../store.js';
import { avatar } from '../ui/avatar.js';
import { dayLabel, lastSeen, isOnline, fileSize } from '../ui/format.js';
import { poll } from '../ui/poll.js';
import { modal, confirmDialog, popMenu } from '../ui/modal.js';
import { toast, toastError } from '../ui/toast.js';
import { navigate } from '../router.js';
import { renderMessage } from './messageView.js';

const MAX = 25 * 1024 * 1024;
const PHONE = /(?:\+?\d[\d\s().-]{5,}\d)/g;
const hasPhone = (t) => [...t.matchAll(PHONE)].some((m) => m[0].replace(/\D/g, '').length >= 7);

/** Mount a one-to-one conversation. Returns a cleanup function. */
export function mountChat(container, convId) {
  const me = store.user.id;
  const S = { conv: null, msgs: [], temps: [], reply: null, file: null, sig: '', q: '', searching: false, busy: false };

  const msgsEl = h('div', { class: 'msgs', role: 'log', 'aria-live': 'polite' }, h('div', { class: 'center' }, h('span', { class: 'spinner' })));
  const headEl = h('div', { class: 'chat-head' });
  const searchBox = h('div', { class: 'chat-search hidden' });
  const stripEl = h('div');
  const input = h('textarea', { rows: 1, placeholder: 'Type a message', 'aria-label': 'Message' });
  const fileInput = h('input', { type: 'file', class: 'hidden' });
  const sendBtn = h('button', { class: 'send', 'aria-label': 'Send message', disabled: true }, icon('send', 20));
  const attachBtn = h('button', { class: 'icon-btn', 'aria-label': 'Attach a file', title: 'Attach a file (max 25 MB)', onclick: () => fileInput.click() }, icon('paperclip'));
  const composer = h('div', { class: 'composer' }, attachBtn, input, sendBtn, fileInput);
  mount(container, h('section', { class: 'chat' }, headEl, searchBox, msgsEl, stripEl, composer));

  /* ---------- header ---------- */
  function drawHead() {
    const u = S.conv.other_user;
    const online = isOnline(u.last_seen);
    const open = () => u.username && navigate(`/u/${u.username}`);
    const more = h('button', { class: 'icon-btn', 'aria-label': 'Chat options', onclick: () => popMenu(more, [
      { label: 'Search in chat', icon: 'search', onClick: toggleSearch },
      { label: 'Report user', icon: 'flag', onClick: report },
      { label: 'Archive chat', icon: 'archive', onClick: async () => { await api(`/conversations/${convId}/archive`, { method: 'POST' }); bus.emit('chats:changed'); navigate('/chats'); } },
      { label: 'Clear chat', icon: 'trash', danger: true, onClick: clearChat },
    ]) }, icon('more'));
    mount(headEl, h('button', { class: 'icon-btn back', 'aria-label': 'Back to chats', onclick: () => navigate('/chats') }, icon('back')),
      h('div', { class: 'row who', onclick: open, style: 'flex:1;min-width:0' }, avatar(u, { presence: true }),
        h('div', { class: 'grow' }, h('b', { class: 'truncate', style: 'display:block' }, u.name), h('div', { class: `sub${online ? ' on' : ''}` }, lastSeen(u.last_seen)))), more);
  }

  function toggleSearch() {
    S.searching = !S.searching;
    searchBox.classList.toggle('hidden', !S.searching);
    S.q = '';
    if (S.searching) {
      const q = h('input', { class: 'input', placeholder: 'Search messages', 'aria-label': 'Search messages' });
      q.oninput = () => { S.q = q.value.trim().toLowerCase(); S.sig = ''; draw(); };
      mount(searchBox, icon('search', 18), q, h('button', { class: 'icon-btn', 'aria-label': 'Close search', onclick: toggleSearch }, icon('x')));
      q.focus();
    } else { S.sig = ''; draw(); }
  }

  async function clearChat() {
    if (!(await confirmDialog({ title: 'Clear chat?', message: 'Existing messages will be removed from your view only.', confirmText: 'Clear chat', danger: true }))) return;
    try { await api(`/conversations/${convId}/clear`, { method: 'POST' }); await refresh(); bus.emit('chats:changed'); toast('Chat cleared'); } catch (e) { toastError(e); }
  }

  function report() {
    const reason = h('textarea', { class: 'textarea', maxlength: 2000, rows: 5, placeholder: 'Explain what happened…', 'aria-label': 'Reason for report' });
    const submit = h('button', { class: 'btn danger' }, 'Submit report');
    const close = modal({ title: `Report ${S.conv.other_user.name}`, body: h('div', {}, h('p', { class: 'muted small', style: 'margin-bottom:10px' }, 'Our moderation team will review your report. Include as much detail as you can.'), reason),
      actions: [h('button', { class: 'btn ghost', onclick: () => close() }, 'Cancel'), submit] });
    submit.onclick = async () => {
      if (!reason.value.trim()) return toast('Please explain the reason.', 'error');
      submit.disabled = true;
      try { const r = await api('/reports', { method: 'POST', body: { reported_user_id: S.conv.other_user.id, reason: reason.value } }); close(); toast(r.message); } catch (e) { submit.disabled = false; toastError(e); }
    };
  }

  /* ---------- messages ---------- */
  function draw(force) {
    const all = [...S.msgs, ...S.temps].filter((m) => !S.q || (m.content || '').toLowerCase().includes(S.q));
    const sig = all.map((m) => `${m.id}${m.deleted ? 'd' : ''}${m.read_by?.length}`).join('|') + S.q;
    if (sig === S.sig && !force) return;
    S.sig = sig;
    const stick = msgsEl.scrollTop + msgsEl.clientHeight >= msgsEl.scrollHeight - 100 || force;
    const nodes = [];
    let lastDay = '', lastSender = '';
    for (const m of all) {
      const day = dayLabel(m.created_at);
      if (day !== lastDay) { nodes.push(h('div', { class: 'day' }, day)); lastDay = day; lastSender = ''; }
      nodes.push(renderMessage(m, { me, otherName: S.conv.other_user.name, continued: lastSender === m.sender_id,
        onReply: setReply, onHide, onDeleteAll }));
      lastSender = m.sender_id;
    }
    mount(msgsEl, nodes.length ? nodes : h('div', { class: 'center' }, S.q ? 'No matching messages.' : 'No messages yet. Say hello!'));
    if (stick) msgsEl.scrollTop = msgsEl.scrollHeight;
  }

  async function refresh() {
    try { S.msgs = await api(`/conversations/${convId}/messages`); draw(); bus.emit('counts'); } catch (e) { if (e.status === 404) navigate('/chats'); }
  }
  const onHide = async (m) => { try { await api(`/messages/${m.id}/hide`, { method: 'POST' }); S.msgs = S.msgs.filter((x) => x.id !== m.id); draw(); } catch (e) { toastError(e); } };
  const onDeleteAll = async (m) => {
    if (!(await confirmDialog({ title: 'Delete for everyone?', message: 'This message will be removed for both of you.', confirmText: 'Delete', danger: true }))) return;
    try { await api(`/messages/${m.id}`, { method: 'DELETE' }); await refresh(); } catch (e) { toastError(e); }
  };

  /* ---------- composer ---------- */
  function drawStrip(error) {
    const parts = [];
    if (error) parts.push(h('div', { class: 'strip err' }, error));
    if (S.reply) parts.push(h('div', { class: 'strip' }, h('div', { class: 'bar' }), h('div', { class: 'grow' }, h('b', { class: 'small' }, S.reply.sender_id === me ? 'You' : S.conv.other_user.name), h('div', { class: 'truncate small muted' }, S.reply.content || `[${S.reply.media?.type || 'message'}]`)), h('button', { class: 'icon-btn', 'aria-label': 'Cancel reply', onclick: () => { S.reply = null; drawStrip(); } }, icon('x'))));
    if (S.file) parts.push(h('div', { class: 'strip' }, icon('file'), h('div', { class: 'grow truncate' }, S.file.name, h('span', { class: 'muted xs' }, ` · ${fileSize(S.file.size)}`)), h('button', { class: 'icon-btn', 'aria-label': 'Remove attachment', onclick: () => { S.file = null; drawStrip(); sync(); } }, icon('x'))));
    mount(stripEl, parts);
  }
  const setReply = (m) => { S.reply = m; drawStrip(); input.focus(); };
  const sync = () => { sendBtn.disabled = !input.value.trim() && !S.file; input.style.height = 'auto'; input.style.height = `${Math.min(input.scrollHeight, 140)}px`; };

  fileInput.onchange = () => {
    const f = fileInput.files[0];
    fileInput.value = '';
    if (!f) return;
    if (f.size > MAX) return drawStrip('Files cannot be larger than 25 MB.');
    S.file = f; drawStrip(); sync();
  };
  input.oninput = sync;
  input.onkeydown = (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } };
  sendBtn.onclick = send;

  async function send() {
    const text = input.value.trim();
    const file = S.file;
    if ((!text && !file) || S.busy) return;
    if (hasPhone(text)) return drawStrip('Not sent: phone numbers are not allowed in messages.');
    const reply = S.reply;
    const temp = { id: `tmp-${Date.now()}`, sender_id: me, content: text || null, created_at: new Date().toISOString(), read_by: [me], pending: true,
      media: file ? { type: file.type.startsWith('image/') ? 'image' : file.type.startsWith('audio/') ? 'audio' : file.type.startsWith('video/') ? 'video' : 'document', name: file.name, size: file.size, local: URL.createObjectURL(file) } : null,
      reply: reply ? { sender_id: reply.sender_id, content: reply.content || '' } : null };
    S.temps.push(temp); S.reply = null; S.file = null; input.value = ''; drawStrip(); sync(); draw(true);
    S.busy = true;
    try {
      const media = file ? await uploadMedia(file, { scope: 'chat', conversation_id: convId }) : null;
      await api(`/conversations/${convId}/messages`, { method: 'POST', body: { content: text, reply_to: reply?.id, media_id: media?.id } });
      S.temps = S.temps.filter((t) => t !== temp);
      await refresh(); draw(true); bus.emit('chats:changed');
    } catch (e) {
      S.temps = S.temps.filter((t) => t !== temp);
      input.value = text; S.file = file; draw(true); drawStrip(e.message); sync();
    } finally { S.busy = false; if (temp.media?.local) setTimeout(() => URL.revokeObjectURL(temp.media.local), 5000); }
  }

  /* ---------- boot ---------- */
  let stop = () => {};
  api(`/conversations/${convId}`).then((conv) => {
    S.conv = conv; drawHead(); drawStrip();
    stop = poll(async () => { await refresh(); }, 4000);
    input.focus();
  }).catch(() => navigate('/chats'));
  return () => stop();
}
