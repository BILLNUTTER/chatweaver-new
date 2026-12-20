import { Router } from 'express';
import { col } from '../lib/db.js';
import { HttpError, wrap, bad, clean, escapeRegex } from '../lib/http.js';
import { publicUser, privateUser, relationship } from '../lib/shape.js';
import { requireUser, optionalUser } from '../middleware/auth.js';

const router = Router();
const AVATARS = ['wave', 'sun', 'flower', 'leaf', 'moon', 'star', 'cat', 'dog', 'panda', 'lion', 'football', 'heart'].map((a) => `avatar:${a}`);
const visible = { account_status: { $nin: ['banned', 'suspended'] } };

const validPicture = (v) => {
  if (AVATARS.includes(v)) return true;
  try { return ['http:', 'https:'].includes(new URL(v).protocol) && v.length <= 2048; } catch { return false; }
};

router.get('/users', requireUser, wrap(async (req, res) => {
  const q = clean(req.query.q, 60).replace(/^@/, '');
  const filter = { id: { $ne: req.user.id }, ...visible };
  if (q) {
    const rx = new RegExp(escapeRegex(q), 'i');
    filter.$or = [{ name: rx }, { username: rx }];
  }
  const users = await col('users').find(filter).sort({ name: 1 }).limit(40).toArray();
  res.json(users.map((u) => ({ ...publicUser(u), relationship: relationship(req.user, u.id) })));
}));

router.get('/users/by-username/:username', optionalUser, wrap(async (req, res) => {
  const u = await col('users').findOne({ username: String(req.params.username).toLowerCase().replace(/^@/, ''), ...visible });
  if (!u) throw new HttpError(404, 'Profile not found.');
  res.json({ ...publicUser(u), relationship: req.user ? relationship(req.user, u.id) : 'anonymous' });
}));

router.get('/contacts', requireUser, wrap(async (req, res) => {
  const users = await col('users').find({ id: { $in: req.user.contacts || [] } }).sort({ name: 1 }).toArray();
  res.json(users.map(publicUser));
}));

router.get('/friend-requests', requireUser, wrap(async (req, res) => {
  const users = await col('users').find({ id: { $in: req.user.friend_requests || [] } }).toArray();
  res.json(users.map(publicUser));
}));

router.post('/friend-requests/:id', requireUser, wrap(async (req, res) => {
  const me = req.user;
  const target = await col('users').findOne({ id: req.params.id, ...visible });
  if (!target || target.id === me.id) throw new HttpError(404, 'User not found.');
  if (me.contacts?.includes(target.id)) return res.json({ status: 'contact' });
  if (me.friend_requests?.includes(target.id)) return accept(me, target.id, res);
  await Promise.all([
    col('users').updateOne({ id: me.id }, { $addToSet: { sent_requests: target.id } }),
    col('users').updateOne({ id: target.id }, { $addToSet: { friend_requests: me.id } }),
  ]);
  res.json({ status: 'sent' });
}));

async function accept(me, otherId, res) {
  await Promise.all([
    col('users').updateOne({ id: me.id }, { $pull: { friend_requests: otherId, sent_requests: otherId }, $addToSet: { contacts: otherId } }),
    col('users').updateOne({ id: otherId }, { $pull: { friend_requests: me.id, sent_requests: me.id }, $addToSet: { contacts: me.id } }),
  ]);
  res.json({ status: 'accepted' });
}

router.post('/friend-requests/:id/accept', requireUser, wrap(async (req, res) => {
  if (!req.user.friend_requests?.includes(req.params.id)) throw new HttpError(404, 'That request no longer exists.');
  await accept(req.user, req.params.id, res);
}));

/** Decline an incoming request, cancel an outgoing one, or remove a contact. */
router.delete('/friend-requests/:id', requireUser, wrap(async (req, res) => {
  const other = req.params.id;
  await Promise.all([
    col('users').updateOne({ id: req.user.id }, { $pull: { friend_requests: other, sent_requests: other, contacts: other } }),
    col('users').updateOne({ id: other }, { $pull: { friend_requests: req.user.id, sent_requests: req.user.id, contacts: req.user.id } }),
  ]);
  res.json({ status: 'removed' });
}));

router.patch('/profile', requireUser, wrap(async (req, res) => {
  const b = req.body || {};
  const set = {};
  if (b.name !== undefined) {
    set.name = clean(b.name, 60);
    if (set.name.length < 2) throw bad('Name must be at least 2 characters.');
  }
  if (b.username !== undefined) {
    const username = clean(b.username, 32).replace(/^@/, '').toLowerCase();
    if (!/^[a-z0-9_]{3,32}$/.test(username)) throw bad('Username must be 3-32 characters: lowercase letters, numbers or underscores.');
    if (await col('users').findOne({ username, id: { $ne: req.user.id } }, { projection: { id: 1 } })) {
      throw new HttpError(409, 'That username is already taken.');
    }
    set.username = username;
  }
  if (b.status !== undefined) set.status = clean(b.status, 140) || null;
  if (b.profile_picture !== undefined) {
    const pic = clean(b.profile_picture, 2048);
    if (pic && !validPicture(pic)) throw bad('Choose an avatar or enter a valid http(s) image link.');
    set.profile_picture = pic || null;
  }
  if (!Object.keys(set).length) throw bad('Nothing to update.');
  set.updated_at = new Date();
  const user = await col('users').findOneAndUpdate({ id: req.user.id }, { $set: set }, { returnDocument: 'after' });
  res.json(privateUser(user));
}));

router.post('/presence', requireUser, wrap(async (req, res) => {
  await col('users').updateOne({ id: req.user.id }, { $set: { last_seen: new Date() } });
  res.json({ ok: true });
}));

export default router;
