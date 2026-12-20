import { HttpError } from './http.js';

/** Small in-memory limiter, keyed by client IP + route. */
export function rateLimit({ windowMs, max, message = 'Too many attempts. Please wait a few minutes and try again.' }) {
  const hits = new Map();
  setInterval(() => {
    const now = Date.now();
    for (const [key, v] of hits) if (now - v.start > windowMs) hits.delete(key);
  }, windowMs).unref();

  return (req, _res, next) => {
    const key = `${req.ip}:${req.baseUrl}${req.path}`;
    const now = Date.now();
    const entry = hits.get(key);
    if (!entry || now - entry.start > windowMs) hits.set(key, { start: now, count: 1 });
    else if (++entry.count > max) return next(new HttpError(429, message));
    next();
  };
}
