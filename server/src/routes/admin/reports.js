import { Router } from 'express';
import { col } from '../../lib/db.js';
import { wrap, bad, clean, notFound } from '../../lib/http.js';
import { writeAudit } from '../../lib/audit.js';
import { convKey } from '../chat/conversations.js';

const router = Router();
const STATUSES = ['pending', 'reviewing', 'resolved', 'dismissed'];
const brief = { id: 1, name: 1, username: 1, profile_picture: 1, email: 1, phone: 1, account_status: 1, created_at: 1, last_seen: 1 };
const ensureStatus = (u) => u && { ...u, _id: undefined, account_status: u.account_status || 'active' };

router.get('/', wrap(async (req, res) => {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
  const filter = STATUSES.includes(req.query.status) ? { status: req.query.status } : {};
  const [items, total] = await Promise.all([
    col('user_reports').find(filter).sort({ created_at: -1 }).skip((page - 1) * limit).limit(limit).toArray(),
    col('user_reports').countDocuments(filter),
  ]);
  const ids = [...new Set(items.flatMap((r) => [r.reporter_id, r.reported_user_id]))];
  const users = await col('users').find({ id: { $in: ids } }, { projection: brief }).toArray();
  const byId = new Map(users.map((u) => [u.id, ensureStatus(u)]));
  res.json({
    items: items.map((r) => ({ ...r, _id: undefined, reporter: byId.get(r.reporter_id) || null, reported_user: byId.get(r.reported_user_id) || null })),
    pagination: { page, limit, total, total_pages: Math.ceil(total / limit) },
  });
}));

router.get('/:id', wrap(async (req, res) => {
  const report = await col('user_reports').findOne({ id: req.params.id });
  if (!report) throw notFound('Report not found.');
  const [reporter, reported] = await Promise.all([
    col('users').findOne({ id: report.reporter_id }, { projection: brief }),
    col('users').findOne({ id: report.reported_user_id }, { projection: brief }),
  ]);
  // Evidence is limited to the conversation the two people share.
  const conv = await col('conversations').findOne({ key: convKey(report.reporter_id, report.reported_user_id) });
  const messages = conv
    ? await col('messages').find({ conversation_id: conv.id, expires_at: { $gt: new Date() } }).sort({ created_at: -1 }).limit(100).toArray()
    : [];
  const names = { [report.reporter_id]: reporter?.name, [report.reported_user_id]: reported?.name };
  const statuses = await col('statuses').find({ user_id: report.reported_user_id, expires_at: { $gt: new Date() } }).sort({ created_at: -1 }).limit(50).toArray();
  res.json({
    report: { ...report, _id: undefined },
    reporter: ensureStatus(reporter), reported_user: ensureStatus(reported),
    recent_messages: messages.reverse().map((m) => ({
      id: m.id, sender_name: names[m.sender_id] || 'Unknown', content: m.deleted ? '[deleted]' : m.content,
      media_type: m.media?.type || null, media_name: m.media?.name || null, created_at: m.created_at,
    })),
    recent_statuses: statuses.map((s) => ({ id: s.id, type: s.type, text: s.text, created_at: s.created_at, expires_at: s.expires_at })),
  });
}));

router.patch('/:id', wrap(async (req, res) => {
  const status = req.body?.status;
  if (!STATUSES.includes(status)) throw bad('Choose a valid report status.');
  const report = await col('user_reports').findOne({ id: req.params.id });
  if (!report) throw notFound('Report not found.');
  const now = new Date();
  const set = { status, reviewed_by: req.admin, reviewed_at: now, updated_at: now };
  if (typeof req.body.admin_note === 'string') set.admin_note = clean(req.body.admin_note, 2000) || null;
  await col('user_reports').updateOne({ id: report.id }, { $set: set });
  await writeAudit(req.admin, 'report_reviewed', report.reported_user_id, { report_id: report.id, previous_status: report.status, new_status: status });
  res.json({ message: 'Report updated.' });
}));

export default router;
