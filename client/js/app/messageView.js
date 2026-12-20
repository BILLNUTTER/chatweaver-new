import { h, icon } from '../dom.js';
import { mediaUrl } from '../api.js';
import { hhmm, fileSize } from '../ui/format.js';
import { modal, popMenu } from '../ui/modal.js';

function fillMedia(wrap, media, url) {
  const t = media.type;
  if (t === 'image') {
    const img = h('img', { class: 'media-img', src: url, alt: media.name, onclick: () => modal({ title: media.name, wide: true, body: h('img', { src: url, alt: media.name, style: 'max-width:100%;border-radius:10px' }) }) });
    wrap.replaceChildren(img);
  } else if (t === 'audio') wrap.replaceChildren(h('audio', { src: url, controls: true, preload: 'metadata' }));
  else if (t === 'video') wrap.replaceChildren(h('video', { src: url, controls: true, preload: 'metadata' }));
  else wrap.replaceChildren(h('a', { class: 'file-chip', href: url, download: media.name }, icon('file'), h('span', { class: 'grow truncate' }, media.name, media.size ? h('div', { class: 'xs muted' }, fileSize(media.size)) : null), icon('download', 18)));
}

export function mediaNode(media) {
  const wrap = h('div', {}, media.type === 'image' ? h('div', { class: 'media-ph' }, h('span', { class: 'spinner' })) : null);
  if (media.local) fillMedia(wrap, media, media.local);
  else mediaUrl(media.id).then((u) => fillMedia(wrap, media, u)).catch(() => wrap.replaceChildren(h('div', { class: 'file-chip muted' }, icon('alert'), 'Attachment unavailable')));
  return wrap;
}

/** Render one message bubble. */
export function renderMessage(m, { me, otherName, continued, onReply, onHide, onDeleteAll }) {
  const mine = m.sender_id === me;
  const read = !m.pending && m.read_by?.some((id) => id !== me);
  const act = h('button', { class: 'icon-btn act', 'aria-label': 'Message options', onclick: () => popMenu(act, [
    { label: 'Reply', icon: 'reply', onClick: () => onReply(m) },
    { label: 'Delete for me', icon: 'trash', danger: true, onClick: () => onHide(m) },
    mine && { label: 'Delete for everyone', icon: 'trash', danger: true, onClick: () => onDeleteAll(m) },
  ]) }, icon('chevron', 16));
  act.firstChild.style.transform = 'rotate(90deg)';

  const body = m.deleted
    ? h('div', { class: 'deleted' }, 'This message was deleted')
    : [
      m.reply ? h('div', { class: 'quote' }, h('b', {}, m.reply.sender_id === me ? 'You' : otherName), h('span', { class: 'truncate', style: 'display:block' }, m.reply.content)) : null,
      m.media ? mediaNode(m.media) : null,
      m.content ? h('div', { class: 'text' }, m.content) : null,
    ];
  return h('div', { class: `msg${mine ? ' me' : ''}${continued ? ' cont' : ''}`, 'data-id': m.id },
    h('div', { class: 'bubble' }, m.deleted || m.pending ? null : act, body,
      h('div', { class: 'foot' }, hhmm(m.created_at), mine ? (m.pending ? icon('clock', 14) : (() => { const t = icon(read ? 'checks' : 'check', 16); t.classList.add('tick'); if (read) t.classList.add('read'); return t; })()) : null)));
}
