import { Router } from 'express';
import { randomUUID } from 'node:crypto';
import { config } from '../../config.js';
import { col } from '../../lib/db.js';
import { HttpError, wrap, bad, clean, hasPhoneNumber, notFound } from '../../lib/http.js';
import { publicMedia, removeMedia } from '../../lib/mediaStore.js';
import { requireUser } from '../../middleware/auth.js';
import { getMyConversation } from './conversations.js';

const router = Router();

const shape = (m, byId) => {
  const reply = m.reply_to ? byId.get(m.reply_to) : null;
  return {
    id: m.id, sender_id: m.sender_id, created_at: m.created_at, read_by: m.read_by || [],
    deleted: Boolean(m.deleted), content: m.deleted ? null : m.content, media: m.deleted ? null : m.media || null,
    reply: reply && !reply.deleted ? { id: reply.id, sender_id: reply.sender_id, content: reply.content || (reply.media ? `[${reply.media.type}]` : '') } : null,
  };
};

router.get('/conversations/:id/messages', requireUser, wrap(async (req, res) => {
  const me = req.user.id;
  const conv = await getMyConversation(req.params.id, me);
  const filter = { conversation_id: conv.id, hidden_for: { $ne: me }, expires_at: { $gt: new Date() } };
  const clearedAt = conv.cleared?.[me];
  if (clearedAt) filter.created_at = { $gt: clearedAt };
  const msgs = await col('messages').find(filter).sort({ created_at: 1 }).limit(500).toArray();

  // Viewing the conversation marks incoming messages as read.
  const unread = msgs.filter((m) => m.sender_id !== me && !m.read_by?.includes(me));
  if (unread.length) {
    const ids = unread.map((m) => m.id);
    await col('messages').updateMany({ id: { $in: ids } }, { $addToSet: { read_by: me } });
    unread.forEach((m) => (m.read_by = [...(m.read_by || []), me]));
    const withMedia = unread.filter((m) => m.media).map((m) => m.media.id);
    if (withMedia.length) {
      await col('media').updateMany({ id: { $in: withMedia } }, { $min: { expires_at: new Date(Date.now() + config.ttl.mediaAfterRead) } });
    }
  }
  if (unread.length || conv.unread_by?.includes(me)) await col('conversations').updateOne({ id: conv.id }, { $pull: { unread_by: me } });

  const byId = new Map(msgs.map((m) => [m.id, m]));
  res.json(msgs.map((m) => shape(m, byId)));
}));

router.post('/conversations/:id/messages', requireUser, wrap(async (req, res) => {
  const me = req.user;
  const conv = await getMyConversation(req.params.id, me.id);
  const other = conv.participants.find((p) => p !== me.id);
  if (!me.contacts?.includes(other)) throw new HttpError(403, 'You can only message people who are in your contacts.');

  const content = clean(req.body?.content, config.limits.text);
  const mediaId = req.body?.media_id ? String(req.body.media_id) : null;
  if (!content && !mediaId) throw bad('Write a message or attach a file.');
  if (hasPhoneNumber(content)) throw bad('Not sent: phone numbers are not allowed in messages.');

  let media = null;
  if (mediaId) {
    media = await col('media').findOne({ id: mediaId, owner_id: me.id, conversation_id: conv.id, message_id: null });
    if (!media) throw bad('That attachment is no longer available. Please attach it again.');
  }
  let replyTo = null;
  if (req.body?.reply_to) {
    const r = await col('messages').findOne({ id: String(req.body.reply_to), conversation_id: conv.id });
    replyTo = r?.id || null;
  }

  const now = new Date();
  const expires = new Date(now.getTime() + config.ttl.message);
  const msg = {
    id: randomUUID(), conversation_id: conv.id, sender_id: me.id, content: content || null,
    media: publicMedia(media), reply_to: replyTo, read_by: [me.id], hidden_for: [], deleted: false,
    created_at: now, expires_at: expires,
  };
  await col('messages').insertOne(msg);
  if (media) await col('media').updateOne({ id: media.id }, { $set: { message_id: msg.id, expires_at: expires } });

  const preview = content ? content.slice(0, 100) : media.type === 'image' ? 'Photo' : media.type === 'audio' ? 'Audio' : media.type === 'video' ? 'Video' : 'Attachment';
  await col('conversations').updateOne({ id: conv.id }, {
    $set: { last_message: preview, last_message_at: now },
    $pull: { archived_by: other, deleted_by: other },
    $addToSet: { unread_by: other },
  });
  res.status(201).json(shape(msg, new Map()));
}));

/** Delete for me. */
router.post('/messages/:id/hide', requireUser, wrap(async (req, res) => {
  const msg = await col('messages').findOne({ id: req.params.id });
  if (!msg) throw notFound('Message not found.');
  await getMyConversation(msg.conversation_id, req.user.id);
  await col('messages').updateOne({ id: msg.id }, { $addToSet: { hidden_for: req.user.id } });
  res.json({ ok: true });
}));

/** Delete for everyone (sender only). */
router.delete('/messages/:id', requireUser, wrap(async (req, res) => {
  const msg = await col('messages').findOne({ id: req.params.id, sender_id: req.user.id });
  if (!msg) throw notFound('Message not found.');
  if (msg.media) await removeMedia(await col('media').findOne({ id: msg.media.id }));
  await col('messages').updateOne({ id: msg.id }, { $set: { deleted: true, content: null, media: null } });
  res.json({ ok: true });
}));

export default router;
