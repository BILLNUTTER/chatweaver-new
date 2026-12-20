export class HttpError extends Error {
  constructor(status, message, code, extra) {
    super(message);
    this.status = status;
    this.code = code;
    this.extra = extra;
  }
}

/** Wrap async route handlers so rejected promises reach the error handler. */
export const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

export const bad = (message, code) => new HttpError(400, message, code);
export const notFound = (message = 'Not found.') => new HttpError(404, message);

export const clean = (value, max) => String(value ?? '').trim().slice(0, max);

const PHONE = /(?:\+?\d[\d\s().-]{5,}\d)/g;
export const hasPhoneNumber = (text) =>
  [...String(text ?? '').matchAll(PHONE)].some((m) => m[0].replace(/\D/g, '').length >= 7);

export const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
