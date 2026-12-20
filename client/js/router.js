const routes = [];

/** Register a path pattern such as '/chats/:id'. */
export function route(pattern, handler) {
  const keys = [];
  const re = new RegExp(`^${pattern.replace(/:([a-z]+)/gi, (_, k) => { keys.push(k); return '([^/]+)'; })}/?$`);
  routes.push({ re, keys, handler });
}

export function resolve() {
  for (const r of routes) {
    const m = r.re.exec(location.pathname);
    if (m) return r.handler(Object.fromEntries(r.keys.map((k, i) => [k, decodeURIComponent(m[i + 1])])));
  }
  navigate('/', { replace: true });
}

export function navigate(path, { replace = false } = {}) {
  if (path === location.pathname + location.search) return resolve();
  history[replace ? 'replaceState' : 'pushState']({}, '', path);
  resolve();
}

document.addEventListener('click', (e) => {
  const a = e.target.closest('a[data-link]');
  if (!a || e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
  e.preventDefault();
  navigate(a.getAttribute('href'));
});
window.addEventListener('popstate', resolve);
