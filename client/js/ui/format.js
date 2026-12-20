export const initials = (n) => (n || '?').trim().split(/\s+/).slice(0, 2).map((p) => p[0]).join('').toUpperCase() || '?';
export const hhmm = (d) => new Date(d).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
const sameDay = (a, b) => a.toDateString() === b.toDateString();

export function listTime(d) {
  const date = new Date(d), now = new Date();
  if (sameDay(date, now)) return hhmm(date);
  const y = new Date(now); y.setDate(now.getDate() - 1);
  if (sameDay(date, y)) return 'Yesterday';
  return now - date < 6 * 864e5 ? date.toLocaleDateString([], { weekday: 'short' }) : date.toLocaleDateString([], { day: '2-digit', month: '2-digit', year: '2-digit' });
}

export function dayLabel(d) {
  const date = new Date(d), now = new Date();
  if (sameDay(date, now)) return 'Today';
  const y = new Date(now); y.setDate(now.getDate() - 1);
  return sameDay(date, y) ? 'Yesterday' : date.toLocaleDateString([], { month: 'long', day: 'numeric', year: 'numeric' });
}

export function timeAgo(d) {
  const m = Math.floor((Date.now() - new Date(d)) / 60000);
  if (m < 1) return 'Just now';
  if (m < 60) return `${m} min ago`;
  return m < 1440 ? `${Math.floor(m / 60)} hr ago` : 'Yesterday';
}

export const isOnline = (d) => Boolean(d) && Date.now() - new Date(d).getTime() < 5 * 60e3;
export const fullDate = (d) => (d ? new Date(d).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) : '-');
export const lastSeen = (d) => (!d ? '' : isOnline(d) ? 'online' : `last seen ${listTime(d) === hhmm(d) ? 'today at ' + hhmm(d) : listTime(d)}`);
export const fileSize = (b) => (b > 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);
