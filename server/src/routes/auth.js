import { Router } from 'express';
import { randomUUID } from 'node:crypto';
import { config } from '../config.js';
import { col } from '../lib/db.js';
import { HttpError, wrap, bad, clean } from '../lib/http.js';
import { hashPassword, verifyPassword } from '../lib/passwords.js';
import { signToken } from '../lib/tokens.js';
import { privateUser } from '../lib/shape.js';
import { rateLimit } from '../lib/rateLimit.js';
import { issueChallenge, consumeChallenge, getChallenge } from '../lib/challenges.js';
import { deleteUserData } from '../lib/accountCleanup.js';
import { assertActive, requireUser } from '../middleware/auth.js';

const router = Router();
const limiter = rateLimit({ windowMs: 15 * 60e3, max: 40 });
const email = (v) => String(v ?? '').trim().toLowerCase();
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const session = (user) => ({ token: signToken({ typ: 'user', sub: user.id }, config.ttl.userSession), user: privateUser(user) });

router.post('/register', limiter, wrap(async (req, res) => {
  const b = req.body || {};
  const name = clean(b.name, 60);
  const username = clean(b.username, 32).replace(/^@/, '').toLowerCase();
  const mail = email(b.email);
  const phone = clean(b.phone, 25);
  const password = String(b.password ?? '');
  if (name.length < 2) throw bad('Enter your full name (at least 2 characters).');
  if (!/^[a-z0-9_]{3,32}$/.test(username)) throw bad('Username must be 3-32 characters: lowercase letters, numbers or underscores.');
  if (!EMAIL_RE.test(mail)) throw bad('Enter a valid email address.');
  if (phone.replace(/\D/g, '').length < 7) throw bad('Enter a valid phone number.');
  if (password.length < 8) throw bad('Password must be at least 8 characters.');

  const taken = await col('users').findOne({ $or: [{ email: mail }, { username }, { phone }] });
  if (taken) throw new HttpError(409, 'That email, username or phone number is already in use.');

  const extra = await issueChallenge('register', mail, 'registration', {
    id: randomUUID(), name, username, phone, password_hash: await hashPassword(password),
  });
  res.status(201).json({ email: mail, message: 'We sent a 6-digit code to your email.', ...extra });
}));

router.post('/register/resend', limiter, wrap(async (req, res) => {
  const mail = email(req.body?.email);
  const existing = await getChallenge('register', mail);
  if (!existing) throw bad('Your registration expired. Please start again.');
  const extra = await issueChallenge('register', mail, 'registration', existing.payload);
  res.json({ message: 'A new code is on its way.', ...extra });
}));

router.post('/register/verify', limiter, wrap(async (req, res) => {
  const mail = email(req.body?.email);
  const ch = await consumeChallenge('register', mail, req.body?.code);
  const p = ch.payload;
  const now = new Date();
  const user = {
    id: p.id, name: p.name, username: p.username, email: mail, phone: p.phone, password_hash: p.password_hash,
    profile_picture: null, status: 'Hey there! I am using ChatWeaver.', account_status: 'active',
    contacts: [], sent_requests: [], friend_requests: [], last_seen: now, created_at: now, updated_at: now,
  };
  try {
    await col('users').insertOne(user);
  } catch (err) {
    if (err.code === 11000) throw new HttpError(409, 'That email, username or phone number is already in use.');
    throw err;
  }
  res.status(201).json(session(user));
}));

router.post('/login', limiter, wrap(async (req, res) => {
  const user = await col('users').findOne({ email: email(req.body?.email) });
  if (!user || !(await verifyPassword(String(req.body?.password ?? ''), user.password_hash))) {
    throw new HttpError(401, 'Incorrect email or password.');
  }
  await assertActive(user);
  await col('users').updateOne({ id: user.id }, { $set: { last_seen: new Date() } });
  res.json(session(user));
}));

router.post('/password/forgot', limiter, wrap(async (req, res) => {
  const mail = email(req.body?.email);
  if (!EMAIL_RE.test(mail)) throw bad('Enter a valid email address.');
  let extra = {};
  if (await col('users').findOne({ email: mail }, { projection: { id: 1 } })) {
    try { extra = await issueChallenge('reset', mail, 'reset'); } catch (err) { if (err.status === 429) throw err; }
  }
  res.json({ message: 'If an account exists for that email, a reset code is on its way.', ...extra });
}));

router.post('/password/reset', limiter, wrap(async (req, res) => {
  const mail = email(req.body?.email);
  const password = String(req.body?.password ?? '');
  if (password.length < 8) throw bad('Password must be at least 8 characters.');
  await consumeChallenge('reset', mail, req.body?.code);
  const result = await col('users').updateOne({ email: mail }, { $set: { password_hash: await hashPassword(password), updated_at: new Date() } });
  if (!result.matchedCount) throw bad('Could not reset the password. Request a new code.');
  res.json({ message: 'Your password has been changed. You can now sign in.' });
}));

router.get('/me', requireUser, (req, res) => res.json(privateUser(req.user)));

router.post('/account-deletion/request', requireUser, limiter, wrap(async (req, res) => {
  const extra = await issueChallenge('delete', req.user.email, 'delete', { userId: req.user.id });
  res.json({ message: 'We sent a deletion code to your registered email.', ...extra });
}));

router.post('/account-deletion/confirm', requireUser, limiter, wrap(async (req, res) => {
  const ch = await consumeChallenge('delete', req.user.email, req.body?.code);
  if (ch.payload?.userId !== req.user.id) throw new HttpError(403, 'This code does not belong to your account.');
  await deleteUserData(req.user.id);
  res.json({ message: 'Your account has been deleted.' });
}));

export default router;
