import { Router } from 'express';
import { randomUUID } from 'node:crypto';
import { col } from '../../lib/db.js';
import { wrap, bad, clean, HttpError } from '../../lib/http.js';
import { strip } from '../../lib/shape.js';
import { writeAudit } from '../../lib/audit.js';

const router = Router();

async function recipients(body) {
  if (!['all', 'user'].includes(body?.audience)) throw bad('Choose who should receive this.');
  if (body.audience === 'all') return (await col('users').find({ account_status: { $nin: ['banned'] } }, { projection: { id: 1 } }).toArray()).map((u) => u.id);
  const u = await col('users').findOne({ id: String(body.recipient_id || '') }, { projection: { id: 1 } });
  if (!u) throw new HttpError(404, 'Recipient not found.');
  return [u.id];
}

const text = (body) => {
  const title = clean(body?.title, 120);
  const content = clean(body?.content, 2000);
  if (!title || !content) throw bad('A title and a message are required.');
  return { title, content };
};

router.post('/notifications', wrap(async (req, res) => {
  const { title, content } = text(req.body);
  const type = req.body.type === 'warning' ? 'warning' : 'update';
  const ids = await recipients(req.body);
  const now = new Date();
  if (ids.length) {
    await col('notifications').insertMany(ids.map((id) => ({
      id: randomUUID(), recipient_id: id, type, title, content, allow_replies: Boolean(req.body.allow_replies), read: false, created_at: now,
    })));
  }
  await writeAudit(req.admin, 'notifications_sent', null, { audience: req.body.audience, count: ids.length, type, title });
  res.status(201).json({ sent: ids.length });
}));

router.get('/notification-replies', wrap(async (_req, res) => {
  const replies = await col('notification_replies').find({}).sort({ created_at: -1 }).limit(200).toArray();
  const users = await col('users').find({ id: { $in: replies.map((r) => r.recipient_id) } }, { projection: { id: 1, name: 1, username: 1 } }).toArray();
  const byId = new Map(users.map((u) => [u.id, u]));
  res.json(replies.map((r) => ({ ...strip(r), recipient_name: byId.get(r.recipient_id)?.name || 'Deleted user', recipient_username: byId.get(r.recipient_id)?.username || '' })));
}));

router.post('/chats', wrap(async (req, res) => {
  const { title, content } = text(req.body);
  const ids = await recipients(req.body);
  const now = new Date();
  const existing = await col('admin_chat_threads').find({ recipient_id: { $in: ids } }).project({ id: 1, recipient_id: 1 }).toArray();
  const threadOf = new Map(existing.map((t) => [t.recipient_id, t.id]));
  const ops = [];
  const messages = [];
  for (const rid of ids) {
    const threadId = threadOf.get(rid) || randomUUID();
    ops.push({ updateOne: {
      filter: { recipient_id: rid },
      update: { $set: { title, last_message: content.slice(0, 120), last_message_at: now }, $inc: { unread_for_user: 1 }, $setOnInsert: { id: threadId, created_at: now } },
      upsert: true,
    } });
    messages.push({ id: randomUUID(), thread_id: threadId, title, content, created_at: now });
  }
  if (ops.length) {
    await col('admin_chat_threads').bulkWrite(ops);
    await col('admin_chat_messages').insertMany(messages);
  }
  await writeAudit(req.admin, 'system_message_sent', null, { audience: req.body.audience, count: ids.length, title });
  res.status(201).json({ sent: ids.length });
}));

export default router;
