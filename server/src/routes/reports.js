import { Router } from 'express';
import { randomUUID } from 'node:crypto';
import { col } from '../lib/db.js';
import { HttpError, wrap, bad, clean } from '../lib/http.js';
import { requireUser } from '../middleware/auth.js';

const router = Router();

router.post('/', requireUser, wrap(async (req, res) => {
  const reportedId = String(req.body?.reported_user_id || '');
  const reason = clean(req.body?.reason, 2000);
  if (!reason) throw bad('Please explain why you are reporting this user.');
  if (reportedId === req.user.id) throw bad('You cannot report your own account.');
  if (!(await col('users').findOne({ id: reportedId }, { projection: { id: 1 } }))) throw new HttpError(404, 'That user could not be found.');
  const now = new Date();
  await col('user_reports').insertOne({
    id: randomUUID(), reporter_id: req.user.id, reported_user_id: reportedId, reason, status: 'pending',
    admin_note: null, reviewed_by: null, reviewed_at: null, created_at: now, updated_at: now,
  });
  res.status(201).json({ message: 'Thank you. Your report has been sent to our moderation team.' });
}));

export default router;
