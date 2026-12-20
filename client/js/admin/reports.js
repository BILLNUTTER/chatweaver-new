import { h, mount } from '../dom.js';
import { A } from './index.js';
import { fullDate } from '../ui/format.js';
import { toast, toastError } from '../ui/toast.js';

const STATUSES = ['pending', 'reviewing', 'resolved', 'dismissed'];
const who = (u) => (u ? `${u.name || 'Unknown'} (@${u.username || '-'})` : 'Unavailable user');

export function mountReports(el) {
  const S = { page: 1, status: '' };
  const filter = h('select', { class: 'select', style: 'max-width:220px' }, [['', 'All reports'], ...STATUSES.map((s) => [s, s[0].toUpperCase() + s.slice(1)])].map(([v, l]) => h('option', { value: v }, l)));
  filter.onchange = () => { S.status = filter.value; S.page = 1; list(); };
  const box = h('div', {});
  mount(el, h('div', { class: 'toolbar' }, filter), box);

  async function list() {
    const r = await A(`/reports?page=${S.page}&limit=20&status=${S.status}`);
    const p = r.pagination;
    mount(box, h('div', { class: 'card' }, r.items.length ? r.items.map((it) => h('button', { class: 'item', style: 'padding:16px 20px;border-bottom:1px solid var(--line)', onclick: () => detail(it.id) },
      h('div', { class: 'grow' }, h('div', { class: 'row' }, h('b', {}, who(it.reported_user)), h('span', { class: `pill ${it.status}` }, it.status)),
        h('div', { class: 'muted small' }, `Reported by ${who(it.reporter)} · ${fullDate(it.created_at)}`), h('p', { class: 'truncate', style: 'margin-top:6px' }, it.reason)))) : h('div', { class: 'center' }, 'No reports found.'),
      r.items.length ? h('div', { class: 'row', style: 'padding:12px 18px' }, h('span', { class: 'muted small grow' }, `Page ${p.page} of ${Math.max(1, p.total_pages)} · ${p.total} reports`),
        h('button', { class: 'btn sm ghost', disabled: p.page <= 1, onclick: () => { S.page--; list(); } }, 'Previous'), h('button', { class: 'btn sm ghost', disabled: p.page >= p.total_pages, onclick: () => { S.page++; list(); } }, 'Next')) : null));
  }

  async function detail(id) {
    const d = await A(`/reports/${id}`);
    const status = h('select', { class: 'select' }, STATUSES.map((s) => h('option', { value: s, selected: s === d.report.status }, s)));
    const note = h('textarea', { class: 'textarea', maxlength: 2000, placeholder: 'Internal review note' }, '');
    note.value = d.report.admin_note || '';
    const profile = (title, u) => h('div', { class: 'card', style: 'padding:14px' }, h('div', { class: 'xs muted', style: 'font-weight:700' }, title.toUpperCase()), h('b', {}, who(u)),
      u ? h('div', { class: 'xs muted', style: 'margin-top:6px;line-height:1.7' }, `ID ${u.id}`, h('br'), u.email, h('br'), `Account: ${u.account_status}`) : null);
    mount(box, h('button', { class: 'btn sm ghost', style: 'margin-bottom:14px', onclick: list }, '← Back to reports'),
      h('div', { class: 'row', style: 'align-items:stretch;flex-wrap:wrap;margin-bottom:14px' }, h('div', { class: 'grow' }, profile('Reported by', d.reporter)), h('div', { class: 'grow' }, profile('Reported user', d.reported_user))),
      h('div', { class: 'card', style: 'padding:16px;margin-bottom:14px' }, h('h3', {}, 'Reason'), h('p', { style: 'white-space:pre-wrap;margin-top:6px' }, d.report.reason), h('p', { class: 'xs muted', style: 'margin-top:8px' }, `Submitted ${fullDate(d.report.created_at)}`)),
      h('div', { class: 'card', style: 'padding:16px;margin-bottom:14px' }, h('h3', { style: 'margin-bottom:10px' }, 'Review'), h('div', { class: 'field' }, h('label', {}, 'Status'), status), h('div', { class: 'field' }, h('label', {}, 'Note'), note),
        h('button', { class: 'btn', onclick: async () => { try { await A(`/reports/${id}`, { method: 'PATCH', body: { status: status.value, admin_note: note.value } }); toast('Report updated'); detail(id); } catch (e) { toastError(e); } } }, 'Save review')),
      h('div', { class: 'card', style: 'padding:16px;margin-bottom:14px' }, h('h3', {}, 'Shared conversation (last 72 hours)'), h('div', { style: 'margin-top:10px' }, d.recent_messages.length ? d.recent_messages.map((m) =>
        h('div', { class: 'evidence' }, h('div', { class: 'row' }, h('b', { class: 'small grow' }, m.sender_name), h('span', { class: 'xs muted' }, fullDate(m.created_at))), m.content ? h('p', { style: 'white-space:pre-wrap' }, m.content) : null,
          m.media_type ? h('p', { class: 'xs muted' }, `Attachment: ${m.media_name || m.media_type}`) : null)) : h('p', { class: 'muted small' }, 'No messages available.'))),
      h('div', { class: 'card', style: 'padding:16px' }, h('h3', {}, 'Active updates by the reported user'), h('div', { style: 'margin-top:10px' }, d.recent_statuses.length ? d.recent_statuses.map((s) =>
        h('div', { class: 'evidence' }, h('b', { class: 'small' }, `${s.type} update`), s.text ? h('p', {}, s.text) : null, h('div', { class: 'xs muted' }, `Expires ${fullDate(s.expires_at)}`))) : h('p', { class: 'muted small' }, 'None.'))));
  }
  list();
}
