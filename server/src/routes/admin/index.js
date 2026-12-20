import { Router } from 'express';
import { timingSafeEqual } from 'node:crypto';
import { config } from '../../config.js';
import { HttpError, wrap, bad } from '../../lib/http.js';
import { signToken } from '../../lib/tokens.js';
import { rateLimit } from '../../lib/rateLimit.js';
import { requireAdmin } from '../../middleware/auth.js';
import users from './users.js';
import communication from './communication.js';
import reports from './reports.js';
import overview from './overview.js';

const router = Router();
const same = (a, b) => {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && timingSafeEqual(x, y);
};

router.post('/login', rateLimit({ windowMs: 15 * 60e3, max: 10 }), wrap(async (req, res) => {
  const { username, password } = req.body || {};
  if (!username || !password) throw bad('Enter your admin username and password.');
  if (!config.admin.username || !config.admin.password) throw new HttpError(503, 'Admin access is not configured on this server.');
  if (!same(username, config.admin.username) || !same(password, config.admin.password)) throw new HttpError(401, 'Incorrect admin username or password.');
  const token = signToken({ typ: 'admin', username: config.admin.username }, config.ttl.adminSession);
  res.json({ token, username: config.admin.username, expires_at: new Date(Date.now() + config.ttl.adminSession * 1000) });
}));

router.use(requireAdmin);
router.use('/users', users);
router.use('/reports', reports);
router.use('/', communication);
router.use('/', overview);
export default router;
