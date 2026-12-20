import { h } from '../dom.js';
import { initials, isOnline } from './format.js';

const BG = { wave: ['Alex', 'b6e3f4'], sun: ['Jordan', 'ffdfbf'], flower: ['Sophia', 'd1d4f9'], leaf: ['Taylor', 'c0aede'], moon: ['Morgan', 'ffd5dc'], star: ['Chris', 'b1e2ff'],
  cat: ['Jamie', 'ffdfbf'], dog: ['Riley', 'c0aede'], panda: ['Casey', 'b6e3f4'], lion: ['Sam', 'ffd5dc'], football: ['Drew', 'd1d4f9'], heart: ['Avery', 'c0aede'] };
export const AVATAR_IDS = Object.keys(BG).map((k) => `avatar:${k}`);
const COLORS = ['#0f766e', '#0b5c56', '#6d4aa8', '#2563a8', '#b0407a', '#b26a1b', '#3f4fb5', '#1c7a8c'];

export function avatarUrl(src) {
  if (!src) return null;
  if (src.startsWith('avatar:') && BG[src.slice(7)]) {
    const [seed, bg] = BG[src.slice(7)];
    return `https://api.dicebear.com/9.x/avataaars/svg?seed=${seed}&backgroundColor=${bg}`;
  }
  return /^https?:\/\//i.test(src) ? src : null;
}

/** Round avatar. Pass `online` (a last_seen value) to show a presence dot. */
export function avatar(user, { size = 42, presence = false, system = false } = {}) {
  const name = user?.name || '?';
  const color = COLORS[[...name].reduce((n, c) => n + c.charCodeAt(0), 0) % COLORS.length];
  const url = avatarUrl(user?.profile_picture);
  const el = h('span', { class: `avatar${system ? ' system' : ''}`, style: `width:${size}px;height:${size}px;font-size:${Math.round(size * 0.38)}px;${url || system ? '' : `background:${color}`}`, role: 'img', 'aria-label': name });
  if (url) {
    const img = h('img', { src: url, alt: '', loading: 'lazy' });
    img.onerror = () => { img.remove(); el.style.background = color; el.prepend(initials(name)); };
    el.append(img);
  } else el.append(system ? 'CW' : initials(name));
  if (presence) el.append(h('i', { class: `dot${isOnline(user?.last_seen) ? ' on' : ''}` }));
  return el;
}
