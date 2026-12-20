import { createHmac, timingSafeEqual } from 'node:crypto';
import { config } from '../config.js';

const sign = (body) => createHmac('sha256', config.sessionSecret).update(body).digest('base64url');

export function signToken(payload, ttlSeconds) {
  const body = Buffer.from(JSON.stringify({ ...payload, exp: Math.floor(Date.now() / 1000) + ttlSeconds })).toString('base64url');
  return `${body}.${sign(body)}`;
}

export function verifyToken(token) {
  if (!token) return null;
  const [body, signature] = String(token).split('.');
  if (!body || !signature) return null;
  const a = Buffer.from(signature);
  const b = Buffer.from(sign(body));
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString());
    return payload.exp > Date.now() / 1000 ? payload : null;
  } catch {
    return null;
  }
}

export const bearer = (req) => (req.headers.authorization || '').replace(/^Bearer\s+/i, '') || null;
