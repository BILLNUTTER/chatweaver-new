import { Router } from 'express';
import { randomUUID } from 'node:crypto';
import { config } from '../config.js';
import { col } from '../lib/db.js';
import { HttpError, wrap, bad, clean, notFound } from '../lib/http.js';
import { publicUser } from '../lib/shape.js';
import { removeMedia } from '../lib/mediaStore.js';
import { requireUser } from '../middleware/auth.js';

const router = Router();

const shape = (s, viewed = false) => ({
  id: s.id, user_id: s.user_id, type: s.type, text: s.text || null,
  media_url: s.media_id ? `/api/media/${s.media_id}` : null,
  created_at: s.created_at, expires_at: s.expires_at, viewed,
});

router.get('/', requireUser, wrap(async (req, res) => {
  const me = req.user.id;
  const active = { expires_at: { $gt: new Date() } };
  const [mine, others, views] = await Promise.all([
    col('statuses').find({ user_id: me, ...active }).sort({ created_at: 1 }).toArray(),
    col('statuses').find({ user_id: { $ne: me }, ...active }).sort({ created_at: 1 }).limit(500).toArray(),
    col('status_views').find({ viewer_id: me }).project({ status_id: 1 }).toArray(),
  ]);
  const seen = new Set(views.map((v) => v.status_id));
  const groups = new Map();
  for (const s of others) (groups.get(s.user_id) || groups.set(s.user_id, []).get(s.user_id)).push(s);
  const users = await col('users').find({ id: { $in: [...groups.keys()] }, account_status: { $nin: ['banned', 'suspended'] } }).toArray();
  const list = users.map((u) => {
    const statuses = groups.get(u.id).map((s) => shape(s, seen.has(s.id)));
    return { user: publicUser(u), statuses, has_unviewed: statuses.some((s) => !s.viewed) };
  }).sort((a, b) => new Date(b.statuses.at(-1).created_at) - new Date(a.statuses.at(-1).created_at));
  res.json({ my_statuses: mine.map((s) => shape(s)), users: list });
}));

router.post('/', requireUser, wrap(async (req, res) => {
  const me = req.user.id;
  const type = req.body?.type;
  if (!['text', 'image', 'audio'].includes(type)) throw bad('Invalid status type.');
  const now = new Date();
  const expires = new Date(now.getTime() + config.ttl.status);
  const status = { id: randomUUID(), user_id: me, type, text: null, media_id: null, created_at: now, expires_at: expires };

  if (type === 'text') {
    status.text = clean(req.body?.text, 2000);
    if (!status.text) throw bad('Write something first.');
  } else {
    if (await col('statuses').findOne({ user_id: me, type, expires_at: { $gt: now } })) {
      throw new HttpError(409, `You already have an active ${type} status. Delete it to post a new one.`);
    }
    const media = await col('media').findOne({ id: String(req.body?.media_id || ''), owner_id: me, scope: 'status', type, status_id: null });
    if (!media) throw bad('Upload the file again and retry.');
    status.media_id = media.id;
    await col('media').updateOne({ id: media.id }, { $set: { status_id: status.id, expires_at: expires } });
  }
  await col('statuses').insertOne(status);
  res.status(201).json(shape(status));
}));

router.post('/:id/view', requireUser, wrap(async (req, res) => {
  const s = await col('statuses').findOne({ id: req.params.id, expires_at: { $gt: new Date() } });
  if (!s) throw notFound('This update has expired.');
  if (s.user_id !== req.user.id) {
    await col('status_views').updateOne({ status_id: s.id, viewer_id: req.user.id }, { $setOnInsert: { viewed_at: new Date() } }, { upsert: true });
  }
  res.json({ ok: true });
}));

router.delete('/:id', requireUser, wrap(async (req, res) => {
  const s = await col('statuses').findOne({ id: req.params.id, user_id: req.user.id });
  if (!s) throw notFound('Update not found.');
  if (s.media_id) await removeMedia(await col('media').findOne({ id: s.media_id }));
  await Promise.all([col('statuses').deleteOne({ id: s.id }), col('status_views').deleteMany({ status_id: s.id })]);
  res.json({ ok: true });
}));

export default router;
