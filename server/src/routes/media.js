import express, { Router } from 'express';
import { config } from '../config.js';
import { col } from '../lib/db.js';
import { wrap, bad, HttpError, notFound } from '../lib/http.js';
import { storeMedia, publicMedia, safeName, sendMedia, mediaKind } from '../lib/mediaStore.js';
import { requireUser } from '../middleware/auth.js';
import { getMyConversation } from './chat/conversations.js';

const router = Router();

/**
 * POST /api/media?scope=chat&conversation_id=...   (or scope=status)
 * Raw file bytes in the body. Headers: Content-Type = MIME type, X-File-Name = URL-encoded file name.
 */
router.post('/', requireUser, express.raw({ type: () => true, limit: config.limits.file }), wrap(async (req, res) => {
  const buffer = req.body;
  if (!Buffer.isBuffer(buffer) || !buffer.length) throw bad('The file is empty.');
  const scope = req.query.scope === 'status' ? 'status' : 'chat';
  const mime = String(req.headers['content-type'] || 'application/octet-stream').split(';')[0].toLowerCase();
  let name = 'file';
  try { name = safeName(decodeURIComponent(String(req.headers['x-file-name'] || 'file'))); } catch { /* keep default */ }

  let conversationId = null;
  if (scope === 'chat') {
    conversationId = String(req.query.conversation_id || '');
    await getMyConversation(conversationId, req.user.id);
  } else if (!['image', 'audio'].includes(mediaKind(mime))) {
    throw bad('Status updates support photos and audio only.');
  }
  const doc = await storeMedia({ buffer, name, mime, ownerId: req.user.id, scope, conversationId });
  res.status(201).json(publicMedia(doc));
}));

router.get('/:id', requireUser, wrap(async (req, res) => {
  const doc = await col('media').findOne({ id: req.params.id });
  if (!doc || doc.expires_at <= new Date()) throw new HttpError(404, 'This file is no longer available.');
  if (doc.scope === 'chat') await getMyConversation(doc.conversation_id, req.user.id).catch(() => { throw new HttpError(403, 'Access denied.'); });
  else if (!doc.status_id && doc.owner_id !== req.user.id) throw notFound('This file is no longer available.');
  await sendMedia(doc, res);
}));

export default router;
