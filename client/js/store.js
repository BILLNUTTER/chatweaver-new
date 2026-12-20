// Session + theme state shared across modules.
const TOKEN = 'cw_token';
const ADMIN = 'cw_admin';
const listeners = new Map();

export const bus = {
  on(event, fn) { (listeners.get(event) || listeners.set(event, new Set()).get(event)).add(fn); return () => listeners.get(event)?.delete(fn); },
  emit(event, data) { listeners.get(event)?.forEach((fn) => fn(data)); },
};

export const store = {
  user: null,
  get token() { return localStorage.getItem(TOKEN); },
  set token(v) { v ? localStorage.setItem(TOKEN, v) : localStorage.removeItem(TOKEN); },
  get admin() {
    try {
      const s = JSON.parse(sessionStorage.getItem(ADMIN));
      return s && new Date(s.expires_at) > new Date() ? s : null;
    } catch { return null; }
  },
  set admin(v) { v ? sessionStorage.setItem(ADMIN, JSON.stringify(v)) : sessionStorage.removeItem(ADMIN); },
};

export function toggleTheme() {
  const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = next;
  localStorage.setItem('cw_theme', next);
  bus.emit('theme', next);
  return next;
}
