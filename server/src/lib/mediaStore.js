import { randomUUID } from 'node:crypto';
import { finished } from 'node:stream/promises';
import { ObjectId } from 'mongodb';
import { config } from '../config.js';
import { col, mediaBucket } from './db.js';
import { imagekitEnabled, uploadImage, deleteImage, signedImageUrl } from './imagekit.js';

export const mediaKind = (mime) =>
  mime.startsWith('image/') ? 'image' : mime.startsWith('video/') ? 'video' : mime.startsWith('audio/') ? 'audio' : 'document';

export const safeName = (v) => String(v || 'file').replace(/[\\/\r\n\0"]/g, '_').trim().slice(0, 200) || 'file';

/** Images go to ImageKit. Everything else (and images when ImageKit is not configured) goes to MongoDB GridFS. */
export async function storeMedia({ buffer, name, mime, ownerId, scope, conversationId = null }) {
  const type = mediaKind(mime);
  const doc = {
    id: randomUUID(), owner_id: ownerId, scope, conversation_id: conversationId,
    name, mime, size: buffer.length, type,
    message_id: null, status_id: null,
    created_at: new Date(), expires_at: new Date(Date.now() + config.ttl.pendingUpload),
  };
  if (type === 'image' && imagekitEnabled) {
    const up = await uploadImage(buffer, name);
    Object.assign(doc, { storage: 'imagekit', file_id: up.fileId, file_path: up.filePath });
  } else {
    const stream = mediaBucket().openUploadStream(name, { metadata: { owner_id: ownerId, mime } });
    stream.end(buffer);
    await finished(stream);
    Object.assign(doc, { storage: 'gridfs', file_id: stream.id });
  }
  await col('media').insertOne(doc);
  return doc;
}

export const publicMedia = (m) => m && { id: m.id, type: m.type, name: m.name, mime: m.mime, size: m.size };

export async function removeMedia(doc) {
  if (!doc) return;
  try {
    if (doc.storage === 'imagekit') await deleteImage(doc.file_id);
    else await mediaBucket().delete(new ObjectId(String(doc.file_id)));
  } catch (err) {
    console.warn('[media] storage delete failed:', err.message);
  }
  await col('media').deleteOne({ id: doc.id });
}

export async function removeMediaWhere(filter) {
  const docs = await col('media').find(filter).toArray();
  for (const doc of docs) await removeMedia(doc);
  return docs.length;
}

/** Stream stored media to an HTTP response. */
export async function sendMedia(doc, res) {
  res.setHeader('Content-Type', doc.mime || 'application/octet-stream');
  res.setHeader('Content-Disposition', `inline; filename="${safeName(doc.name)}"`);
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (doc.storage === 'imagekit') {
    const upstream = await fetch(signedImageUrl(doc.file_path, 60), { redirect: 'error', signal: AbortSignal.timeout(30000) });
    if (!upstream.ok) return res.status(502).json({ error: 'Could not retrieve this file.' });
    const buf = Buffer.from(await upstream.arrayBuffer());
    res.setHeader('Content-Length', buf.length);
    return res.end(buf);
  }
  res.setHeader('Content-Length', doc.size);
  const stream = mediaBucket().openDownloadStream(new ObjectId(String(doc.file_id)));
  stream.on('error', () => (res.headersSent ? res.destroy() : res.status(404).end()));
  stream.pipe(res);
}
