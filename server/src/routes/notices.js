import { Router } from 'express';
import { randomUUID } from 'node:crypto';
import { config } from '../config.js';
import { col } from '../lib/db.js';
import { HttpError, wrap, bad, clean, notFound } from '../lib/http.js';
import { strip } from '../lib/shape.js';
import { requireUser } from '../middleware/auth.js';

const router = Router();

/* ---------- Notifications (updates and warnings from administrators) ---------- */

router.get('/notifications', requireUser, wrap(async (req, res) => {
  const me = req.user.id;
  const cutoff = new Date(Date.now() - config.ttl.noticeAfterRead);
  const list = await col('notifications').find({ recipient_id: me, $or: [{ read: { $ne: true } }, { read_at: { $gte: cutoff } }] })
    .sort({ created_at: -1 }).limit(100).toArray();
  const replies = await col('notification_replies').find({ recipient_id: me, notification_id: { $in: list.map((n) => n.id) } }).toArray();
  const byNotice = new Map(replies.map((r) => [r.notification_id, strip(r)]));
  res.json(list.map((n) => ({ ...strip(n), reply: byNotice.get(n.id) || null })));
}));

router.patch('/notifications/:id/read', requireUser, wrap(async (req, res) => {
  const r = await col('notifications').updateOne({ id: req.params.id, recipient_id: req.user.id, read: { $ne: true } }, { $set: { read: true, read_at: new Date() } });
  if (!r.matchedCount && !(await col('notifications').findOne({ id: req.params.id, recipient_id: req.user.id }))) throw notFound('Notification not found.');
  res.json({ ok: true });
}));

router.post('/notifications/:id/reply', requireUser, wrap(async (req, res) => {
  const n = await col('notifications').findOne({ id: req.params.id, recipient_id: req.user.id });
  if (!n) throw notFound('Notification not found.');
  if (!n.allow_replies) throw new HttpError(403, 'Replies are turned off for this notification.');
  const content = clean(req.body?.content, 2000);
  if (!content) throw bad('Write a reply first.');
  const reply = { id: randomUUID(), notification_id: n.id, recipient_id: req.user.id, notification_title: n.title, notification_type: n.type, content, created_at: new Date() };
  try {
    await col('notification_replies').insertOne(reply);
  } catch (err) {
    if (err.code === 11000) throw new HttpError(409, 'You have already replied to this notification.');
    throw err;
  }
  if (!n.read) await col('notifications').updateOne({ id: n.id }, { $set: { read: true, read_at: new Date() } });
  res.status(201).json(strip(reply));
}));

/* ---------- ChatWeaver system messages (one-way threads from administrators) ---------- */

router.get('/system-chats', requireUser, wrap(async (req, res) => {
  const t = await col('admin_chat_threads').findOne({ recipient_id: req.user.id, last_message_at: { $gt: new Date(Date.now() - config.ttl.message) } });
  res.json(t ? [{ id: t.id, title: t.title, last_message: t.last_message, last_message_at: t.last_message_at, unread_count: t.unread_for_user || 0 }] : []);
}));

router.get('/system-chats/:id/messages', requireUser, wrap(async (req, res) => {
  const t = await col('admin_chat_threads').findOne({ id: req.params.id, recipient_id: req.user.id });
  if (!t) throw notFound('Conversation not found.');
  const msgs = await col('admin_chat_messages').find({ thread_id: t.id }).sort({ created_at: 1 }).toArray();
  await col('admin_chat_threads').updateOne({ id: t.id }, { $set: { unread_for_user: 0 } });
  res.json(msgs.map(strip));
}));

/* ---------- Badge counts ---------- */

router.get('/counts', requireUser, wrap(async (req, res) => {
  const me = req.user;
  const cutoff = new Date(Date.now() - config.ttl.message);
  const [chats, notices, thread] = await Promise.all([
    col('messages').countDocuments({ conversation_id: { $in: (await col('conversations').find({ participants: me.id, deleted_by: { $ne: me.id } }).project({ id: 1 }).toArray()).map((c) => c.id) }, sender_id: { $ne: me.id }, read_by: { $ne: me.id }, hidden_for: { $ne: me.id }, expires_at: { $gt: new Date() } }),
    col('notifications').countDocuments({ recipient_id: me.id, read: { $ne: true } }),
    col('admin_chat_threads').findOne({ recipient_id: me.id, last_message_at: { $gt: cutoff } }),
  ]);
  res.json({ chats: chats + (thread?.unread_for_user || 0), notices, requests: me.friend_requests?.length || 0 });
}));

export default router;
