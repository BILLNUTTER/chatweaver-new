import { Router } from 'express';
import { col } from '../../lib/db.js';
import { wrap, clean } from '../../lib/http.js';
import { strip } from '../../lib/shape.js';

const router = Router();

router.get('/stats', wrap(async (_req, res) => {
  const day = new Date(Date.now() - 24 * 3600e3);
  const [users, suspended, banned, newToday, pendingReports, messages, statuses] = await Promise.all([
    col('users').countDocuments({}),
    col('users').countDocuments({ account_status: 'suspended' }),
    col('users').countDocuments({ account_status: 'banned' }),
    col('users').countDocuments({ created_at: { $gt: day } }),
    col('user_reports').countDocuments({ status: 'pending' }),
    col('messages').countDocuments({ created_at: { $gt: day } }),
    col('statuses').countDocuments({ expires_at: { $gt: new Date() } }),
  ]);
  res.json({ users, suspended, banned, new_today: newToday, pending_reports: pendingReports, messages_24h: messages, active_statuses: statuses });
}));

router.get('/audit-logs', wrap(async (req, res) => {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
  const filter = {};
  if (req.query.action) filter.action = clean(req.query.action, 100);
  if (req.query.target_user_id) filter.target_user_id = clean(req.query.target_user_id, 200);
  const [items, total] = await Promise.all([
    col('admin_audit_logs').find(filter).sort({ created_at: -1 }).skip((page - 1) * limit).limit(limit).toArray(),
    col('admin_audit_logs').countDocuments(filter),
  ]);
  res.json({ items: items.map(strip), pagination: { page, limit, total, total_pages: Math.ceil(total / limit) } });
}));

export default router;
