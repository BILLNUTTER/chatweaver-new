import { col } from '../lib/db.js';
import { HttpError, wrap } from '../lib/http.js';
import { verifyToken, bearer } from '../lib/tokens.js';

/** Throws when the account may not sign in. Expired suspensions are lifted automatically. */
export async function assertActive(user) {
  const status = user.account_status || 'active';
  if (status === 'banned') {
    throw new HttpError(403, 'This account has been banned.', 'ACCOUNT_BANNED', { reason: user.suspension_reason || null });
  }
  if (status === 'suspended') {
    if (user.suspended_until && new Date(user.suspended_until) <= new Date()) {
      await col('users').updateOne({ id: user.id }, { $set: { account_status: 'active', suspended_until: null, suspension_reason: null } });
      return;
    }
    throw new HttpError(403, 'This account is temporarily suspended.', 'ACCOUNT_SUSPENDED', {
      reason: user.suspension_reason || null, suspended_until: user.suspended_until || null,
    });
  }
}

async function userFromRequest(req) {
  const payload = verifyToken(bearer(req));
  if (!payload || payload.typ !== 'user') throw new HttpError(401, 'Please sign in to continue.', 'SIGN_IN');
  const user = await col('users').findOne({ id: payload.sub });
  if (!user) throw new HttpError(401, 'Please sign in again.', 'SIGN_IN');
  await assertActive(user);
  return user;
}

export const requireUser = wrap(async (req, _res, next) => {
  req.user = await userFromRequest(req);
  next();
});

export const optionalUser = wrap(async (req, _res, next) => {
  try { req.user = await userFromRequest(req); } catch { req.user = null; }
  next();
});

export function requireAdmin(req, _res, next) {
  const payload = verifyToken(bearer(req));
  if (!payload || payload.typ !== 'admin') return next(new HttpError(401, 'Administrator sign-in required.', 'ADMIN_SIGN_IN'));
  req.admin = payload.username;
  next();
}
