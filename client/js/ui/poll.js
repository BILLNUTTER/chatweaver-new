/** Run `fn` now and every `ms` while the tab is visible. Returns a stop function. */
export function poll(fn, ms) {
  let stopped = false;
  const tick = () => { if (!stopped && document.visibilityState === 'visible') fn(); };
  const id = setInterval(tick, ms);
  document.addEventListener('visibilitychange', tick);
  fn();
  return () => { stopped = true; clearInterval(id); document.removeEventListener('visibilitychange', tick); };
}
