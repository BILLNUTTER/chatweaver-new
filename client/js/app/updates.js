import { h, mount, icon } from '../dom.js';
import { api, uploadMedia } from '../api.js';
import { store } from '../store.js';
import { avatar } from '../ui/avatar.js';
import { timeAgo } from '../ui/format.js';
import { modal } from '../ui/modal.js';
import { toast, toastError } from '../ui/toast.js';
import { poll } from '../ui/poll.js';
import { openViewer } from './statusViewer.js';

const MAX = 25 * 1024 * 1024;

/** 24-hour updates (text, photo, audio). */
export function mountUpdates(container) {
  const me = store.user;
  const S = { mine: [], users: [] };
  const feed = h('div', {});
  mount(container, h('div', { class: 'page' }, h('div', { class: 'page-inner' },
    h('div', { class: 'page-title' }, h('div', {}, h('h1', {}, 'Updates'), h('p', { class: 'muted small' }, 'Share moments that disappear after 24 hours.')),
      h('button', { class: 'btn', onclick: compose }, icon('plus', 18), 'New update')), feed)));

  async function load() {
    try { const r = await api('/statuses'); S.mine = r.my_statuses; S.users = r.users; draw(); } catch (e) { mount(feed, h('div', { class: 'center' }, e.message)); }
  }

  const ring = (u, seen, onclick) => h('button', { class: `status-ring${seen ? ' seen' : ''}`, 'aria-label': `View ${u.name}'s updates`, onclick }, avatar(u, { size: 46 }));

  function view(user, statuses, own) {
    openViewer({ user, statuses, own,
      onSeen: (s) => { s.viewed = true; },
      onDelete: async (s) => { try { await api(`/statuses/${s.id}`, { method: 'DELETE' }); toast('Update deleted'); } catch (e) { toastError(e); } load(); } });
  }

  function draw() {
    const last = (g) => g.statuses.at(-1);
    const row = (g) => h('div', { class: 'person' }, ring(g.user, !g.has_unviewed, () => view(g.user, g.statuses, false)),
      h('button', { class: 'grow', style: 'background:none;border:0;text-align:left', onclick: () => view(g.user, g.statuses, false) },
        h('b', {}, g.user.name), h('div', { class: 'muted small truncate' }, `${last(g).type === 'text' ? last(g).text : last(g).type === 'image' ? 'Photo' : 'Audio'} · ${timeAgo(last(g).created_at)}`)),
      g.statuses.length > 1 ? h('span', { class: 'pill' }, g.statuses.length) : null);
    const recent = S.users.filter((g) => g.has_unviewed), viewed = S.users.filter((g) => !g.has_unviewed);
    mount(feed,
      h('div', { class: 'card list-card', style: 'margin-bottom:18px' }, h('div', { class: 'person' }, ring(me, true, () => (S.mine.length ? view(me, S.mine, true) : compose())),
        h('div', { class: 'grow' }, h('b', {}, 'My updates'), h('div', { class: 'muted small' }, S.mine.length ? `${S.mine.length} active` : 'Tap "New update" to share something')))),
      recent.length ? [h('div', { class: 'section-label' }, 'Recent'), h('div', { class: 'card list-card' }, recent.map(row))] : null,
      viewed.length ? [h('div', { class: 'section-label' }, 'Viewed'), h('div', { class: 'card list-card' }, viewed.map(row))] : null,
      !S.users.length ? h('div', { class: 'center' }, 'No updates from other people yet.') : null);
  }

  function compose() {
    let type = 'text', file = null, recorder = null, chunks = [];
    const text = h('textarea', { class: 'textarea', maxlength: 2000, rows: 5, placeholder: "What's on your mind?" });
    const pick = h('input', { type: 'file', class: 'hidden' });
    const media = h('div', { style: 'margin-top:12px' });
    const body = h('div', {});
    const post = h('button', { class: 'btn' }, 'Share update');
    const seg = h('div', { class: 'seg' });
    const setFile = (f) => {
      if (f.size > MAX) return toast('Files must be smaller than 25 MB.', 'error');
      file = f; const url = URL.createObjectURL(f);
      mount(media, type === 'image' ? h('img', { src: url, style: 'max-width:100%;max-height:260px;border-radius:12px' }) : h('audio', { src: url, controls: true, style: 'width:100%' }));
    };
    pick.onchange = () => pick.files[0] && setFile(pick.files[0]);

    const record = h('button', { class: 'btn soft', type: 'button' }, icon('mic', 18), 'Record');
    record.onclick = async () => {
      if (recorder?.state === 'recording') return recorder.stop();
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        chunks = []; recorder = new MediaRecorder(stream);
        recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
        recorder.onstop = () => { stream.getTracks().forEach((t) => t.stop()); mount(record, icon('mic', 18), 'Record again'); const mime = recorder.mimeType || 'audio/webm'; setFile(new File(chunks, `recording.${mime.includes('mp4') ? 'm4a' : mime.includes('ogg') ? 'ogg' : 'webm'}`, { type: mime })); };
        recorder.start(); mount(record, icon('stop', 18), 'Stop recording');
      } catch { toast('Microphone access is needed to record audio.', 'error'); }
    };

    function drawType() {
      mount(seg, [['text', 'Text'], ['image', 'Photo'], ['audio', 'Audio']].map(([k, l]) => h('button', { type: 'button', class: type === k ? 'on' : '', onclick: () => { type = k; file = null; media.replaceChildren(); drawType(); } }, l)));
      pick.accept = type === 'image' ? 'image/*' : 'audio/*';
      mount(body, type === 'text' ? text : h('div', { class: 'row', style: 'flex-wrap:wrap' }, h('button', { class: 'btn ghost', type: 'button', onclick: () => pick.click() }, icon(type === 'image' ? 'camera' : 'file', 18), type === 'image' ? 'Choose photo' : 'Choose audio file'), type === 'audio' ? record : null), media);
    }
    drawType();
    const close = modal({ title: 'New update', body: h('div', {}, seg, body, pick, h('p', { class: 'hint', style: 'margin-top:10px' }, 'Disappears after 24 hours. You can have one photo and one audio update at a time.')),
      actions: [h('button', { class: 'btn ghost', onclick: () => close() }, 'Cancel'), post] });
    post.onclick = async () => {
      if (type === 'text' ? !text.value.trim() : !file) return toast(type === 'text' ? 'Write something first.' : 'Choose a file first.', 'error');
      post.disabled = true; post.replaceChildren(h('span', { class: 'spinner' }));
      try {
        const m = type === 'text' ? null : await uploadMedia(file, { scope: 'status' });
        await api('/statuses', { method: 'POST', body: { type, text: type === 'text' ? text.value : undefined, media_id: m?.id } });
        close(); toast('Update shared'); load();
      } catch (e) { post.disabled = false; post.textContent = 'Share update'; toastError(e); }
    };
  }

  return poll(load, 30000);
}
