import { h, mount, icon } from '../dom.js';
import { A } from './index.js';
import { fullDate } from '../ui/format.js';

export const actionLabel = (a) => a.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase());

export async function mountOverview(el) {
  const [stats, logs] = await Promise.all([A('/stats'), A('/audit-logs?limit=6')]);
  const cards = [['Total users', stats.users], ['New in 24h', stats.new_today], ['Messages in 24h', stats.messages_24h], ['Active updates', stats.active_statuses],
    ['Pending reports', stats.pending_reports], ['Suspended', stats.suspended], ['Banned', stats.banned]];
  mount(el,
    h('div', { class: 'stats' }, cards.map(([l, v]) => h('div', { class: 'card stat' }, h('b', {}, v.toLocaleString()), h('span', {}, l)))),
    h('div', { class: 'card' }, h('div', { class: 'row', style: 'padding:16px 20px;border-bottom:1px solid var(--line)' }, h('h3', { class: 'grow' }, 'Recent administrator activity'), h('a', { href: '/admin/audit', 'data-link': true, class: 'small' }, 'View all')),
      logs.items.length ? logs.items.map((l) => h('div', { class: 'person' }, icon('shield', 20), h('div', { class: 'grow' }, h('b', {}, actionLabel(l.action)), h('div', { class: 'muted small' }, `by ${l.admin_username}`)), h('span', { class: 'muted xs' }, fullDate(l.created_at))))
        : h('div', { class: 'center' }, 'No activity recorded yet.')));
}
