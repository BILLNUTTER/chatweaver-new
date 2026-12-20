import { Router } from 'express';
import { randomUUID } from 'node:crypto';
import { col } from '../../lib/db.js';
import { HttpError, wrap, notFound } from '../../lib/http.js';
import { publicUser } from '../../lib/shape.js';
import { requireUser } from '../../middleware/auth.js';

const router = Router();
export const convKey = (a, b) => [a, b].sort().join(':');

export async function getMyConversation(id, userId) {
  const conv = await col('conversations').findOne({ id, participants: userId });
  if (!conv) throw notFound('Conversation not found.');
  return conv;
}

async function shapeMany(convs, me) {
  const others = convs.map((c) => c.participants.find((p) => p !== me));
  const users = await col('users').find({ id: { $in: others } }).toArray();
  const byId = new Map(users.map((u) => [u.id, u]));
  const unread = await col('messages').aggregate([
    { $match: { conversation_id: { $in: convs.map((c) => c.id) }, sender_id: { $ne: me }, read_by: { $ne: me }, hidden_for: { $ne: me }, expires_at: { $gt: new Date() } } },
    { $group: { _id: '$conversation_id', n: { $sum: 1 } } },
  ]).toArray();
  const counts = new Map(unread.map((r) => [r._id, r.n]));
  return convs.map((c) => {
    const other = byId.get(c.participants.find((p) => p !== me));
    return {
      id: c.id,
      other_user: publicUser(other) || { id: '', name: 'Deleted user', username: '' },
      last_message: c.last_message || null,
      last_message_at: c.last_message_at || c.created_at,
      unread_count: counts.get(c.id) || 0,
      marked_unread: Boolean(c.unread_by?.includes(me)),
      archived: Boolean(c.archived_by?.includes(me)),
    };
  });
}

router.get('/', requireUser, wrap(async (req, res) => {
  const me = req.user.id;
  const archived = req.query.archived === 'true';
  const convs = await col('conversations').find({
    participants: me,
    deleted_by: { $ne: me },
    last_message: { $ne: null },
    archived_by: archived ? me : { $ne: me },
  }).sort({ last_message_at: -1 }).limit(200).toArray();
  res.json(await shapeMany(convs, me));
}));

/** Open (or create) a direct conversation with a contact. */
router.post('/', requireUser, wrap(async (req, res) => {
  const me = req.user;
  const otherId = String(req.body?.user_id || '');
  if (!me.contacts?.includes(otherId)) throw new HttpError(403, 'You can only message people who are in your contacts.');
  const key = convKey(me.id, otherId);
  const now = new Date();
  await col('conversations').updateOne(
    { key },
    { $setOnInsert: { id: randomUUID(), participants: [me.id, otherId], last_message: null, last_message_at: now, archived_by: [], deleted_by: [], unread_by: [], created_at: now } },
    { upsert: true },
  );
  const conv = await col('conversations').findOneAndUpdate({ key }, { $pull: { deleted_by: me.id } }, { returnDocument: 'after' });
  res.status(201).json((await shapeMany([conv], me.id))[0]);
}));

router.get('/:id', requireUser, wrap(async (req, res) => {
  const conv = await getMyConversation(req.params.id, req.user.id);
  res.json((await shapeMany([conv], req.user.id))[0]);
}));

const flag = (field, op) => wrap(async (req, res) => {
  await getMyConversation(req.params.id, req.user.id);
  await col('conversations').updateOne({ id: req.params.id }, { [op]: { [field]: req.user.id } });
  res.json({ ok: true });
});
router.post('/:id/archive', requireUser, flag('archived_by', '$addToSet'));
router.post('/:id/unarchive', requireUser, flag('archived_by', '$pull'));
router.post('/:id/unread', requireUser, flag('unread_by', '$addToSet'));

router.post('/:id/clear', requireUser, wrap(async (req, res) => {
  await getMyConversation(req.params.id, req.user.id);
  await col('conversations').updateOne({ id: req.params.id }, { $set: { [`cleared.${req.user.id}`]: new Date() } });
  res.json({ ok: true });
}));

/** Remove the conversation from my list only. Older messages stay hidden for me. */
router.delete('/:id', requireUser, wrap(async (req, res) => {
  await getMyConversation(req.params.id, req.user.id);
  await col('conversations').updateOne({ id: req.params.id }, {
    $addToSet: { deleted_by: req.user.id }, $pull: { archived_by: req.user.id }, $set: { [`cleared.${req.user.id}`]: new Date() },
  });
  res.json({ ok: true });
}));

export default router;
