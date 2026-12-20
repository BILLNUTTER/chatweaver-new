import { h, mount } from './dom.js';
import { api } from './api.js';
import { store } from './store.js';
import { route, resolve, navigate } from './router.js';

const root = document.getElementById('root');
const loading = () => mount(root, h('div', { class: 'center', style: 'height:100%' }, h('span', { class: 'spinner' })));

async function boot() {
  if (store.token) {
    try {
      store.user = await api('/auth/me');
      setInterval(() => document.visibilityState === 'visible' && api('/presence', { method: 'POST' }).catch(() => {}), 60000);
    } catch (err) {
      store.token = null;
      if (err.code === 'ACCOUNT_BANNED' || err.code === 'ACCOUNT_SUSPENDED') sessionStorage.setItem('cw_blocked', err.message + (err.data?.reason ? ` Reason: ${err.data.reason}` : ''));
    }
  }
  const app = (section) => async (params) => {
    if (!store.user) {
      if (location.pathname !== '/') return navigate('/', { replace: true });
      const { renderAuth } = await import('./pages/auth.js');
      renderAuth(root);
      const blocked = sessionStorage.getItem('cw_blocked');
      if (blocked) { sessionStorage.removeItem('cw_blocked'); (await import('./ui/toast.js')).toast(blocked, 'error'); }
      return;
    }
    (await import('./app/shell.js')).renderApp(root, section, params);
  };
  route('/', app('chats'));
  route('/chats', app('chats'));
  route('/chats/:id', app('chats'));
  route('/system/:id', app('chats'));
  route('/people', app('people'));
  route('/updates', app('updates'));
  route('/notices', app('notices'));
  route('/settings', app('settings'));
  route('/u/:username', async (p) => (await import('./pages/profile.js')).renderProfile(root, p.username));
  route('/admin', async () => (await import('./admin/index.js')).renderAdmin(root, 'overview'));
  route('/admin/:section', async (p) => (await import('./admin/index.js')).renderAdmin(root, p.section));
  resolve();
}

loading();
boot();
