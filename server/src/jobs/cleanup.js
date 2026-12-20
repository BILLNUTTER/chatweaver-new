import { config } from '../config.js';
import { col } from '../lib/db.js';
import { removeMediaWhere } from '../lib/mediaStore.js';

/** Remove expired media, statuses, notices and idle conversations. Messages expire through a MongoDB TTL index. */
export async function runCleanup() {
  const now = new Date();
  try {
    const media = await removeMediaWhere({ expires_at: { $lte: now } });
    const expired = await col('statuses').find({ expires_at: { $lte: now } }).project({ id: 1 }).toArray();
    if (expired.length) {
      const ids = expired.map((s) => s.id);
      await col('status_views').deleteMany({ status_id: { $in: ids } });
      await col('statuses').deleteMany({ id: { $in: ids } });
    }
    const idle = new Date(now.getTime() - config.ttl.message);
    const convs = await col('conversations').deleteMany({ last_message_at: { $lte: idle } });
    await col('notifications').deleteMany({ read: true, read_at: { $lte: new Date(now.getTime() - config.ttl.noticeAfterRead) } });
    if (media || expired.length || convs.deletedCount) {
      console.log(`[cleanup] media=${media} statuses=${expired.length} conversations=${convs.deletedCount}`);
    }
  } catch (err) {
    console.error('[cleanup] failed:', err.message);
  }
}

export function startCleanupJob() {
  runCleanup();
  setInterval(runCleanup, 30 * 60e3).unref();
}
