import { col } from './db.js';
import { removeMediaWhere } from './mediaStore.js';

/** Permanently remove a user and everything that belongs to them. */
export async function deleteUserData(userId) {
  const convs = await col('conversations').find({ participants: userId }).project({ id: 1 }).toArray();
  const convIds = convs.map((c) => c.id);
  if (convIds.length) {
    await removeMediaWhere({ conversation_id: { $in: convIds } });
    await col('messages').deleteMany({ conversation_id: { $in: convIds } });
    await col('conversations').deleteMany({ id: { $in: convIds } });
  }
  const statuses = await col('statuses').find({ user_id: userId }).project({ id: 1 }).toArray();
  const statusIds = statuses.map((s) => s.id);
  await removeMediaWhere({ owner_id: userId });
  await Promise.all([
    col('statuses').deleteMany({ user_id: userId }),
    col('status_views').deleteMany({ $or: [{ viewer_id: userId }, { status_id: { $in: statusIds } }] }),
    col('notifications').deleteMany({ recipient_id: userId }),
    col('notification_replies').deleteMany({ recipient_id: userId }),
    col('admin_chat_threads').findOne({ recipient_id: userId }).then(async (t) => {
      if (t) {
        await col('admin_chat_messages').deleteMany({ thread_id: t.id });
        await col('admin_chat_threads').deleteOne({ id: t.id });
      }
    }),
    col('users').updateMany({}, { $pull: { contacts: userId, sent_requests: userId, friend_requests: userId } }),
  ]);
  await col('users').deleteOne({ id: userId });
}
