import { Router } from 'express';
import { col } from '../../lib/db.js';
import { wrap, bad, clean, escapeRegex, notFound, HttpError } from '../../lib/http.js';
import { strip } from '../../lib/shape.js';
import { writeAudit } from '../../lib/audit.js';

const router = Router();
const STATUSES = ['active', 'suspended', 'banned'];
const LIST = { id: 1, name: 1, username: 1, email: 1, profile_picture: 1, status: 1, last_seen: 1, created_at: 1, account_status: 1 };

router.get('/', wrap(async (req, res) => {
  const q = clean(req.query.q, 100);
  const filter = {};
  if (q) {
    const rx = new RegExp(escapeRegex(q), 'i');
    filter.$or = [{ name: rx }, { username: rx }, { email: rx }, { phone: rx }];
  }
  if (STATUSES.includes(req.query.account_status)) filter.account_status = req.query.account_status;
  const users = await col('users').find(filter, { projection: LIST }).sort({ created_at: -1 }).limit(100).toArray();
  res.json(users.map((u) => ({ ...strip(u), account_status: u.account_status || 'active' })));
}));

router.get('/:id', wrap(async (req, res) => {
  const u = await col('users').findOne({ id: req.params.id }, { projection: { password_hash: 0, contacts: 0, sent_requests: 0, friend_requests: 0 } });
  if (!u) throw notFound('User not found.');
  res.json({ ...strip(u), account_status: u.account_status || 'active' });
}));

router.patch('/:id/status', wrap(async (req, res) => {
  const status = req.body?.status;
  if (!STATUSES.includes(status)) throw bad('Choose a valid account status.');
  const reason = clean(req.body?.reason, 500) || null;
  let until = null;
  if (status === 'suspended' && req.body?.suspended_until) {
    until = new Date(req.body.suspended_until);
    if (Number.isNaN(until.getTime()) || until <= new Date()) throw bad('The suspension end date must be in the future.');
  }
  const user = await col('users').findOne({ id: req.params.id });
  if (!user) throw notFound('User not found.');
  const previous = user.account_status || 'active';
  await col('users').updateOne({ id: user.id }, { $set: {
    account_status: status, updated_at: new Date(),
    suspended_until: status === 'suspended' ? until : null, suspension_reason: status === 'active' ? null : reason,
  } });
  await writeAudit(req.admin, { active: 'account_restored', suspended: 'account_suspended', banned: 'account_banned' }[status], user.id,
    { previous_status: previous, new_status: status, reason, suspended_until: until });
  res.json({ account_status: status, suspended_until: until, suspension_reason: status === 'active' ? null : reason });
}));

export default router;
