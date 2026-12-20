import { randomUUID } from 'node:crypto';
import { col } from './db.js';

export const writeAudit = (admin, action, targetUserId = null, details = {}) =>
  col('admin_audit_logs').insertOne({
    id: randomUUID(), admin_username: admin, action,
    target_user_id: targetUserId, details, created_at: new Date(),
  });
